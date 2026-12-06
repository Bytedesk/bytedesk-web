import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const modulePath = path.resolve(process.cwd(), 'src/core/BytedeskWeb.ts');

const loadTsModule = async (filePath) => {
  const source = await fs.readFile(filePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: filePath,
  });

  const module = { exports: {} };
  const require = (specifier) => {
    if (specifier === '../utils/constants') {
      return {
        BYTEDESK_UID: 'bytedesk_uid',
        BYTEDESK_VISITOR_UID: 'bytedesk_visitor_uid',
        BYTEDESK_BROWSE_FAILED_TIMESTAMP: 'browse_failed',
        BYTEDESK_BROWSE_LAST_TIMESTAMP: 'browse_last',
        POST_MESSAGE_CLOSE_CHAT_WINDOW: 'close',
        POST_MESSAGE_INVITE_VISITOR: 'invite',
        POST_MESSAGE_INVITE_VISITOR_ACCEPT: 'invite_accept',
        POST_MESSAGE_INVITE_VISITOR_REJECT: 'invite_reject',
        POST_MESSAGE_LOCALSTORAGE_RESPONSE: 'localstorage_response',
        POST_MESSAGE_MESSAGE_BUBBLE_CLICK: 'message_bubble_click',
        POST_MESSAGE_RESET_ANONYMOUS_VISITOR: 'reset_anonymous',
        POST_MESSAGE_MAXIMIZE_WINDOW: 'maximize',
        POST_MESSAGE_MINIMIZE_WINDOW: 'minimize',
        POST_MESSAGE_RECEIVE_MESSAGE: 'receive_message',
        POST_MESSAGE_WINDOW_DRAG_START: 'drag_start',
        POST_MESSAGE_WINDOW_DRAG_MOVE: 'drag_move',
        POST_MESSAGE_WINDOW_DRAG_END: 'drag_end',
        POST_MESSAGE_TOGGLE_VIEW_MODE: 'TOGGLE_VIEW_MODE',
        POST_MESSAGE_VIEW_MODE_CHANGED: 'VIEW_MODE_CHANGED',
        URL_PARAM_VIEW_MODE: 'viewMode',
        URL_PARAM_TOGGLE_VIEW_MODE_BUTTON: 'toggleViewModeButton',
      };
    }

    if (specifier === '../utils/logger') {
      return {
        __esModule: true,
        default: {
          debug() {},
          info() {},
          error() {},
          warn() {},
        },
        setGlobalConfig() {},
      };
    }

    if (specifier === '../utils/bizMessageCallbackDebug') {
      return {
        logBizMessageCallbackDebug() {},
      };
    }

    if (specifier === './browseUrl') {
      return {
        serializeBrowseConfig() {
          return undefined;
        },
      };
    }

    if (specifier === './routingTags') {
      return {
        ROUTING_TAGS_URL_PARAM: 'tags',
        normalizeRoutingTags: (raw) => {
          if (typeof raw !== 'string' || raw.length > 1024) {
            throw new Error('Invalid routing tags');
          }
          const tags = new Set();
          for (const rawTag of raw.split(',')) {
            const tag = rawTag.trim();
            if (!tag) continue;
            if (!/^[A-Za-z0-9_-]{1,64}$/.test(tag)) {
              throw new Error('Invalid routing tags');
            }
            tags.add(tag);
            if (tags.size > 10) throw new Error('Invalid routing tags');
          }
          return Array.from(tags);
        },
      };
    }

    if (specifier === '../locales') {
      return {
        getLocaleMessages(locale) {
          const normalizedLocale = (locale || 'zh-cn').toLowerCase();
          const messages = {
            'zh-cn': { actions: { continueChat: '继续对话' } },
            'zh-tw': { actions: { continueChat: '繼續對話' } },
            en: { actions: { continueChat: 'Continue chat' } },
            ja: { actions: { continueChat: '会話を続ける' } },
            'ja-jp': { actions: { continueChat: '会話を続ける' } },
          };

          return messages[normalizedLocale]
            || messages[normalizedLocale.split('-')[0]]
            || messages['zh-cn'];
        },
      };
    }

    throw new Error(`Unexpected import: ${specifier}`);
  };

  const context = {
    module,
    exports: module.exports,
    require,
    console,
    setTimeout,
    clearTimeout,
    window: global.window,
    document: global.document,
    requestAnimationFrame: global.requestAnimationFrame,
    HTMLElement: global.HTMLElement,
    URLSearchParams,
    // isSameChatUrl / syncIframeViewMode 使用 new URL()，需注入到 vm 上下文，否则会抛错并退回严格字符串比较
    URL,
  };

  vm.runInNewContext(transpiled.outputText, context, { filename: filePath });
  return module.exports;
};

