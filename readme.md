<!--
 * @Author: jackning 270580156@qq.com
 * @Date: 2024-12-28 12:45:03
 * @LastEditors: jackning 270580156@qq.com
 * @LastEditTime: 2025-06-24 10:07:19
 * @Description: bytedesk.com https://github.com/Bytedesk/bytedesk
 *   Please be aware of the BSL license restrictions before installing Bytedesk IM – 
 *  selling, reselling, or hosting Bytedesk IM as a service is a breach of the terms and automatically terminates your rights under the license. 
 *  仅支持企业内部员工自用，严禁私自用于销售、二次销售或者部署SaaS方式销售 
 *  Business Source License 1.1: https://github.com/Bytedesk/bytedesk/blob/main/LICENSE 
 *  contact: 270580156@qq.com 
 *  联系：270580156@qq.com
 * Copyright (c) 2024 by bytedesk.com, All Rights Reserved. 
-->
# bytedesk-web

- [Online Demo](https://www.weiyuai.cn/reactdemo)

- [![npm version](https://badge.fury.io/js/bytedesk-web.svg)](https://badge.fury.io/js/bytedesk-web)
- [![NPM Downloads](https://img.shields.io/npm/dm/bytedesk-web.svg?style=flat)](https://www.npmjs.com/package/bytedesk-web)
- [npmjs](https://www.npmjs.com/package/bytedesk-web)

Online customer service SDK, supporting multiple frameworks:

- [React Guide](examples/react-demo/readme.md)
- [Next.js Guide](examples/nextjs-demo/readme.md)
- [Vue Guide](examples/vue-demo/readme.md)
- [Svelte Guide](examples/svelte-demo/readme.md)
- [Angular Guide](examples/angular-demo/readme.md)
- [JavaScript Guide](examples/javascript-demo/readme.md)

![admin](images/admin/chat.png)
<!-- ![chat](images/chat/react_demo.png) -->

## basic settings

![chat](images/chat/basicsettings.png)

## user info

![userinfo](images/chat/userinfo.png)

## goods info

![goodsInfo](images/chat/goodsinfo.png)

## order info

![orderInfo](images/chat/orderinfo.png)

## unread count

![unread](images/chat/unread_count.png)

## doc feedback

![unread](images/chat/doc-feedback.png)

[中文文档](./readme.zh.md)

- [![npm version](https://badge.fury.io/js/bytedesk-web.svg)](https://badge.fury.io/js/bytedesk-web)
- [![NPM Downloads](https://img.shields.io/npm/dm/bytedesk-web.svg?style=flat)](https://www.npmjs.com/package/bytedesk-web)
- [npmjs](https://www.npmjs.com/package/bytedesk-web)

## Installation Steps

### Development Environment

```bash
# Required Node.js version for Angular 21 / Vite 8
nvm use 22.12.0

# This repo uses pnpm instead of yarn
pnpm install
```

### Install Dependencies

```bash
npm install bytedesk-web
# or
yarn add bytedesk-web
```

### Import Component

```bash
import { BytedeskReact } from 'bytedesk-web/react';
import type { BytedeskConfig } from 'bytedesk-web/react';
# or
# import type { BytedeskConfig } from 'bytedesk-web';
```

### Configure Parameters

```bash
const config: BytedeskConfig = {
  chatPath: '/chat', // default: /chat, thread history: /chat/thread
  placement: 'bottom-right',
  marginBottom: 20,
  marginSide: 20,
  bubbleConfig: {
    show: true,
    icon: '👋',
    title: 'Need help?',
    subtitle: 'Click to chat'
  },
  buttonConfig: {
    show: true,
    width: 60,
    height: 60,
    // icon: '👋',
    // text: '需要帮助吗？',
  },
  chatConfig: {
    org: 'df_org_uid',  // Replace with your organization ID
    t: "2",
    sid: 'df_rt_uid'      // Replace with your SID
  }
};
```

### Route Tags (`tags`) — route to a designated agent

For workgroup text chat (`t: '1'`), `chatConfig.tags` accepts an array of route tag UIDs (or a comma-separated string). The SDK normalizes and validates the input, then serializes it into a single `tags` URL parameter for the embedded chat page. During the first human assignment the bound agent of the first available tag wins; misses fall back to the workgroup routing mode. See the Tag Routing docs for admin-side binding configuration.

```bash
chatConfig: {
  org: 'df_org_uid',
  t: '1',           // workgroup text chat only
  sid: 'df_wg_uid',
  tags: ['1165809330159873', '1165809330259874']  // route tag UIDs, tried in order
}
```

Notes:

- UIDs are case-sensitive, charset `A-Za-z0-9_-`, 1–64 chars each, at most 10 distinct values; empty entries are dropped and duplicates keep first occurrence.
- Invalid input (illegal characters, over-limit) is logged and skipped — the `tags` parameter is simply not emitted, and the chat URL is still generated.
- Tags only affect **new threads**; changing `tags` does not reroute an existing conversation.
- Don't confuse with `tabs` (the SDK's embedded-tab parameter) — different parameter names.

### Thread History Page (`/chat/thread`)

Set `chatPath` to `/chat/thread` to make icon click and `showChat()` open the visitor thread history page.

```bash
const config: BytedeskConfig = {
  htmlUrl: 'https://cdn.weiyuai.cn/chat',
  chatPath: '/chat/thread',
  chatConfig: {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
    visitorUid: 'visitor_001',
    nickname: 'Visitor',
    avatar: 'https://weiyuai.cn/assets/images/avatar/02.jpg'
  }
};
```

Direct URL integration (same query params as `/chat`):

```bash
https://cdn.weiyuai.cn/chat/thread?org=df_org_uid&t=1&sid=df_wg_uid&visitorUid=visitor_001&nickname=Visitor&avatar=https%3A%2F%2Fweiyuai.cn%2Fassets%2Fimages%2Favatar%2F02.jpg&lang=en&mode=light
```

### Use Component

```bash
const App = () => {
  const handleInit = () => {
    console.log('BytedeskReact initialized');
  };

  return (
    <div>
      <BytedeskReact {...config} onInit={handleInit} />
      <button onClick={() => (window as any).bytedesk?.showChat()}>
        Open Chat
      </button>
    </div>
  );
};
```

## Inline Embed Mode

Embed the chat panel directly into any page — no floating bubble required.

Two modes are supported:

| Mode | Description | Requires host container? |
| --- | --- | --- |
| `container` | Chat fills a host-provided container | Yes |
| `fixed-right` | SDK auto-creates a right-sidebar panel on `document.body`, stays pinned when scrolling | No |

### `container` — Host-managed container

```tsx
<div style={{ display: 'flex', height: '100vh' }}>
  <main style={{ flex: 1 }}>Main content</main>
  <aside style={{ width: 380 }}>
    <BytedeskReact
      mode="inline"
      chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
    />
  </aside>
</div>
```

### `fixed-right` — Zero host dependency (auto-panel)

The SDK injects a 420px panel pinned to `position: fixed; right: 0` and automatically
reserves body `padding-right` so page content reflows around it.

```tsx
<BytedeskReact
  mode="inline"
  inlineConfig={{ mode: 'fixed-right', autoShow: true, width: 420 }}
  chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
/>
```

**Vanilla JS:**

```html
<script src="https://cdn.weiyuai.cn/embed/bytedesk-web.js"></script>
<script>
  new BytedeskWeb({
    mode: 'inline',
    inlineConfig: { mode: 'fixed-right', autoShow: true, width: 420 },
    chatConfig: { org: 'df_org_uid', t: '2', sid: 'df_rt_uid' },
    locale: 'zh-cn',
  }).init();
</script>
```

**`inlineConfig` options:**

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `mode` | `'container' \| 'fixed-right'` | `'container'` | Host container vs. SDK auto-panel |
| `autoShow` | `boolean` | `true` | Show the panel immediately after init |
| `showBubble` | `boolean` | `false` | Keep a floating bubble entry in inline mode |
| `width` | `number` | `420` | Panel width in px (fixed-right only) |
| `zIndex` | `number` | `1000` | Panel z-index (fixed-right only) |
| `offsetTop` | `number` | `0` | Top offset in px (fixed-right only, e.g. `64` for a 64px header) |
| `offsetBottom` | `number` | `0` | Bottom offset in px (fixed-right only, e.g. `40` for a footer) |

### Switching between floating and inline (`fixed-right`)

The chat window can move between the bottom-right floating popup and the right-side
`fixed-right` panel **without reloading the chat page**: the SDK reuses the same `<iframe>`,
only re-laying out its container, so conversation context (draft, messages, streaming
replies) is preserved. Switching involves a host-managed `container` still rebuilds the iframe.

Ways to switch:

```tsx
// 1. The ChatHeader "toggle view mode" button inside the iframe (opt-in)
<BytedeskReact
  showToggleViewModeButton
  chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
/>

// 2. Runtime API
(window as any).bytedesk?.applyViewMode('inline');     // or 'floating'
(window as any).bytedesk?.toggleViewMode();
(window as any).bytedesk?.switchToInlineMode();
(window as any).bytedesk?.switchToFloatingMode();
```

**`onToggleViewMode` and `handleViewModeSwitchInternally`**

By default the SDK switches **first** (in place) and then calls `onToggleViewMode(nextMode)`
so the host can sync its own UI state. The callback is a notification, not a takeover:

```tsx
<BytedeskReact
  showToggleViewModeButton
  onToggleViewMode={(nextMode) => setRenderMode(nextMode)}   // optional, for UI only
/>
```

If you rely on the previous behaviour where the host takes over the switch (e.g. you
destroy / remount the instance yourself), set `handleViewModeSwitchInternally={false}`.
The SDK then does nothing on its own and only invokes your `onToggleViewMode` callback —
this is a breaking change for such hosts, who must opt in explicitly:

```tsx
<BytedeskReact
  showToggleViewModeButton
  handleViewModeSwitchInternally={false}
  onToggleViewMode={(nextMode) => {
    // host takes over: SDK has NOT switched
    remountWithMode(nextMode);
  }}
/>
```

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `showToggleViewModeButton` | `boolean` | `false` | Show the toggle button in the chat header (only inside an iframe host) |
| `onToggleViewMode` | `(nextMode: 'floating' \| 'inline') => void` | — | Called after the SDK switched (or instead of switching, see below) |
| `handleViewModeSwitchInternally` | `boolean` | `true` | `false` = SDK never switches on its own; the host must handle `onToggleViewMode` |

## Chat window controls

The embedded chat header shows a **center maximize** button by default. It enlarges the
existing chat window in the center of the current host page, with a dimmed backdrop; it
does not open a browser tab or reload the iframe. Click the button again or the backdrop
to restore the window's previous size and position.
The window animates between the two layouts using `animation.duration` and `animation.type`;
set `animation.enabled` to `false` or enable reduced motion to skip the animation.

The existing **maximize** button opens a standalone chat page in a new tab and is hidden
by default. The minimize and close buttons remain visible by default. Each control can be
configured independently, and runtime changes are synchronized to an open iframe without
a reload:

```tsx
<BytedeskReact
  showCenterMaximizeButton={false}
  showMaximizeButton={true}
  showMinimizeButton={true}
  showCloseButton={true}
  chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
/>
```

```ts
bytedesk.setConfig({ showCenterMaximizeButton: true });
bytedesk.setConfig({ showCloseButton: false });
bytedesk.toggleCenterMaximize(); // center / restore the current window in place
```

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `showCenterMaximizeButton` | `boolean` | `true` | Show the in-page center/restore button; not available in inline mode |
| `showMaximizeButton` | `boolean` | `false` | Show the existing button that opens the standalone page in a new tab |
| `showMinimizeButton` | `boolean` | `true` | Show the minimize button |
| `showCloseButton` | `boolean` | `true` | Show the close button |
| `window.centerMaxWidth` / `window.centerMaxHeight` | `number` | viewport size | Optional maximum dimensions for the centered window |
| `window.zIndex` | `number` | `10002` | Backdrop z-index while centered; chat window uses the next z-index |
| `onCenterMaximizeChange` | `(maximized: boolean) => void` | — | Notifies the host when the window is centered or restored |

## Conversation history drawer

`showHistoryButton` adds a menu button on the **left** of the chat header. Clicking it opens a
left-side drawer listing the visitor's conversations in the current organization, with a
**New conversation** button on top. It is **hidden by default** and works in every display
mode (floating bubble and inline).

```tsx
<BytedeskReact
  showHistoryButton
  chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
/>
```

Selecting a conversation shows its messages **read-only** in the chat area (with a
"Back to current conversation" bar). Viewing history does not send read receipts, does not
change the conversation status, and does not close the current one. The drawer lists each
conversation individually (not merged by topic), so newly created ones appear as separate
entries. **New conversation** creates a fresh thread for the same entry (organization, type
and target) and starts with a clean AI context; the previous conversation is not closed.

The visibility can be toggled at runtime **in place** — the SDK posts a message to the
already-open iframe instead of reloading it, so the draft and messages are preserved:

```ts
// Works for plain JS, React, Vue and Svelte hosts alike
bytedesk.setConfig({ showHistoryButton: true });
bytedesk.setConfig({ showHistoryButton: false }); // also closes the drawer if open
```

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `showHistoryButton` | `boolean` | `false` | Show the left-side conversation history button in the chat header; supports runtime in-place updates |

### Available Methods

```bash
# show/hide button
(window as any).bytedesk?.showButton();
(window as any).bytedesk?.hideButton();

# show/hide bubble
(window as any).bytedesk?.showBubble();
(window as any).bytedesk?.hideBubble();

# show/hide chat window
(window as any).bytedesk?.showChat();
(window as any).bytedesk?.hideChat();

# show/hide invite dialog
(window as any).bytedesk?.showInviteDialog();
(window as any).bytedesk?.hideInviteDialog();

# switch view mode in place (floating <-> inline fixed-right), no iframe reload
(window as any).bytedesk?.applyViewMode('inline');
(window as any).bytedesk?.applyViewMode('floating');
(window as any).bytedesk?.toggleViewMode();

# get unread message count
(window as any).bytedesk?.getUnreadMessageCount()
# clear unread messages
(window as any).bytedesk?.clearUnreadMessages()
```

## Run Examples

```bash
pnpm install
pnpm demo:react    # Run React demo
pnpm demo:vue      # Run Vue demo
pnpm demo:svelte   # Run Svelte demo
pnpm demo:vanilla  # Run Vanilla JS demo
pnpm demo:angular  # Run Angular demo
pnpm demo:nextjs   # Run Next.js demo

# JavaScript demo requires build first
pnpm build
pnpm demo:javascript
```

## CDN

```bash
# https://cdn.jsdelivr.net/npm/bytedesk-web@1.4.9/dist/
https://cdn.jsdelivr.net/npm/bytedesk-web@1.4.9/dist/bytedesk-web.js
https://cdn.jsdelivr.net/npm/bytedesk-web@1.4.9/dist/bytedesk-web.umd.js
```

## Server

- [Bytedesk](https://github.com/Bytedesk/bytedesk)

## Open Source Demo + SDK

|Project|Description|Forks|Stars|
|---|---|---|---|
|[iOS](https://github.com/bytedesk/bytedesk-swift)|iOS|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-swift)|![GitHub Repo stars](https://img.shields.io/github/stars/Bytedesk/bytedesk-swift)|
|[Android](https://github.com/bytedesk/bytedesk-android)|Android|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-android)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-android)|
|[Flutter](https://github.com/bytedesk/bytedesk-flutter)|Flutter|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-flutter)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-flutter)|
|[UniApp](https://github.com/bytedesk/bytedesk-uniapp)|Uniapp|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-uniapp)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-uniapp)|
|[Web](https://github.com/bytedesk/bytedesk-web)|Vue/React/Angular/Next.js/JQuery/...|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-web)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-web)|
|[Wordpress](https://github.com/bytedesk/bytedesk-wordpress)|Wordpress|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-wordpress)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-wordpress)|
|[Woocommerce](https://github.com/bytedesk/bytedesk-woocommerce)|woocommerce|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-woocommerce)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-woocommerce)|
|[Magento](https://github.com/bytedesk/bytedesk-magento)|Magento|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-magento)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-magento)|
|[Prestashop](https://github.com/bytedesk/bytedesk-prestashop)|Prestashop|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-prestashop)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-prestashop)|
|[Shopify](https://github.com/bytedesk/bytedesk-shopify)|Shopify|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-shopify)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-shopify)|
|[Opencart](https://github.com/bytedesk/bytedesk-opencart)|Opencart|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-opencart)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-opencart)|
|[Laravel](https://github.com/bytedesk/bytedesk-laravel)|Laravel|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-laravel)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-laravel)|
|[Django](https://github.com/bytedesk/bytedesk-django)|Django|![GitHub forks](https://img.shields.io/github/forks/bytedesk/bytedesk-django)|![GitHub Repo stars](https://img.shields.io/github/stars/bytedesk/bytedesk-django)|
