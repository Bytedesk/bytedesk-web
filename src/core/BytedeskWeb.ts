/*
 * @Author: jackning 270580156@qq.com
 * @Date: 2024-12-30 11:36:12
 * @LastEditors: jackning 270580156@qq.com
 * @LastEditTime: 2025-09-22 10:44:32
 * @Description: bytedesk.com https://github.com/Bytedesk/bytedesk
 *   Please be aware of the BSL license restrictions before installing Bytedesk IM – 
 *  selling, reselling, or hosting Bytedesk IM as a service is a breach of the terms and automatically terminates your rights under the license. 
 *  仅支持企业内部员工自用，严禁私自用于销售、二次销售或者部署SaaS方式销售 
 *  Business Source License 1.1: https://github.com/Bytedesk/bytedesk/blob/main/LICENSE 
 *  contact: 270580156@qq.com 
 *  联系：270580156@qq.com
 * Copyright (c) 2025 by bytedesk.com, All Rights Reserved. 
 */
import {
  BYTEDESK_UID,
  BYTEDESK_VISITOR_UID,
  BYTEDESK_BROWSE_FAILED_TIMESTAMP,
  BYTEDESK_BROWSE_LAST_TIMESTAMP,
  POST_MESSAGE_CLOSE_CHAT_WINDOW,
  POST_MESSAGE_INVITE_VISITOR,
  POST_MESSAGE_INVITE_VISITOR_ACCEPT,
  POST_MESSAGE_INVITE_VISITOR_REJECT,
  POST_MESSAGE_LOCALSTORAGE_RESPONSE,
  POST_MESSAGE_MESSAGE_BUBBLE_CLICK,
  POST_MESSAGE_RESET_ANONYMOUS_VISITOR,
  POST_MESSAGE_MAXIMIZE_WINDOW,
  POST_MESSAGE_MINIMIZE_WINDOW,
  POST_MESSAGE_RECEIVE_MESSAGE,
  POST_MESSAGE_WINDOW_DRAG_START,
  POST_MESSAGE_WINDOW_DRAG_MOVE,
  POST_MESSAGE_WINDOW_DRAG_END,
  POST_MESSAGE_AUTO_SEND_TEXT,
  POST_MESSAGE_TOGGLE_VIEW_MODE,
  POST_MESSAGE_VIEW_MODE_CHANGED,
  POST_MESSAGE_HISTORY_BUTTON_SYNC,
  POST_MESSAGE_WINDOW_CONTROLS_SYNC,
  POST_MESSAGE_TOGGLE_CENTER_MAXIMIZE,
  POST_MESSAGE_CENTER_MAXIMIZE_CHANGED,
  URL_PARAM_VIEW_MODE,
  URL_PARAM_TOGGLE_VIEW_MODE_BUTTON,
  URL_PARAM_HISTORY_BUTTON,
  URL_PARAM_CENTER_MAXIMIZE_BUTTON,
  URL_PARAM_MAXIMIZE_BUTTON,
  URL_PARAM_MINIMIZE_BUTTON,
  URL_PARAM_CLOSE_BUTTON,
} from "../utils/constants";
import type { ButtonConfig, BytedeskConfig } from "../types";
import { logBizMessageCallbackDebug } from "../utils/bizMessageCallbackDebug";
import { getLocaleMessages } from "../locales";
import logger, { setGlobalConfig } from "../utils/logger";
import { serializeBrowseConfig } from "./browseUrl";
import { normalizeRoutingTags, ROUTING_TAGS_URL_PARAM } from "./routingTags";
import { checkEmbedPolicy, embedPolicyKey } from "./embedDomainPolicy";

interface SetConfigOptions {
  replaceChatConfig?: boolean;
  replaceTabsConfig?: boolean;
}

type EmbeddedTabKey = "messages" | "thread" | "help";

export default class BytedeskWeb {
  private config: BytedeskConfig;
  private originalBodyPaddingRight: string | null = null;
  private resizeHandler: (() => void) | null = null;
  private resizeDebounceTimer: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private messageHandler: ((event: MessageEvent) => void) | null = null;
  private windowTransitionHandler: ((event: TransitionEvent) => void) | null = null;
  private unreadBadgeMode: "hidden" | "dot" | "count" = "hidden";
  private unreadBadgeCount: number = 0;
  private bubble: HTMLElement | null = null;
  private bubbleContainer: HTMLElement | null = null;
  private minimizedBar: HTMLButtonElement | null = null;
  private buttonElements: HTMLButtonElement[] = [];
  private buttonPreviewElement: HTMLElement | null = null;
  private buttonPreviewHideTimer: number | null = null;
  private window: HTMLElement | null = null;
  private centerMaximizeOverlay: HTMLElement | null = null;
  private centerMaximizeRestoreStyle: Record<string, string> | null = null;
  private centerMaximizeAnimation: Animation | null = null;
  private embedNavBar: HTMLElement | null = null;
  private isEmbedMode: boolean = false;
  private embedCurrentUrl: string = "";
  private inviteDialog: HTMLElement | null = null;
  private contextMenu: HTMLElement | null = null;
  private hideTimeout: NodeJS.Timeout | null = null;
  private isVisible: boolean = false;
  private isDragging: boolean = false;
  private isMinimizedBarDragging: boolean = false;
  private dragDidMove: boolean = false;
  // center-maximized：在当前页面内居中放大（不新开 tab），可恢复到原位置与尺寸
  private windowState: "minimized" | "maximized" | "normal" | "center-maximized" = "normal";
  private loopCount: number = 0;
  private loopTimer: number | null = null;
  private isDestroyed: boolean = false;
  private allowedEmbedPolicyKey: string | null | undefined;
  private embedPolicyRevision = 0;
  private pendingEmbedPolicyKey: string | null | undefined;
  private embedInitStarted = false;
  private embedInitFinished = false;
  private isWindowDragging: boolean = false;
  private windowDragState: {
    startScreenX: number;
    startScreenY: number;
    startLeft: number;
    startTop: number;
  } | null = null;

  // 添加请求状态管理
  private initVisitorPromise: Promise<any> | null = null;
  private getUnreadMessageCountPromise: Promise<any> | null = null;
  private clearUnreadMessagesPromise: Promise<any> | null = null;

  // 文档反馈功能相关属性
  private feedbackTooltip: HTMLElement | null = null;
  private feedbackDialog: HTMLElement | null = null;
  private selectedText: string = "";
  // 添加防抖和状态管理
  private selectionDebounceTimer: NodeJS.Timeout | null = null;
  private isTooltipVisible: boolean = false;
  private lastSelectionText: string = "";
  private lastMouseEvent: MouseEvent | null = null;
  private lastSelectionRect: DOMRect | null = null;
  private bubbleMessages: Array<{ icon?: string; title?: string; subtitle?: string }> = [];
  private bubbleMessageIndex: number = 0;
  private bubbleMessageTimer: number | null = null;
  private bubbleMessageTransitionTimer: number | null = null;
  private bubbleMessageViewportElement: HTMLElement | null = null;
  private bubbleMessageContentElement: HTMLElement | null = null;
  private bubblePendingMessageElement: HTMLElement | null = null;
  private bubbleTickerTrackElement: HTMLElement | null = null;
  private bubbleTickerStyleElement: HTMLStyleElement | null = null;
  private bubbleIconElement: HTMLElement | null = null;
  private bubbleTitleElement: HTMLElement | null = null;
  private bubbleSubtitleElement: HTMLElement | null = null;

  constructor(config: BytedeskConfig) {
    this.config = {
      ...this.getDefaultConfig(),
      ...config,
    };
    // 设置全局日志配置
    setGlobalConfig(this.config);
    // 直接导入setApiUrl函数
    this.setupApiUrl();
  }

  private async setupApiUrl() {
    try {
      // 动态导入request模块
      const { setApiUrl } = await import("../apis/request");
      // 设置API url
      const apiUrl = this.config.apiUrl || "https://api.weiyuai.cn";
      setApiUrl(apiUrl);

      logger.info("API URL 已设置为:", apiUrl);
    } catch (error) {
      logger.error("设置API URL时出错:", error);
    }
  }

  private async authorizeEmbed(config: BytedeskConfig): Promise<boolean> {
    try {
      const allowed = await checkEmbedPolicy(config, window.location.hostname);
      if (!allowed) {
        logger.error(`访客组件未显示：宿主域名 ${window.location.hostname} 不在嵌入域名白名单中`);
      }
      return allowed;
    } catch (error) {
      logger.error("访客组件未显示：无法验证嵌入域名白名单", error);
      return false;
    }
  }

  private mergeConfig(nextConfig: Partial<BytedeskConfig>, options?: SetConfigOptions): BytedeskConfig {
    const shouldReplaceChatConfig = Boolean(options?.replaceChatConfig && nextConfig.chatConfig);
    const tabsConfigBase = options?.replaceTabsConfig
      ? this.getDefaultTabsConfig()
      : this.config.tabsConfig || {};

    return {
      ...this.config,
      ...nextConfig,
      inviteConfig: {
        ...(this.config.inviteConfig || {}),
        ...(nextConfig.inviteConfig || {}),
      },
      tabsConfig: {
        ...tabsConfigBase,
        ...(nextConfig.tabsConfig || {}),
      },
      bubbleConfig: {
        ...(this.config.bubbleConfig || {}),
        ...(nextConfig.bubbleConfig || {}),
      },
      buttonConfig: {
        ...(this.config.buttonConfig || {}),
        ...(nextConfig.buttonConfig || {}),
      },
      feedbackConfig: {
        ...(this.config.feedbackConfig || {}),
        ...(nextConfig.feedbackConfig || {}),
      },
      chatConfig: shouldReplaceChatConfig
        ? nextConfig.chatConfig
        : nextConfig.chatConfig
        ? {
            ...(this.config.chatConfig || ({} as NonNullable<BytedeskConfig["chatConfig"]>)),
            ...nextConfig.chatConfig,
          }
        : this.config.chatConfig,
      browseConfig: {
        ...(this.config.browseConfig || {}),
        ...(nextConfig.browseConfig || {}),
      },
      animation: {
        ...(this.config.animation || {}),
        ...(nextConfig.animation || {}),
      },
      window: {
        ...(this.config.window || {}),
        ...(nextConfig.window || {}),
      },
      minimizedBarConfig: {
        ...(this.config.minimizedBarConfig || {}),
        ...(nextConfig.minimizedBarConfig || {}),
      },
      theme: {
        ...(this.config.theme || {}),
        ...(nextConfig.theme || {}),
      },
      buttonsConfig: nextConfig.buttonsConfig ?? this.config.buttonsConfig,
    };
  }

  private isInlineMode(): boolean {
    return this.config.mode === "inline";
  }

  private isInlineFixedRightMode(): boolean {
    return this.isInlineMode() && this.config.inlineConfig?.mode === "fixed-right";
  }

  private getInlineFixedRightWidth(): number {
    return this.config.inlineConfig?.width || this.config.window?.width || 420;
  }

  private getInlineFixedRightTopOffset(): number {
    return this.config.inlineConfig?.offsetTop || 0;
  }

  private getInlineFixedRightBottomOffset(): number {
    return this.config.inlineConfig?.offsetBottom || 0;
  }

  private applyInlineFixedRightBodySpacing() {
    if (!this.isInlineFixedRightMode()) {
      return;
    }

    if (this.originalBodyPaddingRight === null) {
      this.originalBodyPaddingRight = document.body.style.paddingRight || "";
    }

    document.body.style.paddingRight = `${this.getInlineFixedRightWidth()}px`;
  }

  private restoreInlineFixedRightBodySpacing() {
    if (this.originalBodyPaddingRight === null) {
      return;
    }

    document.body.style.paddingRight = this.originalBodyPaddingRight;
    this.originalBodyPaddingRight = null;
  }

  private isFloatingMode(): boolean {
    return !this.config.mode || this.config.mode === "floating";
  }

  private resolveContainer(): HTMLElement | null {
    if (!this.isInlineMode()) {
      return document.body;
    }

    if (this.isInlineFixedRightMode()) {
      return document.body;
    }

    const container = this.config.container;

    if (typeof container === "string") {
      return document.querySelector(container) as HTMLElement | null;
    }

    if (container instanceof HTMLElement) {
      return container;
    }

    return null;
  }

  private getWindowParent(): HTMLElement | null {
    return this.isInlineMode() ? this.resolveContainer() : document.body;
  }

  private isElementAttached(element: HTMLElement | null): boolean {
    if (!element) {
      return false;
    }

    if (this.isInlineMode()) {
      return !!element.parentElement;
    }

    return document.body.contains(element);
  }

  private detachElement(element: HTMLElement | null) {
    if (element?.parentElement) {
      element.parentElement.removeChild(element);
    }
  }

  /**
   * 因配置变化/重建而移除当前聊天窗口。
   * 若窗口正处于“居中放大”，先恢复状态并移除遮罩：旧窗口上的内联定位记录随窗口一起失效，
   * 否则遮罩会残留在页面上，且新窗口会被误判为仍在放大态。
   */
  private detachChatWindowForRebuild() {
    this.exitCenterMaximizeForTeardown();
    this.detachElement(this.window);
    this.window = null;
  }

  private clearResizeSubscriptions() {
    if (this.resizeHandler) {
      window.removeEventListener("resize", this.resizeHandler);
      this.resizeHandler = null;
    }

    if (this.resizeDebounceTimer !== null) {
      window.clearTimeout(this.resizeDebounceTimer);
      this.resizeDebounceTimer = null;
    }

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  private refreshFloatingUi() {
    if (!this.isFloatingMode()) {
      return;
    }

    const inviteWasVisible = !!(
      this.inviteDialog &&
      document.body.contains(this.inviteDialog) &&
      this.inviteDialog.style.display !== "none"
    );

    this.stopBubbleMessageRotation();
    this.stopBubbleMessageTransition();
    this.destroyBubbleTicker();
    this.hideButtonPreview();

    if (this.bubbleContainer && document.body.contains(this.bubbleContainer)) {
      this.bubbleContainer.remove();
    }
    this.bubbleContainer = null;
    this.bubble = null;
    this.buttonElements = [];
    this.bubbleMessageViewportElement = null;
    this.bubbleMessageContentElement = null;
    this.bubblePendingMessageElement = null;
    this.bubbleTickerTrackElement = null;
    this.bubbleTickerStyleElement = null;
    this.bubbleIconElement = null;
    this.bubbleTitleElement = null;
    this.bubbleSubtitleElement = null;
    this.bubbleMessages = [];
    this.bubbleMessageIndex = 0;

    if (this.inviteDialog && document.body.contains(this.inviteDialog)) {
      this.inviteDialog.remove();
    }
    this.inviteDialog = null;

    this.createBubble();
    this.createInviteDialog();
    if (this.windowState === "minimized") {
      this.hideDefaultFloatingUi();
      this.showMinimizedBar();
    }
    if (inviteWasVisible) {
      this.showInviteDialog();
    }
  }

  private getMinimizedBarLabel(): string {
    const customText = this.config.minimizedBarConfig?.text?.trim();
    if (customText) {
      return customText;
    }

    return getLocaleMessages(this.config.locale).actions.continueChat;
  }

  private createMinimizedBarIcon(): HTMLSpanElement {
    const iconElement = document.createElement("span");
    iconElement.textContent = "💬";
    iconElement.setAttribute("aria-hidden", "true");
    iconElement.style.cssText = `
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      line-height: 1;
      flex-shrink: 0;
    `;

    return iconElement;
  }

  private createMinimizedBarLabelElement(label: string): HTMLSpanElement {
    const labelElement = document.createElement("span");
    labelElement.textContent = label;
    labelElement.style.cssText = `
      display: inline-flex;
      align-items: center;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    `;

    return labelElement;
  }

  private hideDefaultFloatingUi() {
    if (this.bubbleContainer) {
      this.bubbleContainer.style.display = "none";
    }

    this.hideInviteDialog();
    this.hideButtonPreview();
  }

  private restoreDefaultFloatingUi() {
    if (this.bubbleContainer) {
      this.bubbleContainer.style.display = "block";
    }

    if (this.bubble) {
      this.bubble.style.display = "flex";
    }
  }

  private removeMinimizedBar() {
    if (this.minimizedBar && document.body.contains(this.minimizedBar)) {
      this.minimizedBar.remove();
    }

    this.minimizedBar = null;
  }

  private showMinimizedBar() {
    this.removeMinimizedBar();

    const minimizedBar = document.createElement("button");
    const minimizedBarLabel = this.getMinimizedBarLabel();
    const isMobile = window.innerWidth <= 768;
    const textColor = this.config.theme?.textColor || "#ffffff";
    const backgroundColor = this.config.theme?.backgroundColor || "#0066FF";
    const isDraggable = this.config.draggable !== false;

    minimizedBar.type = "button";
    minimizedBar.setAttribute("aria-label", minimizedBarLabel);
    minimizedBar.style.cssText = isMobile
      ? `
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        height: 52px;
        padding: 0 20px;
        border: none;
        border-top: 1px solid rgba(255, 255, 255, 0.18);
        background: ${backgroundColor};
        color: ${textColor};
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-size: 15px;
        font-weight: 600;
        letter-spacing: 0.02em;
        cursor: pointer;
        z-index: 10001;
        box-shadow: 0 -8px 24px rgba(15, 23, 42, 0.18);
      `
      : `
        position: fixed;
        ${this.config.placement === "bottom-right" ? "right" : "left"}: ${this.config.marginSide}px;
        bottom: 0;
        min-width: 164px;
        max-width: min(320px, calc(100vw - 32px));
        height: 46px;
        padding: 0 20px;
        border: none;
        border-radius: 12px 12px 0 0;
        background: ${backgroundColor};
        color: ${textColor};
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-size: 14px;
        font-weight: 600;
        letter-spacing: 0.02em;
        cursor: ${isDraggable ? "grab" : "pointer"};
        z-index: 10001;
        box-shadow: 0 -8px 24px rgba(15, 23, 42, 0.18);
      `;

    minimizedBar.appendChild(this.createMinimizedBarIcon());
    minimizedBar.appendChild(this.createMinimizedBarLabelElement(minimizedBarLabel));

    // 桌面端: draggable=true 时启用拖拽
    if (isDraggable && !isMobile) {
      let startX = 0;
      let startY = 0;
      let startLeft = 0;
      let startBottom = 0;
      let hasMoved = false;
      const DRAG_THRESHOLD = 5;

      minimizedBar.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        this.isMinimizedBarDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        hasMoved = false;
        const rect = minimizedBar.getBoundingClientRect();
        startLeft = rect.left;
        startBottom = window.innerHeight - rect.bottom;
        minimizedBar.style.transition = "none";
        minimizedBar.style.cursor = "grabbing";
      });

      const onMouseMove = (e: MouseEvent) => {
        if (!this.isMinimizedBarDragging) return;
        e.preventDefault();
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) {
          hasMoved = true;
        }
        const barWidth = minimizedBar.offsetWidth;
        const newLeft = startLeft + dx;
        const newBottom = Math.max(0, startBottom - dy);

        if (newLeft + barWidth / 2 <= window.innerWidth / 2) {
          minimizedBar.style.left = `${Math.max(0, newLeft)}px`;
          minimizedBar.style.right = "auto";
        } else {
          const newRight = window.innerWidth - newLeft - barWidth;
          minimizedBar.style.right = `${Math.max(0, newRight)}px`;
          minimizedBar.style.left = "auto";
        }
        minimizedBar.style.bottom = `${newBottom}px`;
      };

      const onMouseUp = () => {
        if (!this.isMinimizedBarDragging) return;
        this.isMinimizedBarDragging = false;
        minimizedBar.style.transition = "all 0.3s ease";
        minimizedBar.style.cursor = "grab";
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);

