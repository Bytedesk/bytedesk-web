/*
 * @Author: jackning 270580156@qq.com
 * @Date: 2024-12-28 12:41:30
 * @LastEditors: jackning 270580156@qq.com
 * @LastEditTime: 2025-06-21 10:31:27
 * @Description: bytedesk.com https://github.com/Bytedesk/bytedesk
 *   Please be aware of the BSL license restrictions before installing Bytedesk IM – 
 *  selling, reselling, or hosting Bytedesk IM as a service is a breach of the terms and automatically terminates your rights under the license. 
 *  仅支持企业内部员工自用，严禁私自用于销售、二次销售或者部署SaaS方式销售 
 *  Business Source License 1.1: https://github.com/Bytedesk/bytedesk/blob/main/LICENSE 
 *  contact: 270580156@qq.com 
 *  联系：270580156@qq.com
 * Copyright (c) 2024 by bytedesk.com, All Rights Reserved. 
 */
import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useState, useCallback, useRef } from 'react';
import { App as AntdApp, Avatar, Button, ConfigProvider, Dropdown, Layout, Spin, theme as antdTheme, type MenuProps } from 'antd';
import packageJson from '../package.json';

// import FlightBookingDemo from './pages/FlightBookingDemo';
// @ts-ignore
import type { Language, Theme as BytedeskTheme } from '@bytedesk/web/types';
import {
  getConfigProperties,
  setFavicon,
  updateDocumentTitle,
  type ServerConfigProperties
} from './utils/serverConfig';
import { getLocaleMessages, type LocaleMessages } from './locales';
import { isDevDemo } from './utils/env';
import { DEMO_ANONYMOUS_AVATAR_TEXT, DEMO_ANONYMOUS_KEY, DEMO_USER_PRESETS, type DemoUserKey, type DemoUserMenuKey, type DemoUserProfile } from './types/demo-user';
import {
  CHAT_PROFILE_STORAGE_KEY,
  DEMO_CHAT_PROFILES,
  DEMO_CHAT_PROFILE_KEYS,
  getChatProfileLabel,
  type ChatProfileKey,
  type DemoChatProfile
} from './types/chat-profile';

const BasicDemo = lazy(() => import('./pages/BasicDemo'));
const BasicDemoPreview = lazy(() => import('./pages/BasicDemoPreview'));
const GoodsInfoDemo = lazy(() => import('./pages/GoodsInfoDemo'));
const OrderInfoDemo = lazy(() => import('./pages/OrderInfoDemo'));
const TicketDemo = lazy(() => import('./pages/TicketDemo'));
const RatingDemo = lazy(() => import('./pages/RatingDemo'));
const PlatformDemo = lazy(() => import('./pages/PlatformDemo'));
const ThreadHistoryDemo = lazy(() => import('./pages/ThreadHistoryDemo'));
const UnreadCountDemo = lazy(() => import('./pages/UnreadCountDemo'));
const UserInfoDemo = lazy(() => import('./pages/UserInfoDemo'));
const VipLevelDemo = lazy(() => import('./pages/VipLevelDemo'));
const CallCenterDemo = lazy(() => import('./pages/CallCenterDemo'));
const DigitalHumanDemo = lazy(() => import('./pages/DigitalHumanDemo'));
const WebrtcDemo = lazy(() => import('./pages/WebrtcDemo'));
const ProactiveDemo = lazy(() => import('./pages/ProactiveDemo'));
const VoiceAgentDemo = lazy(() => import('./pages/VoiceAgentDemo'));
const DocFeedbackDemo = lazy(() => import('./pages/DocFeedbackDemo'));
const HelpcenterDemo = lazy(() => import('./pages/HelpcenterDemo'));

type DemoLocale = keyof LocaleMessages['common']['languageOptions'];
type ThemeMode = keyof LocaleMessages['common']['themeOptions'];
type ResolvedThemeMode = Exclude<ThemeMode, 'system'>;

const LANGUAGE_LIST: DemoLocale[] = ['en', 'zh-cn', 'zh-tw', 'ja-jp', 'ko-kr', 'vi-vn', 'ms-my', 'es-es', 'fr-fr', 'th-th'];
const THEME_LIST: ThemeMode[] = ['light', 'dark', 'system'];
const DEFAULT_LOCALE: DemoLocale = 'zh-cn';