const createInstance = async () => {
  const mod = await loadTsModule(modulePath);
  const BytedeskWeb = mod.default;
  const instance = Object.create(BytedeskWeb.prototype);
  instance.config = {
    locale: 'zh-cn',
    chatConfig: {
      org: 'df_org_uid',
      t: '1',
      sid: 'df_wg_uid',
      visitorUid: 'visitor_old',
      nickname: '旧昵称',
      avatar: 'https://example.com/old-avatar.png',
      extra: '{"source":"legacy"}',
    },
  };
  return instance;
};

test('mergeConfig replaces chatConfig snapshot when replaceChatConfig option is enabled', async () => {
  const instance = await createInstance();

  const merged = instance.mergeConfig(
    {
      chatConfig: {
        org: 'df_org_uid',
        t: '1',
        sid: 'df_wg_uid',
      },
    },
    { replaceChatConfig: true },
  );

  assert.deepEqual(merged.chatConfig, {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
  });
});

test('mergeConfig keeps incremental chatConfig merge by default', async () => {
  const instance = await createInstance();

  const merged = instance.mergeConfig({
    chatConfig: {
      org: 'df_org_uid',
      t: '1',
      sid: 'df_wg_uid',
    },
  });

  assert.equal(merged.chatConfig?.visitorUid, 'visitor_old');
  assert.equal(merged.chatConfig?.nickname, '旧昵称');
  assert.equal(merged.chatConfig?.avatar, 'https://example.com/old-avatar.png');
});

test('minimizeWindow hides default floating ui and restores the same window from minimized bar', async () => {
  global.window = {
    innerWidth: 1024,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
  };
  global.HTMLElement = class HTMLElement {};

  const minimizedBarClicks = [];
  const appendedNodes = [];

  global.document = {
    body: {
      appendChild(node) {
        appendedNodes.push(node);
      },
      contains(node) {
        return appendedNodes.includes(node);
      },
    },
    createElement(tag) {
      return {
        tag,
        type: '',
        textContent: '',
        children: [],
        style: { cssText: '' },
        attributes: {},
        removed: false,
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        appendChild(child) {
          this.children.push(child);
        },
        addEventListener(eventName, handler) {
          if (eventName === 'click') {
            minimizedBarClicks.push(handler);
          }
        },
        remove() {
          this.removed = true;
          const index = appendedNodes.indexOf(this);
          if (index >= 0) {
            appendedNodes.splice(index, 1);
          }
        },
      };
    },
  };

  const instance = await createInstance();

  instance.windowState = 'normal';
  instance.isVisible = true;
  instance.config = {
    ...instance.config,
    placement: 'bottom-right',
    marginSide: 20,
    marginBottom: 20,
    animation: {
      duration: 0,
      type: 'ease',
    },
    theme: {
      backgroundColor: '#0066FF',
      textColor: '#ffffff',
    },
    bubbleConfig: {
      show: true,
    },
  };

  const windowElement = { style: { display: 'block' }, querySelector: () => null };
  const messageElement = new global.HTMLElement();
  messageElement.style = { display: 'block' };
  const bubbleContainer = { style: { display: 'block' } };

  instance.window = windowElement;
  instance.bubbleContainer = bubbleContainer;
  instance.bubble = { style: { display: 'block' }, messageElement };
  instance.buttonElements = [{}];
  instance.inviteDialog = null;
  instance.hideInviteDialog = () => {};
  instance.hideButtonPreview = () => {};
  instance.config.onHideChat = () => {};
  instance.config.onShowChat = () => {};

  instance.minimizeWindow();

  assert.equal(instance.windowState, 'minimized');
  assert.equal(windowElement.style.display, 'none');
  assert.equal(bubbleContainer.style.display, 'none');
  assert.equal(messageElement.style.display, 'block');
  assert.equal(appendedNodes.length, 1);
  assert.equal(appendedNodes[0].children[0].textContent, '💬');
  assert.equal(appendedNodes[0].children[1].textContent, '继续对话');

  minimizedBarClicks[0]();

  assert.equal(instance.windowState, 'normal');
  assert.equal(windowElement.style.display, 'block');
  assert.equal(appendedNodes.length, 0);

  delete global.window;
  delete global.document;
  delete global.HTMLElement;
});

