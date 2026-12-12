import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';

const modulePath = path.resolve(process.cwd(), 'src/core/BytedeskWeb.ts');

const loadTsModule = async (filePath, embedPolicy) => {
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
        POST_MESSAGE_HISTORY_BUTTON_SYNC: 'HISTORY_BUTTON_SYNC',
        POST_MESSAGE_WINDOW_CONTROLS_SYNC: 'WINDOW_CONTROLS_SYNC',
        POST_MESSAGE_TOGGLE_CENTER_MAXIMIZE: 'TOGGLE_CENTER_MAXIMIZE',
        POST_MESSAGE_CENTER_MAXIMIZE_CHANGED: 'CENTER_MAXIMIZE_CHANGED',
        URL_PARAM_VIEW_MODE: 'viewMode',
        URL_PARAM_TOGGLE_VIEW_MODE_BUTTON: 'toggleViewModeButton',
        URL_PARAM_HISTORY_BUTTON: 'historyButton',
        URL_PARAM_CENTER_MAXIMIZE_BUTTON: 'centerMaximizeButton',
        URL_PARAM_MAXIMIZE_BUTTON: 'maximizeButton',
        URL_PARAM_MINIMIZE_BUTTON: 'minimizeButton',
        URL_PARAM_CLOSE_BUTTON: 'closeButton',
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

    if (specifier === './embedDomainPolicy') {
      return embedPolicy || {
        embedPolicyKey: () => null,
        checkEmbedPolicy: async () => true,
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

const createInstance = async (embedPolicy) => {
  const mod = await loadTsModule(modulePath, embedPolicy);
  const BytedeskWeb = mod.default;
  const instance = Object.create(BytedeskWeb.prototype);
  instance.allowedEmbedPolicyKey = null;
  instance.embedPolicyRevision = 0;
  instance.embedInitStarted = false;
  instance.embedInitFinished = false;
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

test('denied embed policy prevents visitor initialization and widget creation', async () => {
  global.window = { location: { hostname: 'blocked.example' } };
  const instance = await createInstance({
    embedPolicyKey: (config) => config.chatConfig.sid,
    checkEmbedPolicy: async () => false,
  });
  instance._initVisitor = () => { throw new Error('visitor initialized'); };
  instance.createBubble = () => { throw new Error('widget created'); };
  await instance.init();
  assert.equal(instance.allowedEmbedPolicyKey, null);
});

test('changing targets waits for permission and ignores stale decisions', async () => {
  global.window = { location: { hostname: 'host.example' } };
  let resolveFirst;
  const first = new Promise((resolve) => { resolveFirst = resolve; });
  const instance = await createInstance({
    embedPolicyKey: (config) => config.chatConfig.sid,
    checkEmbedPolicy: (config) => config.chatConfig.sid === 'first' ? first : Promise.resolve(false),
  });
  instance.allowedEmbedPolicyKey = instance.config.chatConfig.sid;
  instance.embedInitStarted = true;
  instance.embedInitFinished = true;
  instance.setConfig({ chatConfig: { org: 'org', t: '1', sid: 'first' } });
  instance.setConfig({ chatConfig: { org: 'org', t: '1', sid: 'second' } });
  resolveFirst(true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(instance.config.chatConfig.sid, 'df_wg_uid');
});

test('returning to the current target cancels a pending target change', async () => {
  global.window = { location: { hostname: 'host.example' } };
  let resolvePolicy;
  const instance = await createInstance({
    embedPolicyKey: (config) => config.chatConfig.sid,
    checkEmbedPolicy: () => new Promise((resolve) => { resolvePolicy = resolve; }),
  });
  instance.allowedEmbedPolicyKey = instance.config.chatConfig.sid;
  instance.embedInitStarted = true;
  instance.embedInitFinished = true;
  instance.setConfig({ chatConfig: { org: 'org', t: '1', sid: 'new' } });
  instance.setConfig({ chatConfig: { org: 'org', t: '1', sid: 'df_wg_uid' } });
  resolvePolicy(true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(instance.config.chatConfig.sid, 'df_wg_uid');
});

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
    addEventListener() {},
    removeEventListener() {},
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
    addEventListener() {},
    removeEventListener() {},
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
    addEventListener() {},
    removeEventListener() {},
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

test('fixed-right navigation stays above the host fixed header when switching modes', async () => {
  const h = await createViewModeHarness();
  try {
    h.instance.applyViewMode('inline');
    assert.ok(Number(h.windowElement.style.zIndex) > 1030, 'panel must be above the Bootstrap fixed header');
    h.instance.applyViewMode('floating');
    assert.equal(h.instance.config.mode, 'floating');
    assert.equal(h.iframe.srcAssignments, 0);
  } finally {
    h.cleanup();
  }
});

test('fixed-right creation and layout updates preserve explicit stacking configuration', async () => {
  for (const zIndex of [undefined, 12000]) {
    const h = await createViewModeHarness({
      mode: 'inline',
      inlineConfig: { mode: 'fixed-right', zIndex },
    });
    try {
      h.instance.window = null;
      h.instance.createEmbedNavBar = () => ({ style: {} });
      h.instance.createChatWindow();
      const css = h.instance.window.style.cssText;
      const initialZIndex = Number(css.match(/z-index:\s*(\d+)/)?.[1]);
      assert.ok(initialZIndex > 1030, 'new panel must be above the Bootstrap fixed header');
      if (zIndex !== undefined) assert.equal(initialZIndex, zIndex);
      h.instance.updateChatWindowLayout();
      assert.equal(Number(h.instance.window.style.zIndex), initialZIndex);
    } finally {
      h.cleanup();
    }
  }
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
  const viewModeMessages = posted.filter((message) => message.type === 'VIEW_MODE_CHANGED');
  assert.equal(viewModeMessages.length, 1, 'iframe receives one view-mode notification');
  assert.equal(viewModeMessages[0].mode, 'inline');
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

// ---------------------------------------------------------------------------
// showHistoryButton：运行时原地同步（不重载 iframe）
// ---------------------------------------------------------------------------

const createHistoryButtonHarness = async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  const postedMessages = [];
  h.iframe.contentWindow.postMessage = (message, targetOrigin) => {
    postedMessages.push({ message, targetOrigin });
  };
  // 与 generateChatUrl 默认 stub 保持一致，供 targetOrigin 派生使用
  h.iframe._src = 'https://demo.test/chat?org=df_org_uid';
  return { ...h, postedMessages };
};

test('generateChatUrl serializes showHistoryButton into the historyButton url param (default hidden)', async () => {
  const instance = await createInstance();
  instance.config = { ...instance.config, htmlUrl: 'https://demo.test', chatConfig: {} };

  instance.config.showHistoryButton = undefined;
  const hiddenUrl = new URL(instance.generateChatUrl());
  assert.equal(hiddenUrl.searchParams.get('historyButton'), '0');

  instance.config.showHistoryButton = true;
  const visibleUrl = new URL(instance.generateChatUrl());
  assert.equal(visibleUrl.searchParams.get('historyButton'), '1');
});

test('setConfig({ showHistoryButton }) posts HISTORY_BUTTON_SYNC to the iframe with a derived targetOrigin and does not reload it', async () => {
  const h = await createHistoryButtonHarness();
  h.instance.refreshChatIframeUrl = () => {
    throw new Error('showHistoryButton-only update must not reload the iframe');
  };

  h.instance.setConfig({ showHistoryButton: true });

  assert.equal(h.instance.config.showHistoryButton, true);
  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(h.postedMessages.length, 1);
  assert.equal(h.postedMessages[0].message.type, 'HISTORY_BUTTON_SYNC');
  assert.equal(h.postedMessages[0].message.visible, true);
  assert.equal(h.postedMessages[0].targetOrigin, 'https://demo.test');
  h.cleanup();
});

test('setConfig({ showHistoryButton: false }) syncs hidden state without reloading the iframe', async () => {
  const h = await createHistoryButtonHarness();

  h.instance.setConfig({ showHistoryButton: false });

  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(h.postedMessages[0].message.visible, false);
  h.cleanup();
});

test('setConfig does not send HISTORY_BUTTON_SYNC when showHistoryButton is not part of the update', async () => {
  const h = await createHistoryButtonHarness();

  h.instance.setConfig({ placement: 'bottom-left' });

  assert.equal(h.postedMessages.length, 0);
  h.cleanup();
});

test('setConfig sends HISTORY_BUTTON_SYNC even when combined with a display-mode change', async () => {
  const h = await createHistoryButtonHarness();
  h.instance.refreshChatIframeUrl = () => {};
  h.instance.updateChatWindowLayout = () => {};
  h.instance.config.inlineConfig = { autoShow: true, mode: 'fixed-right', width: 420 };

  h.instance.setConfig({ mode: 'inline', showHistoryButton: true });

  assert.equal(h.instance.config.mode, 'inline');
  assert.ok(
    h.postedMessages.some((entry) => entry.message.type === 'HISTORY_BUTTON_SYNC' && entry.message.visible === true),
    'history sync must be sent before the mode-change early return',
  );
  h.cleanup();
});

test('setConfig falls back to wildcard targetOrigin when the iframe src cannot be parsed as http(s)', async () => {
  const h = await createHistoryButtonHarness();
  h.iframe._src = 'about:blank';

  h.instance.setConfig({ showHistoryButton: true });

  assert.equal(h.postedMessages[0].targetOrigin, '*');
  h.cleanup();
});

test('refreshChatIframeUrl ignores historyButton-only differences so a later setConfig does not reload the iframe', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  // iframe 以 historyButton=0 加载；宿主切换显隐后 generateChatUrl 产出 historyButton=1，其余参数相同
  h.iframe._src = 'https://demo.test/chat?org=df_org_uid&historyButton=0';
  h.instance.generateChatUrl = () => 'https://demo.test/chat?org=df_org_uid&historyButton=1';

  h.instance.refreshChatIframeUrl();

  assert.equal(h.iframe.srcAssignments, 0, 'historyButton-only diff must not reassign iframe.src');
  h.cleanup();
});

test('generateChatUrl hides new-tab maximize by default and honors explicit visibility options', async () => {
  const instance = await createInstance();
  instance.config = {
    ...instance.config,
    htmlUrl: 'https://demo.test',
    chatConfig: {},
  };

  const defaultUrl = new URL(instance.generateChatUrl());
  for (const name of ['centerMaximizeButton', 'minimizeButton', 'closeButton']) {
    assert.equal(defaultUrl.searchParams.get(name), '1', `${name} should be visible by default`);
  }
  assert.equal(defaultUrl.searchParams.get('maximizeButton'), '0');

  instance.config.showMaximizeButton = true;
  assert.equal(new URL(instance.generateChatUrl()).searchParams.get('maximizeButton'), '1');

  instance.config = {
    ...instance.config,
    showCenterMaximizeButton: false,
    showMaximizeButton: false,
    showMinimizeButton: false,
    showCloseButton: false,
  };
  const hiddenUrl = new URL(instance.generateChatUrl());
  for (const name of ['centerMaximizeButton', 'maximizeButton', 'minimizeButton', 'closeButton']) {
    assert.equal(hiddenUrl.searchParams.get(name), '0', `${name} should honor its config option`);
  }

  instance.config.mode = 'inline';
  const inlineUrl = new URL(instance.generateChatUrl());
  assert.equal(inlineUrl.searchParams.get('centerMaximizeButton'), '0');
});

test('setConfig syncs window control visibility without reloading the iframe', async () => {
  const h = await createHistoryButtonHarness();
  h.instance.refreshChatIframeUrl = () => {
    throw new Error('window control visibility updates must not reload the iframe');
  };

  h.instance.setConfig({
    showCenterMaximizeButton: false,
    showMaximizeButton: false,
    showMinimizeButton: false,
    showCloseButton: false,
  });

  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(h.postedMessages.length, 1);
  assert.equal(h.postedMessages[0].message.type, 'WINDOW_CONTROLS_SYNC');
  assert.deepEqual(
    {
      centerMaximizeButton: h.postedMessages[0].message.centerMaximizeButton,
      maximizeButton: h.postedMessages[0].message.maximizeButton,
      minimizeButton: h.postedMessages[0].message.minimizeButton,
      closeButton: h.postedMessages[0].message.closeButton,
    },
    {
      centerMaximizeButton: false,
      maximizeButton: false,
      minimizeButton: false,
      closeButton: false,
    },
  );
  h.instance.setConfig({ showMaximizeButton: true });
  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(h.postedMessages[1].message.type, 'WINDOW_CONTROLS_SYNC');
  assert.equal(h.postedMessages[1].message.maximizeButton, true);
  h.cleanup();
});

test('toggleCenterMaximize reuses the same iframe and restores the original window geometry', async () => {
  const h = await createViewModeHarness({ mode: 'floating' });
  const initialGeometry = {
    left: 'auto',
    top: 'auto',
    right: '20px',
    bottom: '20px',
    width: '420px',
    height: '600px',
    borderRadius: '12px',
    zIndex: '10000',
  };
  const toCamelCase = (name) => name.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
  h.windowElement.style = {
    ...initialGeometry,
    transition: '',
    getPropertyValue(name) {
      return this[toCamelCase(name)] || '';
    },
    setProperty(name, value) {
      this[toCamelCase(name)] = value;
    },
    removeProperty(name) {
      delete this[toCamelCase(name)];
    },
  };
  h.instance.config.window = {
    centerMaxWidth: 700,
    centerMaxHeight: 700,
    zIndex: 20000,
  };
  h.instance.config.animation = { duration: 250, type: 'ease-in-out' };
  h.windowElement.getBoundingClientRect = () => h.windowElement.style.width === '700px'
    ? { left: 162, top: 38, width: 700, height: 692 }
    : { left: 584, top: 148, width: 420, height: 600 };
  const animations = [];
  h.windowElement.animate = (frames, options) => {
    const animation = { frames, options, cancelled: false, cancel() { this.cancelled = true; } };
    animations.push(animation);
    return animation;
  };
  const originalIframe = h.windowElement.querySelector('iframe');
  const postedMessages = [];
  originalIframe.contentWindow.postMessage = (message) => postedMessages.push(message);
  let openCalls = 0;
  global.window.open = () => {
    openCalls += 1;
  };
  const stateChanges = [];
  h.instance.config.onCenterMaximizeChange = (maximized) => stateChanges.push(maximized);

  h.instance.toggleCenterMaximize();

  assert.equal(h.instance.windowState, 'center-maximized');
  assert.equal(h.windowElement.style.width, '700px');
  assert.equal(h.windowElement.style.height, '692px');
  assert.equal(animations.length, 1);
  assert.equal(animations[0].frames[0].transform, 'translate(422px, 110px) scale(0.6, 0.8670520231213873)');
  assert.equal(animations[0].frames[1].transform, 'none');
  assert.equal(animations[0].options.duration, 250);
  assert.equal(animations[0].options.easing, 'ease-in-out');
  assert.equal(h.windowElement.querySelector('iframe'), originalIframe);
  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(openCalls, 0);
  assert.ok(h.instance.centerMaximizeOverlay?.parentElement, 'the overlay should be mounted while maximized');
  assert.equal(postedMessages[0].type, 'CENTER_MAXIMIZE_CHANGED');
  assert.equal(postedMessages[0].maximized, true);

  h.instance.toggleCenterMaximize();

  assert.equal(h.instance.windowState, 'normal');
  assert.equal(animations.length, 2);
  assert.equal(animations[0].cancelled, true);
  assert.equal(animations[1].frames[0].transform, 'translate(-422px, -110px) scale(1.6666666666666667, 1.1533333333333333)');
  assert.deepEqual(
    Object.fromEntries(Object.keys(initialGeometry).map((key) => [key, h.windowElement.style[key]])),
    initialGeometry,
  );
  assert.equal(h.iframe.srcAssignments, 0);
  assert.equal(openCalls, 0);
  assert.equal(h.instance.centerMaximizeOverlay, null);
  assert.deepEqual(stateChanges, [true, false]);
  assert.deepEqual(
    postedMessages.map(({ type, maximized }) => [type, maximized]),
    [
      ['CENTER_MAXIMIZE_CHANGED', true],
      ['CENTER_MAXIMIZE_CHANGED', false],
    ],
  );
  h.cleanup();
});

test('center maximize skips window animation when disabled or reduced motion is requested', async () => {
  const h = await createViewModeHarness();
  let animationCalls = 0;
  h.windowElement.animate = () => { animationCalls += 1; };
  h.instance.config.animation.enabled = false;
  let applied = 0;

  h.instance.animateCenterMaximizeTransition(h.windowElement, () => { applied += 1; });
  h.instance.config.animation.enabled = true;
  global.window.matchMedia = () => ({ matches: true });
  h.instance.animateCenterMaximizeTransition(h.windowElement, () => { applied += 1; });

  assert.equal(applied, 2);
  assert.equal(animationCalls, 0);
  h.cleanup();
});
