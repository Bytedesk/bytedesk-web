/*
 * @Author: jackning 270580156@qq.com
 * @Date: 2024-12-28 12:37:57
 * @LastEditors: jackning 270580156@qq.com
 * @LastEditTime: 2025-01-22 14:46:25
 * @Description: bytedesk.com https://github.com/Bytedesk/bytedesk
 *   Please be aware of the BSL license restrictions before installing Bytedesk IM – 
 *  selling, reselling, or hosting Bytedesk IM as a service is a breach of the terms and automatically terminates your rights under the license. 
 *  仅支持企业内部员工自用，严禁私自用于销售、二次销售或者部署SaaS方式销售 
 *  Business Source License 1.1: https://github.com/Bytedesk/bytedesk/blob/main/LICENSE 
 *  contact: 270580156@qq.com 
 *  联系：270580156@qq.com
 * Copyright (c) 2024 by bytedesk.com, All Rights Reserved. 
 */
import { useEffect, useRef } from 'react';
import { IntlProvider } from 'react-intl';
import BytedeskWeb from '../main';
import type { BytedeskConfig } from '../types';
import { messages } from '../locales';

interface BytedeskReactProps extends BytedeskConfig {
  onInit?: () => void;
}

const getContainerIdentity = (container: BytedeskConfig['container']) => {
  if (typeof container === 'string') {
    return container;
  }

  if (container instanceof HTMLElement) {
    return container;
  }

  return null;
};

const normalizeConfigValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(normalizeConfigValue);
  }

  if (typeof value === 'function') {
    return value.toString();
  }

  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        result[key] = normalizeConfigValue((value as Record<string, unknown>)[key]);
        return result;
      }, {});
  }

  return value;
};

const createConfigSignature = (config: BytedeskConfig) => JSON.stringify(normalizeConfigValue(config));

export const BytedeskReact = ({ locale = 'zh-cn', ...props }: BytedeskReactProps) => {
  return (
    <IntlProvider 
      messages={messages[locale as keyof typeof messages] as any} 
      locale={locale}
      defaultLocale="zh-cn"
    >
      <BytedeskComponent {...props} locale={locale} />
    </IntlProvider>
  );
};

// 全局单例实例
let globalBytedeskInstance: BytedeskWeb | null = null;
let activeComponentCount = 0;
let globalInstanceMode: BytedeskConfig['mode'] = 'floating';
let globalInstanceContainer: string | HTMLElement | null = null;
let globalInstanceInlineConfig: BytedeskConfig['inlineConfig'] | undefined = undefined;
// SDK 实例当前的显示模式（由原地切换或宿主 prop 变更后同步）。
// 优先于宿主传入的 mode，确保适配器与 SDK 实例的 mode 始终一致，
// 避免宿主重渲染时通过 setConfig 把实例的 mode 覆盖回去（导致切换失效）。
let globalDesiredMode: BytedeskConfig['mode'] | undefined = undefined;

// 是否为“宿主容器内嵌”模式：窗口挂在宿主提供的容器里，切换到/自该模式需要重建实例（跨容器移动 iframe）
const isContainerInlineMode = (mode: BytedeskConfig['mode'] | undefined, inlineConfig: BytedeskConfig['inlineConfig']) =>
  mode === 'inline' && inlineConfig?.mode !== 'fixed-right';

const BytedeskComponent = (props: BytedeskReactProps) => {
  const bytedeskRef = useRef<BytedeskWeb | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const didCallInitRef = useRef(false);
  const { onInit, ...config } = props;
  const configSignature = createConfigSignature(config);

  useEffect(() => {
    // 实例当前的显示模式：原地切换后覆盖宿主传入的 mode
    const resolvedMode = globalDesiredMode ?? config.mode;
    const shouldUseHostContainer = isContainerInlineMode(resolvedMode, config.inlineConfig);
    // 构建实际生效的配置：固定 mode 为 resolvedMode；始终包装 onToggleViewMode 以同步适配器全局状态
    //（SDK 在调用回调前已原地完成切换，宿主回调只负责同步自身 UI）
    const effectiveConfig: BytedeskConfig = {
      ...config,
      mode: resolvedMode,
      ...(shouldUseHostContainer
        ? { container: config.container || containerRef.current || undefined }
        : {}),
      onToggleViewMode: (nextMode: 'floating' | 'inline') => {
        globalDesiredMode = nextMode;
        globalInstanceMode = nextMode;
        config.onToggleViewMode?.(nextMode);
      },
    };
    const nextMode = effectiveConfig.mode || 'floating';
    const nextContainerIdentity = getContainerIdentity(effectiveConfig.container);
    // 仅当“宿主容器内嵌”的容器身份变化时才需要销毁重建；
    // floating <-> fixed-right 的变化交给 setConfig 原地切换（复用 iframe，不重载页面）
    const mustRecreate = !!globalBytedeskInstance && (
      isContainerInlineMode(globalInstanceMode, globalInstanceInlineConfig) !== isContainerInlineMode(nextMode, config.inlineConfig) ||
      (isContainerInlineMode(nextMode, config.inlineConfig) && globalInstanceContainer !== nextContainerIdentity)
    );

    activeComponentCount++;

    if (mustRecreate) {
      globalBytedeskInstance!.destroy();
      globalBytedeskInstance = null;
      delete (window as any).bytedesk;
    }

    if (!globalBytedeskInstance) {
      globalBytedeskInstance = new BytedeskWeb(effectiveConfig);
      globalInstanceMode = nextMode;
      globalInstanceContainer = nextContainerIdentity;
      globalInstanceInlineConfig = config.inlineConfig;
      bytedeskRef.current = globalBytedeskInstance;
      (window as any).bytedesk = globalBytedeskInstance;

      globalBytedeskInstance.init().then(() => {
        didCallInitRef.current = true;
        onInit?.();
      }).catch((error) => {
        console.error('BytedeskWeb 初始化失败:', error);
        didCallInitRef.current = true;
        onInit?.();
      });
    } else {
      globalInstanceMode = nextMode;
      globalInstanceContainer = nextContainerIdentity;
      globalInstanceInlineConfig = config.inlineConfig;
      bytedeskRef.current = globalBytedeskInstance;
      (window as any).bytedesk = globalBytedeskInstance;
      globalBytedeskInstance.setConfig(effectiveConfig, { replaceChatConfig: true, replaceTabsConfig: true });

      if (!didCallInitRef.current) {
        didCallInitRef.current = true;
        onInit?.();
      }
    }

    return () => {
      activeComponentCount--;
      // console.log('BytedeskReact: 组件卸载，当前活跃组件数:', activeComponentCount);
      bytedeskRef.current = null;
      
      // 如果没有活跃组件了，清理全局实例
      if (activeComponentCount <= 0) {
        // console.log('BytedeskReact: 没有活跃组件，清理全局实例');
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
    };
  }, [configSignature]);

  if ((globalDesiredMode ?? config.mode) === 'inline' && config.inlineConfig?.mode !== 'fixed-right') {
    return (
      <div
        ref={containerRef}
        style={{
          width: '100%',
          height: '100%',
          minHeight: '400px',
          position: 'relative',
          overflow: 'hidden',
        }}
      />
    );
  }

  return null;
}; 