const THEME_STORAGE_KEY = 'bytedesk-react-demo-theme';
const USER_STORAGE_KEY = 'bytedesk-react-demo-user';
const USER_ANONYMOUS_STORAGE_KEY = 'bytedesk-react-demo-user-anonymous';
const isBrowser = typeof window !== 'undefined';
const APP_VERSION = packageJson.version;

const isDemoLocale = (value: string | null): value is DemoLocale => {
  return !!value && LANGUAGE_LIST.includes(value as DemoLocale);
};

const getLocaleFromSearch = (search: string): DemoLocale | null => {
  const lang = new URLSearchParams(search).get('lang');
  return isDemoLocale(lang) ? lang : null;
};

const getInitialLocale = (): DemoLocale => {
  if (!isBrowser) {
    return DEFAULT_LOCALE;
  }
  return getLocaleFromSearch(window.location.search) ?? DEFAULT_LOCALE;
};

const getSearchWithLocale = (search: string, locale: DemoLocale): string => {
  const params = new URLSearchParams(search);
  params.set('lang', locale);
  return `?${params.toString()}`;
};

const getStoredThemeMode = (): ThemeMode => {
  if (!isBrowser) {
    return 'light';
  }
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
  if (stored && ['light', 'dark', 'system'].includes(stored)) {
    return stored;
  }
  return 'light';
};

const getStoredUserKey = (): DemoUserKey => {
  if (!isBrowser) {
    return 'user1';
  }
  const stored = window.localStorage.getItem(USER_STORAGE_KEY) as DemoUserKey | null;
  if (stored && (Object.keys(DEMO_USER_PRESETS) as DemoUserKey[]).includes(stored)) {
    return stored;
  }
  return 'user1';
};

const getStoredAnonymousMode = (): boolean => {
  if (!isBrowser) {
    return false;
  }
  return window.localStorage.getItem(USER_ANONYMOUS_STORAGE_KEY) === 'true';
};

const getStoredChatProfileKey = (): ChatProfileKey => {
  if (!isBrowser) {
    return 'robot';
  }
  const stored = window.localStorage.getItem(CHAT_PROFILE_STORAGE_KEY) as ChatProfileKey | null;
  if (stored && DEMO_CHAT_PROFILE_KEYS.includes(stored)) {
    return stored;
  }
  return 'robot';
};

const useSystemTheme = (): ResolvedThemeMode => {
  const getPreference = () => {
    if (!isBrowser) {
      return 'light';
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };

  const [systemTheme, setSystemTheme] = useState<ResolvedThemeMode>(getPreference);

  useEffect(() => {
    if (!isBrowser) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const updateTheme = (event: MediaQueryList | MediaQueryListEvent) => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };

    updateTheme(mediaQuery);

    if (mediaQuery.addEventListener) {
      const listener = (event: MediaQueryListEvent) => updateTheme(event);
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }

    const legacyListener = (event: MediaQueryListEvent) => updateTheme(event);
    mediaQuery.addListener?.(legacyListener);
    return () => mediaQuery.removeListener?.(legacyListener);
  }, []);

  return systemTheme;
};

const DEMO_PAGE_TITLES: Record<DemoLocale, string> = {
  en: 'Bytedesk ReactDemo',
  'zh-cn': '微语 ReactDemo',
  'zh-tw': '微語 ReactDemo',
  'ja-jp': 'Bytedesk Reactデモ',
  'ko-kr': 'Bytedesk React데모',
  'vi-vn': 'Bản demo React Bytedesk',
  'ms-my': 'Demo React Bytedesk',
  'es-es': 'Demo de React de Bytedesk',
  'fr-fr': 'Démo React Bytedesk',
  'th-th': 'เดโม React Bytedesk'
};

function App() {
  return (
    <Router basename="/reactdemo">
      <ThemedRouterApp />
    </Router>
  );
}

