// 参考admin/visitor的 getConfigProperties 实现：
// 从服务器加载配置（标题/logo等），优先读缓存，后台刷新后通过 'config-updated' 事件通知更新
import { demoApiUrl } from './env';

const CONFIG_PROPERTIES_STORAGE_KEY = 'bytedesk-react-demo-config-properties';

export interface ServerCustomConfig {
  enabled?: boolean;
  name?: string;
  logo?: string;
  favicon?: string;
  description?: string;
}

export interface ServerConfigProperties {
  version?: string;
  custom?: ServerCustomConfig;
}

interface HttpResult {
  code?: number;
  message?: string;
  data?: ServerConfigProperties;
}

export function updateDocumentTitle(title?: string, defaultTitle = '') {
  document.title = title || defaultTitle;
}

export function setFavicon(url: string) {
  let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");

  if (!link) {
    link = document.createElement('link');
    link.type = 'image/x-icon';
    link.rel = 'shortcut icon';
    document.getElementsByTagName('head')[0].appendChild(link);
  }

  link.href = url;
}

export function getCachedConfigProperties(): ServerConfigProperties | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const cached = window.localStorage.getItem(CONFIG_PROPERTIES_STORAGE_KEY);
  if (!cached) {
    return null;
  }

  try {
    return JSON.parse(cached) as ServerConfigProperties;
  } catch (error) {
    console.error('Error parsing cached config:', error);
    return null;
  }
}

async function queryConfigProperties(): Promise<HttpResult> {
  const response = await fetch(`${demoApiUrl}/config/bytedesk/properties`, {
    method: 'GET',
    headers: { 'Content-Type': 'application/json;charset=UTF-8' }
  });

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  return (await response.json()) as HttpResult;
}

export async function getConfigProperties(): Promise<ServerConfigProperties | null> {
  // 先返回本地缓存，同时异步请求最新配置
  const cachedConfig = getCachedConfigProperties();

  queryConfigProperties()
    .then((response) => {
      if (response.code === 200 && response.data) {
        window.localStorage.setItem(
          CONFIG_PROPERTIES_STORAGE_KEY,
          JSON.stringify(response.data)
        );

        // 触发自定义事件，通知应用配置已更新
        window.dispatchEvent(
          new CustomEvent('config-updated', { detail: { config: response.data } })
        );
      }
    })
    .catch((error) => {
      console.error('Error fetching config from server:', error);
    });

  return cachedConfig;
}
