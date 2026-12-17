# DeepSeek Desktop

> 基于 [DeepSeek 官方开源 chat-demo](https://github.com/deepseek-ai/chat-demo) 构建的 Windows 桌面客户端。支持账号登录与余额查看、人设角色、随机/新闻推荐，以及成熟的聊天、搜索、语音和文件能力。

![欢迎页](assets/screenshots/welcome.png)

> **非官方项目。** DeepSeek 名称、鲸鱼标识及相关服务归其权利人所有。本项目与 DeepSeek 官方无关联，按 MIT 许可证开源。

**GitHub 仓库：** <https://github.com/xingkong791384/DeepSeek-Desktop>

## 功能

### 对话
- 多会话、自动标题、重命名、删除；本地 IndexedDB 持久化
- 流式输出、停止 / 继续生成、编辑、重新生成、多版本分支、复制
- 深度思考、智能搜索、链接读取与引用来源
- 文件 / 图片上传、粘贴、拖拽
- Markdown、代码高亮、KaTeX 公式、Mermaid 图表
- 对话历史导出 / 导入（ZIP）

### 账号与余额
- 在 **设置 → 账号与余额** 中点击“登录 DeepSeek 账号”，在系统浏览器完成授权后自动返回应用
- 登录后显示头像、昵称 / 手机号掩码，以及充值余额、赠送余额（按币种）
- 提供“查询用量”“充值”“更多账号信息”入口
- 登录后，对话、附件上传、语音输入和朗读会自动使用账号令牌；退出后回退到 API Key
- 采用 PKCE S256 + 本机回环回调，不经过第三方服务器；Token 由 Electron `safeStorage` 加密存储

### 人设角色
- 6 个预设人格：默认助手、温柔知心、严谨导师、创意搭档、效率助理、幽默搭子
- 自定义人格：头像可选内置 12 个 emoji，或上传自定义图片（JPG / PNG / WebP / GIF，≤10 MB，自动裁成 160×160 方形头像）；名称（≤24 字）、一句话简介（≤80 字）、人格设定（≤2000 字）
- 自动保存，下一条消息开始生效；刷新、重启后保留；“恢复默认”一键回到默认助手
- 人设会作为 system prompt 注入每轮对话，同时保留 DeepSeek 基础身份
- 可从侧边栏“人设角色”、设置页“人设角色”或欢迎页“当前人设”胶囊进入

### 欢迎页随机推荐
- 每次进入欢迎页或新建对话时，随机抽取 **3 个通用问题 + 1 个新闻/热点提示**
- 点击「换一批」立即重新抽取
- 点击新闻/热点提示会自动填入输入框并开启「智能搜索」；普通提示不会改变搜索设置

### 手机端风格与桌面壳
- 快速模式（`deepseek-flash`）/ 专家模式（`deepseek-v4-pro`）
- 图片识图：选择图片时自动切回快速模式
- 语音输入（ASR 转文字）、语音朗读（TTS），以及单轮按键说话（push-to-talk）的**语音通话浮层**
- 窄窗口（<768px）自动切换为手机式抽屉 + 底部输入布局
- 中文 / English；亮色 / 暗色 / 跟随系统
- Electron 原生窗口、菜单栏（新对话 `Ctrl+N`、设置 `Ctrl+,`、缩放、全屏）
- `file://` 加载；数据和附件保存在本机

## 界面预览

| 人设角色 | 账号与余额 |
| --- | --- |
| ![预设人设](assets/screenshots/persona-presets.png) | ![账号与余额（模拟数据）](assets/screenshots/account-balance.png) |

| 自定义人格 | 移动布局 |
| --- | --- |
| ![自定义人格](assets/screenshots/persona-custom.png) | ![移动布局](assets/screenshots/persona-mobile.png) |

> 截图来自本地测试环境；“账号与余额”图中的用户与金额为模拟数据。

## 下载与使用

前往 [GitHub Releases](https://github.com/xingkong791384/DeepSeek-Desktop/releases/latest) 下载最新的 Windows 便携包（当前版本 `1.1.2`）：

`DeepSeek-Desktop-1.1.2-win32-x64.zip`

解压后运行 `DeepSeek.exe` 即可。系统要求：**Windows 10/11 x64**。

首次启动会打开设置窗口：
1. **账号登录**：在“账号与余额”中登录 DeepSeek 账号；或
2. **API Key**：在“数据管理”中填入 DeepSeek API Key。

聊天和语音需要网络和相应凭证。应用不内置任何 API Key。

应用数据保存在 `%APPDATA%\DeepSeek Desktop`。卸载或迁移前可在应用内导出历史；Token、API Key 不会写入导出的历史记录。

## 从源码构建

环境：Windows、Node.js 24+（本项目在 Node 26 上验证）、pnpm 11、npm。首次安装 Electron 需要下载对应的 Electron 二进制。

```powershell
# 1. 前端依赖与构建
pnpm install --frozen-lockfile
pnpm type
pnpm build

# 2. 把前端产物交给桌面壳
if (Test-Path desktop\app) { Remove-Item -Recurse -Force desktop\app }
Copy-Item -Recurse dist desktop\app

# 3. 安装 Electron 并打包便携版
cd desktop
npm ci
npm run package
```

产物：`desktop\release\DeepSeek-win32-x64\DeepSeek.exe`。

`desktop\package.cjs` 会优先使用本机 Electron 缓存中的 Windows x64 zip；没有缓存时由 `@electron/packager` 自行下载。若打包时环境中有 `ELECTRON_RUN_AS_NODE`，请先移除该变量，以免 Electron 以 Node 模式启动。

开发模式：

```powershell
# 终端 A：前端开发服务器（默认 http://localhost:8090）
pnpm dev

# 终端 B：让桌面壳加载开发服务器
$env:DS_DESKTOP_DEV_URL = 'http://localhost:8090'
cd desktop
npm start
```

隔离测试或使用独立配置时，可在启动前设置绝对路径 `DS_USER_DATA_DIR`（例如 `$env:DS_USER_DATA_DIR = 'D:\DeepSeekTest'`）；未设置时使用 `%APPDATA%\DeepSeek Desktop`。

## 项目结构

```
.
├─ src/                      # chat-demo 前端源码（本项目已修改）
│  ├─ components/            # 设置、账号、人设、欢迎页、语音等 UI
│  └─ services/              # API、账号、人设、模式、语音、会话存储
├─ desktop/                  # Electron 桌面壳
│  ├─ main.cjs               # 窗口、菜单、权限、IPC
│  ├─ preload.cjs            # 受限的 preload 桥
│  ├─ account.cjs            # 账号授权、余额、加密凭证
│  ├─ package.cjs            # @electron/packager 打包脚本
│  └─ icon.ico
├─ assets/                   # 图标与界面截图
├─ THIRD_PARTY_NOTICES.md
├─ SECURITY.md
├─ LICENSE                   # MIT
└─ README.md
```

- 前端：React 18、Zustand、Rspack、TypeScript、KaTeX、Mermaid、IDB、fflate
- 桌面：Electron 45、`@electron/packager` 20

## 账号登录实现说明

账号逻辑位于 `desktop/account.cjs`，运行在 Electron 主进程中，通过 `preload.cjs` 暴露给渲染层（`src/services/account.ts`）：

1. `POST {platform}/auth-api/v0/dsh/auth_init`：发送 PKCE S256 challenge、state 与本机回调地址，获得授权 URL；
2. 在系统浏览器中打开授权页，用户在 DeepSeek 平台完成登录；
3. 本机 `127.0.0.1` 回调服务收到 `code`，再 `POST /auth-api/v0/dsh/auth_exchange` 换取 token；
4. 资料来自 `/auth-api/v0/users/current`，余额来自 `/api/v0/users/get_user_summary`；
5. 之后的模型、文件与语音请求使用 `x-dsh-auth-token` 头。

回调地址与授权页都会校验同源（`platform.deepseek.com`）和固定路径（`/dsh/authorize`、`/dsh/authorized`），只允许 http(s) 外链在系统浏览器打开。该流程参考 DeepSeek Harness 的 `dsh-deepseek-account` 行为实现，**并非 DeepSeek 官方公开的稳定 API**，后续可能发生变化。

## 已验证与已知限制

已在本机 Windows 上完成：

- `pnpm type`、`pnpm build` 通过；Electron 开发版与打包后的 `DeepSeek.exe` 均能启动并加载 `app.asar` 内的资源
- 使用本地模拟接口验证：快速 / 专家模式的模型映射、流式回复渲染、欢迎页随机推荐与「换一批」、新闻提示自动开启智能搜索
- 使用本地模拟接口验证：人设预设 / 自定义内容进入 system prompt、自动保存与恢复默认
- 使用本地模拟账号服务验证：登录 → 回调 → 换取 Token → 资料 / 余额 → 退出；以及登录后仅携带账号令牌发起对话
- 使用本地模拟语音与虚拟麦克风验证：语音通话的录音 → ASR → 发送 → TTS 链路
- 打包版 v1.1.1 启动后显示 3 个随机通用提示 + 1 个新闻/热点提示 + 「换一批」
- 打包版 v1.1.2 验证头像区：12 个单码点 emoji、上传 JPG/PNG/WebP/GIF 后自动裁成 160×160 WebP、点选 emoji 可切回；旧版组合 emoji 会迁移为「🎓」

已知限制：

- 仅提供 Windows x64 便携包；未提供 macOS / Linux 构建、安装器、自动更新或代码签名
- 尚未使用真实 DeepSeek 账号核验真实余额、计费、真实模型回答与真实 ASR/TTS 音质；需要用户在自己的账号下确认
- 没有账号注册表单与云端历史同步；不包含“生成图片”能力，图片能力是理解用户上传的图片
- 语音通话是单轮按键说话，不是手机端的连续全双工通话；桌面端没有摄像头“拍照提问”
- 账号授权流程来自对 DSH 的兼容实现，可能随平台更新失效

## 安全与隐私

- 无自建后端、无遥测；请求直接从本机发往 DeepSeek 服务
- API Key 由上游 chat-demo 保存在本地 web storage；账号 Token 由主进程用 `safeStorage` 加密保存，退出登录即删除
- 渲染进程启用 `contextIsolation`、`sandbox`，禁用 `nodeIntegration`；仅开放麦克风 / 剪贴板所需权限
- 详细说明与漏洞报告方式见 [SECURITY.md](SECURITY.md)

## 许可与致谢

- 前端基础：[DeepSeek chat-demo](https://github.com/deepseek-ai/chat-demo)（MIT，原版权声明保留在 `LICENSE` 中）
- 鲸鱼图标：[Simple Icons](https://simpleicons.org/)（SVG 路径为 CC0 1.0；商标归 DeepSeek 所有）
- API 文档：[DeepSeek API Docs](https://api-docs.deepseek.com/)
- Android DeepSeek 2.10.0 仅作为布局与功能参考，未包含其代码或资源

完整第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。本项目以 MIT 许可证发布。

## 版本记录

- **1.1.2** — 修复头像区一个格子显示两个 emoji 的问题；移除手动 emoji 输入，新增自定义图片头像（12 个单码点 emoji + 上传/更换头像）
- **1.1.1** — 欢迎页快捷提问改为随机推荐 + 新闻/热点提示，新增「换一批」；点击新闻提示自动开启「智能搜索」
- **1.1.0** — 新增「人设角色」页面、6 个预设人设与自定义人格、欢迎页人设入口
- **1.0.0** — 首个桌面版：手机端风格布局、快速/专家模式、识图、语音输入/朗读/通话、账号登录与余额查看

---

**English:** A community Windows desktop client built on DeepSeek's official open-source chat-demo. It adds optional DeepSeek account sign-in and balance viewing, six presets plus a custom persona editor, and randomized welcome prompts with a news card that turns on smart search. Download the Windows x64 zip from Releases, or build from source with pnpm and Electron. Not affiliated with DeepSeek; MIT licensed.