test('minimized bar prefers custom configured text over locale default', async () => {
  global.window = {
    innerWidth: 1024,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
  };
  global.HTMLElement = class HTMLElement {};

  const appendedNodes = [];

  global.document = {
    body: {
      appendChild(node) {
        appendedNodes.push(node);
      },
      contains(node) {
        return appendedNodes.includes(node);
      },
    },
    createElement() {
      return {
        type: '',
        textContent: '',
        children: [],
        style: { cssText: '' },
        attributes: {},
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        appendChild(child) {
          this.children.push(child);
        },
        addEventListener() {},
        remove() {},
      };
    },
  };

  const instance = await createInstance();
  instance.config = {
    ...instance.config,
    placement: 'bottom-right',
    marginSide: 20,
    theme: {
      backgroundColor: '#0066FF',
      textColor: '#ffffff',
    },
    minimizedBarConfig: {
      text: '继续上一段对话',
    },
  };

  instance.showMinimizedBar();

  assert.equal(appendedNodes[0].children[0].textContent, '💬');
  assert.equal(appendedNodes[0].children[1].textContent, '继续上一段对话');

  delete global.window;
  delete global.document;
  delete global.HTMLElement;
});

test('hideChat restores default button and bubble container visibility', async () => {
  global.window = { innerWidth: 1024 };
  global.HTMLElement = class HTMLElement {};

  const instance = await createInstance();

  instance.config = {
    ...instance.config,
    animation: {
      duration: 0,
      type: 'ease',
    },
    bubbleConfig: {
      show: true,
    },
  };

  const windowElement = { style: { display: 'block' } };
  const bubbleContainer = { style: { display: 'none' } };
  const bubble = { style: { display: 'none' }, messageElement: { style: { display: 'none' } } };
  const buttonElement = { style: { display: 'none' } };

  bubble.messageElement = Object.assign(new global.HTMLElement(), { style: { display: 'none' } });

  instance.window = windowElement;
  instance.bubbleContainer = bubbleContainer;
  instance.bubble = bubble;
  instance.buttonElements = [buttonElement];
  instance.config.onHideChat = () => {};

  instance.hideChat();

  assert.equal(windowElement.style.display, 'none');
  assert.equal(bubbleContainer.style.display, 'block');
  assert.equal(bubble.style.display, 'flex');
  assert.equal(buttonElement.style.display, 'flex');
  assert.equal(bubble.messageElement.style.display, 'block');

  delete global.window;
  delete global.HTMLElement;
});

test('minimized bar restores existing window without recreating chat window', async () => {
  global.window = {
    innerWidth: 1024,
    clearTimeout,
    addEventListener() {},
    removeEventListener() {},
  };
  global.requestAnimationFrame = (callback) => callback();
  global.HTMLElement = class HTMLElement {};

  const minimizedBarClicks = [];
  const appendedNodes = [];

  global.document = {
    body: {
      appendChild(node) {
        appendedNodes.push(node);
      },
      contains(node) {
        return appendedNodes.includes(node);
      },
    },
    createElement() {
      return {
        type: '',
        textContent: '',
        children: [],
        style: { cssText: '' },
        attributes: {},
        setAttribute(name, value) {
          this.attributes[name] = value;
        },
        appendChild(child) {
          this.children.push(child);
        },
        addEventListener(eventName, handler) {
          if (eventName === 'click') {
            minimizedBarClicks.push(handler);
          }
        },
        remove() {
          const index = appendedNodes.indexOf(this);
          if (index >= 0) {
            appendedNodes.splice(index, 1);
          }
        },
      };
    },
  };

  const instance = await createInstance();
  const existingWindow = { style: { display: 'none', transform: '' } };
  const messageElement = Object.assign(new global.HTMLElement(), { style: { display: 'block' } });

  instance.window = existingWindow;
  instance.bubble = { style: { display: 'block' }, messageElement };
  instance.hideInviteDialog = () => {};
  instance.config.onShowChat = () => {};

  let createChatWindowCalled = false;
  instance.createChatWindow = () => {
    createChatWindowCalled = true;
  };

  instance.showMinimizedBar();
  minimizedBarClicks[0]();

  assert.equal(createChatWindowCalled, false);
  assert.equal(instance.window, existingWindow);
  assert.equal(existingWindow.style.display, 'block');
  assert.equal(messageElement.style.display, 'none');

  delete global.window;
  delete global.document;
  delete global.requestAnimationFrame;
  delete global.HTMLElement;
});
test('generateChatUrl serializes chatConfig.tags into a single normalized tags parameter', async () => {
  const instance = await createInstance();
  instance.config.mode = 'floating';
  instance.config.tabsConfig = undefined;
  instance.config.theme = {};
  instance.config.draggable = false;

  instance.config.chatConfig = {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
    tags: ['1165809330159873', '1165809330259874', '1165809330159873', ' '],
  };

  const url = instance.generateChatUrl();
  const searchParams = new URLSearchParams(url.split('?')[1]);

  const tagsValues = searchParams.getAll('tags');
  assert.equal(tagsValues.length, 1);
  // 去重保序、空项忽略
  assert.equal(tagsValues[0], '1165809330159873,1165809330259874');
});