function RouteFallback() {
  return (
    <div
      style={{
        minHeight: 'calc(100vh - 132px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <Spin size="large" />
    </div>
  );
}

function ThemedRouterApp() {
  const location = useLocation();
  const navigate = useNavigate();
  const [themeMode, setThemeMode] = useState<ThemeMode>(getStoredThemeMode);
  const [activeUserKey, setActiveUserKey] = useState<DemoUserKey>(getStoredUserKey);
  const [isAnonymousMode, setIsAnonymousMode] = useState<boolean>(getStoredAnonymousMode);
  const [chatProfileKey, setChatProfileKey] = useState<ChatProfileKey>(getStoredChatProfileKey);
  const [isInlineDemoVisible, setIsInlineDemoVisible] = useState(false);
  const didSyncVisitorIdentityRef = useRef(false);
  const systemTheme = useSystemTheme();
  const locale = useMemo<DemoLocale>(() => {
    if (!isBrowser) {
      return DEFAULT_LOCALE;
    }
    return getLocaleFromSearch(location.search) ?? getInitialLocale();
  }, [location.search]);
  const resolvedTheme: ResolvedThemeMode = themeMode === 'system' ? systemTheme : themeMode;

  const handleLocaleChange = useCallback((nextLocale: DemoLocale) => {
    if (nextLocale === locale) {
      return;
    }

    navigate(
      {
        pathname: location.pathname,
        search: getSearchWithLocale(location.search, nextLocale)
      },
      { replace: true }
    );
  }, [locale, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (isBrowser) {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    }
  }, [themeMode]);

  useEffect(() => {
    if (isBrowser) {
      window.localStorage.setItem(USER_STORAGE_KEY, activeUserKey);
    }
  }, [activeUserKey]);

  useEffect(() => {
    if (isBrowser) {
      window.localStorage.setItem(USER_ANONYMOUS_STORAGE_KEY, String(isAnonymousMode));
    }
  }, [isAnonymousMode]);

  useEffect(() => {
    if (!isBrowser) {
      return;
    }

    if (!didSyncVisitorIdentityRef.current) {
      didSyncVisitorIdentityRef.current = true;
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      const bytedesk = (window as any).bytedesk as {
        resetAnonymousVisitor?: () => void;
        initVisitor?: () => Promise<unknown>;
      } | undefined;

      if (!bytedesk?.initVisitor) {
        return;
      }

      if (isAnonymousMode) {
        bytedesk.resetAnonymousVisitor?.();
      }

      bytedesk.initVisitor().catch((error: unknown) => {
        console.warn('Bytedesk visitor identity sync failed:', error);
      });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [activeUserKey, isAnonymousMode]);

  useEffect(() => {
    if (isBrowser) {
      window.localStorage.setItem(CHAT_PROFILE_STORAGE_KEY, chatProfileKey);
    }
  }, [chatProfileKey]);

  const messages = useMemo(() => getLocaleMessages(locale as Language), [locale]);

  // 从服务器加载配置（标题/logo等），参考admin/visitor的 getConfig 实现
  const [serverConfig, setServerConfig] = useState<ServerConfigProperties | null>(null);
  const defaultPageTitle = DEMO_PAGE_TITLES[locale] || DEMO_PAGE_TITLES['zh-cn'];

  useEffect(() => {
    if (!isBrowser) {
      return;
    }

    let cancelled = false;

    const handleConfigUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ config: ServerConfigProperties }>).detail;
      if (!cancelled && detail?.config) {
        setServerConfig(detail.config);
      }
    };

    // 优先读缓存，后台拉取最新配置后通过 config-updated 事件刷新
    getConfigProperties()
      .then((config) => {
        if (!cancelled && config) {
          setServerConfig(config);
        }
      })
      .catch((error) => {
        console.error('Error loading config:', error);
      });

    window.addEventListener('config-updated', handleConfigUpdate);

    return () => {
      cancelled = true;
      window.removeEventListener('config-updated', handleConfigUpdate);
    };
  }, []);

  // 应用服务器配置到浏览器tab标题/favicon；未启用或加载失败时回退默认标题（随语言切换）
  useEffect(() => {
    if (!isBrowser) {
      return;
    }

    const custom = serverConfig?.custom;
    if (custom?.enabled) {
      const faviconUrl = (custom.favicon || custom.logo || '').trim();
      if (faviconUrl.startsWith('http://') || faviconUrl.startsWith('https://')) {
        setFavicon(faviconUrl);
      }

      if (custom.name && custom.name.length > 0) {
        updateDocumentTitle(custom.name);
        return;
      }
    }

    updateDocumentTitle(defaultPageTitle);
  }, [serverConfig, defaultPageTitle]);

  const languageOptions = useMemo(() => (
    LANGUAGE_LIST.map((code) => ({
      value: code,
      label: messages.common.languageOptions[code]
    }))
  ), [messages]);

  const themeOptions = useMemo(() => (
    THEME_LIST.map((mode) => ({
      value: mode,
      label: messages.common.themeOptions[mode]
    }))
  ), [messages]);

  const themeConfig = useMemo(() => ({
    algorithm: resolvedTheme === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorBgLayout: resolvedTheme === 'dark' ? '#030712' : '#f5f5f5'
    }
  }), [resolvedTheme]);

  const activeUserProfile = useMemo<DemoUserProfile>(() => {
    const preset = DEMO_USER_PRESETS[activeUserKey];
    return {
      key: activeUserKey,
      visitorUid: preset.visitorUid,
      avatar: preset.avatar,
      nickname: messages.pages.userInfoDemo.users[activeUserKey],
      sipExtension: preset.sipExtension
    };
  }, [activeUserKey, messages]);

  const selectedChatProfile = useMemo<DemoChatProfile>(
    () => DEMO_CHAT_PROFILES[chatProfileKey],
    [chatProfileKey]
  );

  useEffect(() => {
    if (location.pathname !== '/') {
      setIsInlineDemoVisible(false);
    }
  }, [location.pathname]);

  if (location.pathname === '/preview/basic') {
    return (
      <ConfigProvider theme={themeConfig} componentSize="middle">
        <AntdApp>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/preview/basic" element={<BasicDemoPreview />} />
            </Routes>
          </Suspense>
        </AntdApp>
      </ConfigProvider>
    );
  }

  return (
    <ConfigProvider theme={themeConfig} componentSize="middle">
      <AntdApp>
        <AppLayout
          locale={locale}
          messages={messages}
          languageOptions={languageOptions}
          themeOptions={themeOptions}
          themeMode={themeMode}
          resolvedTheme={resolvedTheme}
          activeUserKey={activeUserKey}
          activeUserProfile={activeUserProfile}
          isAnonymousMode={isAnonymousMode}
          isInlineDemoVisible={isInlineDemoVisible}
          selectedChatProfile={selectedChatProfile}
          onInlineDemoVisibilityChange={setIsInlineDemoVisible}
          onLocaleChange={handleLocaleChange}
          onThemeChange={setThemeMode}
          onActiveUserChange={setActiveUserKey}
          onAnonymousModeChange={setIsAnonymousMode}
          onChatProfileChange={setChatProfileKey}
        />
      </AntdApp>
    </ConfigProvider>
  );
}

