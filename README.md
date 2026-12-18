# ExcaliDrawio

基于 Tauri 2 的本地桌面应用，可同时打开、编辑和保存 **Excalidraw**（`.excalidraw`）与 **draw.io**（`.drawio`）文件。支持 Windows、macOS 和 Linux，两个编辑器资源均随应用打包，离线可用。

## 功能

- **双格式编辑**：内置官方 `@excalidraw/excalidraw` 组件，以及从 draw.io 官方发布包提取的完整离线 Web 应用（非 iframe 远程嵌入）。
- **多标签页**：同时打开多个文件，保留每个标签页的编辑状态与撤销历史；支持切换、关闭、未保存提示。
- **新建与保存**：新建 Excalidraw / draw.io 文件，保存、另存为；所有文件直接写入本地磁盘。
- **系统文件关联**：安装包注册 `.excalidraw` 与 `.drawio`；双击文件或「打开方式」启动应用并直接打开文件。应用已运行时再次打开文件，会转发到已有窗口并新建标签页。
- **目录侧栏**：打开本地文件夹，树状展示子目录和文件（懒加载），点击 `.excalidraw` / `.drawio` 即可打开。
- **文件管理**：在侧栏内联重命名、删除文件或目录（删除前确认；涉及已打开标签页时会提示）。目录重命名后，已打开标签页的路径同步更新。
- **桌面体验**：记住上次打开的文件夹、最近打开的文件、侧栏宽度；未保存关闭/退出确认；窗口标题显示文件名与未保存状态。

## 快捷键

| 操作 | Windows / Linux | macOS |
| --- | --- | --- |
| 新建 Excalidraw | `Ctrl+N` | `⌘N` |
| 新建 draw.io | `Ctrl+Shift+N` | `⌘⇧N` |
| 打开文件 | `Ctrl+O` | `⌘O` |
| 打开文件夹 | `Ctrl+Shift+O` | `⌘⇧O` |
| 保存 | `Ctrl+S` | `⌘S` |
| 另存为 | `Ctrl+Shift+S` | `⌘⇧S` |
| 关闭当前标签页 | `Ctrl+W` | `⌘W` |
| 切换标签页 | `Ctrl+Tab` / `Ctrl+Shift+Tab` | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| 退出应用 | `Ctrl+Q` | `⌘Q` |

在 Excalidraw 画布、draw.io iframe 内部或侧栏重命名输入框中，保存、关闭标签页等应用级快捷键同样生效。侧栏目录树中支持 `F2` 重命名、`Delete` 删除。

## 开发