test('generateChatUrl accepts a comma-separated tags string and drops invalid input', async () => {
  const instance = await createInstance();
  instance.config.mode = 'floating';
  instance.config.tabsConfig = undefined;
  instance.config.theme = {};
  instance.config.draggable = false;

  instance.config.chatConfig = {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
    tags: ' 1165809330159873 , 1165809330259874 ',
  };
  const validUrl = instance.generateChatUrl();
  assert.equal(new URLSearchParams(validUrl.split('?')[1]).getAll('tags')[0],
    '1165809330159873,1165809330259874');

  // 非法字符：记录错误并跳过 tags，不阻断 URL 生成
  instance.config.chatConfig = {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
    tags: 'VIP会员',
  };
  const invalidUrl = instance.generateChatUrl();
  assert.equal(new URLSearchParams(invalidUrl.split('?')[1]).getAll('tags').length, 0);

  // 空数组/空字符串：不输出 tags 参数
  instance.config.chatConfig = {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
    tags: [],
  };
  const emptyUrl = instance.generateChatUrl();
  assert.equal(new URLSearchParams(emptyUrl.split('?')[1]).getAll('tags').length, 0);
});

// ---------------------------------------------------------------------------
// 显示模式原地切换（floating <-> inline fixed-right）：复用同一个 window/iframe，不重载
// ---------------------------------------------------------------------------

const createViewModeHarness = async ({ mode = 'floating', inlineConfig } = {}) => {
  const listeners = { message: new Map(), resize: new Map() };
  const rafCallbacks = [];
  const bodyNodes = new Set();

  global.window = {
    innerWidth: 1024,
    innerHeight: 768,
    location: { origin: 'https://demo.test', href: 'https://demo.test/' },
    clearTimeout,
    setTimeout,
    requestAnimationFrame(cb) {
      rafCallbacks.push(cb);
    },
    matchMedia() {
      return { matches: false };
    },
    addEventListener(type, handler) {
      listeners[type]?.set(handler, true);
    },
    removeEventListener(type, handler) {
      listeners[type]?.delete(handler);
    },
  };
  global.HTMLElement = class HTMLElement {};
  global.requestAnimationFrame = global.window.requestAnimationFrame;

  global.document = {
    body: {
      style: { paddingRight: '' },
      appendChild(node) {
        bodyNodes.add(node);
        node.parentElement = global.document.body;
      },
      removeChild(node) {
        bodyNodes.delete(node);
        node.parentElement = null;
      },
      contains(node) {
        return bodyNodes.has(node);
      },
    },
    createElement() {
      return { style: {}, children: [], appendChild() {}, setAttribute() {}, addEventListener() {} };
    },
  };

  const instance = await createInstance();
  instance.config = {
    ...instance.config,
    mode,
    placement: 'bottom-right',
    marginSide: 20,
    marginBottom: 20,
    draggable: true,
    inlineConfig,
    animation: { duration: 0, type: 'ease' },
  };

  // 最小化的 DOM：一个已挂载的 window 容器 + 一个 iframe（记录 src 赋值次数）
  const iframe = {
    src: 'https://demo.test/chat?org=df_org_uid',
    srcAssignments: 0,
    contentWindow: {
      postMessage() {},
      location: { origin: 'https://other.test', href: 'https://other.test/chat?viewMode=floating' },
    },
  };
  Object.defineProperty(iframe, 'src', {
    get() {
      return this._src;
    },
    set(value) {
      this._src = value;
      this.srcAssignments += 1;
    },
  });
  iframe.src = 'https://demo.test/chat?org=df_org_uid';
  iframe.srcAssignments = 0;

  const windowElement = {
    style: { display: 'block', transition: '' },
    parentElement: global.document.body,
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 420, height: 600 };
    },
    querySelector(selector) {
      return selector === 'iframe' ? iframe : null;
    },
    addEventListener() {},
    removeEventListener() {},
  };
  bodyNodes.add(windowElement);

  instance.window = windowElement;
  instance.isVisible = true;
  instance.windowState = 'normal';
  // 原地切换会重建浮动 UI / 订阅 resize，这里 stub 掉与断言无关的副作用
  // handleWindowDragEnd 是类字段箭头函数（转译后为实例属性），Object.create(prototype) 下不存在，需显式补上
  instance.handleWindowDragEnd = () => {};
  instance.destroyFeedbackFeature = () => {};
  instance.createBubble = () => {
    instance.bubbleContainer = { style: {} };
  };
  instance.createInviteDialog = () => {};
  instance.stopBubbleMessageRotation = () => {};
  instance.stopBubbleMessageTransition = () => {};
  instance.destroyBubbleTicker = () => {};
  instance.hideButtonPreview = () => {};
  instance.removeMinimizedBar = () => {};
  instance.generateChatUrl = () => 'https://demo.test/chat?org=df_org_uid';

  const cleanup = () => {
    delete global.window;
    delete global.document;
    delete global.HTMLElement;
    delete global.requestAnimationFrame;
  };

  return { instance, windowElement, iframe, listeners, rafCallbacks, cleanup };
};

