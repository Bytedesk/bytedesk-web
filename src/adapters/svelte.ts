/*
 * @Author: jackning 270580156@qq.com
 * @Date: 2024-12-28 15:08:00
 * @LastEditors: jackning 270580156@qq.com
 * @LastEditTime: 2026-08-08 22:00:00
 * @Description: bytedesk.com https://github.com/Bytedesk/bytedesk
 *   Please be aware of the BSL license restrictions before installing Bytedesk IM – 
 *  selling, reselling, or hosting Bytedesk IM as a service is a breach of the terms and automatically terminates your rights under the license. 
 *  仅支持企业内部员工自用，严禁私自用于销售、二次销售或者部署SaaS方式销售 
 *  Business Source License 1.1: https://github.com/Bytedesk/bytedesk/blob/main/LICENSE 
 *  contact: 270580156@qq.com 
 *  联系：270580156@qq.com
 * Copyright (c) 2024 by bytedesk.com, All Rights Reserved. 
 */
import { onMount, onDestroy } from 'svelte';
import { init, addMessages, getLocaleFromNavigator } from 'svelte-i18n';
import BytedeskWeb from '../main';
import type { BytedeskConfig } from '../types';
import { messages } from '../locales';
import logger from '../utils/logger';

// 初始化 i18n
Object.entries(messages).forEach(([locale, msgs]) => {
  addMessages(locale, msgs);
});

init({
  fallbackLocale: 'en',
  initialLocale: getLocaleFromNavigator()
});

const getContainerIdentity = (container: BytedeskConfig['container']) => {
  if (typeof container === 'string') {
    return container;
  }
  if (container instanceof HTMLElement) {
    return container;
  }
  return null;
};

// 全局单例实例
let globalBytedeskInstance: BytedeskWeb | null = null;
let activeComponentCount = 0;
let globalInstanceMode: BytedeskConfig['mode'] = 'floating';
let globalInstanceContainer: string | HTMLElement | null = null;
let globalInstanceInlineConfig: BytedeskConfig['inlineConfig'] | undefined = undefined;
// SDK 实例当前的显示模式（原地切换后同步）。优先于宿主传入的 mode，
// 避免宿主 update() 时把实例的 mode 覆盖回去（导致切换失效）。
let globalDesiredMode: BytedeskConfig['mode'] | undefined = undefined;

// 是否为“宿主容器内嵌”模式：窗口挂在宿主提供的容器里，切换到/自该模式需要重建实例（跨容器移动 iframe）
const isContainerInlineMode = (mode: BytedeskConfig['mode'] | undefined, inlineConfig: BytedeskConfig['inlineConfig']) =>
  mode === 'inline' && inlineConfig?.mode !== 'fixed-right';

export const BytedeskSvelte = (node: HTMLElement, config: BytedeskConfig & { locale?: string }) => {
  logger.debug('config', config, node);

  const setupInstance = (cfg: BytedeskConfig & { locale?: string }) => {
    // 实例当前的显示模式优先（原地切换后同步），避免宿主 cfg 未变化时把 mode 覆盖回去
    const resolvedMode = globalDesiredMode ?? cfg.mode;
    const shouldUseHostContainer = isContainerInlineMode(resolvedMode, cfg.inlineConfig);
    const effectiveConfig = shouldUseHostContainer
      ? { ...cfg, mode: resolvedMode, container: cfg.container || node }
      : { ...cfg, mode: resolvedMode };

    const fullConfig = {
      ...effectiveConfig,
      locale: cfg.locale || getLocaleFromNavigator() || 'zh-cn',
      // 始终包装 onToggleViewMode：SDK 已在回调前原地完成切换，这里只同步适配器全局状态
      onToggleViewMode: (nextMode: 'floating' | 'inline') => {
        globalDesiredMode = nextMode;
        globalInstanceMode = nextMode;
        cfg.onToggleViewMode?.(nextMode);
      },
    };

    const nextMode = fullConfig.mode || 'floating';
    const nextContainerIdentity = getContainerIdentity(fullConfig.container);
    // 仅当“宿主容器内嵌”的容器身份变化时才需要销毁重建；
    // floating <-> fixed-right 的变化交给 setConfig 原地切换（复用 iframe，不重载页面）
    const mustRecreate = !!globalBytedeskInstance && (
      isContainerInlineMode(globalInstanceMode, globalInstanceInlineConfig) !== isContainerInlineMode(nextMode, cfg.inlineConfig) ||
      (isContainerInlineMode(nextMode, cfg.inlineConfig) && globalInstanceContainer !== nextContainerIdentity)
    );

    if (mustRecreate) {
      globalBytedeskInstance!.destroy();
      globalBytedeskInstance = null;
      delete (window as any).bytedesk;
    }

    globalInstanceMode = nextMode;
    globalInstanceContainer = nextContainerIdentity;
    globalInstanceInlineConfig = cfg.inlineConfig;

    if (!globalBytedeskInstance) {
      globalBytedeskInstance = new BytedeskWeb(fullConfig);
      (window as any).bytedesk = globalBytedeskInstance;
      globalBytedeskInstance.init();
    } else {
      (window as any).bytedesk = globalBytedeskInstance;
      globalBytedeskInstance.setConfig(fullConfig, { replaceChatConfig: true, replaceTabsConfig: true });
    }
  };

  onMount(() => {
    activeComponentCount++;
    setupInstance(config);
  });

  onDestroy(() => {
    activeComponentCount--;

    if (activeComponentCount <= 0) {
      setTimeout(() => {
        if (globalBytedeskInstance && activeComponentCount <= 0) {
          globalBytedeskInstance.destroy();
          globalBytedeskInstance = null;
          globalInstanceMode = 'floating';
          globalInstanceContainer = null;
          globalInstanceInlineConfig = undefined;
          globalDesiredMode = undefined;
          delete (window as any).bytedesk;
          activeComponentCount = 0;
        }
      }, 100);
    }
  });

  return {
    update(nextConfig: BytedeskConfig & { locale?: string }) {
      setupInstance(nextConfig);
    },
    destroy() {
      // Cleanup handled by onDestroy
    }
  };
}; 