interface AppLayoutProps {
  locale: DemoLocale;
  themeMode: ThemeMode;
  resolvedTheme: ResolvedThemeMode;
  activeUserKey: DemoUserKey;
  activeUserProfile: DemoUserProfile;
  isAnonymousMode: boolean;
  isInlineDemoVisible: boolean;
  selectedChatProfile: DemoChatProfile;
  messages: LocaleMessages;
  languageOptions: { value: DemoLocale; label: string }[];
  themeOptions: { value: ThemeMode; label: string }[];
  onInlineDemoVisibilityChange: (visible: boolean) => void;
  onLocaleChange: (nextLocale: DemoLocale) => void;
  onThemeChange: (nextTheme: ThemeMode) => void;
  onActiveUserChange: (nextUser: DemoUserKey) => void;
  onAnonymousModeChange: (nextMode: boolean) => void;
  onChatProfileChange: (nextProfileKey: ChatProfileKey) => void;
}

type NavLinkItem =
  | { label: string; path: string; external?: false }
  | { label: string; href: string; external: true };

function AppLayout({
  locale,
  themeMode,
  resolvedTheme,
  activeUserKey,
  activeUserProfile,
  isAnonymousMode,
  isInlineDemoVisible,
  selectedChatProfile,
  messages,
  languageOptions,
  themeOptions,
  onInlineDemoVisibilityChange,
  onLocaleChange,
  onThemeChange,
  onActiveUserChange,
  onAnonymousModeChange,
  onChatProfileChange
}: AppLayoutProps) {
  const { message: messageApi } = AntdApp.useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const { token } = antdTheme.useToken();
  const isDebugMode = isDevDemo;

  const navLinks = useMemo<NavLinkItem[]>(() => ([
    { path: '/', label: messages.nav.basicDemo },
    { path: '/userInfo', label: messages.nav.userInfoDemo },
    { path: '/vipLevel', label: messages.nav.vipLevelDemo },
    { path: '/goodsInfo', label: messages.nav.goodsInfoDemo },
    { path: '/orderInfo', label: messages.nav.orderInfoDemo },
    { path: '/ticket', label: messages.nav.ticketDemo },
    { path: '/rating', label: messages.nav.ratingDemo },
    { path: '/platform', label: messages.nav.platformDemo },
    { path: '/proactive', label: messages.nav.proactiveDemo },
    { path: '/webrtcDemo', label: messages.nav.webrtcDemo },
    { path: '/unreadCount', label: messages.nav.unreadCountDemo },
    { path: '/threadHistory', label: messages.nav.threadHistoryDemo },
    { path: '/voiceagent', label: messages.nav.voiceAgentDemo },
    { path: '/callCenter', label: messages.nav.callCenterDemo },
    ...(isDebugMode
      ? [
         { path: '/digitalHuman', label: messages.nav.digitalHumanDemo },
        { path: '/helpcenter', label: messages.nav.helpcenterDemo },
      ]
      : []),
    { path: '/documentFeedback', label: messages.nav.documentFeedbackDemo },
    { href: 'https://www.weiyuai.cn/demos/', label: 'AgentDemo', external: true as const },
  ]), [isDebugMode, messages]);

  const NAV_GAP = 4;
  const navContainerRef = useRef<HTMLElement | null>(null);
  const measureItemRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const measureMoreRef = useRef<HTMLSpanElement | null>(null);
  const [visibleNavCount, setVisibleNavCount] = useState(navLinks.length);

  const setMeasureItemRef = useCallback((index: number) => (node: HTMLSpanElement | null) => {
    measureItemRefs.current[index] = node;
  }, []);

  const computeVisibleCount = useCallback((containerWidth: number) => {
    const widths = navLinks.map((_, index) => measureItemRefs.current[index]?.offsetWidth ?? 0);
    const moreWidth = measureMoreRef.current?.offsetWidth ?? 0;

    if (!containerWidth || widths.length === 0) {
      return widths.length;
    }

    const sum = (values: number[]) => values.reduce((acc, value) => acc + value, 0);
    for (let visible = widths.length; visible >= 0; visible -= 1) {
      const overflow = widths.length - visible;
      const visibleWidths = widths.slice(0, visible);
      const visibleTotal = sum(visibleWidths) + (visible > 0 ? NAV_GAP * (visible - 1) : 0);
      const extra = overflow > 0 ? NAV_GAP + moreWidth : 0;
      if (visibleTotal + extra <= containerWidth) {
        return visible;
      }
    }

    return 0;
  }, [navLinks]);

  const recalcNav = useCallback(() => {
    const container = navContainerRef.current;
    if (!container) {
      return;
    }
    const containerWidth = container.clientWidth;
    const nextVisibleCount = computeVisibleCount(containerWidth);
    setVisibleNavCount((prev) => (prev === nextVisibleCount ? prev : nextVisibleCount));
  }, [computeVisibleCount]);

  useLayoutEffect(() => {
    recalcNav();

    if (!isBrowser) {
      return;
    }

    const container = navContainerRef.current;
    if (!container) {
      return;
    }

    const observer = new ResizeObserver(() => {
      recalcNav();
    });
    observer.observe(container);

    window.addEventListener('resize', recalcNav);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recalcNav);
    };
  }, [recalcNav, messages]);

  const getLinkStyle = (path?: string) => {
    const isActive = !!path && location.pathname === path;
    return {
      padding: '4px 8px',
      borderRadius: 6,
      textDecoration: 'none',
      fontSize: 13,
      fontWeight: isActive ? 600 : 500,
      color: isActive ? token.colorPrimary : token.colorText,
      backgroundColor: isActive ? token.colorFillSecondary : 'transparent',
      transition: 'all 0.2s ease',
      whiteSpace: 'nowrap' as const
    };
  };

  const visibleNavLinks = navLinks.slice(0, visibleNavCount);
  const overflowNavLinks = navLinks.slice(visibleNavCount);
  const currentSearch = location.search;
  const overflowMenuItems: MenuProps['items'] = overflowNavLinks.map((item) => ({
    key: item.external ? `external:${item.href}` : item.path,
    label: item.label
  }));

  const languageMenuItems: MenuProps['items'] = languageOptions.map((option) => ({
    key: option.value,
    label: option.label
  }));

  const themeMenuItems: MenuProps['items'] = themeOptions.map((option) => ({
    key: option.value,
    label: option.label
  }));

  const githubUrl = 'https://github.com/Bytedesk/bytedesk-web';
  const giteeUrl = 'https://gitee.com/270580156/bytedesk-web';

  const repoMenuItems: MenuProps['items'] = [
    {
      key: 'github',
      label: (
        <a href={githubUrl} target="_blank" rel="noreferrer" style={{ color: token.colorText }}>
          GitHub
        </a>
      )
    },
    {
      key: 'gitee',
      label: (
        <a href={giteeUrl} target="_blank" rel="noreferrer" style={{ color: token.colorText }}>
          Gitee
        </a>
      )
    }
  ];

  const selectedUserMenuKey: DemoUserMenuKey = isAnonymousMode ? DEMO_ANONYMOUS_KEY : activeUserKey;

  const userMenuItems: MenuProps['items'] = [
    {
      key: DEMO_ANONYMOUS_KEY,
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {selectedUserMenuKey === DEMO_ANONYMOUS_KEY && (
            <span style={{ color: token.colorSuccess, fontWeight: 700 }}>●</span>
          )}
          <span>{messages.pages.userInfoDemo.anonymousUserLabel}</span>
        </span>
      )
    },
    ...(Object.keys(DEMO_USER_PRESETS) as DemoUserKey[]).map((key) => ({
      key,
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {selectedUserMenuKey === key && (
            <span style={{ color: token.colorSuccess, fontWeight: 700 }}>●</span>
          )}
          <span>{messages.pages.userInfoDemo.users[key]}</span>
        </span>
      )
    }))
  ];

  const chatProfileMenuItems: MenuProps['items'] = DEMO_CHAT_PROFILE_KEYS.map((key) => {
    const profile = DEMO_CHAT_PROFILES[key];
    return {
      key,
      label: (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {selectedChatProfile.key === key && (
            <span style={{ color: token.colorSuccess, fontWeight: 700 }}>●</span>
          )}
          <span>{getChatProfileLabel(profile, locale)}</span>
        </span>
      )
    };
  });

  const siteUrlMap: Record<DemoLocale, string> = {
    en: 'https://www.weiyuai.cn/en/',
    'zh-cn': 'https://www.weiyuai.cn/',
    'zh-tw': 'https://www.weiyuai.cn/zh-TW/',
    'ja-jp': 'https://www.weiyuai.cn/en/',
    'ko-kr': 'https://www.weiyuai.cn/en/',
    'vi-vn': 'https://www.weiyuai.cn/en/',
    'ms-my': 'https://www.weiyuai.cn/en/',
    'es-es': 'https://www.weiyuai.cn/en/',
    'fr-fr': 'https://www.weiyuai.cn/en/',
    'th-th': 'https://www.weiyuai.cn/en/'
  };
  const currentSiteUrl = siteUrlMap[locale] || siteUrlMap['zh-cn'];

  return (
    <Layout style={{ minHeight: '100vh', background: token.colorBgLayout }}>
        <Layout.Header
        style={{
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorSplit}`,
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          position: 'sticky',
          top: 0,
          zIndex: 999
        }}
      >
        <nav
          ref={navContainerRef}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            overflowX: 'hidden',
            padding: '12px 0'
          }}
        >
          {visibleNavLinks.map((item) => (
            item.external ? (
              <a
                key={item.href}
                href={item.href}
                target="_blank"
                rel="noreferrer"
                style={getLinkStyle()}
              >
                {item.label}
              </a>
            ) : (
              <Link key={item.path} to={{ pathname: item.path, search: currentSearch }} style={getLinkStyle(item.path)}>
                {item.label}
              </Link>
            )
          ))}

          {overflowNavLinks.length > 0 && (
            <Dropdown
              trigger={['click']}
              menu={{
                items: overflowMenuItems,
                onClick: ({ key }) => {
                  const value = String(key);
                  if (value.startsWith('external:')) {
                    const href = value.replace('external:', '');
                    if (isBrowser) {
                      window.open(href, '_blank', 'noopener,noreferrer');
                    }
                    return;
                  }
                  navigate({ pathname: value, search: currentSearch });
                }
              }}
            >
              <Button
                type="text"
                style={{
                  padding: '6px 12px',
                  borderRadius: 6,
                  fontWeight: 600,
                  color: token.colorText,
                  height: 'auto'
                }}
                aria-label={messages.nav.more}
              >
                {messages.nav.more}
              </Button>
            </Dropdown>
          )}
        </nav>

        {/* Hidden measurement nodes for responsive nav overflow */}
        <div
          style={{
            position: 'absolute',
            left: -9999,
            top: -9999,
            visibility: 'hidden',
            whiteSpace: 'nowrap',
            pointerEvents: 'none'
          }}
        >
          {navLinks.map((item, index) => (
            <span
              key={item.external ? item.href : item.path}
              ref={setMeasureItemRef(index)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '4px 8px',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 500
              }}
            >
              {item.label}
            </span>
          ))}
          <span
            ref={measureMoreRef}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '6px 12px',
              borderRadius: 6,
              fontWeight: 600
            }}
          >
            {messages.nav.more}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 16,
            flexShrink: 0,
            alignItems: 'center',
            flexWrap: 'wrap'
          }}
        >
          {isAnonymousMode && (
            <Button
              type="text"
              onClick={() => {
                (window as any).bytedesk?.resetAnonymousVisitor?.();
                messageApi.success(messages.common.resetAnonymousVisitorSuccess);
              }}
              style={{
                borderRadius: 6,
                color: token.colorWarning,
                fontWeight: 600,
                paddingInline: 10
              }}
            >
              {messages.common.resetAnonymousVisitorLabel}
            </Button>
          )}

          <Dropdown
            trigger={['hover']}
            menu={{
              items: userMenuItems,
              selectable: true,
              selectedKeys: [selectedUserMenuKey],
              onClick: ({ key }) => {
                const menuKey = String(key) as DemoUserMenuKey;
                if (menuKey === DEMO_ANONYMOUS_KEY) {
                  onAnonymousModeChange(true);
                  return;
                }
                onAnonymousModeChange(false);
                onActiveUserChange(menuKey);
              }
            }}
          >
            {isAnonymousMode ? (
              <Avatar
                size={36}
                style={{ cursor: 'pointer', border: `1px solid ${token.colorBorder}`, backgroundColor: token.colorFillSecondary, color: token.colorText }}
              >
                {DEMO_ANONYMOUS_AVATAR_TEXT}
              </Avatar>
            ) : (
              <Avatar
                src={activeUserProfile.avatar}
                size={36}
                style={{ cursor: 'pointer', border: `1px solid ${token.colorBorder}` }}
              />
            )}
          </Dropdown>

          <Dropdown
            trigger={['hover']}
            menu={{
              items: chatProfileMenuItems,
              selectable: true,
              selectedKeys: [selectedChatProfile.key],
              onClick: ({ key }) => onChatProfileChange(String(key) as ChatProfileKey)
            }}
          >
            <Button
              type="text"
              style={{
                borderRadius: 6,
                color: token.colorText,
                fontWeight: 600,
                paddingInline: 10,
                maxWidth: 210
              }}
            >
              {getChatProfileLabel(selectedChatProfile, locale)}
            </Button>
          </Dropdown>

          <Dropdown
            trigger={['hover']}
            menu={{
              items: languageMenuItems,
              selectable: true,
              selectedKeys: [locale],
              onClick: ({ key }) => onLocaleChange(String(key) as DemoLocale)
            }}
          >
            <Button
              type="text"
              aria-label={messages.common.languageLabel}
              style={{
                width: 36,
                height: 36,
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 6,
                color: token.colorText
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <path
                  d="M12 22a10 10 0 100-20 10 10 0 000 20zm0 0c2.761 0 5-4.477 5-10S14.761 2 12 2 7 6.477 7 12s2.239 10 5 10zm-9.5-10h19"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Button>
          </Dropdown>

          <Dropdown
            trigger={['hover']}
            menu={{
              items: themeMenuItems,
              selectable: true,
              selectedKeys: [themeMode],
              onClick: ({ key }) => onThemeChange(String(key) as ThemeMode)
            }}
          >
            <Button
              type="text"
              aria-label={messages.common.themeLabel}
              style={{
                width: 36,
                height: 36,
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 6,
                color: token.colorText
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
                <path
                  d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m0-11.314 1.414 1.414m11.314 11.314 1.414 1.414"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M12 17a5 5 0 100-10 5 5 0 000 10z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
              </svg>
            </Button>
          </Dropdown>

          <Dropdown
            trigger={['hover']}
            menu={{
              items: repoMenuItems
            }}
          >
            <Button
              type="text"
              aria-label="Repository Links"
              title="Repository Links"
              style={{
                width: 36,
                height: 36,
                padding: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 6,
                color: token.colorPrimary
              }}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                <path d="M12 .297C5.373.297 0 5.67 0 12.297c0 5.292 3.438 9.776 8.205 11.366.6.111.82-.261.82-.58 0-.287-.011-1.046-.017-2.053-3.338.726-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.73.083-.73 1.205.085 1.84 1.238 1.84 1.238 1.07 1.835 2.807 1.305 3.492.998.108-.775.418-1.305.762-1.605-2.665-.303-5.467-1.332-5.467-5.931 0-1.31.469-2.381 1.235-3.221-.124-.303-.535-1.525.117-3.176 0 0 1.008-.323 3.301 1.23a11.52 11.52 0 013.003-.404c1.02.005 2.045.138 3.003.404 2.291-1.553 3.297-1.23 3.297-1.23.653 1.651.242 2.873.118 3.176.77.84 1.233 1.911 1.233 3.221 0 4.609-2.807 5.625-5.48 5.921.43.373.814 1.103.814 2.222 0 1.606-.015 2.903-.015 3.296 0 .322.216.697.825.579C20.565 22.07 24 17.587 24 12.297 24 5.67 18.627.297 12 .297z" />
              </svg>
            </Button>
          </Dropdown>
        </div>
        </Layout.Header>
        <Layout.Content style={{ padding: 0, background: token.colorBgLayout }}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route
              path="/"
              element={
                <BasicDemo
                  locale={locale as Language}
                  themeMode={resolvedTheme as BytedeskTheme['mode']}
                  themePreference={themeMode}
                  selectedChatProfile={selectedChatProfile}
                  selectedUser={activeUserProfile}
                  isAnonymousMode={isAnonymousMode}
                  isInlineDemoVisible={isInlineDemoVisible}
                  onInlineDemoVisibilityChange={onInlineDemoVisibilityChange}
                  onLocaleChange={(nextLocale) => onLocaleChange(nextLocale as DemoLocale)}
                  onThemePreferenceChange={(nextTheme) => onThemeChange(nextTheme as ThemeMode)}
                />
              }
            />
            <Route
              path="/userInfo"
              element={<UserInfoDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/vipLevel"
              element={<VipLevelDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/orderInfo"
              element={<OrderInfoDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/ticket"
              element={<TicketDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/rating"
              element={<RatingDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/platform"
              element={<PlatformDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/goodsInfo"
              element={<GoodsInfoDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
            />
            <Route
              path="/proactive"
              element={<ProactiveDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
            />
            {isDebugMode && (
              <>
                <Route
                  path="/digitalHuman"
                  element={<DigitalHumanDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
                />
                <Route
                  path="/helpcenter"
                  element={<HelpcenterDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
                />
              </>
            )}
            <Route
              path="/unreadCount"
              element={<UnreadCountDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
            />
            <Route
              path="/threadHistory"
              element={<ThreadHistoryDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} onSelectUser={onActiveUserChange} onAnonymousModeChange={onAnonymousModeChange} />}
            />
            <Route
              path="/voiceagent"
              element={<VoiceAgentDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
            />
            <Route
              path="/webrtcDemo"
              element={<WebrtcDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
            />
            <Route
              path="/callCenter"
              element={<CallCenterDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} selectedUser={activeUserProfile} isAnonymousMode={isAnonymousMode} />}
            />
            <Route
              path="/documentFeedback"
              element={<DocFeedbackDemo locale={locale as Language} themeMode={resolvedTheme as BytedeskTheme['mode']} selectedChatProfile={selectedChatProfile} />}
            />
          </Routes>
        </Suspense>
        </Layout.Content>
        <Layout.Footer
        style={{
          background: token.colorBgContainer,
          borderTop: `1px solid ${token.colorSplit}`,
          padding: '10px 24px',
          textAlign: 'center'
        }}
      >
        <div style={{ fontSize: 12, color: token.colorTextSecondary || token.colorText }}>
          <a
            href={currentSiteUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`${messages.common.officialSiteLabel} ${messages.common.languageOptions[locale]}`}
            style={{ color: token.colorText }}
          >
            {messages.common.officialSiteLabel}
          </a>
          <a
            href="https://www.weiyuai.cn/docs/zh-CN/"
            target="_blank"
            rel="noreferrer"
            style={{ marginLeft: 8, color: token.colorText }}
          >
            {messages.common.docsLabel}
          </a>
          <a
            href="https://www.weiyuai.cn/admin/"
            target="_blank"
            rel="noreferrer"
            style={{ marginLeft: 8, color: token.colorText }}
          >
            {messages.common.adminLabel}
          </a>
          <span style={{ marginLeft: 8 }}>v{APP_VERSION}</span>
        </div>
        </Layout.Footer>
    </Layout>
  );
}

export default App; 