test('applyViewMode switches floating -> inline in place: same window, same iframe, no src reload', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  const configChanges = [];
  h.instance.config.onConfigChange = (c) => configChanges.push(c.mode);

  h.instance.applyViewMode('inline');

  assert.equal(h.instance.window, h.windowElement, 'window element must be reused');
  assert.equal(h.instance.window.querySelector('iframe'), h.iframe, 'iframe must be reused');
  assert.equal(h.iframe.srcAssignments, 0, 'iframe.src must not be reassigned');
  assert.equal(h.instance.config.mode, 'inline');
  assert.equal(h.windowElement.style.display, 'block');
  assert.equal(h.instance.isVisible, true);
  assert.equal(global.document.body.style.paddingRight, '420px', 'fixed-right reserves body padding');
  assert.deepEqual(configChanges, ['inline']);
  h.cleanup();
});

test('applyViewMode switches inline -> floating in place and restores body spacing', async () => {
  const h = await createViewModeHarness({
    mode: 'inline',
    inlineConfig: { autoShow: true, mode: 'fixed-right', width: 420 },
  });
  global.document.body.style.paddingRight = '420px';
  h.instance.originalBodyPaddingRight = '';
  const showChatCalls = [];
  h.instance.config.onShowChat = () => showChatCalls.push(true);

  h.instance.applyViewMode('floating');

  assert.equal(h.instance.window, h.windowElement);
  assert.equal(h.instance.window.querySelector('iframe'), h.iframe);
  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(h.instance.config.mode, 'floating');
  assert.equal(global.document.body.style.paddingRight, '', 'body padding restored');
  assert.equal(h.instance.originalBodyPaddingRight, null);
  // 切换前窗口已可见，不应再次触发 onShowChat
  assert.equal(showChatCalls.length, 0);
  h.cleanup();
});

test('applyViewMode is a no-op when already in the requested mode', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  const calls = [];
  h.instance.updateChatWindowLayout = () => calls.push('layout');
  h.instance.config.onConfigChange = (c) => calls.push(`notify:${c.mode}`);

  h.instance.applyViewMode('floating');

  assert.deepEqual(calls, ['notify:floating'], 'only onConfigChange is emitted; no layout/DOM work');
  h.cleanup();
});

test('applyViewMode falls back to rebuild when inline container mode is involved', async () => {
  const h = await createViewModeHarness({
    mode: 'inline',
    inlineConfig: { mode: 'container' },
  });
  const rebuilt = [];
  h.instance.rebuildForViewMode = (next) => rebuilt.push(next);

  h.instance.applyViewMode('floating');

  assert.deepEqual(rebuilt, ['floating'], 'container inline cannot switch in place');
  assert.equal(h.instance.window, h.windowElement, 'delegates to rebuild (stubbed), no in-place mutation here');
  h.cleanup();
});