环境要求：Node.js 22+、Rust 1.77+、对应平台的 [Tauri 2 系统依赖](https://v2.tauri.app/start/prerequisites/)。

首次获取代码需初始化 draw.io 子模块（也可直接运行 `make deps`）：

```bash
git submodule update --init --recursive
npm install
npm run tauri dev      # 启动 Vite + Tauri 窗口
npm run test           # 前端单元测试（Vitest）
cd src-tauri && cargo test   # Rust 单元测试
```

仅调试前端界面也可以运行 `npm run dev`，但文件系统与原生对话框依赖 Tauri 运行时。

## 构建与打包

```bash
npm run tauri build
```

Tauri 会按当前操作系统生成对应安装包（配置为 `targets: "all"`）：

- **Windows**：NSIS 安装程序、MSI（文件关联与协议由安装包写入注册表）
- **macOS**：`.app`、`.dmg`（`Info.plist` 中包含 `CFBundleDocumentTypes` 与导出的 UTI）
- **Linux**：`.deb`、`.rpm`、AppImage（`.desktop` 文件写入 `MimeType` 与 `Exec=excali-drawio %F`；`.deb` / `.rpm` 同时安装 `src-tauri/linux/excalidrawio-mime.xml` 到 `/usr/share/mime/packages/`，让 `*.excalidraw`、`*.drawio` 注册为独立 MIME 类型。AppImage 的 MIME 注册取决于桌面集成工具）

Tauri 打包是平台相关的，每个平台的安装包需要在对应系统（或对应 CI runner）上构建。也可以在 Linux 上只构建指定格式，例如：

```bash
npm run tauri build -- --bundles deb
```

### 使用 Makefile

根目录的 `Makefile` 封装了各系统的安装包构建入口（`make` 默认显示帮助）：

```bash
make help          # 查看全部目标与当前系统
make deps          # 初始化子模块 + npm ci + 同步 draw.io 资源
make installers    # 构建当前系统的全部安装包
make linux         # Linux：deb + rpm + AppImage     （需在 Linux 上）
make windows       # Windows：NSIS + MSI             （需在 Windows 上）
make macos         # macOS：.app + .dmg              （需在 macOS 上）
make deb           # 单独构建某一种格式；rpm/appimage/nsis/msi/app/dmg 同理
make artifacts     # 列出已生成的安装包
make test          # Vitest + cargo test
make clean         # 清理 dist/ 与 src-tauri/target/

# draw.io 子模块
make submodule-init     # 初始化并检出子模块
make submodule-update   # 同步子模块配置并检出记录的提交
make submodule-pull     # 更新 drawio 子模块到上游最新提交
make submodule-status   # 查看子模块状态
make sync-drawio        # 从子模块同步 draw.io 资源到 public/drawio/
```

Tauri 安装包依赖目标系统的原生工具链：`make installers` 会自动识别当前系统（Linux / macOS / Windows，含 Git Bash 等 MSYS 环境）并选择对应格式；在非目标系统上调用 `make windows`、`make macos`、`make linux` 等目标会直接报错提示，不会尝试交叉编译。安装包输出在 `src-tauri/target/release/bundle/` 下。

### 文件关联配置

见 `src-tauri/tauri.conf.json` 的 `bundle.fileAssociations`：

- `.excalidraw` → `application/x-excalidraw`（macOS UTI `app.excalidrawio.excalidraw`，遵循 `public.json`）
- `.drawio` → `application/x-drawio`（macOS UTI `app.excalidrawio.drawio`，遵循 `public.xml`）

应用启动时从命令行参数（Windows/Linux）、单实例转发参数（第二次启动）以及 macOS 的 `RunEvent::Opened`（Finder 双击 / 拖到 Dock）接收文件路径；就绪前到达的路径会暂存在 Rust 侧队列中，由前端启动后取出打开。

## 目录结构

```
├── .gitmodules               # draw.io 子模块配置
├── Makefile                  # 各系统安装包构建入口
├── scripts/                  # 版本更新与 draw.io 资源同步脚本
├── vendor/drawio/            # draw.io 官方仓库子模块（v33.0.2，Apache-2.0）
├── public/drawio/            # 由子模块同步生成的 draw.io 静态资源（已忽略）
├── src/
│   ├── App.tsx               # 标签页、打开/保存/关闭流程、快捷键、退出保护
│   ├── components/           # TabBar、Toolbar、Sidebar、FileTree、编辑器、弹窗、Toast
│   ├── hooks/useFolderTree.ts# 目录树状态：懒加载、刷新、重命名/删除后的路径重映射
│   ├── lib/                  # Tauri 桥接、路径处理、格式校验、最近文件
│   └── styles/app.css        # 全部界面样式
└── src-tauri/
    ├── src/files.rs          # 读写/列目录/重命名/删除命令与校验（含单元测试）
    ├── src/lib.rs            # 应用入口、单实例、打开文件队列、macOS 菜单与事件
    ├── capabilities/         # Tauri 权限（core + dialog）
    ├── icons/                # 由 app-icon.svg 生成的全平台图标
    ├── linux/                # Linux shared-mime-info 定义（*.excalidraw / *.drawio）
    └── tauri.conf.json       # 窗口、打包、文件关联配置
```

## 实现说明

### Excalidraw

- 使用官方 React 组件，按标签页保持挂载（隐藏但保留状态）。
- 初次加载后以第一帧 `onChange` 作为基线，用元素的 `id/version/versionNonce/删除标记`、图片文件集合与背景设置计算签名；仅选择、平移、缩放不会误标为「未保存」。
- 保存时通过 `excalidrawAPI` 读取最新 `elements / appState / files`，用官方 `serializeAsJSON` 序列化并写入磁盘。
- 隐藏了组件自带的「打开 / 保存到磁盘」等浏览器文件菜单，统一走应用自己的文件流程。

### draw.io

- 通过 git 子模块引入官方 draw.io 仓库（固定到 `v33.0.2`），开发与构建前由 `scripts/sync-drawio.mjs` 将 `src/main/webapp` 同步到 `public/drawio/`，由应用同源提供（`/drawio/index.html`），因此离线可用，也满足 draw.io 对嵌入方同源的要求。
- 通过 draw.io 的嵌入协议（`?embed=1&proto=json`）加载 XML、接收 `autosave` 事件，并在保存时发送 `action: "export", format: "xml"` 获取最新 XML；压缩与未压缩的 `.drawio` 文件都支持。
- 首次加载发送 `fit: 1`，让图表居中显示；保存栏由应用顶栏统一提供。
- 由于 draw.io 位于同源 iframe，父页面会把 `Ctrl/⌘+S`、`W`、`O`、`N`、`Tab` 等快捷键桥接到应用逻辑。

### 文件操作

- Rust 命令：`read_text_file`、`write_text_file`、`list_directory`、`rename_path`、`delete_path`、`canonicalize_path`、`take_pending_open_files`、`quit_app`。
- 打开文件前校验内容（Excalidraw JSON 结构、draw.io XML 根节点），无效文件不会创建标签页。
- 重命名会拒绝路径分隔符、控制字符与 Windows 非法字符，并阻止覆盖已有文件；目录重命名后同步重映射标签页、最近文件与树缓存。
- 删除为**永久删除**（不进入回收站），执行前弹出确认框；同时关闭受影响的已打开标签页并提示。
- 另存为未填写扩展名时自动补全对应扩展名；不允许另存为到另一个已打开标签页占用的路径。
- 关闭或退出时如有未保存内容，会弹出确认框；窗口关闭可选择「取消 / 不保存并退出 / 全部保存并退出」。macOS 上关闭窗口会隐藏窗口并保留会话，点击 Dock 图标重新显示，`⌘Q` 才真正退出。

## 说明与限制

- `.excalidraw` 仅支持场景 JSON；不解析内嵌场景的 PNG。`.drawio` 仅支持 XML/mxfile，不支持 SVG 图表导入。
- Excalidraw 的图片以 dataURL 存入文件；大文件保存时会有一次完整序列化与写入。
- 嵌入的 draw.io 版本由子模块固定为官方 `v33.0.2`，更新时可运行 `make submodule-pull` 或在 `vendor/drawio` 切换到目标 tag 后提交新的子模块指针；资源会在下次开发或构建时自动同步。
- 进程退出、关机等强制结束不会触发保存提示；请使用应用内关闭/退出与保存快捷键。

## 第三方组件

- [Excalidraw](https://github.com/excalidraw/excalidraw)（MIT）— `@excalidraw/excalidraw` 0.18.1
- [draw.io](https://github.com/jgraph/drawio)（Apache-2.0）— 通过 git 子模块引入 `vendor/drawio/`，许可证见 `vendor/drawio/LICENSE`
- [Tauri](https://tauri.app)（Apache-2.0 / MIT）、React、Vite、Lucide 图标

## 许可证

本项目自身以 [MIT License](LICENSE) 发布。

第三方组件保留各自许可证：Excalidraw 为 MIT；draw.io 为 Apache-2.0，许可证见 `vendor/drawio/LICENSE`（同步后的 `public/drawio/LICENSE`）。`vendor/drawio/` 中的 draw.io 源码与资源不属于本项目 MIT 许可证的覆盖范围。