      minimizedBar.addEventListener("click", (e) => {
        if (hasMoved) {
          e.stopPropagation();
          e.preventDefault();
          return;
        }
        this.restoreMinimizedWindow();
      });
    } else {
      minimizedBar.addEventListener("click", () => {
        this.restoreMinimizedWindow();
      });
    }

    document.body.appendChild(minimizedBar);
    this.minimizedBar = minimizedBar;
  }

  private restoreMinimizedWindow() {
    if (!this.window) {
      this.showChat();
      return;
    }

    this.removeMinimizedBar();

    const isMobile = window.innerWidth <= 768;
    this.window.style.display = "block";

    this.setupResizeListener();

    if (isMobile) {
      this.window.style.transform = "translateY(100%)";
      requestAnimationFrame(() => {
        if (this.window) {
          this.window.style.transform = "translateY(0)";
        }
      });
    }

    this.isVisible = true;
    this.windowState = "normal";

    if (this.bubble) {
      this.bubble.style.display = "none";
      const messageElement = (this.bubble as any).messageElement;
      if (messageElement instanceof HTMLElement) {
        messageElement.style.display = "none";
      }
    }

    this.hideInviteDialog();
    this.config.onShowChat?.();
  }

  private isCenterMaximized(): boolean {
    return this.windowState === "center-maximized";
  }

  /**
   * “居中放大”时的目标尺寸：默认撑满视口并四周留白，可由 window.centerMaxWidth / centerMaxHeight 限制。
   */
  private getCenterMaximizedSize(): { width: number; height: number } {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const isMobile = viewportWidth <= 768;
    const horizontalGap = isMobile ? 0 : Math.max(16, Math.round(viewportWidth * 0.04));
    const verticalGap = isMobile ? 0 : Math.max(16, Math.round(viewportHeight * 0.05));
    const maxWidth = Math.max(0, viewportWidth - horizontalGap * 2);
    const maxHeight = Math.max(0, viewportHeight - verticalGap * 2);

    return {
      width: Math.floor(Math.min(this.config.window?.centerMaxWidth || maxWidth, maxWidth)),
      height: Math.floor(Math.min(this.config.window?.centerMaxHeight || maxHeight, maxHeight)),
    };
  }

  private applyCenterMaximizedLayout() {
    if (!this.window) {
      return;
    }

    const isMobile = window.innerWidth <= 768;
    const { width, height } = this.getCenterMaximizedSize();
    const left = Math.max(0, Math.round((window.innerWidth - width) / 2));
    const top = Math.max(0, Math.round((window.innerHeight - height) / 2));

    Object.assign(this.window.style, {
      left: `${left}px`,
      top: `${top}px`,
      right: "auto",
      bottom: "auto",
      width: `${width}px`,
      height: `${height}px`,
      minHeight: isMobile ? `${height}px` : "0",
      borderRadius: isMobile ? "0" : "16px",
      zIndex: `${this.getCenterMaximizeZIndex() + 1}`,
    });
  }

  private getCenterMaximizeZIndex(): number {
    const base = Number(this.config.window?.zIndex);
    return Number.isFinite(base) && base > 0 ? base : 10002;
  }

  private animateCenterMaximizeTransition(win: HTMLElement, apply: () => void) {
    const reduceMotion =
      this.config.animation?.enabled === false ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const from = win.getBoundingClientRect();
    this.cancelCenterMaximizeAnimation();
    const transition = win.style.transition;
    win.style.transition = "none";
    apply();
    const to = win.getBoundingClientRect();
    win.style.transition = transition;

    if (reduceMotion || !from.width || !from.height || !to.width || !to.height ||
        typeof win.animate !== "function") {
      return;
    }

    const animation = win.animate([
      {
        transformOrigin: "top left",
        transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
      },
      { transformOrigin: "top left", transform: "none" },
    ], {
      duration: this.config.animation?.duration ?? 300,
      easing: this.config.animation?.type || "ease",
    });
    this.centerMaximizeAnimation = animation;
    animation.onfinish = () => {
      if (this.centerMaximizeAnimation === animation) {
        this.centerMaximizeAnimation = null;
      }
    };
  }

  private cancelCenterMaximizeAnimation() {
    this.centerMaximizeAnimation?.cancel();
    this.centerMaximizeAnimation = null;
  }

  private createCenterMaximizeOverlay() {
    if (this.centerMaximizeOverlay) {
      return this.centerMaximizeOverlay;
    }

    const overlay = document.createElement("div");
    overlay.setAttribute("data-bytedesk-center-maximize-overlay", "true");
    overlay.setAttribute("aria-hidden", "true");
    const reduceMotion =
      this.config.animation?.enabled === false ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    overlay.style.cssText = `
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      z-index: ${this.getCenterMaximizeZIndex()};
      opacity: 0;
      transition: ${reduceMotion ? "none" : `opacity ${this.config.animation?.duration ?? 300}ms ${this.config.animation?.type || "ease"}`};
    `;
    // 点击遮罩空白处恢复原尺寸（不关闭会话）
    overlay.addEventListener("click", () => this.toggleCenterMaximize());
    this.centerMaximizeOverlay = overlay;
    return overlay;
  }

  private showCenterMaximizeOverlay() {
    const overlay = this.createCenterMaximizeOverlay();
    if (!overlay.parentElement) {
      document.body.appendChild(overlay);
    }
    window.requestAnimationFrame(() => {
      overlay.style.opacity = "1";
    });
  }

  private removeCenterMaximizeOverlay() {
    if (this.centerMaximizeOverlay?.parentElement) {
      this.centerMaximizeOverlay.parentElement.removeChild(this.centerMaximizeOverlay);
    }
    this.centerMaximizeOverlay = null;
  }

  /**
   * 在当前宿主页面内切换“居中放大”：
   * - 放大：复用同一个聊天窗口与 iframe（不新开浏览器 tab、不重载页面），居中放大并铺一层半透明遮罩
   * - 恢复：还原到放大前的位置与尺寸（含用户拖动后的位置）
   * 仅弹窗（floating）模式生效；内联停靠面板本身占据页面右侧，不适用。
   */
  toggleCenterMaximize() {
    if (this.isDestroyed || !this.window) {
      return;
    }

    if (this.isInlineMode()) {
      logger.warn("toggleCenterMaximize 仅支持弹窗（floating）模式");
      return;
    }

    if (this.windowState === "minimized") {
      this.restoreMinimizedWindow();
    }

    const win = this.window as HTMLElement;
    const nextMaximized = !this.isCenterMaximized();

    if (nextMaximized) {
      // 记录放大前的内联定位，恢复时原样写回；窗口若被重建（setConfig tabsConfig 等）则记录失效。
      // 使用标准 CSS 属性名（kebab-case）：getPropertyValue/setProperty 对其做不区分大小写匹配，跨浏览器可靠
      const restoreKeys = [
        "left", "top", "right", "bottom", "width", "height", "border-radius", "z-index",
      ];
      this.centerMaximizeRestoreStyle = restoreKeys.reduce<Record<string, string>>((acc, key) => {
        acc[key] = win.style.getPropertyValue(key);
        return acc;
      }, {});

      this.windowState = "center-maximized";
      this.animateCenterMaximizeTransition(win, () => this.applyCenterMaximizedLayout());
      this.showCenterMaximizeOverlay();
      this.bringWindowToFrontOfCenterOverlay(win);
    } else {
      this.windowState = "normal";
      this.animateCenterMaximizeTransition(win, () => this.restoreWindowFromCenterMaximized(win));
      this.removeCenterMaximizeOverlay();
    }

    this.syncIframeCenterMaximizeState(nextMaximized);
    this.config.onCenterMaximizeChange?.(nextMaximized);
    logger.info(`toggleCenterMaximize: ${nextMaximized ? "居中放大" : "恢复原尺寸"}`);
  }

  private bringWindowToFrontOfCenterOverlay(win: HTMLElement) {
    // applyCenterMaximizedLayout 已写入 z-index（遮罩 + 1），此处仅确保窗口位于遮罩之上
    win.style.zIndex = `${this.getCenterMaximizeZIndex() + 1}`;
  }

  private restoreWindowFromCenterMaximized(win: HTMLElement) {
    this.cancelCenterMaximizeAnimation();
    const restore = this.centerMaximizeRestoreStyle;
    this.centerMaximizeRestoreStyle = null;

    if (restore && this.window === win) {
      // setProperty 支持动态属性名；空字符串表示移除该内联声明
      Object.entries(restore).forEach(([key, value]) => {
        if (value) {
          win.style.setProperty(key, value);
        } else {
          win.style.removeProperty(key);
        }
      });
      // 放大时写入的 min-height 需清除，否则恢复后窗口高度被撑开
      win.style.minHeight = "";
      return;
    }

    // 兜底：没有可还原的记录时按当前配置重新布局
    this.updateChatWindowLayout();
  }

  /**
   * 窗口被销毁/重建前调用：若仍处于居中放大，先还原窗口状态与遮罩，避免遮罩残留。
   */
  private exitCenterMaximizeForTeardown() {
    this.cancelCenterMaximizeAnimation();
    if (!this.isCenterMaximized()) {
      return;
    }
    this.windowState = "normal";
    this.centerMaximizeRestoreStyle = null;
    this.removeCenterMaximizeOverlay();
  }

  private updateChatWindowLayout() {
    if (!this.window) {
      return;
    }

    if (this.isCenterMaximized()) {
      this.applyCenterMaximizedLayout();
      return;
    }

    if (this.isInlineMode()) {
      if (this.isInlineFixedRightMode()) {
        const panelWidth = this.getInlineFixedRightWidth();
        const offsetTop = this.getInlineFixedRightTopOffset();
        const offsetBottom = this.getInlineFixedRightBottomOffset();
        Object.assign(this.window.style, {
          position: "fixed",
          left: "auto",
          right: "0",
          top: `${offsetTop}px`,
          bottom: `${offsetBottom}px`,
          width: `${panelWidth}px`,
          height: "auto",
          minHeight: "100vh",
          borderRadius: "0",
          boxShadow: "-8px 0 24px rgba(15, 23, 42, 0.08)",
          boxSizing: "border-box",
          paddingTop: "",
          paddingBottom: "",
          zIndex: `${this.config.inlineConfig?.zIndex || 1000}`,
        });
        return;
      }

      Object.assign(this.window.style, {
        position: "relative",
        left: "auto",
        right: "auto",
        top: "auto",
        bottom: "auto",
        width: "100%",
        height: "100%",
        minHeight: `${this.config.window?.height || 400}px`,
        borderRadius: "0",
        boxShadow: "none",
        boxSizing: "border-box",
        paddingTop: "",
        paddingBottom: "",
      });
      return;
    }

    const isMobile = window.innerWidth <= 768;
    const maxWidth = window.innerWidth;
    const maxHeight = window.innerHeight;

    if (isMobile) {
      Object.assign(this.window.style, {
        left: "0",
        right: "auto",
        // 清除内联 fixed-right 原地切换后可能残留的 top / min-height
        top: "auto",
        bottom: "0",
        minHeight: "",
        width: "100%",
        height: "100vh",
        borderTopLeftRadius: "12px",
        borderTopRightRadius: "12px",
        borderBottomLeftRadius: "0",
        borderBottomRightRadius: "0",
        boxSizing: "border-box",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      });
      this.window.style.height = "100dvh";
      return;
    }

    const width = Math.min(
      this.config.window?.width || maxWidth * 0.9,
      maxWidth * 0.9
    );
    const height = Math.min(
      this.config.window?.height || maxHeight * 0.9,
      maxHeight * 0.9
    );

    Object.assign(this.window.style, {
      width: `${width}px`,
      height: `${height}px`,
      left: this.config.placement === "bottom-left" ? `${this.config.marginSide}px` : "auto",
      right: this.config.placement === "bottom-right" ? `${this.config.marginSide}px` : "auto",
      // 从内联 fixed-right（top: 0; min-height: 100vh）原地切回弹窗时，需清除这两项残留，
      // 否则窗口会被钉在视口顶部并撑满整个高度
      top: "auto",
      bottom: `${this.config.marginBottom}px`,
      minHeight: "",
      borderRadius: "12px",
      boxShadow: "0 4px 24px rgba(0, 0, 0, 0.15)",
      boxSizing: "border-box",
      paddingTop: "",
      paddingBottom: "",
      // 从内联（zIndex 默认 1000）原地切回弹窗时，避免层级残留导致被宿主元素遮挡
      zIndex: "10000",
    });
  }

  private refreshChatIframeUrl() {
    if (!this.window) {
      return;
    }
    const iframe = this.window.querySelector("iframe") as HTMLIFrameElement | null;
    if (iframe) {
      const nextUrl = this.generateChatUrl();
      if (this.isSameChatUrl(iframe.src, nextUrl)) {
        return;
      }
      iframe.src = nextUrl;
    }
  }

  /**
   * 比较聊天 iframe 的两个地址是否"等价"，等价则不应重新赋值 iframe.src
   *（即使值完全相同，赋值也会触发页面重载；宿主重渲染时常会传入内容相同但引用不同的
   * chatConfig/theme 等对象）。
   *
   * 比较时会剔除仅影响展示、不影响页面内容的参数：
   * - viewMode / draggable：只决定 ChatHeader 的切换按钮图标与拖动开关，原地切换显示模式时
   *   已通过 postMessage(VIEW_MODE_CHANGED)（同源时还会 replaceState）同步到 iframe 内部，
   *   因此这两项变化不需要重载页面；否则切换显示模式会被宿主随后的 setConfig 重新刷新。
   * - tab 等其它参数保留比较（切换页签确实需要导航）。
   *
   * iframe.src 返回浏览器规范化后的绝对地址，而 generateChatUrl 可能返回相对路径，
   * 需统一为绝对地址再比较。
   */
  private isSameChatUrl(current: string, next: string): boolean {
    // historyButton 与 viewMode/draggable 同属“仅影响展示”的参数：运行时切换已通过
    // postMessage(HISTORY_BUTTON_SYNC) 原地同步到 iframe，因此该参数变化不应触发重载。
    // centerMaximizeButton / maximizeButton / minimizeButton / closeButton 同理（WINDOW_CONTROLS_SYNC）
    const viewOnlyParams = new Set([
      URL_PARAM_VIEW_MODE,
      "draggable",
      URL_PARAM_HISTORY_BUTTON,
      URL_PARAM_CENTER_MAXIMIZE_BUTTON,
      URL_PARAM_MAXIMIZE_BUTTON,
      URL_PARAM_MINIMIZE_BUTTON,
      URL_PARAM_CLOSE_BUTTON,
    ]);
    const normalize = (value: string): string | null => {
      try {
        const url = new URL(value, window.location.href);
        // 按 key 排序后重建 query，消除参数顺序差异（replaceState 与 generateChatUrl 的顺序可能不同）
        viewOnlyParams.forEach((key) => url.searchParams.delete(key));
        url.searchParams.sort();
        url.hash = "";
        return url.toString();
      } catch {
        return null;
      }
    };

    const currentNormalized = normalize(current);
    const nextNormalized = normalize(next);
    if (currentNormalized === null || nextNormalized === null) {
      // 无法解析时退回严格相等比较，避免误判为"相同"而漏掉必要的刷新
      return current === next;
    }
    return currentNormalized === nextNormalized;
  }

  public setTheme(themeConfig: Partial<NonNullable<BytedeskConfig["theme"]>>) {
    this.setConfig({
      theme: {
        ...(this.config.theme || {}),
        ...themeConfig,
      },
    });
  }

  public setConfig(nextConfig: Partial<BytedeskConfig>, options?: SetConfigOptions) {
    const candidate = this.mergeConfig(nextConfig, options);
    const key = embedPolicyKey(candidate);
    let restartInit = false;
    if (this.pendingEmbedPolicyKey !== undefined && key !== this.pendingEmbedPolicyKey &&
        (Object.prototype.hasOwnProperty.call(nextConfig, "chatConfig") ||
         Object.prototype.hasOwnProperty.call(nextConfig, "apiUrl"))) {
      ++this.embedPolicyRevision;
      this.pendingEmbedPolicyKey = undefined;
      restartInit = this.embedInitStarted && !this.embedInitFinished;
    }
    if (this.embedInitStarted && key !== this.allowedEmbedPolicyKey && key !== embedPolicyKey(this.config)) {
      const revision = ++this.embedPolicyRevision;
      this.pendingEmbedPolicyKey = key;
      void this.authorizeEmbed(candidate).then((allowed) => {
        if (revision !== this.embedPolicyRevision) return;
        this.pendingEmbedPolicyKey = undefined;
        if (allowed && !this.isDestroyed) {
          this.allowedEmbedPolicyKey = key;
          this.setConfig(nextConfig, options);
          if (!this.embedInitFinished) void this.init();
        } else if (!this.isDestroyed && this.embedInitStarted && !this.embedInitFinished) {
          void this.init();
        }
      });
      return;
    }
    const previousConfig = this.config;
    this.config = this.mergeConfig(nextConfig, options);
    if (restartInit) void this.init();

    // 历史会话按钮显隐：原地同步到已打开的聊天窗口（不重载 iframe，保留草稿与消息）。
    // 必须在任何可能 return 的分支之前执行，确保与显示模式切换并发时也能送达
    if (Object.prototype.hasOwnProperty.call(nextConfig, "showHistoryButton")) {
      this.syncHistoryButtonToIframe(this.config.showHistoryButton === true);
    }

    // ChatHeader 窗口控制按钮（居中放大/最大化/最小化/关闭）显隐：同样原地同步到已打开的聊天窗口，不重载 iframe。
    // 若居中放大按钮被隐藏而窗口正处于居中放大，则先恢复原尺寸，避免用户无法退出放大态
    if (this.hasWindowControlUpdate(nextConfig)) {
      if (this.isCenterMaximized() && !this.getWindowControlVisibility().centerMaximizeButton) {
        this.toggleCenterMaximize();
      }
      this.syncWindowControlsToIframe();
    }

    const nextAction = this.getPrimaryActionFromConfig(nextConfig);
    const hasExplicitChatPath = Object.prototype.hasOwnProperty.call(nextConfig, "chatPath");
    const hasButtonConfigUpdate = Object.prototype.hasOwnProperty.call(nextConfig, "buttonConfig");
    if (!hasExplicitChatPath) {
      if (nextAction) {
        this.syncChatPathByAction(nextAction);
      } else if (hasButtonConfigUpdate) {
        this.syncChatPathByAction("chat");
      }
    }

    setGlobalConfig(this.config);

    if (nextConfig.apiUrl && nextConfig.apiUrl !== previousConfig.apiUrl) {
      this.setupApiUrl();
    }

    const hasFloatingUi = !!(
      (this.bubbleContainer && document.body.contains(this.bubbleContainer)) ||
      (this.inviteDialog && document.body.contains(this.inviteDialog))
    );
    // 显示模式变化时由 setViewMode 统一处理浮动 UI 的增删与窗口重排（原地切换，复用 iframe，不重载）
    const viewModeChanged = previousConfig.mode !== this.config.mode;
    if (hasFloatingUi && !viewModeChanged) {
      this.refreshFloatingUi();
    }

    if (this.windowState === "minimized" && this.minimizedBar) {
      this.showMinimizedBar();
    }

    if (this.window && this.isElementAttached(this.window) && nextConfig.tabsConfig && !viewModeChanged) {
      // 窗口即将被重建：先退出居中放大并移除遮罩，避免旧窗口的内联定位记录与遮罩残留
      this.exitCenterMaximizeForTeardown();
      const wasVisible = this.window.style.display !== "none";
      this.detachChatWindowForRebuild();
      if (wasVisible) {
        this.createChatWindow();
        const recreatedWindow = this.window as HTMLElement | null;
        if (recreatedWindow) {
          recreatedWindow.style.display = "block";
        }
      }
    }

    if (viewModeChanged && this.window && this.isElementAttached(this.window)) {
      // 居中放大是弹窗模式的临时布局：切换显示模式前先恢复原位置/尺寸并移除遮罩
      if (this.isCenterMaximized()) {
        this.restoreWindowFromCenterMaximized(this.window);
        this.windowState = "normal";
        this.removeCenterMaximizeOverlay();
        this.syncIframeCenterMaximizeState(false);
      }
      // 注意：此时 this.config.mode 已经是新值，需把切换前的模式显式传给 setViewMode，
      // 否则其“已是目标模式则早退”的守卫会误判为无需切换
      const previousMode: "floating" | "inline" = previousConfig.mode === "inline" ? "inline" : "floating";
      this.setViewMode(this.isInlineMode() ? "inline" : "floating", {
        mode: previousMode,
        inlineConfig: previousConfig.inlineConfig,
      });
      this.config.onConfigChange?.(this.config);
      return;
    }

    if (this.window && this.isElementAttached(this.window)) {
      this.updateChatWindowLayout();

      const shouldRefreshIframe = Boolean(
        nextConfig.theme ||
        nextConfig.locale ||
        nextConfig.chatConfig ||
        nextConfig.htmlUrl ||
        nextConfig.chatPath ||
        nextConfig.threadPath ||
        nextConfig.webrtcPath ||
        nextConfig.callPath ||
        nextConfig.ticketPath ||
        nextConfig.tabsConfig ||
        Object.prototype.hasOwnProperty.call(nextConfig, "draggable")
      );

      if (shouldRefreshIframe) {
        this.refreshChatIframeUrl();
      }
    }

    this.config.onConfigChange?.(this.config);
  }

  private getPrimaryActionFromConfig(nextConfig: Partial<BytedeskConfig>): "chat" | "thread" | "webrtc" | "call" | "ticket" | null {
    const singleAction = nextConfig.buttonConfig?.action;
    if (singleAction && ["chat", "thread", "webrtc", "call", "ticket"].includes(singleAction)) {
      return singleAction as "chat" | "thread" | "webrtc" | "call" | "ticket";
    }

    return null;
  }

  private syncChatPathByAction(action: "chat" | "thread" | "webrtc" | "call" | "ticket") {
    switch (action) {
      case "thread":
        this.config.chatPath = this.normalizePath(this.config.threadPath, "/chat/thread");
        break;
      case "webrtc":
        this.config.chatPath = this.normalizePath(this.config.webrtcPath, "/webrtc");
        break;
      case "call":
        this.config.chatPath = this.normalizePath(this.config.callPath, "/call");
        break;
      case "ticket":
        this.config.chatPath = this.normalizePath(this.config.ticketPath, "/ticket/history");
        break;
      case "chat":
      default:
        this.config.chatPath = "/chat";
        break;
    }
  }

  private getDefaultConfig(): BytedeskConfig {
    return {
      isDebug: false,
      // isPreload: false,
      forceRefresh: false,
      htmlUrl: "https://cdn.weiyuai.cn",
      apiUrl: "https://api.weiyuai.cn",
      chatPath: "/chat",
      threadPath: "/chat/thread",
      webrtcPath: "/webrtc",
      callPath: "/call",
      ticketPath: "/ticket/history",
      placement: "bottom-right",
      marginBottom: 20,
      marginSide: 20,
      autoPopup: false,
      inviteConfig: {
        show: false,
        text: "邀请您加入对话",
        acceptText: "开始对话",
        rejectText: "稍后再说",
      },
      tabsConfig: {
        ...this.getDefaultTabsConfig(),
      },
      bubbleConfig: {
        show: true,
        icon: "👋",
        title: "需要帮助吗？",
        subtitle: "点击开始对话",
      },
      buttonConfig: {
        show: true,
        width: 60,
        height: 60,
        onClick: () => {
          this.showChat();
        },
      },
      feedbackConfig: {
        enabled: false,
        trigger: "selection",
        showOnSelection: true,
        selectionText: "文档反馈",
        askAiText: "问AI",
        buttonText: "文档反馈",
        dialogTitle: "提交意见反馈",
        placeholder: "请描述您的问题或优化建议",
        submitText: "提交反馈",
        cancelText: "取消",
        successMessage: "反馈已提交，感谢您的意见！",
        categoryNames: [
          '错别字、拼写错误',
          '链接跳转有问题',
          '文档和实操过程不一致',
          '文档难以理解',
          '建议或其他'
        ],
        requiredTypes: false,
        typesSectionTitle: '问题类型',
        typesDescription: '（多选）',
        submitScreenshot: true,
      },
      chatConfig: {
        org: "df_org_uid",
        t: "2",
        sid: "df_rt_uid",
      },
      animation: {
        enabled: true,
        duration: 300,
        type: "ease",
      },
      theme: {
        mode: "system",
        textColor: "#ffffff",
        backgroundColor: "#0066FF",
      },
      minimizedBarConfig: {},
      window: {
        width: 380,
        height: 640,
      },
      draggable: true,
      locale: "zh-cn",
    } as BytedeskConfig;
  }

  private getDefaultTabsConfig(): NonNullable<BytedeskConfig["tabsConfig"]> {
    return {
      help: false,
      thread: false,
      messages: false,
    };
  }

  private getEffectiveButtonConfigs(): ButtonConfig[] {
    const multiButtons = Array.isArray(this.config.buttonsConfig)
      ? this.config.buttonsConfig.filter((item) => !!item)
      : [];

    if (multiButtons.length > 0) {
      return multiButtons;
    }

    return [this.config.buttonConfig || {}];
  }

  private hasVisibleButtons(): boolean {
    return this.getEffectiveButtonConfigs().some((buttonConfig) => buttonConfig.show !== false);
  }

  private isMultiButtonLayout(buttonConfigs?: ButtonConfig[]): boolean {
    const effectiveConfigs = buttonConfigs || this.getEffectiveButtonConfigs();
    return effectiveConfigs.filter((buttonConfig) => buttonConfig.show !== false).length > 1;
  }

  private applyConfiguredButtonVisibility() {
    const buttonConfigs = this.getEffectiveButtonConfigs();
    this.buttonElements.forEach((buttonElement, index) => {
      const buttonConfig = buttonConfigs[index];
      buttonElement.style.display = buttonConfig?.show === false ? "none" : "flex";
    });
  }

  private hideBubbleMessageElement() {
    const messageElement = (this.bubble as any)?.messageElement;
    if (messageElement instanceof HTMLElement) {
      this.stopBubbleMessageTransition();
      messageElement.style.display = "none";
      this.stopBubbleMessageRotation();
    }
  }

  private triggerButtonAction(buttonConfig: ButtonConfig) {
    if (buttonConfig.onClick) {
      buttonConfig.onClick();
      return;
    }

    switch (buttonConfig.action) {
      case "thread":
        this.showThread();
        break;
      case "webrtc":
        this.showWebrtc();
        break;
      case "call":
        this.showCall();
        break;
      case "ticket":
        this.showTicket();
        break;
      case "chat":
      default:
        this.showChat();
        break;
    }
  }

  private hideButtonPreview() {
    if (this.buttonPreviewHideTimer) {
      window.clearTimeout(this.buttonPreviewHideTimer);
      this.buttonPreviewHideTimer = null;
    }
    if (this.buttonPreviewElement?.parentElement) {
      this.buttonPreviewElement.parentElement.removeChild(this.buttonPreviewElement);
    }
    this.buttonPreviewElement = null;
  }

  private cancelButtonPreviewHide() {
    if (this.buttonPreviewHideTimer) {
      window.clearTimeout(this.buttonPreviewHideTimer);
      this.buttonPreviewHideTimer = null;
    }
  }

  private scheduleHideButtonPreview() {
    this.cancelButtonPreviewHide();
    this.buttonPreviewHideTimer = window.setTimeout(() => {
      this.hideButtonPreview();
    }, 120);
  }

  private showButtonPreview(buttonElement: HTMLElement, buttonConfig: ButtonConfig) {
    if (!buttonConfig.previewImageUrl) {
      this.hideButtonPreview();
      return;
    }

    this.hideButtonPreview();

    const previewElement = document.createElement("div");
    const isDarkMode = this.config.theme?.mode === "dark";
    const previewImage = document.createElement("img");
    const previewLabel = document.createElement("div");
    const buttonRect = buttonElement.getBoundingClientRect();
    const previewWidth = 180;
    const offset = 14;
    const top = Math.min(
      Math.max(12, buttonRect.top + buttonRect.height / 2 - 110),
      Math.max(12, window.innerHeight - 232)
    );
    const left = this.config.placement === "bottom-left"
      ? Math.min(window.innerWidth - previewWidth - 12, buttonRect.right + offset)
      : Math.max(12, buttonRect.left - previewWidth - offset);

    previewElement.style.cssText = `
      position: fixed;
      top: ${top}px;
      left: ${left}px;
      width: ${previewWidth}px;
      padding: 10px;
      border-radius: 16px;
      background: ${isDarkMode ? "rgba(17, 24, 39, 0.96)" : "rgba(255, 255, 255, 0.98)"};
      box-shadow: 0 12px 32px rgba(0, 0, 0, ${isDarkMode ? "0.34" : "0.18"});
      border: 1px solid ${isDarkMode ? "rgba(255,255,255,0.08)" : "rgba(15,23,42,0.08)"};
      z-index: 10001;
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      cursor: pointer;
    `;

    previewImage.src = buttonConfig.previewImageUrl;
    previewImage.alt = buttonConfig.previewImageAlt || buttonConfig.text || "preview image";
    previewImage.style.cssText = `
      width: 100%;
      aspect-ratio: 1 / 1;
      object-fit: contain;
      background: white;
      border-radius: 12px;
      display: block;
    `;

    previewLabel.textContent = buttonConfig.previewImageAlt || buttonConfig.text || "";
    previewLabel.style.cssText = `
      color: ${isDarkMode ? "#e5e7eb" : "#0f172a"};
      font-size: 12px;
      line-height: 1.4;
      text-align: center;
      word-break: break-word;
    `;

    previewElement.appendChild(previewImage);
    if (previewLabel.textContent) {
      previewElement.appendChild(previewLabel);
    }

    previewElement.addEventListener("mouseenter", () => {
      this.cancelButtonPreviewHide();
    });

    previewElement.addEventListener("mouseleave", () => {
      this.scheduleHideButtonPreview();
    });

    previewElement.addEventListener("click", () => {
      window.open(buttonConfig.previewImageUrl, "_blank", "noopener,noreferrer");
    });

    document.body.appendChild(previewElement);
    this.buttonPreviewElement = previewElement;
  }

  private createButtonElement(
    buttonConfig: ButtonConfig,
    messageElement: HTMLElement | null,
    options?: {
      isMultiLayout?: boolean;
      isLastButton?: boolean;
    }
  ): HTMLButtonElement {
    const buttonElement = document.createElement("button");
    const isMultiLayout = options?.isMultiLayout === true;
    const baseButtonWidth = buttonConfig.width || 60;
    const baseButtonHeight = buttonConfig.height || 60;
    const hasButtonText = Boolean(buttonConfig.text);
    const squareSize = Math.max(baseButtonWidth, baseButtonHeight);
    const buttonWidth = isMultiLayout ? squareSize : baseButtonWidth;
    const buttonHeight = isMultiLayout ? squareSize : baseButtonHeight;
    const borderRadius = isMultiLayout ? 0 : buttonHeight / 2;
    const horizontalPadding = !isMultiLayout && hasButtonText
      ? Math.max(14, Math.round(buttonHeight * 0.3))
      : 0;
    const isDarkMode = this.config.theme?.mode === "dark";
    const defaultBackgroundColor = isDarkMode ? "#3B82F6" : "#0066FF";
    const buttonBackgroundColor = this.config.theme?.backgroundColor || defaultBackgroundColor;
    const buttonTextColor = this.config.theme?.textColor || "#ffffff";
    const buttonBoxShadow = isMultiLayout
      ? "none"
      : `0 4px 16px rgba(0, 0, 0, ${isDarkMode ? "0.3" : "0.12"})`;
    const buttonBorderBottom = isMultiLayout && !options?.isLastButton
      ? `1px solid rgba(255, 255, 255, ${isDarkMode ? "0.14" : "0.28"})`
      : "none";
    const buttonHoverTransform = isMultiLayout ? "translateY(-1px)" : "scale(1.1)";

    buttonElement.style.cssText = `
      background-color: ${isMultiLayout ? "transparent" : buttonBackgroundColor};
      width: ${!isMultiLayout && hasButtonText ? "auto" : `${buttonWidth}px`};
      min-width: ${!isMultiLayout && hasButtonText ? `${Math.max(buttonWidth, buttonHeight)}px` : `${buttonWidth}px`};
      height: ${buttonHeight}px;
      border-radius: ${borderRadius}px;
      border: none;
      border-bottom: ${buttonBorderBottom};
      cursor: ${this.config.draggable ? "move" : "pointer"};
      display: ${buttonConfig.show === false ? "none" : "flex"};
      align-items: center;
      justify-content: center;
      box-shadow: ${buttonBoxShadow};
      transition: all 0.3s ease;
      outline: none;
      position: relative;
      user-select: none;
      padding: 0 ${horizontalPadding}px;
      white-space: nowrap;
    `;

    const buttonContent = document.createElement("div");
    buttonContent.style.cssText = `
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: ${isMultiLayout && buttonConfig.text ? "column" : "row"};
      gap: ${isMultiLayout ? "4px" : hasButtonText ? "6px" : "8px"};
      width: ${!isMultiLayout && hasButtonText ? "auto" : "100%"};
      height: 100%;
      min-width: 0;
    `;

    if (buttonConfig.icon) {
      const iconElement = document.createElement("span");
      iconElement.textContent = buttonConfig.icon;
      iconElement.style.fontSize = `${buttonHeight * (isMultiLayout ? 0.34 : 0.4)}px`;
      iconElement.style.lineHeight = "1";
      buttonContent.appendChild(iconElement);
    } else {
      const bubbleIcon = document.createElement("div");
      bubbleIcon.innerHTML = `
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 14.663 3.04094 17.0829 4.73812 18.875L2.72681 21.1705C2.44361 21.4937 2.67314 22 3.10288 22H12Z" fill="white"/>
        </svg>
      `;
      buttonContent.appendChild(bubbleIcon);
    }

    if (buttonConfig.text) {
      const textElement = document.createElement("span");
      textElement.textContent = buttonConfig.text;
      textElement.style.cssText = `
        color: ${buttonTextColor};
        font-size: ${buttonHeight * (isMultiLayout ? 0.16 : 0.25)}px;
        white-space: nowrap;
        line-height: 1.1;
        text-align: center;
        max-width: ${isMultiLayout ? `${buttonWidth - 8}px` : "none"};
        overflow: hidden;
        text-overflow: ellipsis;
      `;
      buttonContent.appendChild(textElement);
    }

    buttonElement.appendChild(buttonContent);
    buttonElement.addEventListener("mouseenter", () => {
      this.cancelButtonPreviewHide();
      buttonElement.style.transform = buttonHoverTransform;
      if (isMultiLayout) {
        buttonElement.style.backgroundColor = "rgba(255, 255, 255, 0.12)";
      }
      if (buttonConfig.previewImageUrl) {
        this.showButtonPreview(buttonElement, buttonConfig);
      }
    });
    buttonElement.addEventListener("mouseleave", () => {
      buttonElement.style.transform = isMultiLayout ? "translateY(0)" : "scale(1)";
      if (isMultiLayout) {
        buttonElement.style.backgroundColor = "transparent";
      }
      if (buttonConfig.previewImageUrl) {
        this.scheduleHideButtonPreview();
      }
    });
    buttonElement.addEventListener("click", () => {
      if (this.dragDidMove) {
        this.dragDidMove = false;
        return;
      }
      logger.debug("bubble click", buttonConfig.action || "chat");
      if (messageElement instanceof HTMLElement) {
        this.hideBubbleMessageElement();
      }
      this.triggerButtonAction(buttonConfig);
    });
    buttonElement.addEventListener("contextmenu", (e) => {
      this.showContextMenu(e);
    });
    (buttonElement as any).messageElement = messageElement;

    return buttonElement;
  }

  async init() {
    if (this.isDestroyed) {
      logger.warn("BytedeskWeb 已销毁，跳过初始化");
      return;
    }

    this.embedInitStarted = true;
    const key = embedPolicyKey(this.config);
    const revision = this.embedPolicyRevision;
    const allowed = await this.authorizeEmbed(this.config);
    if (!allowed || this.isDestroyed || revision !== this.embedPolicyRevision ||
        key !== embedPolicyKey(this.config)) return;
    this.allowedEmbedPolicyKey = key;

    // 只有在按钮显示时才自动请求 browse / 未读数等接口
    const shouldAutoRequest = this.hasVisibleButtons();

    // 初始化访客信息
    await this._initVisitor();
    if (this.isDestroyed || revision !== this.embedPolicyRevision) return;

    // 发送浏览记录 - 在访客初始化完成后执行（仅按钮显示时自动发送）
    if (shouldAutoRequest) {
      await this._browseVisitor();
      if (this.isDestroyed || revision !== this.embedPolicyRevision) return;
    } else {
      logger.debug("buttonConfig.show=false，跳过自动发送浏览记录");
    }

    //
    if (this.isFloatingMode()) {
      this.createBubble();
      if (this.isDestroyed) return;

      this.createInviteDialog();
      if (this.isDestroyed) return;
    } else {
      this.createChatWindow();
      if (this.isDestroyed) return;
      if (this.config.inlineConfig?.autoShow !== false) {
        this.showChat();
      }
    }

    this.setupMessageListener();
    this.setupResizeListener();
    if (this.isDestroyed) return;
    this.embedInitFinished = true;
    // 初始化文档反馈功能 - 立即初始化并设置备用触发
    if (this.config.feedbackConfig?.enabled) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 开始初始化文档反馈功能，document.readyState:', document.readyState);
      }
      
      // 立即尝试初始化
      this.initFeedbackFeature();
      
      // 如果DOM还没完全加载，设置备用初始化
      if (document.readyState !== 'complete') {
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: DOM未完全加载，设置备用初始化');
        }
        
        const loadHandler = () => {
          if (this.config.isDebug) {
            logger.debug('BytedeskWeb: window load事件触发，重新初始化反馈功能');
          }
          this.initFeedbackFeature();
          window.removeEventListener('load', loadHandler);
        };
        
        window.addEventListener('load', loadHandler);
        
        // 额外的DOMContentLoaded监听作为备用
        const domHandler = () => {
          if (this.config.isDebug) {
            logger.debug('BytedeskWeb: DOMContentLoaded事件触发，重新初始化反馈功能');
          }
          setTimeout(() => this.initFeedbackFeature(), 100);
          document.removeEventListener('DOMContentLoaded', domHandler);
        };
        
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', domHandler);
        }
      }
    }
    // 预加载
    // this.preload();
    // 获取未读消息数 - 在访客初始化完成后执行（仅按钮显示时自动请求）
    if (shouldAutoRequest) {
      this._getUnreadMessageCount();
      if (this.isDestroyed) return;
    } else {
      logger.debug("buttonConfig.show=false，跳过自动获取未读消息数");
    }

    // 自动弹出
    if (this.isFloatingMode() && this.config.autoPopup) {
      if (this.isDestroyed) return;
      setTimeout(() => {
        this.showChat();
      }, this.config.autoPopupDelay || 1000);
    }
    if (this.isDestroyed) return;

    // 显示邀请框
    if (this.isFloatingMode() && this.config.inviteConfig?.show) {
      if (this.isDestroyed) return;
      setTimeout(() => {
        this.showInviteDialog();
      }, this.config.inviteConfig.delay || 3000);
    }
  }

  async _initVisitor() {
    // 检查是否已有正在进行的请求
    if (this.initVisitorPromise) {
      logger.debug("访客初始化请求正在进行中，返回现有Promise");
      return this.initVisitorPromise;
    }

    // 首先检查本地 localStorage 是否已有访客信息
    const localUid = localStorage.getItem(BYTEDESK_UID);
    const localVisitorUid = localStorage.getItem(BYTEDESK_VISITOR_UID);
    logger.debug("localUid: ", localUid);
    logger.debug("localVisitorUid: ", localVisitorUid);

    // 首先判断 this.config.chatConfig?.visitorUid 是否为空，如果不为空，跟localVisitorUid对比，
    // 如果相同，则直接返回本地访客信息，不进行API初始化
    // 如果不同，则进行API初始化
    // 如果 this.config.chatConfig?.visitorUid 为空，则无需对比，直接使用本地信息
    const shouldCompareVisitorUid = this.config.chatConfig?.visitorUid && localVisitorUid;
    const visitorUidMatch = shouldCompareVisitorUid 
      ? this.config.chatConfig?.visitorUid === localVisitorUid 
      : true;
    
    if (
      localUid &&
      localVisitorUid &&
      visitorUidMatch
    ) {
      logger.debug("访客信息相同，直接返回本地访客信息");

      // 触发回调，传递本地存储的访客信息
      this.config.onVisitorInfo?.(localUid || "", localVisitorUid || "");
      // 直接返回
      return {
        uid: localUid,
        visitorUid: localVisitorUid,
      };
    }

    // 创建新的请求Promise
    logger.debug("开始创建访客初始化Promise");
    this.initVisitorPromise = import("../apis/visitor").then(
      async ({ initVisitor }) => {
        try {
          // 构建访客初始化参数
          const params: VISITOR.VisitorRequest = {
            uid: String(this.config.chatConfig?.uid || localUid || ""),
            visitorUid: String(
              this.config.chatConfig?.visitorUid || localVisitorUid || ""
            ),
            orgUid: String(this.config.chatConfig?.org || ""),
            nickname: String(this.config.chatConfig?.name || ""),
            avatar: String(this.config.chatConfig?.avatar || ""),
            mobile: String(this.config.chatConfig?.mobile || ""),
            email: String(this.config.chatConfig?.email || ""),
            note: String(this.config.chatConfig?.note || ""),
            channel: String(this.config.chatConfig?.channel || ""),
            extra:
              typeof this.config.chatConfig?.extra === "string"
                ? this.config.chatConfig.extra
                : JSON.stringify(this.config.chatConfig?.extra || {}),
            vipLevel: String(this.config.chatConfig?.vipLevel || ""),
            debug: this.config.chatConfig?.debug || false,
            settingsUid: this.config.chatConfig?.settingsUid || "",
            loadHistory: this.config.chatConfig?.loadHistory || false,
          };
          // 调用API初始化访客信息
          const response = await initVisitor(params);
          logger.debug("访客初始化API响应:", response.data, params);

          if (response.data?.code === 200) {
            // 保存访客ID到localStorage
            if (response.data?.data?.uid) {
              localStorage.setItem(BYTEDESK_UID, response.data.data.uid);
              logger.debug("已保存uid到localStorage:", response.data.data.uid);
            }
            if (response.data?.data?.visitorUid) {
              localStorage.setItem(
                BYTEDESK_VISITOR_UID,
                response.data.data.visitorUid
              );
              logger.debug(
                "已保存visitorUid到localStorage:",
                response.data.data.visitorUid
              );
            }

            // 触发回调
            if (response.data?.data) {
              logger.debug("触发onVisitorInfo回调");
              this.config.onVisitorInfo?.(
                response.data.data.uid || "",
                response.data.data.visitorUid || ""
              );
            }

            return response.data.data;
          } else {
            logger.error("访客初始化失败:", response.data?.message);
            return null;
          }
        } catch (error) {
          logger.error("访客初始化出错:", error);
          return null;
        } finally {
          // 请求完成后清除Promise引用
          logger.debug("访客初始化Promise完成，清除引用");
          this.initVisitorPromise = null;
        }
      }
    );

    return this.initVisitorPromise;
  }

  // 获取当前页面浏览信息并发送到服务器
  private async _browseVisitor() {
    try {
      // 严格控制调用频率：1小时最多调用一次（不区分成功/失败，按“发起调用”计）
      const lastBrowseTimestamp = localStorage.getItem(
        BYTEDESK_BROWSE_LAST_TIMESTAMP
      );
      if (lastBrowseTimestamp) {
        const lastBrowseTime = parseInt(lastBrowseTimestamp);
        const currentTime = Date.now();
        const oneHour = 60 * 60 * 1000; // 1小时的毫秒数

        if (
          !Number.isNaN(lastBrowseTime) &&
          currentTime - lastBrowseTime < oneHour
        ) {
          const remainingTime = Math.ceil(
            (oneHour - (currentTime - lastBrowseTime)) / 1000 / 60
          ); // 剩余分钟数
          logger.warn(`浏览记录1小时内最多发送一次，还需等待 ${remainingTime} 分钟`);
          return;
        }
      }

      // 检查是否在1小时限制期内
      const failedTimestamp = localStorage.getItem(BYTEDESK_BROWSE_FAILED_TIMESTAMP);
      if (failedTimestamp) {
        const failedTime = parseInt(failedTimestamp);
        const currentTime = Date.now();
        const oneHour = 60 * 60 * 1000; // 1小时的毫秒数
        
        if (currentTime - failedTime < oneHour) {
          const remainingTime = Math.ceil((oneHour - (currentTime - failedTime)) / 1000 / 60); // 剩余分钟数
          logger.warn(`浏览记录发送失败后1小时内禁止发送，还需等待 ${remainingTime} 分钟`);
          return;
        } else {
          // 超过1小时，清除失败记录
          localStorage.removeItem(BYTEDESK_BROWSE_FAILED_TIMESTAMP);
        }
      }

      // 获取当前页面信息
      const currentUrl = window.location.href;
      const currentTitle = document.title;
      const referrer = document.referrer;

      // 获取浏览器和设备信息
      const userAgent = navigator.userAgent;
      const browser = this.getBrowserInfo(userAgent);
      const operatingSystem = this.getOSInfo(userAgent);
      const deviceType = this.getDeviceInfo(userAgent);

      // 获取屏幕分辨率
      const screenResolution = `${screen.width}x${screen.height}`;

      // 获取UTM参数
      const urlParams = new URLSearchParams(window.location.search);
      const utmSource = urlParams.get('utm_source') || undefined;
      const utmMedium = urlParams.get('utm_medium') || undefined;
      const utmCampaign = urlParams.get('utm_campaign') || undefined;

      // 首先检查本地 localStorage 是否已有访客信息
      const localUid = localStorage.getItem(BYTEDESK_UID);
      // logger.debug("localUid: ", localUid);

      // 构建浏览参数 - 使用新的BrowseRequest类型
      const params: BROWSE.BrowseRequest = {
        url: currentUrl,
        title: currentTitle,
        referrer: referrer,
        userAgent: userAgent,
        operatingSystem: operatingSystem,
        browser: browser,
        deviceType: deviceType,
        screenResolution: screenResolution,
        utmSource: utmSource,
        utmMedium: utmMedium,
        utmCampaign: utmCampaign,
        status: "ONLINE",
        // 注意这里就是uid，不是visitorUid，使用访客系统生成uid
        visitorUid: String(
          this.config.chatConfig?.uid || localUid || ""
        ),
        orgUid: this.config.chatConfig?.org || "",
        channel: String(this.config.chatConfig?.channel || ""),
      };

      // 如果visitorUid为空，则不执行browse
      if (!params.visitorUid) {
        logger.warn("访客uid为空，跳过browse操作");
        return;
      }

      // 记录本次 browse 触发时间（用于频控）
      localStorage.setItem(BYTEDESK_BROWSE_LAST_TIMESTAMP, Date.now().toString());

      // 动态导入browse方法
      const { browse } = await import("../apis/visitor");
      const response = await browse(params);
      // logger.debug("浏览记录发送结果:", response.data, params);
      if (response.data?.code === 200) {
        // logger.debug("浏览记录发送成功");
        // 发送成功，清除失败记录
        localStorage.removeItem(BYTEDESK_BROWSE_FAILED_TIMESTAMP);
      } else {
        logger.error("浏览记录发送失败:", response.data?.message);
        // 发送失败，记录失败时间戳
        localStorage.setItem(BYTEDESK_BROWSE_FAILED_TIMESTAMP, Date.now().toString());
        logger.warn("已记录浏览记录发送失败时间，1小时内将禁止再次发送");
      }
    } catch (error) {
      logger.error("发送浏览记录时出错:", error);
      // 发送出错，记录失败时间戳
      localStorage.setItem(BYTEDESK_BROWSE_FAILED_TIMESTAMP, Date.now().toString());
      logger.warn("已记录浏览记录发送失败时间，1小时内将禁止再次发送");
    }
  }

  // 获取浏览器信息
  private getBrowserInfo(userAgent: string): string {
    if (userAgent.includes("Chrome")) return "Chrome";
    if (userAgent.includes("Firefox")) return "Firefox";
    if (userAgent.includes("Safari")) return "Safari";
    if (userAgent.includes("Edge")) return "Edge";
    if (userAgent.includes("Opera")) return "Opera";
    return "Unknown";
  }

  // 获取操作系统信息
  private getOSInfo(userAgent: string): string {
    if (userAgent.includes("Windows")) return "Windows";
    if (userAgent.includes("Mac")) return "macOS";
    if (userAgent.includes("Linux")) return "Linux";
    if (userAgent.includes("Android")) return "Android";
    if (userAgent.includes("iOS")) return "iOS";
    return "Unknown";
  }

  // 获取设备信息
  private getDeviceInfo(userAgent: string): string {
    if (userAgent.includes("Mobile")) return "Mobile";
    if (userAgent.includes("Tablet")) return "Tablet";
    return "Desktop";
  }

  async _getUnreadMessageCount() {
    // 检查是否已有正在进行的请求
    if (this.getUnreadMessageCountPromise) {
      logger.debug("获取未读消息数请求正在进行中，返回现有Promise");
      return this.getUnreadMessageCountPromise;
    }

    // 创建新的请求Promise
    this.getUnreadMessageCountPromise = import("../apis/message").then(
      async ({ getUnreadMessageCount }) => {
        try {
          // 使用chatConfig.uid或其他适当的占位符
          // 确保uid是string类型
          const visitorUid = String(this.config.chatConfig?.visitorUid || "");
          const localUid = localStorage.getItem(BYTEDESK_UID);
          const localVisitorUid = localStorage.getItem(BYTEDESK_VISITOR_UID);
          //
          const params: VISITOR.VisitorRequest = {
            uid: localUid || "",
            visitorUid: visitorUid || localVisitorUid || "",
            orgUid: this.config.chatConfig?.org || "",
          };
          // 如果uid为空，则不执行，直接返回
          if (params.uid === "") {
            return 0;
          }
          // 调用API获取未读消息数
          const response = await getUnreadMessageCount(params);
          // logger.debug("获取未读消息数:", response.data, params);
          if (response.data?.code === 200) {
            this.setUnreadMessageCount(response.data.data || 0);
            // 将结果返回
            return response.data.data || 0;
          } else {
            // logger.error('获取未读消息数失败:', response.data.message);
            // 处理错误情况
            return 0;
          }
        } catch (error) {
          logger.error("获取未读消息数出错:", error);
          return 0;
        } finally {
          // 请求完成后清除Promise引用
          this.getUnreadMessageCountPromise = null;
        }
      }
    );

    return this.getUnreadMessageCountPromise;
  }

  // 新增公共方法，供外部调用获取未读消息数
  async getUnreadMessageCount() {
    return this._getUnreadMessageCount();
  }

  // 新增公共方法，供外部调用初始化访客信息
  async initVisitor() {
    return this._initVisitor();
  }

  // 新增公共方法，供外部调用发送浏览记录
  async browseVisitor() {
    return this._browseVisitor();
  }

  // 清除浏览记录发送失败的限制
  clearBrowseFailedLimit() {
    localStorage.removeItem(BYTEDESK_BROWSE_FAILED_TIMESTAMP);
    localStorage.removeItem(BYTEDESK_BROWSE_LAST_TIMESTAMP);
    logger.info("已清除浏览记录发送失败的限制");
  }

  // 清除本地访客信息，强制重新初始化
  clearVisitorInfo() {
    localStorage.removeItem(BYTEDESK_UID);
    localStorage.removeItem(BYTEDESK_VISITOR_UID);
    logger.info("已清除本地访客信息");
  }

  // 强制重新初始化访客信息（忽略本地缓存）
  async forceInitVisitor() {
    // 先清除本地信息
    this.clearVisitorInfo();
    // 清除现有的Promise引用，强制重新请求
    this.initVisitorPromise = null;
    // 然后重新初始化
    return this._initVisitor();
  }

  private removeUnreadBadgeElement() {
    if (!this.bubble) {
      return;
    }

    const badge = this.bubble.querySelector(".bytedesk-unread-badge");
    if (badge) {
      badge.remove();
    }
  }

  private renderUnreadBadge() {
    logger.debug("renderUnreadBadge() 被调用", {
      mode: this.unreadBadgeMode,
      count: this.unreadBadgeCount,
    });

    if (!this.hasVisibleButtons()) {
      this.removeUnreadBadgeElement();
      logger.debug("renderUnreadBadge: 当前没有可见按钮，不显示角标");
      return;
    }

    if (!this.bubble) {
      logger.debug("renderUnreadBadge: bubble 不存在");
      return;
    }

    if (this.unreadBadgeMode === "hidden") {
      this.removeUnreadBadgeElement();
      return;
    }

    let badge = this.bubble.querySelector(
      ".bytedesk-unread-badge"
    ) as HTMLElement | null;

    if (!badge) {
      badge = document.createElement("div");
      badge.className = "bytedesk-unread-badge";
      this.bubble.appendChild(badge);
    }

    const isCountMode = this.unreadBadgeMode === "count";
    badge.style.cssText = `
      position: absolute;
      top: -4px;
      right: 2px;
      min-width: ${isCountMode ? "18px" : "10px"};
      width: ${isCountMode ? "auto" : "10px"};
      height: ${isCountMode ? "18px" : "10px"};
      padding: ${isCountMode ? "0 4px" : "0"};
      background: #ff4d4f;
      color: white;
      font-size: 12px;
      font-weight: bold;
      line-height: 1;
      border-radius: 999px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 2px 5px rgba(0, 0, 0, 0.2);
      border: 2px solid white;
      box-sizing: border-box;
      pointer-events: none;
      z-index: 1;
    `;
    badge.textContent = isCountMode ? (this.unreadBadgeCount > 99 ? "99+" : this.unreadBadgeCount.toString()) : "";
  }

  public setUnreadMessageCount(count: number): number {
    const normalizedCount = Number.isFinite(count)
      ? Math.max(0, Math.floor(count))
      : 0;

    this.unreadBadgeCount = normalizedCount;
    this.unreadBadgeMode = normalizedCount > 0 ? "count" : "hidden";
    this.renderUnreadBadge();
    return normalizedCount;
  }

  public showUnreadDot(): void {
    this.unreadBadgeCount = 0;
    this.unreadBadgeMode = "dot";
    this.renderUnreadBadge();
  }

  public clearUnreadBadge(): void {
    this.unreadBadgeCount = 0;
    this.unreadBadgeMode = "hidden";
    this.removeUnreadBadgeElement();
  }

  // 清空未读消息
  async clearUnreadMessages() {
    // 检查是否已有正在进行的请求
    if (this.clearUnreadMessagesPromise) {
      logger.debug("清空未读消息请求正在进行中，返回现有Promise");
      return this.clearUnreadMessagesPromise;
    }

    // 创建新的请求Promise
    this.clearUnreadMessagesPromise = import("../apis/message").then(
      async ({ clearUnreadMessages }) => {
        try {
          const visitorUid = String(this.config.chatConfig?.visitorUid || "");
          const localUid = localStorage.getItem(BYTEDESK_UID);
          const localVisitorUid = localStorage.getItem(BYTEDESK_VISITOR_UID);
          //
          const params: VISITOR.VisitorRequest = {
            uid: localUid || "",
            visitorUid: visitorUid || localVisitorUid || "",
            orgUid: this.config.chatConfig?.org || "",
          };
          const response = await clearUnreadMessages(params);
          logger.debug("清空未读消息数:", response.data, params);
          if (response.data.code === 200) {
            logger.info("清空未读消息数成功:", response.data);
            // 清空未读消息数成功，无论返回什么值都清除角标
            this.clearUnreadBadge();
            return response.data.data || 0;
          } else {
            logger.error("清空未读消息数失败:", response.data.message);
            return 0;
          }
        } catch (error) {
          logger.error("清空未读消息数出错:", error);
          return 0;
        } finally {
          // 请求完成后清除Promise引用
          this.clearUnreadMessagesPromise = null;
        }
      }
    );

    return this.clearUnreadMessagesPromise;
  }

  private getBubbleMessages(): Array<{ icon?: string; title?: string; subtitle?: string }> {
    const messageList = this.config.bubbleConfig?.messages;
    if (Array.isArray(messageList) && messageList.length > 0) {
      const normalized = messageList.filter(
        (item) => !!item && (!!item.icon || !!item.title || !!item.subtitle)
      );
      if (normalized.length > 0) {
        return normalized;
      }
    }

    return [
      {
        icon: this.config.bubbleConfig?.icon,
        title: this.config.bubbleConfig?.title,
        subtitle: this.config.bubbleConfig?.subtitle,
      },
    ];
  }

  private getBubbleSwitchMode() {
    return this.config.bubbleConfig?.switchMode || 'fade';
  }

  private buildBubbleMessageContentNode(message: { icon?: string; title?: string; subtitle?: string }) {
    const messageContent = document.createElement('div');
    messageContent.style.cssText = `
      display: flex;
      align-items: center;
      gap: 8px;
      flex-direction: ${
        this.config.placement === 'bottom-left' ? 'row' : 'row-reverse'
      };
      box-sizing: border-box;
    `;
    messageContent.setAttribute('data-bytedesk-bubble-content', 'true');
    messageContent.setAttribute('data-placement', this.config.placement || 'bottom-right');

    const iconSpan = document.createElement('span');
    iconSpan.setAttribute('data-bytedesk-bubble-role', 'icon');
    iconSpan.style.fontSize = '20px';
    iconSpan.textContent = message.icon || '';
    messageContent.appendChild(iconSpan);

    const textDiv = document.createElement('div');
    textDiv.style.cssText = 'min-width: 0; flex: 1;';

    const title = document.createElement('div');
    title.setAttribute('data-bytedesk-bubble-role', 'title');
    title.style.fontWeight = 'bold';
    title.style.color = this.config.theme?.mode === 'dark' ? '#e5e7eb' : '#1f2937';
    title.style.marginBottom = '4px';
    title.style.textAlign = this.config.placement === 'bottom-left' ? 'left' : 'right';
    title.textContent = message.title || '';
    textDiv.appendChild(title);

    const subtitle = document.createElement('div');
    subtitle.setAttribute('data-bytedesk-bubble-role', 'subtitle');
    subtitle.style.fontSize = '0.9em';
    subtitle.style.color = this.config.theme?.mode === 'dark' ? '#9ca3af' : '#4b5563';
    subtitle.style.textAlign = this.config.placement === 'bottom-left' ? 'left' : 'right';
    subtitle.textContent = message.subtitle || '';
    textDiv.appendChild(subtitle);

    messageContent.appendChild(textDiv);

    return { messageContent, iconSpan, title, subtitle };
  }

  private buildBubbleTickerItemNode(
    message: { icon?: string; title?: string; subtitle?: string },
    fixedWidth?: number,
    fixedHeight?: number
  ) {
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      position: relative;
      width: ${fixedWidth ? `${fixedWidth}px` : 'auto'};
      padding-bottom: 10px;
      box-sizing: border-box;
      display: block;
    `;

    const bubblePanel = document.createElement('div');
    bubblePanel.style.cssText = `
      background: ${this.config.theme?.mode === 'dark' ? '#1f2937' : 'white'};
      color: ${this.config.theme?.mode === 'dark' ? '#e5e7eb' : '#1f2937'};
      padding: 12px 16px;
      border-radius: 8px;
      box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
      max-width: 220px;
      position: relative;
      box-sizing: border-box;
      width: ${fixedWidth ? `${fixedWidth}px` : 'auto'};
      min-height: ${fixedHeight ? `${fixedHeight - 10}px` : 'auto'};
    `;

    const { messageContent } = this.buildBubbleMessageContentNode(message);
    if (fixedWidth) {
      messageContent.style.width = `${Math.max(0, fixedWidth - 32)}px`;
    }
    bubblePanel.appendChild(messageContent);
    wrapper.appendChild(bubblePanel);

    return wrapper;
  }

  private destroyBubbleTicker() {
    if (this.bubbleTickerStyleElement?.parentElement) {
      this.bubbleTickerStyleElement.parentElement.removeChild(this.bubbleTickerStyleElement);
    }
    this.bubbleTickerStyleElement = null;
    if (this.bubbleTickerTrackElement?.parentElement) {
      this.bubbleTickerTrackElement.parentElement.removeChild(this.bubbleTickerTrackElement);
    }
    this.bubbleTickerTrackElement = null;
  }

  private setBubbleTickerRunning(running: boolean) {
    if (this.bubbleTickerTrackElement) {
      this.bubbleTickerTrackElement.style.animationPlayState = running ? 'running' : 'paused';
    }
  }

  private initBubbleTicker(explicitMessageElement?: HTMLElement | null) {
    const viewport = this.bubbleMessageViewportElement;
    const messageElement = explicitMessageElement || (this.bubble as any)?.messageElement || viewport?.parentElement;
    if (!(viewport instanceof HTMLElement)) {
      return;
    }

    this.destroyBubbleTicker();
    if (this.bubbleMessages.length <= 1) {
      if (this.bubbleMessageContentElement && !viewport.contains(this.bubbleMessageContentElement)) {
        viewport.appendChild(this.bubbleMessageContentElement);
      }
      this.renderBubbleMessage(0);
      return;
    }

    if (!(messageElement instanceof HTMLElement)) {
      return;
    }

    const measureHost = document.createElement('div');
    measureHost.style.cssText = `
      position: absolute;
      visibility: hidden;
      pointer-events: none;
      left: 0;
      top: 0;
      z-index: -1;
      width: max-content;
      max-width: 220px;
    `;
    messageElement.appendChild(measureHost);

    const measureNodes = this.bubbleMessages.map((message) => {
      const item = this.buildBubbleTickerItemNode(message);
      measureHost.appendChild(item);
      return item;
    });

    const itemHeight = measureNodes.reduce((max, node) => Math.max(max, node.offsetHeight), 0);
    const itemWidth = measureNodes.reduce((max, node) => Math.max(max, node.offsetWidth), 0);
    messageElement.removeChild(measureHost);
    if (!itemHeight || !itemWidth) {
      return;
    }

    viewport.style.width = `${itemWidth}px`;
    this.syncBubbleViewportHeight(itemHeight, false);
    const track = document.createElement('div');
    track.style.cssText = `
      position: relative;
      display: flex;
      flex-direction: column;
      width: ${itemWidth}px;
      will-change: transform;
    `;

    const duplicatedMessages = [...this.bubbleMessages, ...this.bubbleMessages];
    duplicatedMessages.forEach((message) => {
      const tickerItem = this.buildBubbleTickerItemNode(message, itemWidth, itemHeight);
      tickerItem.style.height = `${itemHeight}px`;
      tickerItem.style.minHeight = `${itemHeight}px`;
      track.appendChild(tickerItem);
    });

    const halfTrackHeight = itemHeight * this.bubbleMessages.length;
    const secondsPerItem = Math.max(1.6, Number(this.config.bubbleConfig?.rotateInterval || 3000) / 1000);
    const animationDuration = secondsPerItem * this.bubbleMessages.length;
    const keyframeName = `bytedeskBubbleTicker_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const style = document.createElement('style');
    style.textContent = `
      @keyframes ${keyframeName} {
        from { transform: translateY(0); }
        to { transform: translateY(-${halfTrackHeight}px); }
      }
    `;
    document.head.appendChild(style);
    track.style.animation = `${keyframeName} ${animationDuration}s linear infinite`;
    track.style.animationPlayState = 'paused';

    viewport.appendChild(track);
    this.bubbleTickerTrackElement = track;
    this.bubbleTickerStyleElement = style;
    this.bubbleMessageIndex = 0;
  }

  private renderBubbleMessage(index: number) {
    if (!this.bubbleMessages.length) {
      return;
    }
    if (this.getBubbleSwitchMode() === 'ticker') {
      this.bubbleMessageIndex = ((index % this.bubbleMessages.length) + this.bubbleMessages.length) % this.bubbleMessages.length;
      this.syncBubbleViewportHeight();
      return;
    }
    if (!this.bubbleIconElement || !this.bubbleTitleElement || !this.bubbleSubtitleElement) {
      return;
    }

    const total = this.bubbleMessages.length;
    this.bubbleMessageIndex = ((index % total) + total) % total;
    const current = this.bubbleMessages[this.bubbleMessageIndex];

    this.bubbleIconElement.textContent = current.icon || '';
    this.bubbleTitleElement.textContent = current.title || '';
    this.bubbleSubtitleElement.textContent = current.subtitle || '';
    this.syncBubbleViewportHeight();
  }

  private syncBubbleViewportHeight(targetHeight?: number, animate: boolean = false) {
    if (!(this.bubbleMessageViewportElement instanceof HTMLElement)) {
      return;
    }

    const contentHeight = targetHeight ?? this.bubbleMessageContentElement?.offsetHeight ?? 0;
    if (!contentHeight) {
      return;
    }

    this.bubbleMessageViewportElement.style.transition = animate ? 'height 0.3s ease' : 'none';
    this.bubbleMessageViewportElement.style.height = `${contentHeight}px`;
  }

  private cleanupPendingBubbleMessage() {
    if (this.bubblePendingMessageElement?.parentElement) {
      this.bubblePendingMessageElement.parentElement.removeChild(this.bubblePendingMessageElement);
    }
    this.bubblePendingMessageElement = null;
  }

  private stopBubbleMessageTransition() {
    if (this.bubbleMessageTransitionTimer !== null) {
      window.clearTimeout(this.bubbleMessageTransitionTimer);
      this.bubbleMessageTransitionTimer = null;
    }
    this.setBubbleTickerRunning(false);
    this.cleanupPendingBubbleMessage();
    if (this.bubbleMessageViewportElement) {
      this.bubbleMessageViewportElement.style.transition = '';
    }
    if (this.bubbleMessageContentElement) {
      this.bubbleMessageContentElement.style.transition = '';
      this.bubbleMessageContentElement.style.transform = 'translateY(0)';
      this.bubbleMessageContentElement.style.opacity = '1';
    }
  }

  private transitionBubbleMessage(index: number) {
    const messageElement = (this.bubble as any)?.messageElement;
    if (!(messageElement instanceof HTMLElement) || messageElement.style.display === 'none') {
      this.renderBubbleMessage(index);
      return;
    }

    const switchMode = this.getBubbleSwitchMode();
    if (switchMode === 'ticker') {
      this.renderBubbleMessage(index);
      this.setBubbleTickerRunning(true);
      return;
    }
    this.stopBubbleMessageTransition();
    if (switchMode === 'slide-up') {
      const viewport = this.bubbleMessageViewportElement;
      const currentContent = this.bubbleMessageContentElement;
      if (!(viewport instanceof HTMLElement) || !(currentContent instanceof HTMLElement) || !currentContent.parentElement) {
        this.renderBubbleMessage(index);
        return;
      }

      const current = this.bubbleMessages[((index % this.bubbleMessages.length) + this.bubbleMessages.length) % this.bubbleMessages.length];
      const nextContent = currentContent.cloneNode(true) as HTMLElement;
      const nextIcon = nextContent.querySelector('[data-bytedesk-bubble-role="icon"]') as HTMLElement | null;
      const nextTitle = nextContent.querySelector('[data-bytedesk-bubble-role="title"]') as HTMLElement | null;
      const nextSubtitle = nextContent.querySelector('[data-bytedesk-bubble-role="subtitle"]') as HTMLElement | null;

      if (nextIcon) nextIcon.textContent = current.icon || '';
      if (nextTitle) nextTitle.textContent = current.title || '';
      if (nextSubtitle) nextSubtitle.textContent = current.subtitle || '';

      nextContent.style.position = 'absolute';
      nextContent.style.left = '0';
      nextContent.style.top = '0';
      nextContent.style.width = '100%';
      nextContent.style.transform = 'translateY(100%)';
      nextContent.style.opacity = '1';
      nextContent.style.transition = 'transform 0.3s ease';

      currentContent.style.transition = 'transform 0.3s ease';
      const currentHeight = currentContent.offsetHeight;
      currentContent.parentElement.appendChild(nextContent);
      const nextHeight = nextContent.offsetHeight;
      this.syncBubbleViewportHeight(currentHeight, false);
      this.bubblePendingMessageElement = nextContent;

      window.requestAnimationFrame(() => {
        this.syncBubbleViewportHeight(nextHeight, true);
        currentContent.style.transform = 'translateY(-100%)';
        nextContent.style.transform = 'translateY(0)';
      });

      this.bubbleMessageTransitionTimer = window.setTimeout(() => {
        this.renderBubbleMessage(index);
        currentContent.style.transition = '';
        currentContent.style.transform = 'translateY(0)';
        currentContent.style.opacity = '1';
        this.syncBubbleViewportHeight(nextHeight, false);
        this.cleanupPendingBubbleMessage();
        this.bubbleMessageTransitionTimer = null;
      }, 320);
      return;
    }

    const currentHeight = this.bubbleMessageContentElement?.offsetHeight ?? 0;
    this.syncBubbleViewportHeight(currentHeight, false);
    messageElement.style.opacity = '0';
    messageElement.style.transform = 'translateY(6px)';

    this.bubbleMessageTransitionTimer = window.setTimeout(() => {
      this.renderBubbleMessage(index);
      const nextHeight = this.bubbleMessageContentElement?.offsetHeight ?? currentHeight;
      this.syncBubbleViewportHeight(nextHeight, true);
      messageElement.style.opacity = '1';
      messageElement.style.transform = 'translateY(0)';
      this.bubbleMessageTransitionTimer = null;
    }, 180);
  }

  private stopBubbleMessageRotation() {
    if (this.bubbleMessageTimer !== null) {
      window.clearInterval(this.bubbleMessageTimer);
      this.bubbleMessageTimer = null;
    }
    this.setBubbleTickerRunning(false);
  }

  private startBubbleMessageRotation() {
    this.stopBubbleMessageRotation();

    const autoRotate = this.config.bubbleConfig?.autoRotate !== false;
    if (!autoRotate || this.bubbleMessages.length <= 1) {
      return;
    }

    if (this.getBubbleSwitchMode() === 'ticker') {
      if (!this.bubbleTickerTrackElement) {
        this.initBubbleTicker((this.bubble as any)?.messageElement || this.bubbleMessageViewportElement?.parentElement);
      }
      this.setBubbleTickerRunning(true);
      return;
    }

    const configuredInterval = Number(this.config.bubbleConfig?.rotateInterval || 3000);
    const rotateInterval = Number.isFinite(configuredInterval)
      ? Math.max(1000, configuredInterval)
      : 3000;

    this.bubbleMessageTimer = window.setInterval(() => {
      const messageElement = (this.bubble as any)?.messageElement;
      if (!(messageElement instanceof HTMLElement)) {
        return;
      }
      if (messageElement.style.display === 'none') {
        return;
      }
      this.transitionBubbleMessage(this.bubbleMessageIndex + 1);
    }, rotateInterval);
  }

  private createBubble() {
    // 检查气泡是否已存在
    if (this.bubble && document.body.contains(this.bubble)) {
      logger.debug("createBubble: 气泡已存在，不重复创建");
      return;
    }
    
    // 如果 bubble 存在但不在 DOM 中，先清理
    if (this.bubble && !document.body.contains(this.bubble)) {
      logger.debug("createBubble: 清理已存在的 bubble 引用");
      this.bubble = null;
    }
    if (this.bubbleContainer && !document.body.contains(this.bubbleContainer)) {
      logger.debug("createBubble: 清理已存在的 bubbleContainer 引用");
      this.bubbleContainer = null;
    }
    this.buttonElements = [];

    // 创建气泡容器
    const container = document.createElement("div");
    container.style.cssText = `
      position: fixed;
      ${this.config.placement === "bottom-left" ? "left" : "right"}: ${
      this.config.marginSide
    }px;
      bottom: ${this.config.marginBottom}px;
      display: flex;
      flex-direction: column;
      align-items: ${
        this.config.placement === "bottom-left" ? "flex-start" : "flex-end"
      };
      gap: 10px;
      z-index: 9999;
    `;

    // 创建气泡消息
    let messageElement: HTMLElement | null = null;
    if (this.config.bubbleConfig?.show) {
      const isTickerMode = this.getBubbleSwitchMode() === 'ticker';
      messageElement = document.createElement("div");
      messageElement.style.cssText = `
        background: ${isTickerMode ? 'transparent' : this.config.theme?.mode === "dark" ? "#1f2937" : "white"};
        color: ${this.config.theme?.mode === "dark" ? "#e5e7eb" : "#1f2937"};
        padding: ${isTickerMode ? '0' : '12px 16px'};
        border-radius: ${isTickerMode ? '0' : '8px'};
        box-shadow: ${isTickerMode ? 'none' : '0 2px 12px rgba(0, 0, 0, 0.1)'};
        max-width: ${isTickerMode ? 'none' : '220px'};
        margin-bottom: 8px;
        opacity: 0;
        transform: translateY(10px);
        transition: opacity 0.22s ease, transform 0.22s ease;
        position: relative;
      `;

      const messageViewport = document.createElement("div");
      messageViewport.style.cssText = `
        position: relative;
        overflow: hidden;
      `;

      const {
        messageContent,
        iconSpan,
        title,
        subtitle,
      } = this.buildBubbleMessageContentNode({
        icon: this.config.bubbleConfig?.icon,
        title: this.config.bubbleConfig?.title,
        subtitle: this.config.bubbleConfig?.subtitle,
      });

      if (!isTickerMode) {
        messageViewport.appendChild(messageContent);
      }
    messageElement.appendChild(messageViewport);

      if (!isTickerMode) {
        // 添加倒三角
        const triangle = document.createElement("div");
        triangle.style.cssText = `
          position: absolute;
          bottom: -6px;
          ${
            this.config.placement === "bottom-left" ? "left: 24px" : "right: 24px"
          };
          width: 12px;
          height: 12px;
          background: ${this.config.theme?.mode === "dark" ? "#1f2937" : "white"};
          transform: rotate(45deg);
          box-shadow: 2px 2px 4px rgba(0, 0, 0, 0.1);
        `;

        // 添加一个白色背景遮罩，遮住三角形上方的阴影
        const mask = document.createElement("div");
        mask.style.cssText = `
          position: absolute;
          bottom: 0;
          ${
            this.config.placement === "bottom-left" ? "left: 18px" : "right: 18px"
          };
          width: 24px;
          height: 12px;
          background: ${this.config.theme?.mode === "dark" ? "#1f2937" : "white"};
        `;

        messageElement.appendChild(triangle);
        messageElement.appendChild(mask);
      }
      container.appendChild(messageElement);

      this.bubbleMessages = this.getBubbleMessages();
      this.bubbleMessageViewportElement = messageViewport;
      this.bubbleMessageContentElement = messageContent;
      this.bubbleIconElement = iconSpan;
      this.bubbleTitleElement = title;
      this.bubbleSubtitleElement = subtitle;
      this.bubbleMessageIndex = 0;

      if (this.getBubbleSwitchMode() === 'ticker') {
        this.initBubbleTicker(messageElement);
      } else {
        this.renderBubbleMessage(0);
      }

      // 鼠标悬停在气泡提示上时暂停轮播，移出后恢复
      messageElement.addEventListener('mouseenter', () => {
        this.stopBubbleMessageRotation();
      });
      messageElement.addEventListener('mouseleave', () => {
        this.startBubbleMessageRotation();
      });

      // 显示动画
      setTimeout(() => {
        if (messageElement) {
          messageElement.style.opacity = "1";
          messageElement.style.transform = "translateY(0)";
          this.startBubbleMessageRotation();
        }
      }, 500);
    }

    const buttonConfigs = this.getEffectiveButtonConfigs();
    const buttonsWrapper = document.createElement("div");
    const isMultiLayout = this.isMultiButtonLayout(buttonConfigs);
    const isDarkMode = this.config.theme?.mode === "dark";
    const defaultBackgroundColor = isDarkMode ? "#3B82F6" : "#0066FF";
    const buttonsWrapperBackgroundColor = this.config.theme?.backgroundColor || defaultBackgroundColor;
    buttonsWrapper.style.cssText = `
      display: flex;
      flex-direction: column;
      align-items: ${
        this.config.placement === "bottom-left" ? "flex-start" : "flex-end"
      };
      gap: ${isMultiLayout ? "0" : "10px"};
      background: ${isMultiLayout ? buttonsWrapperBackgroundColor : "transparent"};
      border-radius: ${isMultiLayout ? "18px" : "0"};
      overflow: ${isMultiLayout ? "hidden" : "visible"};
      box-shadow: ${isMultiLayout ? `0 10px 28px rgba(0, 0, 0, ${isDarkMode ? "0.32" : "0.16"})` : "none"};
    `;
  buttonConfigs.forEach((buttonConfig, index) => {
      const buttonElement = this.createButtonElement(buttonConfig, messageElement, {
        isMultiLayout,
        isLastButton: index === buttonConfigs.length - 1,
      });
      this.buttonElements.push(buttonElement);
      if (index === 0) {
        this.bubble = buttonElement;
      }
      buttonsWrapper.appendChild(buttonElement);
    });

    this.renderUnreadBadge();

    container.appendChild(buttonsWrapper);

    // 只有在 draggable 为 true 时才添加拖拽功能
    if (this.config.draggable && this.buttonElements.length > 0) {
      let startX = 0;
      let startY = 0;
      let initialX = 0;
      let initialY = 0;
      const DRAG_THRESHOLD = 5;

      this.buttonElements.forEach((buttonElement) => {
        buttonElement.addEventListener("mousedown", (e) => {
          if (e.button !== 0) return;
          this.isDragging = true;
          this.dragDidMove = false;
          startX = e.clientX;
          startY = e.clientY;
          initialX = container.offsetLeft;
          initialY = container.offsetTop;

          container.style.transition = "none";
        });
      });

      document.addEventListener("mousemove", (e) => {
        if (!this.isDragging) return;

        e.preventDefault();
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) {
          this.dragDidMove = true;
        }

        const newX = initialX + dx;
        const newY = initialY + dy;

        // 限制在视窗范围内
        const maxY = window.innerHeight - container.offsetHeight;

        // 更新水平位置
        if (newX <= window.innerWidth / 2) {
          // 靠左
          container.style.left = `${Math.max(0, newX)}px`;
          container.style.right = "auto";
          container.style.alignItems = "flex-start";
          this.config.placement = "bottom-left";
        } else {
          // 靠右
          container.style.right = `${Math.max(
            0,
            window.innerWidth - newX - container.offsetWidth
          )}px`;
          container.style.left = "auto";
          container.style.alignItems = "flex-end";
          this.config.placement = "bottom-right";
        }

        // 更新垂直位置
        container.style.bottom = `${Math.min(
          Math.max(0, window.innerHeight - newY - container.offsetHeight),
          maxY
        )}px`;
      });

      document.addEventListener("mouseup", () => {
        if (!this.isDragging) return;
        this.isDragging = false;

        // 恢复过渡动画
        container.style.transition = "all 0.3s ease";

        // 保存新位置
        this.config.marginSide =
          parseInt(
            this.config.placement === "bottom-left"
              ? container.style.left
              : container.style.right
          ) || 20;
        this.config.marginBottom = parseInt(container.style.bottom || "20");
      });
    }

    // 最后将容器添加到 body
    document.body.appendChild(container);
    this.bubbleContainer = container;

    // 点击其他地方时隐藏右键菜单
    document.addEventListener("click", () => {
      this.hideContextMenu();
    });
  }



  private createChatWindow() {
    const parent = this.getWindowParent();
    if (!parent) {
      logger.error("Inline mode: container not found");
      return;
    }

    // 检查聊天窗口是否已存在
    if (this.window && this.isElementAttached(this.window)) {
      logger.debug("createChatWindow: 聊天窗口已存在，不重复创建");
      return;
    }
    
    // 如果 window 存在但不在 DOM 中，先清理
    if (this.window && !this.isElementAttached(this.window)) {
      logger.debug("createChatWindow: 清理已存在的 window 引用");
      this.window = null;
    }
    
    this.window = document.createElement("div");
    const isMobile = window.innerWidth <= 768;
    const maxWidth = window.innerWidth;
    const maxHeight = window.innerHeight;

    // 计算合适的窗口尺寸
    const width = Math.min(
      this.config.window?.width || maxWidth * 0.9,
      maxWidth * 0.9
    );
    const height = Math.min(
      this.config.window?.height || maxHeight * 0.9,
      maxHeight * 0.9
    );

    if (this.isInlineMode()) {
      if (this.isInlineFixedRightMode()) {
        const panelWidth = this.getInlineFixedRightWidth();
        const offsetTop = this.getInlineFixedRightTopOffset();
        const offsetBottom = this.getInlineFixedRightBottomOffset();
        this.window.style.cssText = `
          position: fixed;
          top: ${offsetTop}px;
          right: 0;
          bottom: ${offsetBottom}px;
          width: ${panelWidth}px;
          height: auto;
          min-height: 100vh;
          display: none;
          overflow: hidden;
          box-sizing: border-box;
          border-radius: 0;
          box-shadow: -8px 0 24px rgba(15, 23, 42, 0.08);
          z-index: ${this.config.inlineConfig?.zIndex || 1000};
        `;
      } else {
        this.window.style.cssText = `
          position: relative;
          width: 100%;
          height: 100%;
          min-height: ${this.config.window?.height || 400}px;
          display: none;
          overflow: hidden;
          box-sizing: border-box;
          border-radius: 0;
          box-shadow: none;
          z-index: auto;
        `;
      }
    } else if (isMobile) {
      this.window.style.cssText = `
        position: fixed;
        left: 0;
        bottom: 0;
        width: 100%;
        height: 100vh;
        height: 100dvh;
        display: none;
        z-index: 10000;
        border-top-left-radius: 12px;
        border-top-right-radius: 12px;
        overflow: hidden;
        box-sizing: border-box;
        padding-top: env(safe-area-inset-top);
        padding-bottom: env(safe-area-inset-bottom);
        transition: all ${this.config.animation?.duration}ms ${this.config.animation?.type};
      `;
    } else {
      // 修复桌面端样式 - 使用正确的位置属性
      this.window.style.cssText = `
        position: fixed;
        ${this.config.placement === "bottom-right" ? "right" : "left"}: ${
        this.config.marginSide
      }px;
        bottom: ${this.config.marginBottom}px;
        width: ${width}px;
        height: ${height}px;
        border-radius: 12px;
        box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15);
        display: none;
        overflow: hidden;
        z-index: 10000;
        transition: all ${this.config.animation?.duration}ms ${
        this.config.animation?.type
      };
      `;
    }

    const frameContainer = document.createElement("div");
    frameContainer.style.cssText = `
      width: 100%;
      height: 100%;
      overflow: hidden;
      position: relative;
      display: flex;
      flex-direction: column;
      background: ${this.config.theme?.mode === "dark" ? "#111827" : "#ffffff"};
    `;

    // 创建嵌入式导航栏（默认隐藏，仅 showEmbed 时显示）
    const embedNavBar = this.createEmbedNavBar();
    frameContainer.appendChild(embedNavBar);

    const wasEmbedUrl = !!this.config.embedUrl;

    // 如果当前已处于嵌入模式，预显示导航栏（避免闪烁）
    if ((this.isEmbedMode || (this.isInlineMode() && wasEmbedUrl)) && this.embedNavBar) {
      this.embedNavBar.style.display = "flex";
      this.isEmbedMode = true;
    }

    const iframe = document.createElement("iframe");
    iframe.setAttribute("allow", "microphone *; camera *; autoplay *; clipboard-write *");
    iframe.style.cssText = `
      width: 100%;
      flex: 1;
      border: none;
      display: block;
      vertical-align: bottom;
    `;
    iframe.src = this.config.embedUrl || this.generateChatUrl();
    // 清除 embedUrl，防止后续 showChat 重建窗口时复用旧的嵌入 URL
    this.config.embedUrl = undefined;
    logger.debug("iframe.src: ", iframe.src);
    frameContainer.appendChild(iframe);
    this.window.appendChild(frameContainer);

    parent.appendChild(this.window);
  }

  private createEmbedNavBar(): HTMLElement {
    const isDark = this.config.theme?.mode === "dark";
    const bgColor = isDark ? "#1e293b" : "#f8fafc";
    const borderColor = isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.08)";
    const textColor = isDark ? "#e2e8f0" : "#334155";
    const hoverBg = isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.06)";

    const navBar = document.createElement("div");
    navBar.setAttribute("data-bytedesk-embed-nav", "true");
    const isDraggable = this.config.draggable !== false;
    navBar.style.cssText = `
      display: none;
      align-items: center;
      gap: 4px;
      width: 100%;
      height: 40px;
      padding: 0 8px;
      background: ${bgColor};
      border-bottom: 1px solid ${borderColor};
      box-sizing: border-box;
      flex-shrink: 0;
      user-select: none;
      cursor: ${isDraggable ? "grab" : "default"};
    `;
    this.embedNavBar = navBar;

    // 拖拽支持：参考 ChatHeader 的 postMessage 拖动方案，直接在导航栏 DOM 上监听
    if (isDraggable) {
      let dragRafId: number | null = null;

      navBar.addEventListener("mousedown", (e: MouseEvent) => {
        // 不拦截按钮点击
        if ((e.target as HTMLElement)?.closest("button")) return;
        this.handleWindowDragStart(e.screenX, e.screenY);
        navBar.style.cursor = "grabbing";

        const onMouseMove = (moveEvent: MouseEvent) => {
          if (dragRafId !== null) return;
          dragRafId = requestAnimationFrame(() => {
            dragRafId = null;
            this.handleWindowDragMove(moveEvent.screenX, moveEvent.screenY);
          });
        };

        const onMouseUp = () => {
          if (dragRafId !== null) {
            cancelAnimationFrame(dragRafId);
            dragRafId = null;
          }
          document.removeEventListener("mousemove", onMouseMove);
          document.removeEventListener("mouseup", onMouseUp);
          navBar.style.cursor = "grab";
          this.handleWindowDragEnd();
        };

        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
      });

      navBar.addEventListener("touchstart", (e: TouchEvent) => {
        if ((e.target as HTMLElement)?.closest("button")) return;
        const touch = e.touches[0];
        if (!touch) return;
        this.handleWindowDragStart(touch.screenX, touch.screenY);

        const onTouchMove = (moveEvent: TouchEvent) => {
          const moveTouch = moveEvent.touches[0];
          if (!moveTouch) return;
          this.handleWindowDragMove(moveTouch.screenX, moveTouch.screenY);
        };

        const onTouchEnd = () => {
          document.removeEventListener("touchmove", onTouchMove);
          document.removeEventListener("touchend", onTouchEnd);
          this.handleWindowDragEnd();
        };

        document.addEventListener("touchmove", onTouchMove);
        document.addEventListener("touchend", onTouchEnd);
      });
    }

    // URL 显示区域
    const urlDisplay = document.createElement("div");
    urlDisplay.setAttribute("data-bytedesk-embed-url", "true");
    urlDisplay.style.cssText = `
      flex: 1;
      min-width: 0;
      padding: 0 8px;
      font-size: 12px;
      color: ${textColor};
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-align: left;
      line-height: 40px;
    `;
    navBar.appendChild(urlDisplay);

    // 在新标签页打开按钮
    const openBtn = this.createEmbedNavButton("↗", "在新标签页打开", hoverBg, "#94a3b8");
    openBtn.addEventListener("click", () => {
      if (this.embedCurrentUrl) {
        window.open(this.embedCurrentUrl, "_blank", "noopener,noreferrer");
      }
    });
    navBar.appendChild(openBtn);

    // 关闭按钮
    const closeBtn = this.createEmbedNavButton("✕", "关闭窗口", hoverBg, "#94a3b8");
    closeBtn.addEventListener("click", () => this.hideChat());
    navBar.appendChild(closeBtn);

    return navBar;
  }

  private createEmbedNavButton(
    symbol: string,
    label: string,
    hoverBg: string,
    mutedColor: string
  ): HTMLButtonElement {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.textContent = symbol;
    btn.style.cssText = `
      width: 32px;
      height: 32px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: ${mutedColor};
      font-size: 13px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 0;
      line-height: 1;
      transition: background 0.15s, color 0.15s;
    `;
    btn.addEventListener("mouseenter", () => {
      btn.style.background = hoverBg;
      btn.style.color = "#3b82f6";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.background = "transparent";
      btn.style.color = mutedColor;
    });
    return btn;
  }

  private updateEmbedUrlDisplay(url: string, title?: string) {
    if (!this.embedNavBar) return;
    const urlDisplay = this.embedNavBar.querySelector(
      '[data-bytedesk-embed-url]'
    ) as HTMLElement | null;
    if (urlDisplay) {
      if (title) {
        urlDisplay.textContent = title;
      } else {
        try {
          const parsed = new URL(url);
          urlDisplay.textContent = parsed.hostname + parsed.pathname;
        } catch {
          urlDisplay.textContent = url;
        }
      }
    }
  }

  private showEmbedNavBar(url: string, title?: string) {
    this.isEmbedMode = true;
    this.embedCurrentUrl = url;

    // 确保导航栏 DOM 存在（处理遗留窗口没有导航栏的情况）
    this.ensureEmbedNavBar();

    if (this.embedNavBar) {
      this.embedNavBar.style.display = "flex";
    }
    this.updateEmbedUrlDisplay(url, title);
  }

  /**
   * 确保嵌入导航栏存在并适配窗口布局。
   * - 新窗口：createChatWindow 已创建，直接复用
   * - 旧窗口（无导航栏）：动态注入导航栏并调整布局
   */
  private ensureEmbedNavBar() {
    // 如果导航栏已存在且在 DOM 中，直接返回
    if (this.embedNavBar && this.isElementAttached(this.embedNavBar)) {
      return;
    }

    const frameContainer = this.window?.querySelector("div") as HTMLElement | null;
    if (!frameContainer) return;

    // 尝试查找已存在的导航栏
    const existingNav = frameContainer.querySelector(
      '[data-bytedesk-embed-nav]'
    ) as HTMLElement | null;
    if (existingNav) {
      this.embedNavBar = existingNav;
      return;
    }

    // 旧窗口没有导航栏，动态创建并注入
    const navBar = this.createEmbedNavBar();
    frameContainer.insertBefore(navBar, frameContainer.firstChild);

    // 调整 frameContainer 为 flex 布局
    frameContainer.style.display = "flex";
    frameContainer.style.flexDirection = "column";

    // 调整 iframe 样式为 flex 自适应
    const iframe = frameContainer.querySelector("iframe") as HTMLElement | null;
    if (iframe) {
      iframe.style.height = "";
      iframe.style.flex = "1";
    }
  }

  private hideEmbedNavBar() {
    this.isEmbedMode = false;
    if (this.embedNavBar) {
      this.embedNavBar.style.display = "none";
    }
  }

  private getEnabledEmbeddedTabs(): EmbeddedTabKey[] {
    const tabsConfig = {
      help: false,
      thread: false,
      messages: false,
      ...(this.config.tabsConfig || {}),
    };

    return (["help", "thread", "messages"] as EmbeddedTabKey[]).filter((tab) => Boolean(tabsConfig[tab]));
  }

  private getDefaultEmbeddedTab(enabledTabs: EmbeddedTabKey[]): EmbeddedTabKey {
    return enabledTabs[0] || "messages";
  }

  /**
   * ChatHeader 窗口控制按钮的最终可见性。
   * - 新标签页最大化默认隐藏，其余按钮默认显示，支持运行时通过 setConfig 原地同步
   * - 内联（嵌入页面右侧/宿主容器）为停靠面板：仅隐藏不适用的“居中放大”按钮；
   *   最小化/关闭保持旧行为，“最大化（新标签页打开）”可从停靠面板跳出到独立页面
   */
  private getWindowControlVisibility() {
    const inline = this.isInlineMode();

    return {
      centerMaximizeButton: !inline && this.config.showCenterMaximizeButton !== false,
      maximizeButton: this.config.showMaximizeButton === true,
      minimizeButton: this.config.showMinimizeButton !== false,
      closeButton: this.config.showCloseButton !== false,
    };
  }

  private hasWindowControlUpdate(nextConfig: Partial<BytedeskConfig>): boolean {
    return (
      Object.prototype.hasOwnProperty.call(nextConfig, "showCenterMaximizeButton") ||
      Object.prototype.hasOwnProperty.call(nextConfig, "showMaximizeButton") ||
      Object.prototype.hasOwnProperty.call(nextConfig, "showMinimizeButton") ||
      Object.prototype.hasOwnProperty.call(nextConfig, "showCloseButton")
    );
  }

  /**
   * 向 iframe 发送一条消息，targetOrigin 由 iframe 实际地址派生（同 syncHistoryButtonToIframe）。
   * iframe 未就绪/地址不可解析时退回 "*"，由 visitor 侧校验 event.source。
   */
  private postMessageToIframe(message: Record<string, unknown>) {
    const iframe = this.window?.querySelector("iframe") as HTMLIFrameElement | null;
    const contentWindow = iframe?.contentWindow;
    if (!contentWindow) {
      return;
    }

    let targetOrigin = "*";
    try {
      const resolved = new URL(iframe.src, window.location.href);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        targetOrigin = resolved.origin;
      }
    } catch {
      // iframe.src 不可解析时退回 "*"，由 visitor 侧校验消息来源
    }

    try {
      contentWindow.postMessage(message, targetOrigin);
    } catch {
      // 跨域或窗口已销毁时忽略：URL 参数已作为初始值兜底
    }
  }

  /**
   * 原地同步 ChatHeader 窗口控制按钮显隐（不重载 iframe，保留草稿与消息）。
   */
  private syncWindowControlsToIframe() {
    this.postMessageToIframe({
      type: POST_MESSAGE_WINDOW_CONTROLS_SYNC,
      ...this.getWindowControlVisibility(),
    });
  }

  /**
   * 原地同步“居中放大”状态到 iframe（不重载）：visitor 据此切换按钮图标（放大 <-> 恢复）。
   */
  private syncIframeCenterMaximizeState(maximized: boolean) {
    this.postMessageToIframe({ type: POST_MESSAGE_CENTER_MAXIMIZE_CHANGED, maximized });
  }

  private generateChatUrl(
    // preload: boolean = false,
    tab: string = ""
  ): string {
    logger.debug("this.config: ", this.config, tab);
    const params = new URLSearchParams();

    // 添加聊天参数
    Object.entries(this.config.chatConfig || {}).forEach(([key, value]) => {
      if (value === undefined || value === null || String(value).trim() === "") {
        return;
      }
      // 特殊处理 debug 参数
      if (key === "debug" && value === true) {
        params.append("debug", "1");
      }
      // 特殊处理 draft 参数（灰度测试标识）
      else if (key === "draft" && value === true) {
        params.append("draft", "1");
      }
      // 特殊处理 loadHistory 参数
      else if (key === "loadHistory" && value === true) {
        params.append("loadHistory", "1");
      }
      // 特殊处理 tags 参数（路由标签）：字符串或数组统一规范化后输出为单个 tags 参数
      else if (key === ROUTING_TAGS_URL_PARAM) {
        try {
          const raw = Array.isArray(value) ? value.join(",") : String(value);
          const tags = normalizeRoutingTags(raw);
          if (tags.length > 0) {
            params.append(ROUTING_TAGS_URL_PARAM, tags.join(","));
          }
        } catch (error) {
          logger.error("Invalid routing tags parameter:", error);
        }
      }
      // 特殊处理 goodsInfo 和 orderInfo 参数
      else if (key === "goodsInfo" || key === "orderInfo") {
        try {
          // 如果已经是字符串，直接使用
          if (typeof value === "string") {
            params.append(key, value);
          } else {
            // 如果是对象，转换为字符串
            params.append(key, JSON.stringify(value));
          }
        } catch (error) {
          logger.error(`Error processing ${key}:`, error);
        }
      } else if (key === "extra") {
        try {
          // 处理 extra 参数，移除 goodsInfo 和 orderInfo
          let extraData = typeof value === "string" ? JSON.parse(value) : value;
          // 如果 extra 中存在 goodsInfo 或 orderInfo，则移除
          if (extraData.goodsInfo) {
            delete extraData.goodsInfo;
          }
          if (extraData.orderInfo) {
            delete extraData.orderInfo;
          }
          // 只有当 extra 中还有其他数据时才添加
          if (Object.keys(extraData).length > 0) {
            params.append(key, JSON.stringify(extraData));
          }
        } catch (error) {
          logger.error("Error processing extra parameter:", error);
        }
      } else if (key !== "debug" && key !== "draft" && key !== "loadHistory") {
        // 排除 debug / draft / loadHistory，避免重复处理
        params.append(key, String(value));
      }
    });

    // 添加浏览参数，统一合并到 browse JSON 参数中
    const browsePayload = serializeBrowseConfig(this.config.browseConfig);
    if (browsePayload) {
      params.append("browse", browsePayload);
    }

    // 添加基本参数
    // params.append('tab', tab);

    // theme添加聊天参数
    Object.entries(this.config.theme || {}).forEach(([key, value]) => {
      params.append(key, String(value));
    });

    params.append("lang", this.config.locale || "zh-cn");

    // 传递 draggable 配置到 iframe，使导航栏支持拖动窗口。
    // 内联（嵌入/右侧停靠）模式下窗口为停靠面板，不支持拖动，不传递 draggable，
    // 避免 ChatHeader 绑定拖动事件导致宿主侧误切换窗口定位
    if (this.config.draggable !== false && !this.isInlineMode()) {
      params.append("draggable", "1");
    }

    // 传递当前显示模式到 iframe，使 ChatHeader 能渲染对应的“弹窗/嵌入”切换按钮
    const viewMode = this.config.mode === "inline" ? "inline" : "floating";
    params.append(URL_PARAM_VIEW_MODE, viewMode);

    // 传递“切换显示模式”按钮可见性到 iframe（默认隐藏，显式 true 显示）
    const showToggleViewModeButton = this.config.showToggleViewModeButton === true;
    params.append(URL_PARAM_TOGGLE_VIEW_MODE_BUTTON, showToggleViewModeButton ? "1" : "0");

    // 传递“历史会话”按钮可见性到 iframe（默认隐藏，显式 true 显示）。
    // 仅作为 iframe 首次加载的初始值；运行时切换通过 postMessage 原地同步，不依赖此参数刷新
    const showHistoryButton = this.config.showHistoryButton === true;
    params.append(URL_PARAM_HISTORY_BUTTON, showHistoryButton ? "1" : "0");

    // ChatHeader 窗口控制按钮显隐，仅作为 iframe 首次加载的初始值；
    // 运行时切换通过 postMessage(WINDOW_CONTROLS_SYNC) 原地同步，不依赖此参数刷新。
    // 内联停靠面板仅隐藏不适用的居中放大按钮；其他按钮继续遵循各自的配置开关。
    const windowControlVisibility = this.getWindowControlVisibility();
    params.append(URL_PARAM_CENTER_MAXIMIZE_BUTTON, windowControlVisibility.centerMaximizeButton ? "1" : "0");
    params.append(URL_PARAM_MAXIMIZE_BUTTON, windowControlVisibility.maximizeButton ? "1" : "0");
    params.append(URL_PARAM_MINIMIZE_BUTTON, windowControlVisibility.minimizeButton ? "1" : "0");
    params.append(URL_PARAM_CLOSE_BUTTON, windowControlVisibility.closeButton ? "1" : "0");

    // if (preload) {
    //   params.append("preload", "1");
    // }

    const enabledTabs = this.getEnabledEmbeddedTabs();
    const activeTab = tab && enabledTabs.includes(tab as EmbeddedTabKey)
      ? tab
      : this.getDefaultEmbeddedTab(enabledTabs);
    params.append("tab", activeTab);
    if (enabledTabs.length > 1) {
      params.append("tabs", enabledTabs.join(","));
    }

    const baseUrl = this.getChatPageBaseUrl(enabledTabs.length > 1 ? "home" : activeTab);
    const url = `${baseUrl}?${params.toString()}`;
    logger.debug("chat url: ", url);
    return url;
  }

  private normalizePath(path?: string, fallback: string = "/chat"): string {
    const legacyPath = (path || "").trim();
    if (legacyPath) {
      return legacyPath.startsWith("/") ? legacyPath : `/${legacyPath}`;
    }

    return fallback;
  }

  private getChatPageBaseUrl(tab: string = "messages"): string {
    const normalizedPath = this.normalizePath(this.getChatPathByTab(tab), "/chat");
    const rawHtmlUrl = (this.config.htmlUrl || "").trim();
    const sanitizedHtmlUrl = rawHtmlUrl.replace(/\/$/, "");

    if (!rawHtmlUrl) {
      return normalizedPath;
    }

    // 如果 htmlUrl 已经指向某个具体页面路径，则优先复用该路径，避免再拼接默认 /chat 导致地址错误。
    // 对内置页面路径仍做归一化替换，兼容 /chat、/chat/thread、/webrtc、/call 之间的切换。
    const matchedBuiltinPath = sanitizedHtmlUrl.match(/\/(chat(?:\/(?:thread|helpcenter))?|webrtc|call)\/?$/);
    if (matchedBuiltinPath) {
      return sanitizedHtmlUrl.replace(/\/(chat(?:\/(?:thread|helpcenter))?|webrtc|call)\/?$/, normalizedPath);
    }

    try {
      const parsedUrl = new URL(rawHtmlUrl, window.location.origin);
      if (parsedUrl.pathname && parsedUrl.pathname !== "/") {
        return sanitizedHtmlUrl;
      }
    } catch {
      // 非标准 URL（如相对路径）时，继续按字符串规则处理。
      if (sanitizedHtmlUrl.startsWith("/")) {
        return sanitizedHtmlUrl;
      }
    }

    return `${sanitizedHtmlUrl}${normalizedPath}`;
  }

  private getChatPathByTab(tab: string): string {
    switch (tab) {
      case "home":
        return "/chat/home";
      case "thread":
        return this.config.threadPath || "/chat/thread";
      case "help":
        return "/chat/helpcenter";
      case "messages":
      default:
        return this.config.chatPath || "/chat";
    }
  }

  private setupMessageListener() {
    this.clearMessageListener();
    this.messageHandler = (event: MessageEvent) => {
      switch (event.data.type) {
        case POST_MESSAGE_CLOSE_CHAT_WINDOW:
          this.hideChat();
          break;
        case POST_MESSAGE_MAXIMIZE_WINDOW:
          this.toggleMaximize();
          break;
        case POST_MESSAGE_MINIMIZE_WINDOW:
          this.minimizeWindow();
          break;
        case POST_MESSAGE_TOGGLE_CENTER_MAXIMIZE:
          this.toggleCenterMaximize();
          break;
        case POST_MESSAGE_RECEIVE_MESSAGE:
          logger.debug("RECEIVE_MESSAGE");
          break;
        case POST_MESSAGE_MESSAGE_BUBBLE_CLICK:
          logBizMessageCallbackDebug('host-receive.web-sdk', {
            messageType: event.data.clickedMessageType,
            uid: event.data.uid,
            navigateToPath: event.data.navigateToPath,
          });
          this.config.onMessageBubbleClick?.({
            uid: event.data.uid,
            type: event.data.clickedMessageType,
            content: event.data.content,
            navigateToPath: event.data.navigateToPath,
            extra: event.data.extra,
            position: event.data.position,
            status: event.data.status,
          });
          break;
        case POST_MESSAGE_INVITE_VISITOR:
          logger.debug("INVITE_VISITOR");
          break;
        case POST_MESSAGE_INVITE_VISITOR_ACCEPT:
          logger.debug("INVITE_VISITOR_ACCEPT");
          break;
        case POST_MESSAGE_INVITE_VISITOR_REJECT:
          logger.debug("INVITE_VISITOR_REJECT");
          break;
        case POST_MESSAGE_LOCALSTORAGE_RESPONSE:
          // 处理获取 localStorage 的请求
          this.handleLocalStorageData(event);
          break;
        case POST_MESSAGE_WINDOW_DRAG_START:
          this.handleWindowDragStart(event.data.screenX, event.data.screenY);
          break;
        case POST_MESSAGE_WINDOW_DRAG_MOVE:
          this.handleWindowDragMove(event.data.screenX, event.data.screenY);
          break;
        case POST_MESSAGE_WINDOW_DRAG_END:
          this.handleWindowDragEnd();
          break;
        case POST_MESSAGE_TOGGLE_VIEW_MODE:
          // iframe 内 ChatHeader 请求切换显示模式（弹窗 <-> 嵌入页面右侧）
          this.handleToggleViewModeRequest();
          break;
      }
    };
    window.addEventListener("message", this.messageHandler);
  }

  private clearMessageListener() {
    if (this.messageHandler) {
      window.removeEventListener("message", this.messageHandler);
      this.messageHandler = null;
    }
  }

  // 处理从 iframe 返回的 localStorage 数据
  private handleLocalStorageData(event: MessageEvent) {
    const { uid, visitorUid } = event.data;
    logger.debug("handleLocalStorageData 被调用", uid, visitorUid, event.data);

    // 检查是否与当前存储的值相同，避免重复设置
    const currentUid = localStorage.getItem(BYTEDESK_UID);
    const currentVisitorUid = localStorage.getItem(BYTEDESK_VISITOR_UID);

    if (currentUid === uid && currentVisitorUid === visitorUid) {
      logger.debug("handleLocalStorageData: 值相同，跳过设置");
      return;
    }

    localStorage.setItem(BYTEDESK_UID, uid);
    localStorage.setItem(BYTEDESK_VISITOR_UID, visitorUid);
    logger.debug("handleLocalStorageData: 已更新localStorage", {
      uid,
      visitorUid,
    });

    // 触发回调或处理数据
    this.config.onVisitorInfo?.(uid, visitorUid);
  }

  /**
   * 向 iframe 发送消息
   */
  sendMessageToIframe(message: any) {
    const iframe = this.window?.querySelector("iframe");
    if (iframe && iframe.contentWindow) {
      iframe.contentWindow.postMessage(message, "*");
    }
  }

  /**
   * 原地同步“历史会话”按钮显隐（不重载 iframe）。
   * - 使用 iframe 实际地址派生的 targetOrigin，避免将消息广播到任意 origin；
   *   iframe 尚未加载（about:blank）或地址不可解析时退回 "*"，由 visitor 侧校验 event.source。
   * - iframe 未就绪时本次消息丢失可接受：iframe 随后创建/重建时 URL 参数已携带最新初始值。
   */
  private syncHistoryButtonToIframe(visible: boolean) {
    const iframe = this.window?.querySelector("iframe") as HTMLIFrameElement | null;
    const contentWindow = iframe?.contentWindow;
    if (!contentWindow) {
      return;
    }

    let targetOrigin = "*";
    try {
      const resolved = new URL(iframe.src, window.location.href);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        targetOrigin = resolved.origin;
      }
    } catch {
      // iframe.src 不可解析时退回 "*"，由 visitor 侧校验消息来源
    }

    try {
      contentWindow.postMessage({ type: POST_MESSAGE_HISTORY_BUTTON_SYNC, visible }, targetOrigin);
    } catch {
      // 跨域或窗口已销毁时忽略：URL 参数已作为初始值兜底
    }
  }

  resetAnonymousVisitor() {
    localStorage.removeItem(BYTEDESK_UID);
    localStorage.removeItem(BYTEDESK_VISITOR_UID);
    this.sendMessageToIframe({ type: POST_MESSAGE_RESET_ANONYMOUS_VISITOR });
  }

  showChat(config?: Partial<BytedeskConfig>) {
    const candidate = config ? this.mergeConfig(config) : this.config;
    const key = embedPolicyKey(candidate);
    const targetChanged = key !== embedPolicyKey(this.config);
    if (this.pendingEmbedPolicyKey !== undefined && key !== this.pendingEmbedPolicyKey) {
      ++this.embedPolicyRevision;
      this.pendingEmbedPolicyKey = undefined;
    }
    if (key !== this.allowedEmbedPolicyKey) {
      const revision = targetChanged ? ++this.embedPolicyRevision : this.embedPolicyRevision;
      this.pendingEmbedPolicyKey = key;
      void this.authorizeEmbed(candidate).then((allowed) => {
        if (revision !== this.embedPolicyRevision) return;
        this.pendingEmbedPolicyKey = undefined;
        if (allowed && !this.isDestroyed) {
          this.allowedEmbedPolicyKey = key;
          this.showChat(config);
          if (targetChanged && this.embedInitStarted && !this.embedInitFinished) void this.init();
        }
      });
      return;
    }
    if (this.isInlineMode()) {
      this.removeMinimizedBar();

      if (config) {
        this.config = this.mergeConfig(config);
        if (this.window) {
          this.detachChatWindowForRebuild();
        }
      }

      if (!this.window) {
        this.createChatWindow();
      }

      if (this.window) {
        this.window.style.display = "block";
        if (this.config.forceRefresh) {
          const iframe = this.window.querySelector("iframe") as HTMLIFrameElement | null;
          if (iframe) {
            iframe.src = this.generateChatUrl();
          }
        }
        this.setupResizeListener();
        this.applyInlineFixedRightBodySpacing();
        this.isVisible = true;
        this.windowState = "normal";
      }

      this.config.onShowChat?.();
      return;
    }

    this.removeMinimizedBar();

    // 记录进入前的嵌入模式状态，用于判断是否需要隐藏导航栏
    const wasEmbedMode = this.isEmbedMode;

    // 合并新配置（如果提供了）
    if (config) {
      this.config = this.mergeConfig(config);

      // 如果修改了配置并且窗口已经创建，需要销毁重建
      if (this.window) {
        this.detachChatWindowForRebuild();
      }
    }
    //
    if (!this.window) {
      this.createChatWindow();
    }

    // 非嵌入模式下隐藏导航栏
    if (!wasEmbedMode) {
      this.hideEmbedNavBar();
    }

    // 打开聊天窗口时清空未读消息计数
    // this.clearUnreadMessages();
    if (this.window) {
      const isMobile = window.innerWidth <= 768;
      this.window.style.display = "block";

      // 如果forceRefresh为true，重新加载iframe
      if (this.config.forceRefresh) {
        const iframe = this.window.querySelector("iframe");
        if (iframe) {
          iframe.src = this.generateChatUrl();
        }
      }

      this.setupResizeListener();

      if (isMobile) {
        if (this.window) {
          this.window.style.transform = "translateY(100%)";
          requestAnimationFrame(() => {
            if (this.window) {
              this.window.style.transform = "translateY(0)";
            }
          });
        }
      }

      this.isVisible = true;
      this.windowState = "normal";
      if (this.bubble) {
        this.bubble.style.display = "none";
        const messageElement = (this.bubble as any).messageElement;
        if (messageElement instanceof HTMLElement) {
          messageElement.style.display = "none";
        }
      }
    }
    this.hideInviteDialog();
    this.config.onShowChat?.();
  }

  hideChat(options?: { preserveFloatingUiHidden?: boolean }) {
    if (this.window) {
      this.cancelCenterMaximizeAnimation();
      if (this.isInlineMode()) {
        this.window.style.display = "none";
        this.restoreInlineFixedRightBodySpacing();
        this.isVisible = false;
        this.hideEmbedNavBar();
        this.config.onHideChat?.();
        return;
      }

      // 关闭窗口：若处于居中放大，恢复原位置/尺寸并移除遮罩，下次打开回到普通弹窗
      if (this.isCenterMaximized()) {
        this.restoreWindowFromCenterMaximized(this.window);
        this.windowState = "normal";
        this.removeCenterMaximizeOverlay();
        this.syncIframeCenterMaximizeState(false);
      }

      const isMobile = window.innerWidth <= 768;

      if (isMobile) {
        this.window.style.transform = "translateY(100%)";
        setTimeout(() => {
          if (this.window) {
            this.window.style.display = "none";
          }
        }, this.config.animation?.duration || 300);
      } else {
        this.window.style.display = "none";
      }

      this.isVisible = false;
      // 关闭窗口时重置嵌入模式，防止切换到其他页面时导航栏残留
      this.hideEmbedNavBar();
      if (options?.preserveFloatingUiHidden) {
        this.hideDefaultFloatingUi();
      } else if (this.buttonElements.length > 0) {
        this.removeMinimizedBar();
        this.restoreDefaultFloatingUi();
        this.applyConfiguredButtonVisibility();
        const messageElement = (this.bubble as any).messageElement;
        if (messageElement instanceof HTMLElement) {
          messageElement.style.display =
            this.config.bubbleConfig?.show === false ? "none" : "block";
        }
      } else {
        this.removeMinimizedBar();
        this.restoreDefaultFloatingUi();
      }
      this.config.onHideChat?.();
    }
  }

  showThread(config?: Partial<BytedeskConfig>) {
    return this.showChat({
      ...config,
      chatPath: this.normalizePath(config?.threadPath || this.config.threadPath, "/chat/thread"),
    });
  }

  showWebrtc(config?: Partial<BytedeskConfig>) {
    return this.showChat({
      ...config,
      chatPath: this.normalizePath(config?.webrtcPath || this.config.webrtcPath, "/webrtc"),
    });
  }

  showCall(config?: Partial<BytedeskConfig>) {
    return this.showChat({
      ...config,
      chatPath: this.normalizePath(config?.callPath || this.config.callPath, "/call"),
    });
  }

  showTicket(config?: Partial<BytedeskConfig>) {
    return this.showChat({
      ...config,
      chatPath: this.normalizePath(config?.ticketPath || this.config.ticketPath, "/ticket/history"),
    });
  }

  /**
   * 嵌入式显示外部网页（如帮助文档、产品页面等）
   * @param url - 要嵌入显示的外部网页完整 URL
   * @param title - 导航栏自定义标题，未传时兜底显示网址
   */
  showEmbed(url: string, title?: string) {
    if (embedPolicyKey(this.config) !== this.allowedEmbedPolicyKey) {
      const key = embedPolicyKey(this.config);
      const revision = this.embedPolicyRevision;
      void this.authorizeEmbed(this.config).then((allowed) => {
        if (allowed && !this.isDestroyed && revision === this.embedPolicyRevision && key === embedPolicyKey(this.config)) {
          this.allowedEmbedPolicyKey = key;
          this.showEmbed(url, title);
        }
      });
      return;
    }
    if (this.isInlineMode()) {
      logger.warn("showEmbed is not supported in inline mode");
      return;
    }

    this.removeMinimizedBar();

    // 如果窗口已存在，直接更新 iframe 的 src
    if (this.window && document.body.contains(this.window)) {
      const iframe = this.window.querySelector("iframe") as HTMLIFrameElement | null;
      if (iframe) {
        iframe.src = url;
      }
    } else {
      // 窗口不存在时，临时设置 embedUrl 让 createChatWindow 使用
      this.config.embedUrl = url;
    }

    this.showChat();

    // 防御：确保 showChat 没有意外覆盖 iframe src（如 forceRefresh 场景）
    if (this.window) {
      const iframe = this.window.querySelector("iframe") as HTMLIFrameElement | null;
      if (iframe && iframe.src !== url) {
        iframe.src = url;
      }
    }

    // 在窗口创建/显示后再初始化导航栏（此时 embedNavBar DOM 一定存在）
    this.showEmbedNavBar(url, title);
  }

  /**
   * 处理 iframe 内 ChatHeader 的切换显示模式请求。
   * 默认由 SDK 原地切换（复用同一个 iframe，不重载聊天页面），再调用 onToggleViewMode 通知宿主；
   * 宿主设置 handleViewModeSwitchInternally=false 且提供回调时，交由宿主接管。
   */
  private handleToggleViewModeRequest() {
    if (this.isDestroyed) {
      logger.warn("BytedeskWeb 已销毁，跳过切换显示模式");
      return;
    }

    const nextMode: "floating" | "inline" = this.isInlineMode() ? "floating" : "inline";
    logger.info(`handleToggleViewModeRequest: ${this.config.mode || "floating"} -> ${nextMode}`);

    const shouldHandleInternally = this.config.handleViewModeSwitchInternally !== false;
    if (!shouldHandleInternally && typeof this.config.onToggleViewMode === "function") {
      // 宿主接管：SDK 不自行切换，仅把目标模式交给回调（兼容旧的 destroy / remount 用法）
      this.config.onToggleViewMode(nextMode);
      return;
    }

    this.setViewMode(nextMode);
    this.config.onToggleViewMode?.(nextMode);
  }

  /**
   * 切换显示模式：floating（弹窗） <-> inline（嵌入页面右侧）
   * 由 iframe 内 ChatHeader 按钮通过 postMessage 触发，也可由宿主直接调用。
   * 默认原地切换：复用现有聊天窗口（含 iframe），只重排布局与浮动 UI，不销毁实例、不重载 iframe。
   */
  toggleViewMode() {
    if (this.isDestroyed) {
      logger.warn("BytedeskWeb 已销毁，跳过切换显示模式");
      return;
    }

    const nextMode: "floating" | "inline" = this.isInlineMode() ? "floating" : "inline";
    logger.info(`toggleViewMode: ${this.config.mode || "floating"} -> ${nextMode}`);

    this.setViewMode(nextMode);
    this.config.onConfigChange?.(this.config);
  }

  /**
   * 切换到弹窗（floating）模式
   */
  switchToFloatingMode() {
    if (this.isDestroyed || this.isFloatingMode()) {
      return;
    }
    this.setViewMode("floating");
    this.config.onConfigChange?.(this.config);
  }

  /**
   * 切换到内联嵌入（inline）模式
   */
  switchToInlineMode() {
    if (this.isDestroyed || this.isInlineMode()) {
      return;
    }
    this.setViewMode("inline");
    this.config.onConfigChange?.(this.config);
  }

  /**
   * 应用指定显示模式（floating/inline），供宿主直接调用。
   * 与 toggleViewMode 不同，此方法接收显式 nextMode，而非自动取反当前模式。
   */
  applyViewMode(nextMode: "floating" | "inline") {
    if (this.isDestroyed) {
      logger.warn("BytedeskWeb 已销毁，跳过切换显示模式");
      return;
    }
    if (nextMode !== "floating" && nextMode !== "inline") {
      logger.warn(`applyViewMode: 无效的显示模式 ${nextMode}`);
      return;
    }
    logger.info(`applyViewMode: ${this.config.mode || "floating"} -> ${nextMode}`);
    this.setViewMode(nextMode);
    this.config.onConfigChange?.(this.config);
  }

  /**
   * 显示模式切换的统一入口：满足条件时原地切换，否则降级为销毁重建（旧行为）。
   */
  private setViewMode(
    nextMode: "floating" | "inline",
    previous?: { mode: "floating" | "inline"; inlineConfig: BytedeskConfig["inlineConfig"] },
  ) {
    if (this.isDestroyed) {
      logger.warn("BytedeskWeb 已销毁，跳过切换显示模式");
      return;
    }
    if (embedPolicyKey(this.config) !== this.allowedEmbedPolicyKey) {
      const key = embedPolicyKey(this.config);
      const revision = this.embedPolicyRevision;
      void this.authorizeEmbed(this.config).then((allowed) => {
        if (allowed && !this.isDestroyed && revision === this.embedPolicyRevision && key === embedPolicyKey(this.config)) {
          this.allowedEmbedPolicyKey = key;
          this.setViewMode(nextMode, previous);
        }
      });
      return;
    }
    // 调用方已提前更新 config.mode 时（如 setConfig），以显式传入的切换前状态为准
    const currentMode: "floating" | "inline" = previous?.mode ?? (this.isInlineMode() ? "inline" : "floating");
    const currentInlineConfig = previous ? previous.inlineConfig : this.config.inlineConfig;
    if (nextMode === currentMode) {
      return;
    }

    if (this.canSwitchViewModeInPlace(nextMode, currentMode, currentInlineConfig)) {
      this.switchViewMode(nextMode);
    } else {
      this.rebuildForViewMode(nextMode);
    }
  }

  /**
   * 能否原地切换：窗口已挂载，且当前/目标都不是宿主容器内嵌模式
   *（容器内嵌需要把 iframe 跨容器移动，仍然走重建）。
   * currentInlineConfig 传切换前的 inlineConfig（setConfig 路径下 this.config 已是新值）。
   */
  private canSwitchViewModeInPlace(
    nextMode: "floating" | "inline",
    currentMode: "floating" | "inline",
    currentInlineConfig: BytedeskConfig["inlineConfig"] = this.config.inlineConfig,
  ): boolean {
    if (!this.window || !this.isElementAttached(this.window)) {
      return false;
    }
    const currentIsContainerInline = currentMode === "inline" && currentInlineConfig?.mode !== "fixed-right";
    const nextIsContainerInline = nextMode === "inline" && this.config.inlineConfig?.mode === "container";
    return !currentIsContainerInline && !nextIsContainerInline;
  }

  /**
   * 原地切换显示模式：复用现有聊天窗口（含 iframe），只重排布局与浮动 UI。
   * 不销毁实例、不重建 iframe，因此不会重新加载 visitor 聊天页面，也不会丢失对话上下文。
   */
  private switchViewMode(nextMode: "floating" | "inline") {
    const win = this.window;
    if (!win) {
      return;
    }

    const fromRect = win.getBoundingClientRect();
    this.cancelCenterMaximizeAnimation();
    const wasVisible = this.isVisible;
    // 切到内联停靠面板前，先退出居中放大（恢复原位置/尺寸并移除遮罩），避免遮罩残留与状态错乱
    if (this.isCenterMaximized() && nextMode === "inline") {
      this.restoreWindowFromCenterMaximized(win);
      this.windowState = "normal";
      this.removeCenterMaximizeOverlay();
      this.syncIframeCenterMaximizeState(false);
    }
    // 布局切换期间关闭窗口自身的 transition，避免残留的 transition: all 产生拖影
    win.style.transition = "none";

    // 1. 浮动 UI：按目标模式增删
    if (nextMode === "inline") {
      this.teardownFloatingUi();
    } else {
      this.restoreInlineFixedRightBodySpacing();
      this.removeMinimizedBar();
      this.createBubble();
      this.createInviteDialog();
    }

    // 2. 切换模式（iframe 不动）
    this.config.mode = nextMode;
    if (nextMode === "inline" && !this.config.inlineConfig) {
      // 默认使用 fixed-right，与默认内联演示保持一致
      this.config.inlineConfig = { autoShow: true, mode: "fixed-right", width: 420 };
    }
    setGlobalConfig(this.config);

    // 3. 重排同一个 window：updateChatWindowLayout() 已按模式输出两套定位
    this.updateChatWindowLayout();
    this.clearResizeSubscriptions();
    this.setupResizeListener();
    if (nextMode === "inline") {
      this.applyInlineFixedRightBodySpacing();
    } else {
      this.restoreInlineFixedRightBodySpacing();
    }

    // 4. 保持可见性语义
    win.style.display = "block";
    this.isVisible = true;
    this.windowState = "normal";
    this.hideButtonPreview();
    if (nextMode === "floating") {
      // 弹窗打开时隐藏气泡/入口按钮/邀请框（与 showChat 一致）
      this.hideDefaultFloatingUi();
    }

    // 5. 同步 iframe 内部的模式感知（不重载）
    this.syncIframeViewMode(nextMode);
    this.syncWindowControlsToIframe();

    // 6. 位移动画
    this.animateWindowTransition(fromRect, win);

    if (!wasVisible) {
      this.config.onShowChat?.();
    }
    logger.info(`switchViewMode: 原地切换完成，当前模式 ${nextMode}`);
  }

  /**
   * 切到内联时清理所有浮动 UI（气泡、邀请框、最小化条、悬浮预览）。
   * 与 rebuildForViewMode 的清理集合保持一致。
   */
  private teardownFloatingUi() {
    this.stopBubbleMessageRotation();
    this.stopBubbleMessageTransition();
    this.destroyBubbleTicker();
    this.bubbleMessageViewportElement = null;
    this.bubbleMessageContentElement = null;
    this.bubblePendingMessageElement = null;
    this.bubbleTickerTrackElement = null;
    this.bubbleTickerStyleElement = null;
    this.bubbleIconElement = null;
    this.bubbleTitleElement = null;
    this.bubbleSubtitleElement = null;
    this.bubbleMessages = [];
    this.bubbleMessageIndex = 0;

    if (this.bubbleContainer && document.body.contains(this.bubbleContainer)) {
      document.body.removeChild(this.bubbleContainer);
    }
    this.bubbleContainer = null;
    this.bubble = null;
    this.buttonElements = [];

    this.hideButtonPreview();
    this.removeMinimizedBar();

    if (this.inviteDialog && document.body.contains(this.inviteDialog)) {
      document.body.removeChild(this.inviteDialog);
    }
    this.inviteDialog = null;
  }

  /**
   * 同步 iframe 内部的模式感知，不重载页面：
   * a) 同源时用 history.replaceState 原地更新 iframe 的地址栏参数（不触发导航）
   * b) postMessage 通知 iframe 模式变化（跨域也可用），visitor 据此更新 ChatHeader 图标/拖动开关
   */
  private syncIframeViewMode(nextMode: "floating" | "inline") {
    const iframe = this.window?.querySelector("iframe") as HTMLIFrameElement | null;
    if (!iframe) {
      return;
    }

    try {
      const iframeWindow = iframe.contentWindow;
      if (iframeWindow && iframeWindow.location && iframeWindow.location.origin === window.location.origin) {
        const url = new URL(iframeWindow.location.href);
        url.searchParams.set(URL_PARAM_VIEW_MODE, nextMode);
        if (nextMode === "inline") {
          url.searchParams.delete("draggable");
        } else if (this.config.draggable !== false) {
          url.searchParams.set("draggable", "1");
        }
        iframeWindow.history.replaceState(null, "", url.toString());
      }
    } catch {
      // 跨域：访问 contentWindow.location 会抛错，仅依赖下方 postMessage
    }

    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage({ type: POST_MESSAGE_VIEW_MODE_CHANGED, mode: nextMode }, "*");
    }
  }

  /**
   * FLIP 位移动画：先记录旧位置，布局切换后从旧位置平滑过渡到新位置。
   * 遵守 animation.enabled=false、animation.duration 与 prefers-reduced-motion。
   */
  private animateWindowTransition(fromRect: DOMRect, win: HTMLElement) {
    if (this.config.animation?.enabled === false) {
      this.restoreWindowTransition(win);
      return;
    }
    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.restoreWindowTransition(win);
      return;
    }

    const toRect = win.getBoundingClientRect();
    const deltaX = fromRect.left - toRect.left;
    const deltaY = fromRect.top - toRect.top;
    const scaleX = toRect.width ? fromRect.width / toRect.width : 1;
    const scaleY = toRect.height ? fromRect.height / toRect.height : 1;
    if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1 && Math.abs(scaleX - 1) < 0.01 && Math.abs(scaleY - 1) < 0.01) {
      this.restoreWindowTransition(win);
      return;
    }

    const duration = this.config.animation?.duration ?? 200;
    const easing = this.config.animation?.type || "ease";
    win.style.transformOrigin = "top left";
    win.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`;
    win.style.opacity = "0.6";

    this.clearWindowTransitionHandler();
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== win || event.propertyName !== "transform") {
        return;
      }
      this.clearWindowTransitionHandler();
      this.restoreWindowTransition(win);
    };
    this.windowTransitionHandler = onEnd;
    win.addEventListener("transitionend", onEnd);

    window.requestAnimationFrame(() => {
      win.style.transition = `transform ${duration}ms ${easing}, opacity ${duration}ms ${easing}`;
      win.style.transform = "none";
      win.style.opacity = "1";
    });
  }

  private clearWindowTransitionHandler() {
    if (this.windowTransitionHandler && this.window) {
      this.window.removeEventListener("transitionend", this.windowTransitionHandler);
    }
    this.windowTransitionHandler = null;
  }

  private restoreWindowTransition(win: HTMLElement) {
    this.clearWindowTransitionHandler();
    win.style.transition = `all ${this.config.animation?.duration || 300}ms ${this.config.animation?.type || "ease"}`;
    win.style.transform = "";
    win.style.opacity = "";
    win.style.transformOrigin = "";
  }

  /**
   * 降级路径：销毁现有 UI 并按新模式重建（会重载 iframe）。
   * 仅在无法原地切换时使用：窗口未挂载，或涉及宿主容器内嵌（inlineConfig.mode === "container"）。
   */
  private rebuildForViewMode(nextMode: "floating" | "inline") {
    // 1. 清理现有 UI（浮窗 + 内联窗口 + 最小化条 + 悬浮预览），但不清除访客/配置
    this.teardownFloatingUi();

    if (this.window) {
      this.detachChatWindowForRebuild();
    }
    this.embedNavBar = null;
    this.isEmbedMode = false;
    this.isVisible = false;
    this.windowState = "normal";
    // 退出内联 fixed-right 模式时，恢复宿主页面的 body padding（关闭右侧栏占位）
    this.restoreInlineFixedRightBodySpacing();

    // 2. 应用新模式
    this.config.mode = nextMode;
    if (nextMode === "inline" && !this.config.inlineConfig) {
      // 默认使用 fixed-right，与默认内联演示保持一致
      this.config.inlineConfig = { autoShow: true, mode: "fixed-right", width: 420 };
    }
    // 此降级路径会销毁并重建聊天 iframe，聊天页面将重新初始化会话，
    // 默认只会拉取欢迎消息导致上下文丢失。这里自动开启 loadHistory，
    // 使重建的聊天 URL 附带 loadHistory=1，页面初始化后自动加载历史聊天记录。
    // （原地切换 switchViewMode 不会丢失上下文，因此不需要此补丁。）
    this.config.chatConfig = {
      ...(this.config.chatConfig || ({} as NonNullable<BytedeskConfig["chatConfig"]>)),
      loadHistory: true,
    };
    setGlobalConfig(this.config);

    // 3. 按新模式重建并展示
    if (this.isFloatingMode()) {
      // 切到弹窗：重建浮窗 UI，并直接打开聊天窗口（用户正在查看对话）
      this.createBubble();
      this.createInviteDialog();
      this.showChat();
    } else {
      // 切到内联：在内联容器重建聊天窗口并自动展示
      this.applyInlineFixedRightBodySpacing();
      this.createChatWindow();
      this.showChat();
    }
  }

  private minimizeWindow() {
    if (this.window) {
      // 居中放大态下点击最小化：先恢复原尺寸并移除遮罩，再进入最小化
      if (this.isCenterMaximized()) {
        this.restoreWindowFromCenterMaximized(this.window);
        this.removeCenterMaximizeOverlay();
        this.syncIframeCenterMaximizeState(false);
      }
      this.windowState = "minimized";
      this.hideChat({ preserveFloatingUiHidden: true });
      this.showMinimizedBar();
    }
  }

  /**
   * “最大化”（ChatHeader 右上角按钮）：在新浏览器 tab 中打开聊天页面。
   * 默认隐藏，可通过 showMaximizeButton: true 显示；在不离开当前页面的前提下放大请使用
   * “居中放大”按钮（showCenterMaximizeButton，默认显示）。
   */
  private toggleMaximize() {
    if (!this.window) return;

    // 直接打开新的网页
    window.open(this.generateChatUrl(), "_blank", "noopener,noreferrer");
  }

  /** 当前是否处于“居中放大”状态（宿主可读取，用于同步自身 UI） */
  isCenterMaximizedState(): boolean {
    return this.isCenterMaximized();
  }

  private handleWindowDragStart(screenX: number, screenY: number) {
    if (!this.window || this.isWindowDragging) return;

    const isMobile = window.innerWidth <= 768;
    if (isMobile) return;

    // 居中放大为模态布局（居中 + 遮罩），不支持拖动窗口
    if (this.isCenterMaximized()) return;

    // 内联模式（fixed-right 停靠面板 / 宿主容器内嵌）不支持拖动窗口：
    // fixed-right 面板高度依赖 top+bottom 双向约束（height: auto），
    // 若将 right/bottom 切换为 left/top，高度将失去约束而塌陷（iframe 坍缩为内在高度），
    // 表现为窗口底部出现大面积空白、输入框被顶到窗口上方
    if (this.isInlineMode()) return;

    const rect = this.window.getBoundingClientRect();

    this.windowDragState = {
      startScreenX: screenX,
      startScreenY: screenY,
      startLeft: rect.left,
      startTop: rect.top,
    };
    this.isWindowDragging = true;

    // 将窗口定位方式从 right/bottom 切换到 left/top
    this.window.style.left = `${rect.left}px`;
    this.window.style.top = `${rect.top}px`;
    this.window.style.right = 'auto';
    this.window.style.bottom = 'auto';
    this.window.style.transition = 'none';
  }

  private handleWindowDragMove(screenX: number, screenY: number) {
    if (!this.window || !this.windowDragState) return;

    const deltaX = screenX - this.windowDragState.startScreenX;
    const deltaY = screenY - this.windowDragState.startScreenY;

    this.window.style.left = `${this.windowDragState.startLeft + deltaX}px`;
    this.window.style.top = `${this.windowDragState.startTop + deltaY}px`;
  }

  private handleWindowDragEnd = () => {
    this.isWindowDragging = false;
    this.windowDragState = null;

    if (this.window) {
      this.window.style.transition = `all ${this.config.animation?.duration || 300}ms ${this.config.animation?.type || 'ease'}`;
    }
  };

  private setupResizeListener() {
    this.clearResizeSubscriptions();

    const updateWindowSize = () => {
      if (!this.window || !this.isVisible) return;
      this.updateChatWindowLayout();
    };

    this.resizeHandler = () => {
      if (this.resizeDebounceTimer !== null) {
        clearTimeout(this.resizeDebounceTimer);
      }
      this.resizeDebounceTimer = window.setTimeout(updateWindowSize, 100);
    };

    if (this.isInlineMode()) {
      const targetContainer = this.resolveContainer();
      if (!this.isInlineFixedRightMode() && targetContainer && typeof ResizeObserver !== "undefined") {
        this.resizeObserver = new ResizeObserver(() => {
          updateWindowSize();
        });
        this.resizeObserver.observe(targetContainer);
      } else {
        window.addEventListener("resize", this.resizeHandler);
      }
    } else {
      window.addEventListener("resize", this.resizeHandler);
    }

    updateWindowSize();
  }

  destroy() {
    this.isDestroyed = true;
    this.stopBubbleMessageRotation();
    this.stopBubbleMessageTransition();
    this.destroyBubbleTicker();
    this.bubbleMessageViewportElement = null;
    this.bubbleMessageContentElement = null;
    this.bubblePendingMessageElement = null;
    this.bubbleTickerTrackElement = null;
    this.bubbleTickerStyleElement = null;
    this.bubbleIconElement = null;
    this.bubbleTitleElement = null;
    this.bubbleSubtitleElement = null;
    this.bubbleMessages = [];
    this.bubbleMessageIndex = 0;
    // 找到气泡容器的父元素
    if (this.bubbleContainer && document.body.contains(this.bubbleContainer)) {
      document.body.removeChild(this.bubbleContainer);
    }
    this.hideButtonPreview();
    this.removeMinimizedBar();
    this.bubbleContainer = null;
    this.bubble = null;
    this.buttonElements = [];

    // 清理嵌入导航栏引用
    this.embedNavBar = null;
    this.isEmbedMode = false;

    // 清理“居中放大”遮罩与状态
    this.exitCenterMaximizeForTeardown();

    // 移除聊天窗口
    if (this.window) {
      this.detachElement(this.window);
      this.window = null;
    }
    this.restoreInlineFixedRightBodySpacing();

    // 清理事件监听器
    this.clearMessageListener();
    this.clearResizeSubscriptions();
    this.clearWindowTransitionHandler();

    // 清理循环定时器
    if (this.loopTimer) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }

    if (this.inviteDialog && document.body.contains(this.inviteDialog)) {
      document.body.removeChild(this.inviteDialog);
      this.inviteDialog = null;
    }

    // 清理右键菜单
    if (this.contextMenu && document.body.contains(this.contextMenu)) {
      document.body.removeChild(this.contextMenu);
      this.contextMenu = null;
    }

    // 清理隐藏定时器
    if (this.hideTimeout) {
      clearTimeout(this.hideTimeout);
      this.hideTimeout = null;
    }

    // 清理防抖定时器
    if (this.selectionDebounceTimer) {
      clearTimeout(this.selectionDebounceTimer);
      this.selectionDebounceTimer = null;
    }

    // 清理窗口拖动监听器
    this.handleWindowDragEnd();

    // 清理反馈功能
    this.destroyFeedbackFeature();
  }

  private createInviteDialog() {
    if (!this.isFloatingMode()) {
      return;
    }

    // 检查邀请框是否已存在
    if (this.inviteDialog && document.body.contains(this.inviteDialog)) {
      logger.debug("createInviteDialog: 邀请框已存在，不重复创建");
      return;
    }
    
    // 如果 inviteDialog 存在但不在 DOM 中，先清理
    if (this.inviteDialog && !document.body.contains(this.inviteDialog)) {
      logger.debug("createInviteDialog: 清理已存在的 inviteDialog 引用");
      this.inviteDialog = null;
    }

    // 移除对 inviteConfig.show 的检查，始终创建邀请框
    const isDarkMode = this.config.theme?.mode === "dark";
    this.inviteDialog = document.createElement("div");
    this.inviteDialog.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: ${isDarkMode ? "#1f2937" : "white"};
      padding: 20px;
      border-radius: 8px;
      box-shadow: 0 4px 24px rgba(0, 0, 0, ${isDarkMode ? "0.3" : "0.15"});
      z-index: 10001;
      display: none;
      max-width: 300px;
      text-align: center;
    `;

    // 添加图标
    if (this.config.inviteConfig?.icon) {
      const icon = document.createElement("div");
      icon.style.cssText = `
        font-size: 32px;
        margin-bottom: 12px;
        color: ${isDarkMode ? "#e5e7eb" : "#333"};
      `;
      icon.textContent = this.config.inviteConfig.icon;
      this.inviteDialog.appendChild(icon);
    }

    // 添加文本
    const text = document.createElement("div");
    text.style.cssText = `
      margin-bottom: 16px;
      color: ${isDarkMode ? "#e5e7eb" : "#333"};
    `;
    text.textContent =
      this.config.inviteConfig?.text || "需要帮助吗？点击开始对话";
    this.inviteDialog.appendChild(text);

    // 添加按钮组
    const buttons = document.createElement("div");
    buttons.style.cssText = `
      display: flex;
      gap: 10px;
      justify-content: center;
    `;

    // 接受按钮
    const acceptBtn = document.createElement("button");
    acceptBtn.textContent = this.config.inviteConfig?.acceptText || "开始对话";

    // 根据主题模式选择合适的背景色
    const inviteBtnBackgroundColor =
      this.config.theme?.backgroundColor ||
      (isDarkMode ? "#3B82F6" : "#0066FF");

    acceptBtn.style.cssText = `
      padding: 8px 16px;
      background: ${inviteBtnBackgroundColor};
      color: white;
      border: none;
      border-radius: 4px;
      cursor: pointer;
    `;
    acceptBtn.onclick = () => {
      this.hideInviteDialog();
      this.showChat();
      this.config.inviteConfig?.onAccept?.();
    };

    // 拒绝按钮
    const rejectBtn = document.createElement("button");
    rejectBtn.textContent = this.config.inviteConfig?.rejectText || "稍后再说";
    rejectBtn.style.cssText = `
      padding: 8px 16px;
      background: ${isDarkMode ? "#374151" : "#f5f5f5"};
      color: ${isDarkMode ? "#d1d5db" : "#666"};
      border: none;
      border-radius: 4px;
      cursor: pointer;
    `;
    rejectBtn.onclick = () => {
      this.hideInviteDialog();
      this.config.inviteConfig?.onReject?.();
      this.handleInviteLoop();
    };

    buttons.appendChild(acceptBtn);
    buttons.appendChild(rejectBtn);
    this.inviteDialog.appendChild(buttons);

    document.body.appendChild(this.inviteDialog);
  }

  showInviteDialog() {
    if (!this.isFloatingMode()) {
      return;
    }

    // 移除对 inviteConfig.show 的检查，直接显示邀请框
    if (this.inviteDialog) {
      this.inviteDialog.style.display = "block";
      this.config.inviteConfig?.onOpen?.();
    }
  }

  hideInviteDialog() {
    logger.debug("hideInviteDialog before");
    if (this.inviteDialog) {
      this.inviteDialog.style.display = "none";
      this.config.inviteConfig?.onClose?.();
      logger.debug("hideInviteDialog after");
    }
  }

  handleInviteLoop() {
    const {
      loop,
      loopDelay = 3000,
      loopCount = Infinity,
    } = this.config.inviteConfig || {};

    // 如果不需要循环或已达到最大循环次数，则不再显示
    if (!loop || this.loopCount >= loopCount - 1) {
      return;
    }

    // 清除之前的定时器
    if (this.loopTimer) {
      window.clearTimeout(this.loopTimer);
    }

    // 设置新的定时器
    this.loopTimer = window.setTimeout(() => {
      this.loopCount++;
      this.showInviteDialog();
    }, loopDelay);
  }

  showButton() {
    if (this.isInlineMode() && this.config.inlineConfig?.showBubble !== true) {
      return;
    }

    // 检查按钮是否已经显示
    if (this.buttonElements.length > 0 && this.buttonElements.every((buttonElement) => buttonElement.style.display !== "none")) {
      logger.debug("showButton: 按钮已经显示，无需重复显示");
      return;
    }
    
    if (this.buttonElements.length > 0) {
      this.buttonElements.forEach((buttonElement) => {
        buttonElement.style.display = "flex";
      });
      logger.debug("showButton: 按钮已显示");
    } else {
      logger.debug("showButton: bubble 不存在，需要先创建");
    }
  }

  hideButton() {
    if (this.isInlineMode() && this.config.inlineConfig?.showBubble !== true) {
      return;
    }

    if (this.buttonElements.length > 0) {
      this.buttonElements.forEach((buttonElement) => {
        buttonElement.style.display = "none";
      });
    }
  }

  showBubble() {
    if (this.isInlineMode() && this.config.inlineConfig?.showBubble !== true) {
      return;
    }

    if (this.bubble) {
      const messageElement = (this.bubble as any).messageElement;
      if (messageElement instanceof HTMLElement) {
        // 检查气泡是否已经显示
        if (messageElement.style.display !== "none" && messageElement.style.opacity !== "0") {
          logger.debug("showBubble: 气泡已经显示，无需重复显示");
          return;
        }
        
        messageElement.style.display = "block";
        // 显示动画
        setTimeout(() => {
          messageElement.style.opacity = "1";
          messageElement.style.transform = "translateY(0)";
          this.startBubbleMessageRotation();
        }, 100);
        logger.debug("showBubble: 气泡已显示");
      } else {
        logger.debug("showBubble: messageElement 不存在");
      }
    } else {
      logger.debug("showBubble: bubble 不存在");
    }
  }

  hideBubble() {
    if (this.isInlineMode() && this.config.inlineConfig?.showBubble !== true) {
      return;
    }

    if (this.bubble) {
      const messageElement = (this.bubble as any).messageElement;
      if (messageElement instanceof HTMLElement) {
        this.stopBubbleMessageRotation();
        this.stopBubbleMessageTransition();
        messageElement.style.opacity = "0";
        messageElement.style.transform = "translateY(10px)";
        // 等待动画完成后隐藏
        setTimeout(() => {
          messageElement.style.display = "none";
        }, 300);
      }
    }
  }

  private createContextMenu() {
    // 创建右键菜单
    this.contextMenu = document.createElement("div");
    this.contextMenu.style.cssText = `
      position: fixed;
      background: white;
      border-radius: 4px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      padding: 4px 0;
      display: none;
      z-index: 10000;
      min-width: 150px;
    `;

    // 创建菜单项
    const menuItems = [
      {
        text: "隐藏按钮和气泡",
        onClick: () => {
          this.hideButton();
          this.hideBubble();
        },
      },
      {
        text: "切换位置",
        onClick: () => {
          // 切换button和bubble的位置
          this.togglePlacement();
        },
      },
    ];

    menuItems.forEach((item, index) => {
      const menuItem = document.createElement("div");
      menuItem.style.cssText = `
        padding: 8px 16px;
        cursor: pointer;
        color: #333;
        font-size: 14px;
        
        &:hover {
          background: #f5f5f5;
        }
      `;
      menuItem.textContent = item.text;
      menuItem.onclick = () => {
        item.onClick();
        this.hideContextMenu();
      };
      if (this.contextMenu) {
        this.contextMenu.appendChild(menuItem);
      }

      // 添加分隔线（除了最后一项）
      if (index < menuItems.length - 1) {
        const divider = document.createElement("div");
        divider.style.cssText = `
          height: 1px;
          background: #eee;
          margin: 4px 0;
        `;
        if (this.contextMenu) {
          this.contextMenu.appendChild(divider);
        }
      }
    });

    document.body.appendChild(this.contextMenu);
  }

  private showContextMenu(e: MouseEvent) {
    e.preventDefault();
    if (!this.contextMenu) {
      this.createContextMenu();
    }

    if (this.contextMenu) {
      // 先显示菜单但设为不可见，以获取其尺寸
      this.contextMenu.style.visibility = "hidden";
      this.contextMenu.style.display = "block";

      const menuWidth = this.contextMenu.offsetWidth;
      const menuHeight = this.contextMenu.offsetHeight;

      // 计算最佳显示位置
      let x = e.clientX;
      let y = e.clientY;

      // 检查右边界
      if (x + menuWidth > window.innerWidth) {
        x = x - menuWidth;
      }

      // 检查下边界
      if (y + menuHeight > window.innerHeight) {
        y = y - menuHeight;
      }

      // 确保不会超出左边和上边界
      x = Math.max(0, x);
      y = Math.max(0, y);

      this.contextMenu.style.left = `${x}px`;
      this.contextMenu.style.top = `${y}px`;
      // 恢复可见性
      this.contextMenu.style.visibility = "visible";
    }
  }

  private hideContextMenu() {
    if (this.contextMenu) {
      this.contextMenu.style.display = "none";
    }
  }

  private togglePlacement() {
    if (!this.bubble) return;

    // 切换位置参数
    this.config.placement =
      this.config.placement === "bottom-left" ? "bottom-right" : "bottom-left";

    const container = this.bubble.parentElement;
    if (!container) return;

    // 更新容器样式以反映新的位置
    container.style.left =
      this.config.placement === "bottom-left"
        ? `${this.config.marginSide}px`
        : "auto";
    container.style.right =
      this.config.placement === "bottom-right"
        ? `${this.config.marginSide}px`
        : "auto";
    container.style.alignItems =
      this.config.placement === "bottom-left" ? "flex-start" : "flex-end";

    // 更新气泡布局
    // this.updateBubbleLayout(this.config.placement);

    // 如果聊天窗口可见，也需要更新其位置
    if (this.window && this.isVisible) {
      this.window.style.left =
        this.config.placement === "bottom-left"
          ? `${this.config.marginSide}px`
          : "auto";
      this.window.style.right =
        this.config.placement === "bottom-right"
          ? `${this.config.marginSide}px`
          : "auto";
    }

    // 触发配置变更回调（如果存在）
    this.config.onConfigChange?.({ placement: this.config.placement });
  }

  // 添加新方法用于更新气泡布局
  // private updateBubbleLayout(placement: 'bottom-left' | 'bottom-right') {
  //   if (!this.bubble) return;

  //   const messageElement = (this.bubble as any).messageElement;
  //   if (messageElement instanceof HTMLElement) {
  //     // 更新消息内容容器的对齐方式
  //     messageElement.style.textAlign = placement === 'bottom-left' ? 'left' : 'right';

  //     const triangle = messageElement.querySelector('div:nth-child(2)') as HTMLElement;
  //     const mask = messageElement.querySelector('div:nth-child(3)') as HTMLElement;

  //     if (triangle && mask) {
  //       if (placement === 'bottom-left') {
  //         // 左下角位置 - 三角形靠左
  //         triangle.style.left = '24px';
  //         triangle.style.right = 'unset'; // 使用 unset 清除右侧定位

  //         mask.style.left = '18px';
  //         mask.style.right = 'unset';
  //       } else {
  //         // 右下角位置 - 三角形靠右
  //         triangle.style.right = '24px';
  //         triangle.style.left = 'unset';

  //         mask.style.right = '18px';
  //         mask.style.left = 'unset';
  //       }
  //     }

  //     // 更新内容布局
  //     const messageContent = messageElement.querySelector('div:first-child') as HTMLElement;
  //     if (messageContent) {
  //       messageContent.style.flexDirection = placement === 'bottom-left' ? 'row' : 'row-reverse';
  //       messageContent.setAttribute('data-placement', placement);

  //       // 更新文本容器内的对齐方式
  //       const textDiv = messageContent.querySelector('div') as HTMLElement;
  //       if (textDiv) {
  //         const title = textDiv.querySelector('div:first-child') as HTMLElement;
  //         const subtitle = textDiv.querySelector('div:last-child') as HTMLElement;

  //         if (title) {
  //           title.style.textAlign = placement === 'bottom-left' ? 'left' : 'right';
  //         }

  //         if (subtitle) {
  //           subtitle.style.textAlign = placement === 'bottom-left' ? 'left' : 'right';
  //         }
  //       }
  //     }
  //   }
  // }

  // ======================== 文档反馈功能 ========================

  /**
   * 初始化文档反馈功能
   */
  private initFeedbackFeature() {
    logger.debug('BytedeskWeb: 初始化文档反馈功能开始');
    logger.debug('BytedeskWeb: feedbackConfig:', this.config.feedbackConfig);
    logger.debug('BytedeskWeb: feedbackConfig.enabled:', this.config.feedbackConfig?.enabled);

    if (!this.config.feedbackConfig?.enabled) {
      logger.debug('BytedeskWeb: 文档反馈功能未启用，退出初始化');
      return;
    }

    // 防止重复初始化
    if (this.feedbackTooltip || this.feedbackDialog) {
      logger.debug('BytedeskWeb: 反馈功能已存在，先销毁再重新创建');
      this.destroyFeedbackFeature();
    }

    // 监听文本选择事件
    if (this.config.feedbackConfig.trigger === 'selection' || this.config.feedbackConfig.trigger === 'both') {
      logger.debug('BytedeskWeb: 触发器匹配，设置文本选择监听器');
      logger.debug('BytedeskWeb: 触发器类型:', this.config.feedbackConfig.trigger);
      this.setupTextSelectionListener();
    } else {
      logger.debug('BytedeskWeb: 触发器不匹配，跳过文本选择监听器');
      logger.debug('BytedeskWeb: 触发器类型:', this.config.feedbackConfig.trigger);
    }

    logger.debug('BytedeskWeb: 开始创建反馈提示框');
    this.createFeedbackTooltip();
    
    logger.debug('BytedeskWeb: 开始创建反馈对话框');
    this.createFeedbackDialog();
    
    logger.debug('BytedeskWeb: 文档反馈功能初始化完成');
    logger.debug('BytedeskWeb: 反馈提示框存在:', !!this.feedbackTooltip);
    logger.debug('BytedeskWeb: 反馈对话框存在:', !!this.feedbackDialog);
  }

  /**
   * 设置文本选择监听器
   */
  private setupTextSelectionListener() {
    logger.debug('BytedeskWeb: 设置文本选择监听器');

    // 监听鼠标抬起事件，检测文本选择（主要处理方式）
    document.addEventListener('mouseup', (event) => {
      this.lastMouseEvent = event as MouseEvent;
      logger.debug('BytedeskWeb: mouseup事件触发', event);
      this.handleTextSelectionWithDebounce(event);
    }, { capture: true, passive: true });

    // 监听选择变化事件（备用方案，但需要防抖）
    document.addEventListener('selectionchange', () => {
      // 避免频繁触发，只在没有最近鼠标事件时使用
      if (!this.lastMouseEvent) {
        logger.debug('BytedeskWeb: selectionchange事件触发（无鼠标事件）');
        const mockEvent = new MouseEvent('mouseup', {
          clientX: window.innerWidth / 2,
          clientY: window.innerHeight / 2
        });
        this.handleTextSelectionWithDebounce(mockEvent);
      }
    });

    // 监听键盘事件，处理键盘选择
    document.addEventListener('keyup', (event) => {
      if (event.shiftKey || event.ctrlKey || event.metaKey) {
        logger.debug('BytedeskWeb: keyup事件触发（带修饰键）', event);
        this.handleTextSelectionWithDebounce(event);
      }
    }, { capture: true, passive: true });

    // 监听点击事件，隐藏提示
    document.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      // 如果点击的不是反馈相关元素，隐藏提示
      if (!target?.closest('[data-bytedesk-feedback]')) {
        this.hideFeedbackTooltip();
      }
    });

    logger.debug('BytedeskWeb: 文本选择监听器设置完成');
  }

  /**
   * 带防抖的文本选择处理
   */
  private handleTextSelectionWithDebounce(event: Event) {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: handleTextSelectionWithDebounce被调用 - 防抖机制生效');
    }
    
    // 清除之前的防抖定时器
    if (this.selectionDebounceTimer) {
      clearTimeout(this.selectionDebounceTimer);
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 清除之前的防抖定时器');
      }
    }

    // 设置防抖延迟（200ms）
    this.selectionDebounceTimer = setTimeout(() => {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 防抖延迟结束，开始处理文本选择');
      }
      this.handleTextSelection(event);
    }, 200);
  }

  /**
   * 处理文本选择
   */
  private handleTextSelection(_event: Event) {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: handleTextSelection被调用');
    }

    const selection = window.getSelection();
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: window.getSelection()结果:', selection);
      logger.debug('BytedeskWeb: selection.rangeCount:', selection?.rangeCount);
    }

    if (!selection || selection.rangeCount === 0) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 没有选择或范围为0，隐藏提示');
      }
      this.hideFeedbackTooltip();
      return;
    }

    const selectedText = selection.toString().trim();
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 检测到文本选择:', `"${selectedText}"`);
      logger.debug('BytedeskWeb: 选中文本长度:', selectedText.length);
    }

    // 检查是否与上次选择的文本相同
    if (selectedText === this.lastSelectionText && this.isTooltipVisible) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 文本选择未变化且提示框已显示，跳过处理');
      }
      return;
    }

    if (selectedText.length === 0) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 选中文本为空，隐藏提示');
      }
      this.hideFeedbackTooltip();
      return;
    }

    // 检查选中文本长度，避免显示过短的选择
    if (selectedText.length < 3) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 选中文本太短，忽略:', `"${selectedText}"`);
      }
      this.hideFeedbackTooltip();
      return;
    }

    // 更新状态
    this.selectedText = selectedText;
    this.lastSelectionText = selectedText;
    
    // 存储选中文本的位置信息
    try {
      const range = selection.getRangeAt(0);
      this.lastSelectionRect = range.getBoundingClientRect();
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 存储选中文本位置:', this.lastSelectionRect);
      }
    } catch (error) {
      if (this.config.isDebug) {
        logger.warn('BytedeskWeb: 获取选中文本位置失败:', error);
      }
      this.lastSelectionRect = null;
    }
    
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 设置selectedText为:', `"${selectedText}"`);
    }

    // 显示反馈提示
    if (this.config.feedbackConfig?.showOnSelection) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 配置允许显示选择提示，调用showFeedbackTooltip');
      }
      this.showFeedbackTooltip(this.lastMouseEvent || undefined);
    } else {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 配置不允许显示选择提示');
        logger.debug('BytedeskWeb: feedbackConfig.showOnSelection:', this.config.feedbackConfig?.showOnSelection);
      }
    }
  }

  /**
   * 创建反馈提示框（含"问AI"和"文档反馈"两个按钮）
   */
  private createFeedbackTooltip() {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: createFeedbackTooltip被调用');
    }

    // 检查提示框是否存在且在DOM中
    if (this.feedbackTooltip && document.body.contains(this.feedbackTooltip)) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 反馈提示框已存在且在DOM中，跳过创建');
      }
      return;
    }

    // 如果变量存在但不在DOM中，重置变量
    if (this.feedbackTooltip && !document.body.contains(this.feedbackTooltip)) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 提示框变量存在但不在DOM中，重置变量');
      }
      this.feedbackTooltip = null;
    }

    this.feedbackTooltip = document.createElement('div');
    this.feedbackTooltip.setAttribute('data-bytedesk-feedback', 'tooltip');
    this.feedbackTooltip.style.cssText = `
      position: fixed;
      background: transparent;
      padding: 0;
      border-radius: 6px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
      z-index: 999999;
      user-select: none;
      opacity: 0;
      transition: opacity 0.2s ease;
      display: none;
      white-space: nowrap;
    `;

    const askAiText = this.config.feedbackConfig?.askAiText || '问AI';
    const selectionText = this.config.feedbackConfig?.selectionText || '文档反馈';

    // 创建按钮容器
    const buttonContainer = document.createElement('div');
    buttonContainer.style.cssText = `
      display: inline-flex;
      gap: 6px;
      align-items: center;
      background: transparent;
    `;

    // "问AI" 按钮
    const askAiBtn = document.createElement('button');
    askAiBtn.type = 'button';
    askAiBtn.setAttribute('data-bytedesk-feedback-action', 'ask-ai');
    askAiBtn.style.cssText = `
      padding: 7px 14px;
      background: #2e88ff;
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
      cursor: pointer;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      transition: background 0.15s ease;
    `;
    askAiBtn.innerHTML = `<span style="margin-right: 3px;">🤖</span>${askAiText}`;
    askAiBtn.addEventListener('mouseenter', () => {
      askAiBtn.style.background = '#1a6de0';
    });
    askAiBtn.addEventListener('mouseleave', () => {
      askAiBtn.style.background = '#2e88ff';
    });

    // "文档反馈" 按钮
    const feedbackBtn = document.createElement('button');
    feedbackBtn.type = 'button';
    feedbackBtn.setAttribute('data-bytedesk-feedback-action', 'feedback');
    feedbackBtn.style.cssText = `
      padding: 7px 14px;
      background: #2e88ff;
      color: white;
      border: none;
      border-radius: 6px;
      font-size: 13px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
      cursor: pointer;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
      transition: background 0.15s ease;
    `;
    feedbackBtn.innerHTML = `<span style="margin-right: 3px;">📝</span>${selectionText}`;
    feedbackBtn.addEventListener('mouseenter', () => {
      feedbackBtn.style.background = '#1a6de0';
    });
    feedbackBtn.addEventListener('mouseleave', () => {
      feedbackBtn.style.background = '#2e88ff';
    });

    // "问AI" 点击事件
    askAiBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: "问AI"按钮被点击，选中文字:', this.selectedText);
      }

      const text = this.selectedText;
      this.hideFeedbackTooltip();

      if (this.config.feedbackConfig?.onAskAi) {
        // 使用自定义回调
        this.config.feedbackConfig.onAskAi(text);
      } else {
        // 默认行为：显示聊天窗口并发送选中文本
        this.showChatAndSendText(text);
      }
    });

    // "文档反馈" 点击事件
    feedbackBtn.addEventListener('click', async (e) => {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 反馈提示框被点击');
        logger.debug('BytedeskWeb: 点击时选中文字:', this.selectedText);
      }
      e.stopPropagation();
      e.preventDefault();
      
      // 先显示对话框，再隐藏提示框
      try {
        await this.showFeedbackDialog();
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 对话框显示完成，现在隐藏提示框');
        }
        this.hideFeedbackTooltip();
      } catch (error) {
        if (this.config.isDebug) {
          logger.error('BytedeskWeb: 显示对话框时出错:', error);
        }
      }
    });

    buttonContainer.appendChild(askAiBtn);
    buttonContainer.appendChild(feedbackBtn);

    // 清空并添加按钮容器
    this.feedbackTooltip.innerHTML = '';
    this.feedbackTooltip.appendChild(buttonContainer);

    // 添加到页面
    document.body.appendChild(this.feedbackTooltip);
    
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 反馈提示框已创建并添加到页面（含"问AI"和"文档反馈"按钮）');
      logger.debug('BytedeskWeb: 提示框元素:', this.feedbackTooltip);
    }
  }

  /**
   * 显示反馈提示框
   */
  private showFeedbackTooltip(_event?: MouseEvent) {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: showFeedbackTooltip被调用');
      logger.debug('BytedeskWeb: feedbackTooltip存在:', !!this.feedbackTooltip);
      logger.debug('BytedeskWeb: selectedText存在:', !!this.selectedText);
    }

    // 检查提示框是否真的存在于DOM中
    const tooltipInDOM = this.feedbackTooltip && document.body.contains(this.feedbackTooltip);
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: feedbackTooltip在DOM中:', tooltipInDOM);
    }

    // 如果提示框不存在或不在DOM中，重新创建
    if (!this.feedbackTooltip || !tooltipInDOM) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 提示框不存在或已从DOM中移除，重新创建');
      }
      this.createFeedbackTooltip();
    }

    if (!this.feedbackTooltip || !this.selectedText) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 提示框或选中文本不存在，退出显示');
      }
      return;
    }

    // 获取选中文本的位置信息
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 无有效选择，无法计算位置');
      }
      return;
    }

    const range = selection.getRangeAt(0);
    
    // 获取选中文字的第一行位置，而不是整个选中区域
    let firstLineRect: DOMRect;
    
    try {
      // 创建一个新的范围来获取第一个字符的位置
      const startRange = document.createRange();
      startRange.setStart(range.startContainer, range.startOffset);
      
      // 尝试找到第一行的结束位置
      let endOffset = range.startOffset;
      const textContent = range.startContainer.textContent || '';
      
      // 如果开始容器是文本节点，尝试找到第一行的结束
      if (range.startContainer.nodeType === Node.TEXT_NODE) {
        // 逐个字符检查，找到第一个换行或者到选择结束
        while (endOffset < Math.min(textContent.length, range.endOffset)) {
          const testRange = document.createRange();
          testRange.setStart(range.startContainer, range.startOffset);
          testRange.setEnd(range.startContainer, endOffset + 1);
          
          const testRect = testRange.getBoundingClientRect();
          const startRect = startRange.getBoundingClientRect();
          
          // 如果垂直位置发生变化，说明换行了
          if (Math.abs(testRect.top - startRect.top) > 5) {
            break;
          }
          
          endOffset++;
        }
        
        startRange.setEnd(range.startContainer, Math.max(endOffset, range.startOffset + 1));
        firstLineRect = startRange.getBoundingClientRect();
      } else {
        // 如果不是文本节点，使用整个范围
        firstLineRect = range.getBoundingClientRect();
      }
    } catch (error) {
      // 如果出错，回退到使用整个选择区域
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 获取第一行位置失败，使用整个选择区域:', error);
      }
      firstLineRect = range.getBoundingClientRect();
    }
    
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 选中文本第一行位置信息:', {
        left: firstLineRect.left,
        top: firstLineRect.top,
        right: firstLineRect.right,
        bottom: firstLineRect.bottom,
        width: firstLineRect.width,
        height: firstLineRect.height
      });
    }

    // 计算提示框位置 - 显示在选中文字第一行左上角上方
    const tooltipWidth = 220; // 预估提示框宽度（含"问AI"和"文档反馈"两个按钮）
    const tooltipHeight = 40; // 预估提示框高度
    const verticalOffset = 15; // 与选中文字的垂直间距，增加间距避免遮挡
    const horizontalOffset = 5; // 水平微调，避免完全贴边

    // 水平位置：选中文字第一行的左上角，稍微右移一点
    let x = firstLineRect.left + horizontalOffset;
    // 显示在选中文字第一行上方，增加垂直间距
    let y = firstLineRect.top - tooltipHeight - verticalOffset;

    // 边界检查和调整
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    // 左边界检查
    if (x < 10) {
      x = 10;
    }
    // 右边界检查
    if (x + tooltipWidth > viewportWidth - 10) {
      x = viewportWidth - tooltipWidth - 10;
    }

    // 上边界检查 - 如果上方空间不够，显示在第一行下方
    if (y < scrollY + 10) {
      y = firstLineRect.bottom + verticalOffset;
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 上方空间不足，调整为显示在选中文字第一行下方');
      }
    }

    // 加上滚动偏移
    x += scrollX;
    y += scrollY;

    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 最终提示框位置:', { 
        x: x, 
        y: y, 
        说明: '显示在选中文字第一行左上角上方，增加间距避免遮挡',
        verticalOffset: verticalOffset,
        horizontalOffset: horizontalOffset,
        选中区域: firstLineRect,
        视口信息: { viewportWidth, viewportHeight, scrollX, scrollY }
      });
    }

    // 确保提示框完全重置到可见状态
    this.feedbackTooltip.style.position = 'absolute';
    this.feedbackTooltip.style.left = x + 'px';
    this.feedbackTooltip.style.top = y + 'px';
    this.feedbackTooltip.style.display = 'block';
    this.feedbackTooltip.style.visibility = 'visible';
    this.feedbackTooltip.style.opacity = '0'; // 先设为0，然后动画到1
    this.feedbackTooltip.style.zIndex = '999999';
    
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 提示框位置已设置，样式:', {
        position: this.feedbackTooltip.style.position,
        left: this.feedbackTooltip.style.left,
        top: this.feedbackTooltip.style.top,
        display: this.feedbackTooltip.style.display,
        visibility: this.feedbackTooltip.style.visibility,
        opacity: this.feedbackTooltip.style.opacity,
        zIndex: this.feedbackTooltip.style.zIndex
      });
    }
    
    // 立即更新状态
    this.isTooltipVisible = true;
    
    // 延迟显示动画
    setTimeout(() => {
      if (this.feedbackTooltip && this.isTooltipVisible) {
        this.feedbackTooltip.style.opacity = '1';
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 提示框透明度设置为1，应该可见了');
        }
      }
    }, 10);
  }

  /**
   * 隐藏反馈提示框
   */
  private hideFeedbackTooltip() {
    // 检查提示框是否真的存在于DOM中
    const tooltipInDOM = this.feedbackTooltip && document.body.contains(this.feedbackTooltip);
    
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: hideFeedbackTooltip被调用');
      logger.debug('BytedeskWeb: feedbackTooltip存在:', !!this.feedbackTooltip);
      logger.debug('BytedeskWeb: feedbackTooltip在DOM中:', tooltipInDOM);
    }

    if (!this.feedbackTooltip || !tooltipInDOM) {
      this.isTooltipVisible = false;
      this.lastSelectionText = '';
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 提示框不存在或不在DOM中，仅重置状态');
      }
      return;
    }

    this.isTooltipVisible = false;
    this.lastSelectionText = '';
    this.feedbackTooltip.style.opacity = '0';
    
    // 使用更短的延迟并检查状态
    setTimeout(() => {
      // 只有在状态仍然是不可见时才真正隐藏
      if (this.feedbackTooltip && document.body.contains(this.feedbackTooltip) && !this.isTooltipVisible) {
        this.feedbackTooltip.style.display = 'none';
        this.feedbackTooltip.style.visibility = 'hidden';
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 提示框已隐藏');
        }
      } else if (this.config.isDebug && this.isTooltipVisible) {
        logger.debug('BytedeskWeb: 跳过隐藏操作，提示框状态已改变为可见');
      }
    }, 100); // 减少延迟时间
  }

  /**
   * 创建反馈对话框
   */
  private createFeedbackDialog() {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: createFeedbackDialog被调用');
    }

    // 检查对话框是否存在且在DOM中
    if (this.feedbackDialog && document.body.contains(this.feedbackDialog)) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 反馈对话框已存在且在DOM中，跳过创建');
      }
      return;
    }

    // 如果变量存在但不在DOM中，重置变量
    if (this.feedbackDialog && !document.body.contains(this.feedbackDialog)) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 对话框变量存在但不在DOM中，重置变量');
      }
      this.feedbackDialog = null;
    }

    this.feedbackDialog = document.createElement('div');
    this.feedbackDialog.setAttribute('data-bytedesk-feedback', 'dialog');
    this.feedbackDialog.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.5);
      z-index: 1000000;
      display: none;
      justify-content: center;
      align-items: center;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
    `;

    const dialogContent = document.createElement('div');
    dialogContent.style.cssText = `
      background: white;
      border-radius: 12px;
      padding: 24px;
      width: 90%;
      max-width: 600px;
      max-height: 80vh;
      overflow-y: auto;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      position: relative;
    `;

    dialogContent.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <h3 style="margin: 0; font-size: 18px; font-weight: 600; color: #333;">
          ${this.config.feedbackConfig?.dialogTitle || '提交意见反馈'}
        </h3>
        <button type="button" data-action="close" style="
          background: none;
          border: none;
          font-size: 24px;
          cursor: pointer;
          color: #999;
          line-height: 1;
          padding: 0;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
        ">×</button>
      </div>
      
      <div style="margin-bottom: 16px;">
        <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #555;">选中的文字：</label>
        <div id="bytedesk-selected-text" style="
          background: #f5f5f5;
          padding: 12px;
          border-radius: 6px;
          border-left: 4px solid #2e88ff;
          font-size: 14px;
          line-height: 1.5;
          color: #333;
          max-height: 100px;
          overflow-y: auto;
        "></div>
      </div>

      ${this.config.feedbackConfig?.categoryNames && this.config.feedbackConfig.categoryNames.length > 0 ? `
      <div style="margin-bottom: 16px;">
        <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">
          <span style="color: #ff4d4f;">*</span> ${this.config.feedbackConfig?.typesSectionTitle || '问题类型'} ${this.config.feedbackConfig?.typesDescription || '（多选）'}
        </label>
        <div id="bytedesk-feedback-types" style="
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 12px;
          margin-bottom: 8px;
        ">
          ${this.config.feedbackConfig.categoryNames.map((categoryName) => `
            <label style="
              display: flex;
              align-items: flex-start;
              gap: 8px;
              cursor: pointer;
              padding: 8px;
              border-radius: 4px;
              transition: background-color 0.2s;
            " onmouseover="this.style.backgroundColor='#f5f5f5'" onmouseout="this.style.backgroundColor='transparent'">
              <input type="checkbox" name="feedback-type" value="${categoryName}" style="
                margin: 2px 0 0 0;
                cursor: pointer;
              ">
              <span style="
                font-size: 14px;
                line-height: 1.4;
                color: #333;
                flex: 1;
              ">${categoryName}</span>
            </label>
          `).join('')}
        </div>
      </div>
      ` : ''}

      ${this.config.feedbackConfig?.submitScreenshot !== false ? `
      <div style="margin-bottom: 16px;">
        <label style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-weight: 500; color: #555;">
          <input type="checkbox" id="bytedesk-submit-screenshot" checked style="cursor: pointer;">
          提交截图内容
        </label>
        <div id="bytedesk-screenshot-container" style="
          border: 2px dashed #ddd;
          border-radius: 6px;
          padding: 20px;
          text-align: center;
          color: #999;
          min-height: 80px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-direction: column;
          gap: 8px;
        ">
          <div style="font-size: 24px;">📷</div>
          <div>正在生成截图预览...</div>
          <div style="font-size: 12px; color: #666;">截图将在提交时上传到服务器</div>
        </div>
      </div>
      ` : ''}

      <div style="margin-bottom: 20px;">
        <label style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">
          <span style="color: #ff4d4f;">*</span> 问题描述
        </label>
        <textarea id="bytedesk-feedback-text" placeholder="${this.config.feedbackConfig?.placeholder || '请详细描述您的问题或优化建议'}" style="
          width: 100%;
          min-height: 120px;
          padding: 12px;
          border: 1px solid #ddd;
          border-radius: 6px;
          font-size: 14px;
          font-family: inherit;
          resize: vertical;
          box-sizing: border-box;
        "></textarea>
      </div>

      <div style="display: flex; justify-content: flex-end; gap: 12px;">
        <button type="button" data-action="cancel" style="
          background: #f5f5f5;
          color: #666;
          border: 1px solid #ddd;
          padding: 10px 20px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 14px;
          font-family: inherit;
        ">${this.config.feedbackConfig?.cancelText || '取消'}</button>
        <button type="button" data-action="submit" style="
          background: #2e88ff;
          color: white;
          border: none;
          padding: 10px 20px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 14px;
          font-family: inherit;
        ">${this.config.feedbackConfig?.submitText || '提交反馈'}</button>
      </div>

      <div style="margin-top: 12px; text-align: center; font-size: 12px; color: #999;">
        <a href="https://www.weiyuai.cn/" target="_blank" rel="noopener noreferrer" style="color: #aaaaaa; text-decoration: none;">
           微语技术支持
        </a>
      </div>
    `;

    // 添加事件监听
    dialogContent.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const action = target.getAttribute('data-action');
      
      switch (action) {
        case 'close':
        case 'cancel':
          this.hideFeedbackDialog();
          this.config.feedbackConfig?.onCancel?.();
          break;
        case 'submit':
          this.submitFeedback();
          break;
      }
    });

    this.feedbackDialog.appendChild(dialogContent);

    // 点击遮罩关闭
    this.feedbackDialog.addEventListener('click', (e) => {
      if (e.target === this.feedbackDialog) {
        this.hideFeedbackDialog();
        this.config.feedbackConfig?.onCancel?.();
      }
    });

    // ESC键关闭
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.feedbackDialog?.style.display === 'flex') {
        this.hideFeedbackDialog();
        this.config.feedbackConfig?.onCancel?.();
      }
    });

    document.body.appendChild(this.feedbackDialog);
  }

  /**
   * 显示反馈对话框
   */
  private async showFeedbackDialog() {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: showFeedbackDialog被调用');
      logger.debug('BytedeskWeb: feedbackDialog存在:', !!this.feedbackDialog);
    }

    // 检查对话框是否真的存在于DOM中
    const dialogInDOM = this.feedbackDialog && document.body.contains(this.feedbackDialog);
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: feedbackDialog在DOM中:', dialogInDOM);
    }

    // 如果对话框不存在或不在DOM中，重新创建
    if (!this.feedbackDialog || !dialogInDOM) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 对话框不存在或已从DOM中移除，重新创建');
      }
      this.createFeedbackDialog();
    }

    if (!this.feedbackDialog) {
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 对话框创建失败，退出显示');
      }
      return;
    }

    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 开始填充对话框内容');
    }

    // 填充选中的文字
    const selectedTextElement = this.feedbackDialog.querySelector('#bytedesk-selected-text');
    if (selectedTextElement) {
      selectedTextElement.textContent = this.selectedText || '';
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 已填充选中文字:', this.selectedText);
      }
    }

    // 清空之前的反馈内容
    const feedbackTextarea = this.feedbackDialog.querySelector('#bytedesk-feedback-text') as HTMLTextAreaElement;
    if (feedbackTextarea) {
      feedbackTextarea.value = '';
    }

    // 显示对话框
    this.feedbackDialog.style.display = 'flex';
    
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 对话框已设置为显示状态');
      logger.debug('BytedeskWeb: 对话框样式:', {
        display: this.feedbackDialog.style.display,
        visibility: this.feedbackDialog.style.visibility,
        zIndex: this.feedbackDialog.style.zIndex
      });
    }

    // 生成截图预览（但不上传）
    try {
      await this.generateScreenshotPreview();
      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 截图预览生成完成');
      }
    } catch (error) {
      if (this.config.isDebug) {
        logger.error('BytedeskWeb: 截图预览生成失败:', error);
      }
    }
  }

  /**
   * 隐藏反馈对话框
   */
  private hideFeedbackDialog() {
    if (!this.feedbackDialog) return;
    this.feedbackDialog.style.display = 'none';
  }

  /**
   * 生成页面截图并上传到服务器
   * @returns 返回上传后的截图URL，如果失败则返回null
   */
  private async generateAndUploadScreenshot(): Promise<string | null> {
    try {
      let canvas: HTMLCanvasElement;

      // 检查是否已有预生成的截图canvas
      const existingCanvas = (this.feedbackDialog as any)?.screenshotCanvas;
      if (existingCanvas) {
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 使用已生成的截图canvas');
        }
        canvas = existingCanvas;
      } else {
        // 如果没有预生成的截图，重新生成
        const html2canvas = await this.loadHtml2Canvas();
        if (!html2canvas) {
          if (this.config.isDebug) {
            logger.debug('BytedeskWeb: html2canvas加载失败，跳过截图');
          }
          return null;
        }

        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 重新生成截图');
        }

        // 计算选中文本附近的截图区域
        const screenshotOptions = this.calculateScreenshotArea();
        
        // 生成截图
        canvas = await html2canvas(document.body, {
          height: screenshotOptions.height,
          width: screenshotOptions.width,
          x: screenshotOptions.x,
          y: screenshotOptions.y,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#ffffff',
          scale: 1,
          ignoreElements: (element: HTMLElement) => {
            // 忽略反馈相关的元素
            return element.hasAttribute('data-bytedesk-feedback') || 
                   element.closest('[data-bytedesk-feedback]') !== null;
          }
        });
      }

      // 将Canvas转换为Blob
      return new Promise<string | null>((resolve) => {
        canvas.toBlob(async (blob: Blob | null) => {
          if (!blob) {
            logger.error('无法生成截图blob');
            resolve(null);
            return;
          }

          try {
            // 创建文件对象
            const fileName = `screenshot_${Date.now()}.jpg`;
            const file = new File([blob], fileName, { type: 'image/jpeg' });
            
            if (this.config.isDebug) {
              logger.debug('BytedeskWeb: 截图生成成功，文件大小:', Math.round(blob.size / 1024), 'KB');
            }
            
            // 动态导入上传API并上传截图到服务器
            const { uploadScreenshot } = await import('../apis/upload');
            const screenshotUrl = await uploadScreenshot(file, {
              orgUid: this.config.chatConfig?.org || '',
              isDebug: this.config.isDebug
            });
            
            if (this.config.isDebug) {
              logger.debug('BytedeskWeb: 截图上传成功，URL:', screenshotUrl);
            }
            
            resolve(screenshotUrl);
          } catch (error) {
            logger.error('截图上传失败:', error);
            resolve(null);
          }
        }, 'image/jpeg', 0.8);
      });

    } catch (error) {
      logger.error('生成截图失败:', error);
      return null;
    }
  }

  /**
   * 生成截图预览（不上传到服务器）
   */
  private async generateScreenshotPreview() {
    const screenshotContainer = this.feedbackDialog?.querySelector('#bytedesk-screenshot-container');
    if (!screenshotContainer) return;

    try {
      // 动态导入 html2canvas
      const html2canvas = await this.loadHtml2Canvas();
      if (!html2canvas) {
        screenshotContainer.innerHTML = `
          <div style="color: #999; text-align: center; padding: 20px; flex-direction: column; gap: 8px; display: flex; align-items: center;">
            <div style="font-size: 24px;">📷</div>
            <div>截图功能暂时不可用</div>
            <div style="font-size: 12px; color: #666;">网络连接问题或资源加载失败</div>
          </div>
        `;
        return;
      }

      screenshotContainer.innerHTML = '正在生成截图预览...';

      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 开始生成截图预览');
      }

      // 计算选中文本附近的截图区域
      const screenshotOptions = this.calculateScreenshotArea();
      
      // 生成截图
      const canvas = await html2canvas(document.body, {
        height: screenshotOptions.height,
        width: screenshotOptions.width,
        x: screenshotOptions.x,
        y: screenshotOptions.y,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff',
        scale: 1,
        ignoreElements: (element: HTMLElement) => {
          // 忽略反馈相关的元素
          return element.hasAttribute('data-bytedesk-feedback') || 
                 element.closest('[data-bytedesk-feedback]') !== null;
        }
      });

      // 创建预览图片
      const img = document.createElement('img');
      img.src = canvas.toDataURL('image/jpeg', 0.8);
      img.style.cssText = `
        max-width: 100%;
        max-height: 200px;
        border-radius: 4px;
        border: 1px solid #ddd;
        cursor: pointer;
      `;

      // 添加点击放大功能
      img.onclick = () => {
        const fullImg = document.createElement('img');
        fullImg.src = img.src;
        fullImg.style.cssText = `
          max-width: 90vw;
          max-height: 90vh;
          border-radius: 8px;
          box-shadow: 0 8px 32px rgba(0,0,0,0.3);
        `;
        
        const overlay = document.createElement('div');
        overlay.style.cssText = `
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: rgba(0,0,0,0.8);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000001;
          cursor: pointer;
        `;
        
        // 添加关闭提示
        const closeHint = document.createElement('div');
        closeHint.style.cssText = `
          position: absolute;
          top: 20px;
          right: 20px;
          color: white;
          font-size: 14px;
          background: rgba(0,0,0,0.6);
          padding: 8px 12px;
          border-radius: 4px;
          user-select: none;
        `;
        closeHint.textContent = '点击任意位置关闭';
        overlay.appendChild(closeHint);
        
        overlay.appendChild(fullImg);
        overlay.onclick = () => document.body.removeChild(overlay);
        document.body.appendChild(overlay);
      };

      // 创建容器包含图片和提示文字
      const previewContainer = document.createElement('div');
      previewContainer.style.cssText = `
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
      `;
      
      previewContainer.appendChild(img);
      
      const tipText = document.createElement('div');
      tipText.style.cssText = `
        font-size: 12px;
        color: #666;
        text-align: center;
      `;
      tipText.innerHTML = '点击图片可放大查看<br/>提交时将自动上传此截图';
      previewContainer.appendChild(tipText);

      screenshotContainer.innerHTML = '';
      screenshotContainer.appendChild(previewContainer);

      // 在对话框对象上存储canvas，以便提交时使用
      (this.feedbackDialog as any).screenshotCanvas = canvas;

      if (this.config.isDebug) {
        logger.debug('BytedeskWeb: 截图预览生成成功');
      }

    } catch (error) {
      logger.error('生成截图预览失败:', error);
      screenshotContainer.innerHTML = `
        <div style="color: #ff6b6b; text-align: center; flex-direction: column; gap: 8px; display: flex; align-items: center;">
          <div style="font-size: 24px;">⚠️</div>
          <div>截图预览生成失败</div>
          <div style="font-size: 12px; margin-top: 4px; color: #999;">请检查页面权限或网络连接</div>
        </div>
      `;
    }
  }

  /**
   * 计算选中文本附近的截图区域
   */
  private calculateScreenshotArea() {
    // 默认截图整个视窗
    let screenshotOptions = {
      height: window.innerHeight,
      width: window.innerWidth,
      x: 0,
      y: 0,
      scrollX: 0,
      scrollY: 0
    };

    try {
      // 优先使用存储的选中文本位置
      let rect = this.lastSelectionRect;
      
      // 如果没有存储的位置，尝试获取当前选中的文本位置
      if (!rect) {
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
          const range = selection.getRangeAt(0);
          rect = range.getBoundingClientRect();
        }
      }
      
      if (rect && rect.width > 0 && rect.height > 0) {
        // 获取当前页面的滚动位置
        const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
        const scrollY = window.pageYOffset || document.documentElement.scrollTop;
        
        // 计算选中文本在页面中的绝对位置
        const absoluteLeft = rect.left + scrollX;
        const absoluteTop = rect.top + scrollY;
        
        // 设置截图区域的大小（围绕选中文本）
        const captureWidth = Math.min(800, window.innerWidth);  // 最大800px宽
        const captureHeight = Math.min(600, window.innerHeight); // 最大600px高
        
        // 计算截图区域的左上角位置（以选中文本为中心）
        let captureX = absoluteLeft - captureWidth / 2;
        let captureY = absoluteTop - captureHeight / 2;
        
        // 确保截图区域不超出页面边界
        const pageWidth = document.documentElement.scrollWidth;
        const pageHeight = document.documentElement.scrollHeight;
        
        captureX = Math.max(0, Math.min(captureX, pageWidth - captureWidth));
        captureY = Math.max(0, Math.min(captureY, pageHeight - captureHeight));
        
        screenshotOptions = {
          height: captureHeight,
          width: captureWidth,
          x: captureX,
          y: captureY,
          scrollX: 0,
          scrollY: 0
        };
        
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 选中文本截图区域:', {
            selectedRect: rect,
            absolutePosition: { left: absoluteLeft, top: absoluteTop },
            captureArea: { x: captureX, y: captureY, width: captureWidth, height: captureHeight },
            pageSize: { width: pageWidth, height: pageHeight }
          });
        }
      } else {
        // 如果没有选中文本，尝试使用存储的最后一次鼠标事件位置
        if (this.lastMouseEvent) {
          const scrollX = window.pageXOffset || document.documentElement.scrollLeft;
          const scrollY = window.pageYOffset || document.documentElement.scrollTop;
          
          const absoluteX = this.lastMouseEvent.clientX + scrollX;
          const absoluteY = this.lastMouseEvent.clientY + scrollY;
          
          const captureWidth = Math.min(800, window.innerWidth);
          const captureHeight = Math.min(600, window.innerHeight);
          
          let captureX = absoluteX - captureWidth / 2;
          let captureY = absoluteY - captureHeight / 2;
          
          const pageWidth = document.documentElement.scrollWidth;
          const pageHeight = document.documentElement.scrollHeight;
          
          captureX = Math.max(0, Math.min(captureX, pageWidth - captureWidth));
          captureY = Math.max(0, Math.min(captureY, pageHeight - captureHeight));
          
          screenshotOptions = {
            height: captureHeight,
            width: captureWidth,
            x: captureX,
            y: captureY,
            scrollX: 0,
            scrollY: 0
          };
          
          if (this.config.isDebug) {
            logger.debug('BytedeskWeb: 鼠标位置截图区域:', {
              mousePosition: { x: this.lastMouseEvent.clientX, y: this.lastMouseEvent.clientY },
              absolutePosition: { x: absoluteX, y: absoluteY },
              captureArea: { x: captureX, y: captureY, width: captureWidth, height: captureHeight }
            });
          }
        }
      }
    } catch (error) {
      if (this.config.isDebug) {
        logger.warn('BytedeskWeb: 计算截图区域失败，使用默认区域:', error);
      }
    }
    
    return screenshotOptions;
  }

  /**
   * 动态加载 html2canvas
   */
  private async loadHtml2Canvas() {
    try {
      // 尝试从全局变量获取
      if ((window as any).html2canvas) {
        return (window as any).html2canvas;
      }

      // 尝试通过 CDN 加载
      return await this.loadHtml2CanvasFromCDN();
    } catch (error) {
      if (this.config.isDebug) {
        logger.warn('html2canvas 加载失败:', error);
      }
      return null;
    }
  }

  /**
   * 从CDN加载html2canvas
   */
  private async loadHtml2CanvasFromCDN(): Promise<any> {
    return new Promise((resolve, reject) => {
      // 检查是否已经加载
      if ((window as any).html2canvas) {
        resolve((window as any).html2canvas);
        return;
      }

      // 创建script标签加载资源
      const script = document.createElement('script');
      script.src = this.config.apiUrl + '/assets/js/html2canvas.min.js';
      script.onload = () => {
        if ((window as any).html2canvas) {
          resolve((window as any).html2canvas);
        } else {
          reject(new Error('html2canvas 加载失败'));
        }
      };
      script.onerror = () => {
        reject(new Error('无法从CDN加载html2canvas'));
      };
      document.head.appendChild(script);
    });
  }



  /**
   * 提交反馈
   */
  private async submitFeedback() {
    const feedbackTextarea = this.feedbackDialog?.querySelector('#bytedesk-feedback-text') as HTMLTextAreaElement;
    const feedbackText = feedbackTextarea?.value.trim() || '';

    if (!feedbackText) {
      alert('请填写反馈内容');
      feedbackTextarea?.focus();
      return;
    }

    // 收集选中的反馈类型
    const selectedTypes: string[] = [];
    const typeCheckboxes = this.feedbackDialog?.querySelectorAll('input[name="feedback-type"]:checked') as NodeListOf<HTMLInputElement>;
    if (typeCheckboxes) {
      typeCheckboxes.forEach((checkbox) => {
        selectedTypes.push(checkbox.value);
      });
    }

    // 检查是否必须选择反馈类型
    if (this.config.feedbackConfig?.requiredTypes && selectedTypes.length === 0) {
      alert('请至少选择一个问题类型');
      return;
    }

    // 获取提交按钮并设置加载状态
    const submitButton = this.feedbackDialog?.querySelector('.bytedesk-feedback-submit') as HTMLButtonElement;
    const originalSubmitText = submitButton?.textContent || '提交反馈';
    
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = '提交中...';
      submitButton.style.opacity = '0.6';
    }

    try {
      // 检查是否需要提交截图
      const submitScreenshotCheckbox = this.feedbackDialog?.querySelector('#bytedesk-submit-screenshot') as HTMLInputElement;
      const shouldSubmitScreenshot = submitScreenshotCheckbox?.checked !== false;
      
      let screenshotUrls: string[] = [];
      
      // 如果需要提交截图，先生成和上传截图
      if (shouldSubmitScreenshot) {
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 开始生成和上传截图');
        }
        
        if (submitButton) {
          submitButton.textContent = '正在生成截图...';
        }
        
        // 生成截图
        const screenshotUrl = await this.generateAndUploadScreenshot();
        if (screenshotUrl) {
          screenshotUrls.push(screenshotUrl);
          if (this.config.isDebug) {
            logger.debug('BytedeskWeb: 截图上传成功:', screenshotUrl);
          }
        }
        
        if (submitButton) {
          submitButton.textContent = '正在提交反馈...';
        }
      }
      
      // 构建反馈数据（统一数据结构）
      const feedbackData: FEEDBACK.FeedbackRequest = {
        selectedText: this.selectedText,
        ...(screenshotUrls.length > 0 && { images: screenshotUrls }), // 将截图URL放入images数组
        content: feedbackText,
        url: window.location.href,
        title: document.title,
        userAgent: navigator.userAgent,
        visitorUid: localStorage.getItem('bytedesk_uid') || '',
        orgUid: this.config.chatConfig?.org || '',
        ...(selectedTypes.length > 0 && { categoryNames: selectedTypes.join(',') }),
      };

      // 调用提交回调或提交到服务器
      if (this.config.feedbackConfig?.onSubmit) {
        // 如果有自定义回调，调用回调函数（现在类型完全匹配）
        this.config.feedbackConfig.onSubmit(feedbackData);
      } else {
        // 默认提交到服务器
        await this.submitFeedbackToServer(feedbackData);
      }

      // 显示成功消息
      this.showFeedbackSuccess();
      
      // 关闭对话框
      setTimeout(() => {
        this.hideFeedbackDialog();
      }, 2000);

    } catch (error) {
      logger.error('提交反馈失败:', error);
      alert('提交失败，请稍后重试');
    } finally {
      // 恢复提交按钮状态
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = originalSubmitText;
        submitButton.style.opacity = '1';
      }
    }
  }

  /**
   * 提交反馈到服务器
   */
  private async submitFeedbackToServer(feedbackData: FEEDBACK.FeedbackRequest) {
    try {
      const { submitFeedback } = await import('../apis/feedback');
      const response = await submitFeedback(feedbackData);
      
      if (this.config.isDebug) {
        logger.debug('反馈提交响应:', response);
      }
      
      return response;
    } catch (error) {
      logger.error('提交反馈到服务器失败:', error);
      throw error;
    }
  }

  /**
   * 显示反馈成功消息
   */
  private showFeedbackSuccess() {
    if (!this.feedbackDialog) return;

    const dialogContent = this.feedbackDialog.querySelector('div > div');
    if (!dialogContent) return;

    dialogContent.innerHTML = `
      <div style="text-align: center; padding: 40px 20px;">
        <div style="font-size: 48px; margin-bottom: 16px;">✅</div>
        <h3 style="margin: 0 0 12px 0; color: #28a745;">
          ${this.config.feedbackConfig?.successMessage || '反馈已提交，感谢您的意见！'}
        </h3>
        <div style="color: #666; font-size: 14px;">
          我们会认真处理您的反馈，不断改进产品体验
        </div>
      </div>
    `;
  }

  /**
   * 公共方法：显示反馈对话框
   */
  public showDocumentFeedback(selectedText?: string) {
    if (!this.config.feedbackConfig?.enabled) {
      logger.warn('文档反馈功能未启用');
      return;
    }

    if (selectedText) {
      this.selectedText = selectedText;
    }

    this.showFeedbackDialog();
  }

  /**
   * 公共方法：显示聊天窗口并自动发送选中的文本
   * @param text - 要自动发送的文本内容
   */
  public showChatAndSendText(text: string) {
    if (!text) {
      logger.warn('showChatAndSendText: text is empty');
      return;
    }

    this.showChat();

    // 使用重试机制发送消息到 iframe，确保 iframe 已加载完成
    const trySend = (retries: number) => {
      const iframe = this.window?.querySelector('iframe') as HTMLIFrameElement | null;
      if (iframe?.contentWindow) {
        iframe.contentWindow.postMessage(
          { type: POST_MESSAGE_AUTO_SEND_TEXT, content: text },
          '*'
        );
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: AUTO_SEND_TEXT 消息已发送到 iframe', text);
        }
      } else if (retries > 0) {
        if (this.config.isDebug) {
          logger.debug(`BytedeskWeb: iframe 尚未就绪，剩余重试次数: ${retries}`);
        }
        setTimeout(() => trySend(retries - 1), 500);
      } else {
        logger.warn('BytedeskWeb: 发送 AUTO_SEND_TEXT 失败，iframe 未就绪');
      }
    };

    // 延迟 800ms 后开始尝试发送，给 iframe 加载留出时间
    setTimeout(() => trySend(15), 800);
  }

  /**
   * 公共方法：重新初始化反馈功能
   */
  public reinitFeedbackFeature() {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 重新初始化反馈功能');
    }
    // 先销毁现有的反馈功能
    this.destroyFeedbackFeature();
    // 重新初始化
    this.initFeedbackFeature();
  }

  /**
   * 公共方法：强制初始化反馈功能（用于调试）
   */
  public forceInitFeedbackFeature() {
    logger.debug('BytedeskWeb: 强制初始化反馈功能被调用');
    logger.debug('BytedeskWeb: 当前配置:', this.config.feedbackConfig);
    logger.debug('BytedeskWeb: isDebug:', this.config.isDebug);
    
    // 确保配置是启用的
    if (!this.config.feedbackConfig) {
      logger.debug('BytedeskWeb: 创建默认反馈配置');
      this.config.feedbackConfig = {
        enabled: true,
        trigger: 'selection',
        showOnSelection: true,
        selectionText: '📝 文档反馈',
        dialogTitle: '提交意见反馈',
        placeholder: '请详细描述您发现的问题、改进建议或其他意见...',
        submitText: '提交反馈',
        cancelText: '取消',
        successMessage: '感谢您的反馈！我们会认真处理您的意见。',
      };
    }
    
    if (!this.config.feedbackConfig.enabled) {
      logger.debug('BytedeskWeb: 启用反馈配置');
      this.config.feedbackConfig.enabled = true;
    }
    
    logger.debug('BytedeskWeb: 销毁现有反馈功能');
    this.destroyFeedbackFeature();
    
    logger.debug('BytedeskWeb: 重新初始化反馈功能');
    this.initFeedbackFeature();
    
    logger.debug('BytedeskWeb: 强制初始化完成，检查结果:');
    logger.debug('- showDocumentFeedback方法存在:', typeof this.showDocumentFeedback === 'function');
    logger.debug('- testTextSelection方法存在:', typeof this.testTextSelection === 'function');
    logger.debug('- 反馈提示框存在:', !!this.feedbackTooltip);
    logger.debug('- 反馈对话框存在:', !!this.feedbackDialog);
    logger.debug('- 反馈提示框DOM存在:', !!document.querySelector('[data-bytedesk-feedback="tooltip"]'));
    logger.debug('- 反馈对话框DOM存在:', !!document.querySelector('[data-bytedesk-feedback="dialog"]'));
    
    // 返回初始化状态
    return {
      success: !!(this.feedbackTooltip && this.feedbackDialog),
      methods: {
        showDocumentFeedback: typeof this.showDocumentFeedback === 'function',
        testTextSelection: typeof this.testTextSelection === 'function'
      },
      elements: {
        tooltip: !!this.feedbackTooltip,
        dialog: !!this.feedbackDialog,
        tooltipDOM: !!document.querySelector('[data-bytedesk-feedback="tooltip"]'),
        dialogDOM: !!document.querySelector('[data-bytedesk-feedback="dialog"]')
      }
    };
  }

  /**
   * 公共方法：测试文本选择功能
   */
  public testTextSelection(text: string = '测试选中文字') {
    if (this.config.isDebug) {
      logger.debug('BytedeskWeb: 测试文本选择功能，模拟选中文字:', `"${text}"`);
    }
    
    this.selectedText = text;
    
    // 创建一个模拟的文本选择
    try {
      const testElement = document.createElement('div');
      testElement.textContent = text;
      testElement.style.cssText = `
        position: absolute;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        padding: 20px;
        background: #f0f0f0;
        border: 2px dashed #ccc;
        border-radius: 8px;
        font-size: 16px;
        z-index: 1000;
        pointer-events: none;
      `;
      document.body.appendChild(testElement);
      
      // 创建选择范围
      const range = document.createRange();
      range.selectNodeContents(testElement);
      
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
        
        if (this.config.isDebug) {
          logger.debug('BytedeskWeb: 已创建模拟文本选择');
        }
        
        // 显示提示框
        if (this.feedbackTooltip) {
          this.showFeedbackTooltip();
        } else {
          logger.error('BytedeskWeb: 反馈提示框不存在，无法测试');
        }
        
        // 5秒后清理
        setTimeout(() => {
          if (selection) {
            selection.removeAllRanges();
          }
          if (document.body.contains(testElement)) {
            document.body.removeChild(testElement);
          }
          this.hideFeedbackTooltip();
        }, 5000);
      }
    } catch (error) {
      logger.error('BytedeskWeb: 创建测试选择失败:', error);
    }
  }

  /**
   * 公共方法：获取调试信息
   */
  public getDebugInfo() {
    return {
      config: this.config,
      feedbackConfig: this.config.feedbackConfig,
      feedbackTooltip: !!this.feedbackTooltip,
      feedbackDialog: !!this.feedbackDialog,
      selectedText: this.selectedText,
      methods: {
        showDocumentFeedback: typeof this.showDocumentFeedback,
        testTextSelection: typeof this.testTextSelection,
        forceInitFeedbackFeature: typeof this.forceInitFeedbackFeature
      }
    };
  }

  /**
   * 公共方法：销毁反馈功能
   */
  private destroyFeedbackFeature() {
    if (this.feedbackTooltip) {
      this.feedbackTooltip.remove();
      this.feedbackTooltip = null;
    }

    if (this.feedbackDialog) {
      this.feedbackDialog.remove();
      this.feedbackDialog = null;
    }

    this.selectedText = '';
  }
}