test('handleToggleViewModeRequest: default switches first, then notifies the host callback', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  const order = [];
  h.instance.config.onToggleViewMode = (next) => order.push(`host:${next}:${h.instance.config.mode}`);
  const posted = [];
  h.iframe.contentWindow.postMessage = (msg) => posted.push(msg);

  h.instance.handleToggleViewModeRequest();

  assert.deepEqual(order, ['host:inline:inline'], 'host callback observes the already-switched mode');
  assert.equal(h.instance.config.mode, 'inline');
  assert.equal(posted.length, 1, 'iframe is notified exactly once');
  assert.equal(posted[0].type, 'VIEW_MODE_CHANGED');
  assert.equal(posted[0].mode, 'inline');
  assert.equal(h.iframe.srcAssignments, 0, 'iframe is notified without reload');
  h.cleanup();
});

test('handleToggleViewModeRequest: handleViewModeSwitchInternally=false hands over to the host', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  const calls = [];
  h.instance.config.handleViewModeSwitchInternally = false;
  h.instance.config.onToggleViewMode = (next) => calls.push(next);

  h.instance.handleToggleViewModeRequest();

  assert.deepEqual(calls, ['inline']);
  assert.equal(h.instance.config.mode, 'floating', 'SDK must not switch when the host takes over');
  assert.equal(h.iframe.srcAssignments, 0);
  h.cleanup();
});

test('destroy removes the message listener so toggling no longer leaks handlers', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  h.instance.setupMessageListener();
  assert.equal(h.listeners.message.size, 1, 'one listener registered');

  h.instance.setupMessageListener();
  assert.equal(h.listeners.message.size, 1, 're-setup replaces the previous listener instead of stacking');

  h.instance.destroy();

  assert.equal(h.listeners.message.size, 0, 'listener removed on destroy');
  assert.equal(h.instance.messageHandler, null);
  h.cleanup();
});

test('setConfig mode change switches in place instead of reloading the iframe', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  h.instance.refreshChatIframeUrl = () => {
    throw new Error('must not reload iframe on mode change');
  };

  h.instance.setConfig({ mode: 'inline', chatConfig: { ...h.instance.config.chatConfig } });

  assert.equal(h.instance.config.mode, 'inline');
  assert.equal(h.instance.window, h.windowElement);
  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(global.document.body.style.paddingRight, '420px');
  h.cleanup();
});

test('refreshChatIframeUrl skips reload when the generated url is unchanged', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  h.instance.generateChatUrl = () => 'https://demo.test/chat?org=df_org_uid';

  h.instance.refreshChatIframeUrl();
  assert.equal(h.iframe.srcAssignments, 0, 'identical url must not be reassigned');

  h.instance.generateChatUrl = () => 'https://demo.test/chat?org=df_org_uid&x=1';
  h.instance.refreshChatIframeUrl();
  assert.equal(h.iframe.srcAssignments, 1, 'changed url is applied');
  h.cleanup();
});

test('refreshChatIframeUrl ignores view-only param changes so a view-mode switch does not reload the iframe', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  // 模拟原地切换后：iframe 的 src 属性仍是切换前的地址（含 draggable + viewMode=floating），
  // 而 generateChatUrl 在新模式下生成 viewMode=inline 且不含 draggable（其余参数完全相同）
  h.iframe._src = 'https://demo.test/chat?org=df_org_uid&draggable=1&viewMode=floating';
  h.instance.generateChatUrl = () => 'https://demo.test/chat?org=df_org_uid&viewMode=inline';
  h.instance.refreshChatIframeUrl();

  assert.equal(h.iframe.srcAssignments, 0, 'viewMode/draggable-only diff must not reassign iframe.src');
  h.cleanup();
});

test('refreshChatIframeUrl still reloads when a content param changes', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  h.instance.generateChatUrl = () => 'https://demo.test/chat?org=df_org_uid&backgroundColor=%23ff0000&viewMode=floating';

  h.instance.refreshChatIframeUrl();

  assert.equal(h.iframe.srcAssignments, 1, 'a real content change must reload the iframe');
  h.cleanup();
});

test('refreshChatIframeUrl ignores query param order differences', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  // 当前 src 与新 URL 仅参数顺序不同（replaceState 与 generateChatUrl 的顺序可能不一致）
  h.iframe._src = 'https://demo.test/chat?org=df_org_uid&tab=messages';
  h.instance.generateChatUrl = () => 'https://demo.test/chat?tab=messages&org=df_org_uid';

  h.instance.refreshChatIframeUrl();

  assert.equal(h.iframe.srcAssignments, 0, 'param order alone must not trigger a reload');
  h.cleanup();
});
