<p align="center">
  <img src="public/yomira.svg" width="88" height="88" alt="Yomira 标志" />
</p>
<h1 align="center">Yomira</h1>
<p align="center">用心打造的浏览与阅读空间。</p>
<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="README.ja.md">日本語</a>
</p>
<p align="center">
  <a href="https://github.com/Nya-Foundation/Yomira/releases">下载</a> ·
  <a href="docs/ROADMAP.md">路线图</a> ·
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

Yomira 是面向 Android、Windows、Linux 和 macOS 的非官方 E-Hentai / ExHentai 客户端，
使用 Rust、Tauri 2 和 React 构建。它沿用
[Ehviewer_CN_SXJ](https://github.com/xiaojieonly/Ehviewer_CN_SXJ) 的画廊使用习惯，
界面同时适配触控、键盘和鼠标。

Yomira 与 E-Hentai 或 EhViewer 维护者无隶属关系。所连接的服务包含成人内容，
仅限已达到所在司法辖区法定成年年龄的用户使用。

## 功能

- **浏览。** 首页、热门、关注和排行榜；网格与列表布局；按分类、评分和页数筛选；
  以图搜图、标签自动补全和保存搜索。尚未读完的画廊会排在首页顶部。
- **画廊。** 标签、预览、评分、评论、可搜索并带备注的在线收藏、新旧版本跳转、种子和归档下载。
  标签可显示中文翻译。右键点击或长按卡片和标签可打开操作菜单。
- **链接。** 画廊链接可从搜索框、命令面板和评论中直接在应用内打开；在 Android 上也可从其他应用分享过来打开。
  Android 12 及以上版本要让点按的链接直接在 Yomira 中打开，请先在系统的应用设置中，于“默认打开”下允许这些链接。
- **阅读。** 分页与连续模式、从右向左阅读、适应页面或适应宽度、全屏、缩放与平移、
  可调的预加载数量，并保存阅读位置。
- **下载。** 持久化的下载队列，支持暂停、继续、重试、标签、搜索和排序，可逐页下载，也可用 GP 或 Credits
  下载站点打包的归档。已保存的页面无需联网即可阅读，未下载完成的画廊也可以。账号页面会显示你的 GP 和 Credits。
- **个性化。** 浅色、深色与跟随系统的主题、中英文界面、界面缩放与密度、历史记录，
  以及按标题、上传者或标签屏蔽内容。
- **应用锁。** 可选的 PIN，在打开应用和返回应用时要求输入；手机上支持指纹或面容解锁。
  设置 PIN 后，Android 的最近任务列表不会显示应用预览。
- **网络。** 代理、DNS over HTTPS、内置与自定义 hosts、图片分辨率，以及有容量上限的图片缓存。

本地收藏、MyTags 编辑、备份与导入和 iOS 尚未提供，详见[路线图](docs/ROADMAP.md)。

## 截图

截图来自内置演示，使用虚构的画廊和原创插画，不包含账户数据或来自服务端的图片。

![桌面端画廊列表](docs/screenshots/gallery-list.png)

<p align="center">
  <img src="docs/screenshots/gallery-detail.png" width="49%" alt="画廊页面" />
  <img src="docs/screenshots/reader.png" width="49%" alt="阅读器" />
</p>
<p align="center">
  <img src="docs/screenshots/gallery-list-mobile.png" width="280" alt="手机上的画廊列表" />
  <img src="docs/screenshots/settings-light-mobile.png" width="280" alt="浅色主题的设置页面" />
</p>

## 安装

从 [GitHub Releases](https://github.com/Nya-Foundation/Yomira/releases) 下载安装包。
每个版本都附带 `SHA256SUMS` 校验文件。

| 平台 | 安装包 | 说明 |
| --- | --- | --- |
| Android 7.0+ | 通用 APK（ARM64、ARMv7） | 已签名 |
| Windows x64 | `.exe` 安装程序 | 未签名；SmartScreen 可能提示警告 |
| Linux x64 | `.deb`、`.AppImage` | 在 Ubuntu 22.04 上构建 |
| macOS | 分别适用于 Apple Silicon 和 Intel 的 `.dmg` | 未签名且未经公证；首次启动会被 Gatekeeper 拦截 |

有新版本发布时 Yomira 会提示，但不会自动安装。直接安装新版本覆盖旧版本即可，数据会保留。

## 开发

安装 [Tauri 所需的依赖](https://v2.tauri.app/start/prerequisites/)、
Rust 1.92.0、Node.js 24.x（24.10 或更高版本）和 Bun 1.2.18。

```sh
git clone https://github.com/Nya-Foundation/Yomira.git
cd Yomira
bun install --frozen-lockfile
bun run tauri dev
```

`bun run dev` 会在浏览器中以虚构数据运行界面，足以完成大部分前端工作。
网络、下载和登录需要在 Tauri 应用中运行。

```sh
bun run build        # 类型检查与前端生产构建
bun run test:unit    # 前端单元测试
bun run test:e2e     # 浏览器测试；首次需运行 `bunx playwright install chromium`
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

## 文档

以下文档目前以英文提供。

| 文档 | 内容 |
| --- | --- |
| [参与贡献](CONTRIBUTING.md) | 协作流程、必需的检查和拉取请求规则 |
| [架构](docs/ARCHITECTURE.md) | 代码结构、IPC 约定、存储与验证 |
| [设计系统](docs/DESIGN_SYSTEM.md) | 设计变量、布局和交互规则 |
| [构建](docs/BUILDS.md) | 各平台的构建方法与 Android 签名 |
| [发布](docs/RELEASING.md) | 版本如何发布以及发布的内容 |
| [性能](docs/PERFORMANCE.md) | 性能分析工具与参考测量数据 |
| [路线图](docs/ROADMAP.md) | 计划中的工作 |

## 数据与隐私

应用数据保存在各平台的应用目录中。会话保存在其中的 `cookies.json`，仅当前用户可读。
Yomira 不包含任何统计或遥测。它只连接画廊服务及其图片服务器、用于下载标签词典的
jsDelivr 或 GitHub、每天一次用于检查新版本的 GitHub（可关闭），以及在启用 DNS over HTTPS 时连接 DNS 解析服务。

应用锁只阻止他人进入界面，不会加密下载内容或数据库；忘记 PIN 后只能通过清除应用数据来重置。

提交问题报告时，请勿包含 Cookie 或个人画廊。

## 致谢与许可证

Yomira 基于 **xiaojieonly 与 Ehviewer_CN_SXJ 贡献者**，以及
**Hippo Seven 与原版 EhViewer 贡献者**的工作构建。解析器、URL 构造、客户端行为，
以及部分下载和标签处理逻辑，均由这些项目的代码改编并移植到 Rust。
标签翻译来自 [EhTagTranslation](https://github.com/EhTagTranslation/Database)。

Yomira 以 **GPL-3.0-only** 许可证分发。上游采用 Apache-2.0 的部分保留其原有条款和署名。
请参阅 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和[第三方声明](THIRD_PARTY_NOTICES.md)。
