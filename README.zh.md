<!--
 * @Author: jackning 270580156@qq.com
 * @Date: 2024-12-28 13:08:41
 * @LastEditors: jackning 270580156@qq.com
 * @LastEditTime: 2025-09-22 10:47:56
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

- [在线显示地址](https://www.weiyuai.cn/reactdemo)

- [![npm version](https://badge.fury.io/js/bytedesk-web.svg)](https://badge.fury.io/js/bytedesk-web)
- [![NPM Downloads](https://img.shields.io/npm/dm/bytedesk-web.svg?style=flat)](https://www.npmjs.com/package/bytedesk-web)
- [npmjs](https://www.npmjs.com/package/bytedesk-web)

在线客服web/js-sdk插件:

- [React Guide](examples/react-demo/readme.md)
- [Next.js Guide](examples/nextjs-demo/readme.md)
- [Vue Guide](examples/vue-demo/readme.md)
- [Svelte Guide](examples/svelte-demo/readme.md)
- [Angular Guide](examples/angular-demo/readme.md)
- [JavaScript Guide](examples/javascript-demo/readme.md)

![admin](images/admin/chat.png)

## 基本设置

![chat](images/chat/basicsettings.png)

## 用户系统对接

![userinfo](images/chat/userinfo.png)

## 商品信息对接

![goodsInfo](images/chat/goodsinfo.png)

## 订单信息对接

![orderInfo](images/chat/orderinfo.png)

## 未读消息数

![unread](images/chat/unread_count.png)

## 文档反馈

![unread](images/chat/doc-feedback.png)

## 文档反馈功能 ✨ 新功能

文档反馈功能是一个创新性功能，允许用户直接针对页面内容提交精准的反馈意见。

### 功能特点

- **智能文本检测**：自动监听页面文本选择事件
- **实时截图生成**：基于 html2canvas 技术自动截取页面状态
- **精准定位**：记录用户选中的具体文字内容
- **友好界面**：简洁美观的反馈对话框
- **灵活配置**：支持多种触发方式和自定义样式

### 使用方法

1. 用鼠标选中页面中的任意文字
2. 自动弹出"文档反馈"提示按钮
3. 点击按钮打开反馈对话框
4. 查看选中文字和页面截图
5. 输入反馈内容并提交

### 配置示例

```javascript
const config = {
  feedbackConfig: {
    enabled: true, // 启用文档反馈功能
    trigger: 'selection', // 触发方式
    showOnSelection: true, // 选中文本时显示提示
    selectionText: '文档反馈',
    dialogTitle: '提交意见反馈',
    placeholder: '请描述您的问题或优化建议',
    onSubmit: (feedbackData) => {
      console.log('收到反馈数据:', feedbackData);
      // 自定义提交逻辑
    }
  }
};
```

### 依赖安装

文档反馈功能需要 html2canvas 库支持截图功能：

```bash
npm install html2canvas
```

[English Document](./readme.md)

- [![npm version](https://badge.fury.io/js/bytedesk-web.svg)](https://badge.fury.io/js/bytedesk-web)
- [![NPM Downloads](https://img.shields.io/npm/dm/bytedesk-web.svg?style=flat)](https://www.npmjs.com/package/bytedesk-web)
- [npmjs](https://www.npmjs.com/package/bytedesk-web)

## Installation Steps

### 开发环境

```bash
# Angular 21 / Vite 8 需要的 Node.js 版本
nvm use 22.12.0

# 本仓库使用 pnpm，请勿改用其他包管理器
pnpm install
```

## React 快速对接

React 接入建议按下面 5 步完成：

1. 安装 `bytedesk-web`
2. 导入 `BytedeskReact` 和 `BytedeskConfig`
3. 先用最小配置跑通 `org`、`t`、`sid`
4. 再补充主题、入口按钮、访客信息、浏览上下文等可选项
5. 通过 `(window as any).bytedesk` 调用运行时方法，实现动态打开、切换会话和隐藏窗口

如果你只是想先接起来，直接使用下方“最小接入示例”即可；如果要和实际业务系统对接，继续看“推荐接入示例”和“运行时方法”。

### 1. 安装依赖

```bash
npm install bytedesk-web
# 或
yarn add bytedesk-web
```

### 2. 导入组件

```ts
import { BytedeskReact } from 'bytedesk-web/react';
import type { BytedeskConfig } from 'bytedesk-web/react';
```

### 3. 最小接入示例

这是最小可运行配置。`org`、`t`、`sid` 为必填项，先保证这 3 个值能正确打开会话。

```ts
const config: BytedeskConfig = {
  chatConfig: {
    org: 'df_org_uid',
    t: '2',
    sid: 'df_rt_uid',
  },
};
```

说明：

- `org`：企业 UID
- `t`：会话类型，常见值为 `0` 一对一、`1` 工作组、`2` 机器人、`16` 历史会话
- `sid`：会话 ID，对应客服 UID、工作组 UID、机器人 UID 等

客服、工作组和机器人的服务设置支持嵌入域名白名单，默认关闭。开启后每行填写一个域名，例如
`example.com` 或 `*.example.com`；通配符匹配子域名，不匹配根域名。保存并发布后生效。
SDK 初始化和切换接待对象时会请求服务端配置，支持直接返回配置或使用 `{ code: 200, data: 配置 }` 包装。
只有配置中的 `enabled` 明确为 `true` 时才校验域名；关闭或未设置开关时不校验域名，也不要求域名字段。
开启后域名不匹配时不会显示组件；配置请求失败或响应无效时仍会阻止显示，并在浏览器控制台输出错误。
旧版服务端返回 `No static resource visitor/api/v1/embed-settings` 的 404 时，SDK 按默认关闭处理，
不阻止组件显示，并输出兼容性警告；其他 404 和请求错误不会放行。启用白名单前必须升级服务端。

此检查仅控制 SDK 的显示，不能防止用户修改客户端代码或直接调用接口，不应作为访问控制或安全边界。

### 4. 推荐接入示例

正式环境一般至少会补齐以下几类配置：

- 基础地址：`apiUrl`、`htmlUrl`
- UI：`placement`、`bubbleConfig`、`buttonConfig`、`theme`
- 会话：`chatConfig` 中的访客信息、业务扩展字段
- 上下文：`browseConfig`
- 行为：`inviteConfig`、`autoPopup`、`draggable`

```ts
const config: BytedeskConfig = {
  isDebug: false,
  forceRefresh: false,
  apiUrl: 'https://api.weiyuai.cn',
  htmlUrl: 'https://www.weiyuai.cn/chat',
  locale: 'zh-cn',

  chatPath: '/chat',
  threadPath: '/chat/thread',
  webrtcPath: '/webrtc',
  callPath: '/call',

  placement: 'bottom-right',
  marginBottom: 20,
  marginSide: 20,
  autoPopup: false,
  autoPopupDelay: 3000,
  draggable: true,

  chatConfig: {
    org: 'df_org_uid',
    t: '2',
    sid: 'df_rt_uid',
    title: '在线咨询',
    visitorUid: 'user_10001',
    nickname: '张三',
    avatar: 'https://example.com/avatar.jpg',
    mobile: '13800138000',
    email: 'zhangsan@example.com',
    note: '来自 React 官网接入',
    channel: 'WEB_VISITOR',
    vipLevel: '2',
    goodsInfo: '',
    orderInfo: '',
    extra: JSON.stringify({
      source: 'react-web',
      plan: 'pro',
    }),
    loadHistory: true,
  },

  browseConfig: {
    referrer: document.referrer,
    url: window.location.href,
    title: document.title,
  },

  inviteConfig: {
    show: false,
    text: '需要帮助吗？',
    icon: '👋',
    delay: 1000,
    loop: true,
    loopDelay: 10000,
    loopCount: 3,
    acceptText: '开始对话',
    rejectText: '稍后再说',
  },

  bubbleConfig: {
    show: true,
    icon: '💬',
    title: '需要帮助吗？',
    subtitle: '点击开始对话',
  },

  buttonConfig: {
    show: true,
    width: 60,
    height: 60,
    action: 'chat',
  },

  theme: {
    mode: 'light',
    textColor: '#ffffff',
    backgroundColor: '#0066FF',
  },

  onVisitorInfo: (uid, visitorUid) => {
    console.log('visitor info', uid, visitorUid);
  },
};
```

### 5. 在组件中使用

```tsx
import { BytedeskReact } from 'bytedesk-web/react';
import type { BytedeskConfig } from 'bytedesk-web/react';

const config: BytedeskConfig = {
  chatConfig: {
    org: 'df_org_uid',
    t: '2',
    sid: 'df_rt_uid',
  },
};

export default function App() {
  return (
    <div>
      <BytedeskReact
        {...config}
        onInit={() => {
          console.log('BytedeskReact initialized');
        }}
      />

      <button onClick={() => (window as any).bytedesk?.showChat()}>
        打开聊天
      </button>
    </div>
  );
}
```

## 常见对接方式

### 路由标签（`tags`）— 定向分配给指定客服

工作组文字会话（`t: '1'`）支持 `chatConfig.tags` 传入路由标签 UID 数组（或逗号分隔字符串）。SDK 会统一规范化校验后，序列化为单个 `tags` URL 参数传给内嵌聊天页。首次人工分配时按顺序尝试命中绑定客服，未命中回退工作组路由模式。管理端绑定配置见「标签路由」文档。

```ts
chatConfig: {
  org: 'df_org_uid',
  t: '1',           // 仅工作组文字会话生效
  sid: 'df_wg_uid',
  tags: ['1165809330159873', '1165809330259874']  // 路由标签 UID，按顺序尝试
}
```

说明：

- UID 区分大小写，字符集 `A-Za-z0-9_-`，单个 1–64 字符，最多 10 个；空项忽略、重复保序去重。
- 非法输入（非法字符、超限）记录错误并跳过 —— 不输出 `tags` 参数，聊天 URL 仍正常生成。
- 标签只影响**新建会话**；修改 `tags` 不会重新路由已有会话。
- 不要与 SDK 内嵌页签参数 `tabs` 混淆 —— 两者参数名不同。

### 直接嵌入 React 页面

这是最常见方式。页面挂载 `BytedeskReact` 后，SDK 会自动创建气泡、按钮和聊天窗口。

适用场景：

- 官网右下角客服入口
- 帮助中心文档页
- 营销落地页
- SaaS 控制台内嵌客服

### 打开独立聊天页

如果你不想直接在 React 页内嵌，也可以使用独立 URL 打开聊天页。

```bash
https://www.weiyuai.cn/chat?org=df_org_uid&t=1&sid=df_wg_uid&lang=zh-cn&mode=light&backgroundColor=%230066FF&textColor=%23ffffff&visitorUid=user_10001&nickname=%E5%BC%A0%E4%B8%89&avatar=https%3A%2F%2Fexample.com%2Favatar.jpg&loadHistory=1
```

更多 URL 参数说明请参考 [访客端开发文档](./docs/i18n/zh-CN/docusaurus-plugin-content-docs/current/development/chat.md)。

### 弹窗 ↔ 页面右侧（`fixed-right`）切换

聊天窗口可以在「右下角弹窗」与「嵌入页面右侧 `fixed-right` 面板」之间切换，**不会重新加载聊天页面**：

右侧面板默认层级为 `10000`，与弹窗一致，避免顶部切换按钮被站点固定导航遮挡。
可通过 `inlineConfig.zIndex` 自定义层级，或使用 `inlineConfig.offsetTop` 避开站点导航。
SDK 复用同一个 `<iframe>`，只重排外层容器布局，因此对话上下文（输入草稿、已加载消息、流式回复）全部保留。
涉及宿主 `container` 内嵌的切换仍会重建 iframe。

切换方式：

```tsx
// 1. iframe 内 ChatHeader 的「切换显示模式」按钮（需显式开启）
<BytedeskReact
  showToggleViewModeButton
  chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
/>

// 2. 运行时 API
(window as any).bytedesk?.applyViewMode('inline');     // 或 'floating'
(window as any).bytedesk?.toggleViewMode();
(window as any).bytedesk?.switchToInlineMode();
(window as any).bytedesk?.switchToFloatingMode();
```

**`onToggleViewMode` 与 `handleViewModeSwitchInternally`**

默认情况下，SDK **先原地切换**，再调用 `onToggleViewMode(nextMode)` 通知宿主，宿主通常只需据此同步自身 UI 状态。
该回调是「通知」而非「接管」：

```tsx
<BytedeskReact
  showToggleViewModeButton
  onToggleViewMode={(nextMode) => setRenderMode(nextMode)}   // 可选，仅用于 UI 同步
/>
```

如果你依赖旧行为——由宿主接管切换（例如自己做 destroy / remount），请设置 `handleViewModeSwitchInternally={false}`。
此时 SDK 不会自行切换，只调用你的 `onToggleViewMode` 回调。**对这类宿主这是不兼容变更，需要显式开启**：

```tsx
<BytedeskReact
  showToggleViewModeButton
  handleViewModeSwitchInternally={false}
  onToggleViewMode={(nextMode) => {
    // 宿主接管：SDK 尚未切换
    remountWithMode(nextMode);
  }}
/>
```

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `showToggleViewModeButton` | `boolean` | `false` | 是否在聊天导航栏显示切换按钮（仅 iframe 嵌入时生效） |
| `onToggleViewMode` | `(nextMode: 'floating' \| 'inline') => void` | — | SDK 切换完成后调用（或代替切换，见下） |
| `handleViewModeSwitchInternally` | `boolean` | `true` | `false` = SDK 不自行切换，由宿主处理 `onToggleViewMode` |

## 聊天窗口控制按钮

嵌入式聊天导航栏默认显示**居中放大**按钮。点击后，SDK 会在当前宿主页面内将同一个聊天窗口居中放大，并显示半透明遮罩；不会新建浏览器 Tab，也不会重新加载 iframe。再次点击按钮或遮罩空白处即可恢复窗口原先的位置和大小。

窗口放大和恢复时会播放过渡动画，可通过 `animation.duration` 和 `animation.type` 配置；设置 `animation.enabled: false` 或启用系统减少动态效果时不播放动画。

原有的**最大化**按钮会在新 Tab 中打开独立聊天页面，默认隐藏；最小化和关闭按钮默认显示。各按钮可以分别配置显隐；运行时修改会同步到已打开的 iframe，不会重新加载页面：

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
bytedesk.toggleCenterMaximize(); // 在当前页面内居中放大/恢复
```

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `showCenterMaximizeButton` | `boolean` | `true` | 是否显示页面内居中放大/恢复按钮；内联模式下不显示 |
| `showMaximizeButton` | `boolean` | `false` | 是否显示原有的最大化按钮（在新 Tab 打开独立页面） |
| `showMinimizeButton` | `boolean` | `true` | 是否显示最小化按钮 |
| `showCloseButton` | `boolean` | `true` | 是否显示关闭按钮 |
| `window.centerMaxWidth` / `window.centerMaxHeight` | `number` | 视口大小 | 可选，限制居中放大窗口的最大宽高 |
| `window.zIndex` | `number` | `10002` | 居中放大遮罩层级；聊天窗口层级为此值加一 |
| `onCenterMaximizeChange` | `(maximized: boolean) => void` | — | 窗口居中放大或恢复时通知宿主 |

## 历史会话抽屉

`showHistoryButton` 在聊天导航栏**左侧**增加一个菜单按钮，点击后从左侧弹出抽屉，逐条列出当前组织下该访客的历史会话，顶部为「新建会话」按钮。**默认隐藏**，浮窗和内嵌模式均可使用。

```tsx
<BytedeskReact
  showHistoryButton
  chatConfig={{ org: 'df_org_uid', t: '2', sid: 'df_rt_uid' }}
/>
```

选择某条历史会话后，在当前对话区域**只读**展示该会话消息，并提供「返回当前会话」入口。查看历史不发送已读回执、不改变会话状态、不关闭当前会话。列表按会话逐条展示（不按 topic 合并），新建的会话会作为独立条目出现。「新建会话」以相同入口（组织、类型、接待对象）创建全新会话，并使用全新的 AI 上下文；不会关闭原会话。

显隐支持运行时**原地**切换：SDK 向已打开的 iframe 发送消息，不重载页面，草稿与消息得以保留：

```ts
// 纯 JS / React / Vue / Svelte 宿主均适用
bytedesk.setConfig({ showHistoryButton: true });
bytedesk.setConfig({ showHistoryButton: false }); // 若抽屉已打开也会一并关闭
```

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `showHistoryButton` | `boolean` | `false` | 是否在聊天导航栏左侧显示历史会话按钮；支持运行时原地更新 |

## 运行时方法

挂载完成后，可以通过全局对象动态控制客服入口和窗口行为。

```ts
// 显示 / 隐藏聊天窗口
(window as any).bytedesk?.showChat();
(window as any).bytedesk?.hideChat();

// 动态切换会话并打开聊天窗口
(window as any).bytedesk?.showChat({
  chatConfig: {
    org: 'df_org_uid',
    t: '1',
    sid: 'df_wg_uid',
    visitorUid: 'user_10001',
    nickname: '张三',
  },
});

// 直接打开其他内置入口
(window as any).bytedesk?.showThread();
(window as any).bytedesk?.showWebrtc();
(window as any).bytedesk?.showCall();

// 显示 / 隐藏按钮
(window as any).bytedesk?.showButton();
(window as any).bytedesk?.hideButton();

// 显示 / 隐藏气泡
(window as any).bytedesk?.showBubble();
(window as any).bytedesk?.hideBubble();

// 显示 / 隐藏邀请对话框
(window as any).bytedesk?.showInviteDialog();
(window as any).bytedesk?.hideInviteDialog();

// 原地切换显示模式（弹窗 <-> 页面右侧 fixed-right），不重载 iframe
(window as any).bytedesk?.applyViewMode('inline');
(window as any).bytedesk?.applyViewMode('floating');
(window as any).bytedesk?.toggleViewMode();

// 获取 / 清空未读消息
const unreadCount = (window as any).bytedesk?.getUnreadMessageCount();
(window as any).bytedesk?.clearUnreadMessages();
```

## 运行示例

```bash
nvm use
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

## 服务器

- [Bytedesk](https://github.com/Bytedesk/bytedesk)

## 开源Demo + SDK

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
