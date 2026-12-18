# dsh-skp-viewer

[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](LICENSE)
[![CI](https://github.com/timoduizhang250/dsh-skp-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/timoduizhang250/dsh-skp-viewer/actions/workflows/ci.yml)

在 **DeepSeek Harness（DSH）** 右侧栏里**只读**查看 SketchUp `.skp` 模型与结构体检摘要，并在同一个插件里管理**随包内置的官方 Hew**：启动/关闭、简体中文悬浮层、检查并安装官方 Hew 更新。

- 当前版本：`0.4.0`
- 查看器：`openskp@1.11.0`（MIT，解析 `.skp` 并构建场景/GLB）+ `three@0.180.0`（WebGL 渲染）
- **Hew 由本插件随包分发**：`vendor/hew/win-x64/` 是官方 Hew 1.5.2 Windows x64 的**未修改原版**运行文件（`hew.exe`、`hew-cli.exe` 与官方许可证）。插件不调用系统安装的 Hew，也不修改或重新打包 Hew；中文只通过运行时悬浮层覆盖界面文字。
- 许可证：**AGPL-3.0-only**，详见 [LICENSE](LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

> 本包目前只内置 **Windows x64** 版 Hew。查看器本身可在 DSH Web 支持的平台使用；Hew 面板在非 Windows x64 上会明确提示不支持，不会回退去启动系统安装的 Hew。

## 功能

### `.skp` 只读查看器

- **3D 预览**：真实透视相机，保留材质基础色与贴图；左键拖动旋转、右键拖动平移、滚轮缩放；「重置视角」重新适配模型；「收起面板 / 展开面板」切换 3D 区域高度。
- **顶栏信息**：文件名、`只读预览`、结构体检徽标、容器版本、单位、文件大小、标签数、场景数、解析耗时；右侧「Hew 中文」入口。
- **统计卡**：顶层实例数（组 / 组件）、放置实例总数与最大深度、三角面与原始面数、定义数、材质数与贴图数。
- **结构树**：从根实例展开的部件树：实例名、定义名、Group/Component 标记、所属标签、放置次数、隐藏标记、直接面/边数；共享实例标 `×N`；可逐级展开/收起，点击节点高亮对应实例。
- **结构体检**：8 项可程序判断的启发式检查（见下表）。
- **材质**：名称、色块、透明度、是否有贴图；贴图文件名、物理尺寸（mm）与数据大小。

只读预览不会保存、不会回写 `.skp`，也不提供编辑入口。

### 内置 Hew 管理

点击预览顶栏右侧的 **「Hew 中文」**，在 DSH 右侧栏打开管理面板：

- 查看内置 Hew 是否运行、版本、PID、中文叠加层是否生效、CDP 端口；内置 Hew 与词库不匹配或本机另有 Hew 运行时显示警告；
- **「中文叠加层（悬浮翻译）」**：关闭后内置 Hew 立即恢复英文，再次开启恢复中文；Hew 文件本身不变；
- **「重新应用中文叠加层」**：重新连接并注入/恢复中文；
- **「启动 Hew（中文）」**：由插件启动**自己随包携带的** Hew，自动打开回环调试端口并注入中文；
- **「关闭 Hew」**：只对插件内置 Hew 发送正常关闭请求（不带 `/F`）；若 Hew 有未保存修改，请在 Hew 窗口处理保存提示。不会关闭其他 Hew；
- **「检查更新」**：读取 Hew 官方更新清单并与插件内置版本比较；有新版本时显示更新说明与 **「下载更新」/「更新内置 Hew」**。

面板只管理内置 Hew 的启动、界面语言与更新，不改变 Hew 的建模功能、文件格式或内核。

## 安装

### 使用发布包

1. 从 [GitHub Releases](https://github.com/timoduizhang250/dsh-skp-viewer/releases) 下载 `dsh-skp-viewer-<版本>.tgz`。
2. 在 DSH 的插件管理中安装该包并启用 `dsh-skp-viewer`；客户端 bundle 更新后刷新页面（`Ctrl+R`）即可。
3. 在 DSH 工作区中打开任意 `.skp` 文件：右侧文档预览会按扩展名路由到本查看器。若安装了 `dsh-better-sidebar` 且由它接管文件打开，也会通过它公开的 `registerFileViewer` 进入同一个查看器（可选，不装不影响原生预览）。
4. 在预览顶栏点击 **「Hew 中文」**，从面板启动内置 Hew。

> 插件目录需对当前用户可写，内置 Hew 更新才会成功写入 `vendor/hew/win-x64/`。

### 从源码运行

要求 Node.js 20 或更新版本、npm；Windows x64 上使用 Hew 面板还需要 WebView2 Runtime（Windows 11 与多数 Windows 10 已自带）。

```powershell
npm ci
npm run build
npm test
npm pack --dry-run
```

开发时修改 `src/*` 后重新 `npm run build`；DSH 直接加载构建产物 `lib/client.js`，因此需要提交构建产物或重新打包。修改 `index.js` 或 `lib/hew-host.js` 后，在 DSH 插件管理中关闭再启用本插件（或重启 DSH）；仅客户端 bundle 更新时刷新页面即可。

## 中文叠加层的工作方式

- 内置 Hew 保持官方原版。插件以环境变量 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port> --remote-allow-origins=*` 启动 `vendor/hew/win-x64/hew.exe`（端口在 `9333–9343` 中自动选择空闲端口，只绑定本机回环地址）。
- 通过 CDP 注入 `lib/hew-overlay.js`，对 Hew 的 WebView2 页面做界面文本的中文覆盖。运行时源码在 `src/hew-overlay-runtime.js`，自包含词库在 `i18n/hew/`，构建产物为 `lib/hew-overlay.js` 与 `lib/hew-overlay-meta.json`（当前标识 `1.5.2-zh-CN.1`，静态词条 2,419、动态模板 615 条 / 762 个变体）。
- 如果内置 Hew 已经在没有调试端口的情况下运行，面板会提示无法注入。请先在 Hew 中保存并正常退出，再从面板点击「启动 Hew（中文）」。
- 偏好状态保存在 `%LOCALAPPDATA%\dsh-skp-viewer\hew-state.json`（可用环境变量 `DSH_SKP_VIEWER_HOME` 覆盖根目录）；下载的更新包在 `%LOCALAPPDATA%\dsh-skp-viewer\updates\`，校验安装成功后会删除。
- 因为启动的是未修改的官方可执行文件，它使用与官方 Hew 相同的用户配置目录；插件不会删除或改写这些配置。
- 叠加层只翻译界面文本，不改变 Hew 的文件内容、几何、材质、命令行为；关闭后立即恢复英文。

## 内置 Hew 的官方更新

- 更新清单地址：`https://github.com/hew3d/hew/releases/latest/download/latest.json`（Hew 官方 GitHub Releases）。
- **下载并校验**：只接受 `https://github.com/hew3d/hew/...` 的下载地址；清单必须带官方发布签名。插件用内置的 Hew 官方 Tauri updater 公钥（与上游 `tauri.conf.json` 一致，key id `7d1ab068250f57b7`）校验安装包：Blake2b-512 预哈希 + Ed25519（Minisign）。签名不匹配或缺失时拒绝安装并删除临时文件。
- **替换的是插件自带副本**：用内置的 7-Zip 从已验签的官方安装包中只提取 `hew.exe` 与 `hew-cli.exe`，核对提取后的版本与更新清单一致，再暂存并替换 `vendor/hew/win-x64/` 下的两个文件；替换失败会回滚旧文件。**不运行系统安装程序，不修改系统安装的 Hew，也不改用户数据。** 更新完成后，下次从面板启动即使用新版本。
- **前置条件**：更新前必须先通过面板关闭插件内置的 Hew；若本机有别的 Hew 在运行，插件不会操作它，但启动内置 Hew 时会提示冲突，需先正常退出那个 Hew。
- **词库匹配**：如果新 Hew 的版本与 `lib/hew-overlay-meta.json` 不一致，面板会提示「词库不匹配」，新版本新增/改动的文案可能暂时保持英文，直到插件重新生成并发布词库；不影响 Hew 启动与建模。
- **界面与验证范围**：当前官方最新版即 1.5.2，真实 DSH 面板中的「检查更新」会显示已是最新；下载 → 验签 → 解包 → 替换 → 回滚保护由 `scripts/e2e-update.mjs` 在临时副本中用官方 1.5.1 → 1.5.2 验证。尚未有比 1.5.2 更新的官方版本可供在真实界面点击升级，因此该界面分支仅由视觉回归覆盖。
- **安全边界**：开启叠加层期间，本机回环端口提供 CDP 调试入口，本机其他进程理论上可访问；请只在可信本机使用，不要把该端口转发到网络。详见 [SECURITY.md](SECURITY.md)。

## 结构体检项（启发式，不替代规范全文验收）

| id | 判定 | 说明 |
|---|---|---|
| `single-top-component` | 顶层仅 1 个实例且其定义为组件（非 Group）→ pass | 对应「单一顶层装配组件」；多个顶层实例或顶层为 Group → warn |
| `no-raw-groups` | 所有持久定义中没有 `isGroup` 的定义 → pass | 对应「不保留原始组」；列出原始组名 |
| `no-empty-definitions` | 无「无面、无边、无子实例」的定义 → pass | 空定义 |
| `no-unused-definitions` | 所有定义都能从根实例到达 → pass | 未使用定义 |
| `meaningful-names` | 无 `组“25”#1`、`Group 3`、`Definition 4` 等自动名 → pass | 自动命名定义计数 |
| `loose-root-geometry` | 根层没有未归入实例的游离面/边 → pass | 根层裸几何 |
| `shared-components` | 统计被放置 >1 次的定义 | 有共享 → pass；没有 → info（非错误） |
| `material-textures` | 统计带贴图材质数 | >0 → pass；=0 → info；**不能**据此判断砖/木/石是否按要求用了真实贴图 |

每个 warn 项会给出数量、示例名称与一句建议。检查器只报告事实，不修改模型。

**明确未自动检查**（需人工验收或后续增强）：几何水密/法线/重叠与穿插、定义内部子件是否应为组件、部件树语义是否合理、共享实例是否 UV/材质一致、材质命名是否符合规范、贴图文件是否真实可用与物理尺寸/平铺是否正确、UV 朝向、大面积砖木石是否必须真实贴图、场景/标签组织语义等。

## 已知限制

- `.skp` 解析能力取决于 OpenSKP（读取 SketchUp 2021+ 新格式与 classic 3–2020；当前测试样本为 SU 2022 原生、Hew 导出与 Hew 贴图小样）。损坏/加密/过旧特殊文件可能失败，界面会显示错误详情与重试。
- 只读查看与结构预检；不渲染场景页面切换、剖切、动态组件行为、尺寸标注、文字、线稿边线等 SU 专有表现；以 OpenSKP 导出的三角网格 + 材质贴图近似显示。
- 大文件：解析/构建/转 GLB 目前在主线程同步执行，数百 ms 以上会短暂阻塞界面；尚未做 Worker 化。树最多存 3000 节点、深度 24，超出会标记截断。
- 文件读取上限：宿主 `workspaceFiles.readBytes` 无 range 时按 `maxFileBytes`（默认 32 MB）整文件读取，超限返回 `workspace-file/too-large`；当前实现只在返回 `eof:false` 时续读，超过上限的 `.skp` 会显示读取失败。
- 结构检查是启发式，不覆盖规范全部验收项；对导入的历史 SU 模型可能出现大量 Group/自动命名提醒，这是有意暴露事实，不是查看器错误。
- better-sidebar 适配已实现并通过构建产物契约测试与模拟容器视觉验证；若版本没有 `registerFileViewer` 或 `remote.workspaceFiles.readBytes` 行为不同，原生右侧栏预览仍可用。
- Hew 集成的实机验证范围是 **Windows x64 + WebView2 + 内置官方 Hew 1.5.2**；macOS/Linux 未打包 Hew、未实机验证。若 Hew 升级后其 WebView 内部 DOM/菜单结构大改，悬浮层词条可能需要重新适配（见 [docs/MAINTAINING.md](docs/MAINTAINING.md)）。
- 更新写入 `vendor/hew/win-x64/`，需要当前用户对插件目录有写权限；若插件安装位置只读，替换会失败并保留旧版运行文件，不会改去安装系统版。更新流程针对当前官方 Tauri 安装包布局（提取根目录 `hew.exe` / `hew-cli.exe`）；若上游未来改变打包结构或签名密钥，会在校验/解包/版本核对阶段安全失败，需要更新插件后再适配。
- 第三方组件及许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)；Hew 上游源码见 <https://github.com/hew3d/hew>。

## 架构

```text
DSH 文档预览（documentPreviews: extensions ['skp'], loading 'bytes-complete'）
        │  props.content.kind === 'bytes' → Uint8Array
        ▼
SkpDocumentBody（src/client.tsx）──┐
                                  ├─► SkpBytesDocument（共享的解析 / 3D / 面板）
better-sidebar 文件标签页 ─────────┘
  registerFileViewer({ exts:['skp'], fetchStrategy:'custom', load })
  load 用 ctx.remote.workspaceFiles.readBytes 分页读字节 → customData
  → SkpFileViewerBody（props.ctx / props.path / props.customData / props.onReload）
SkpBytesDocument（src/client.tsx）内部：
   ├─ openskp: SkpFile.fromBuffer(bytes).parse() → model（结构元数据）
   ├─ openskp: doc.buildScene() → toGLB(scene, {textures:true}) → GLB bytes
   ├─ analyzeSkpModel(model, {scene, byteLength, timings}) → report（src/analyze.js）
   └─ three: GLTFLoader.parse(glb) → WebGLRenderer canvas（轨道控制、材质、贴图）

Hew 管理面板（HewPanel，src/client.tsx）
   ├─ fetch /dsh-skp-viewer/hew/status（同源 + x-dsh-skp-viewer:1）
   └─ POST /dsh-skp-viewer/hew/action
         { action: 'status' | 'launch' | 'close' | 'set-overlay' | 'check-update'
                   | 'download-update' | 'install-update' }
         ▼
index.js host（inject: ['webServer']）──► lib/hew-host.js（createHewService）
   ├─ 只解析插件自带 vendor/hew/win-x64（不回退系统 Hew），读版本；只统计/关闭与自带 exe 路径一致的内置 Hew 进程
   ├─ 以 WebView2 远程调试端口启动/连接内置 Hew（9333–9343 回环端口）
   ├─ CDP 注入/开关 lib/hew-overlay.js，状态写入 %LOCALAPPDATA%\dsh-skp-viewer\hew-state.json
   ├─ 读取官方 GitHub latest.json → semver 比较 → 下载官方安装包到 updates/ → Minisign 验签
   └─ 内置 7z 提取 hew.exe / hew-cli.exe → 核对版本 → 暂存替换 vendor（失败回滚）；不运行安装器
```

- `index.js` 为 host 入口：`inject: ['webServer']`，注册同源 `/dsh-skp-viewer/hew/status` 与 `/action` 路由；请求必须带 `x-dsh-skp-viewer: 1` 头，`/action` 仅接受 `application/json` 的 POST。路由用 `ctx.effect` 管理释放。
- `package.json` 的 `dsh.bundle.patch` 指向 `cordis.patch.yml`（插入 id `skp-viewer` 的 host 行）；`dsh.client.platform: "web"` + `exports["./client"]` 让 DSH 的 client module carrier 加载 `lib/client.js`。
- 客户端 `apply(ctx)` 用 `ctx.locale.register`、`ctx.documentPreviews.register`、`ctx.slots.register({ name: 'sidebar.right.tab.document', key: 'dsh-skp-viewer', locale })` 注册；再用 Cordis 可选注入 `ctx.inject(['betterSidebar'], …)` 调用 `betterSidebar.registerFileViewer` 注册 `.skp` 文件查看器（`id: 'dsh-skp-viewer:file'`，`priority: 100`，`fetchStrategy: 'custom'`）。better-sidebar 不存在时自动跳过，不影响原生预览；全部通过 `ctx.effect` 管理释放。不修改 better-sidebar 本体。
- 两种查看器入口复用同一套只读视图：better-sidebar 的 `load(path, scope, signal)` 只负责用 DSH 公开的 `remote.workspaceFiles.readBytes` 按绝对路径读取（必要时分页），把 `{bytes, byteLength}` 或错误放入 `customData`；`SkpFileViewerBody` 在 better-sidebar 的 flex 列中通过 `.skp-root.is-embedded` 填满容器。
- 渲染使用 `three` 的 `WebGLRenderer`、`GLTFLoader`、`OrbitControls`；打包时 `react` 外置为宿主模块，其余内联进单文件 bundle。
- 样式全部加 `.skp-` / `.hew-` 前缀作用域，使用 DSH 主题变量（`--dsh-*` 等）并提供浅色/深色回退；窄至 520 px 仍可用。
- `install-update` 是当前动作名；`run-installer` 仅作为旧客户端的兼容别名保留，行为同样是「替换插件内置副本」，不会启动安装程序。

## 开发与测试

```powershell
npm ci
npm run build                  # src/client.tsx → lib/client.js
npm test                       # 分析器 + 构建产物契约 + Hew host/验签测试
npm run harness:build          # 独立浏览器 harness（加载真实 lib/client.js）
node test/serve-harness.mjs    # 终端 A，默认 http://127.0.0.1:48231
npm run test:visual            # 终端 B，需要本机 Chrome/Chromium/Edge
```

- 自动测试覆盖：自动命名识别、Hew benchmark、SketchUp 原生 benchmark、合成合规模型、构建产物原生预览注册契约、better-sidebar 适配、Minisign 验签/篡改拒绝、内置 Hew 状态与词库匹配、缺失 vendor 时不回退系统 Hew 等。仓库随附 `test/fixtures/` 中的小体积公开样本。
- 视觉 harness 用 `playwright-core` + headless Chrome/Chromium/Edge（SwiftShader 软件 WebGL）对真实构建产物跑 21 个场景并截图，结果默认写入 `test/.output/visual/`（已 gitignore）。
- 词库更新：`node scripts/build-hew-overlay.mjs`；调试端口探测：`node scripts/cdp-probe.mjs`；真实更新链路：`node scripts/e2e-update.mjs [官方 Hew 1.5.1 安装包]`（安装包不随仓库分发）。
- 可配置环境变量：`CHROME_PATH`、`SKP_HARNESS_URL`、`SKP_HARNESS_PORT`、`SKP_VISUAL_OUT_DIR`、`SKP_VIEWER_BENCH_DIR`、`HEW_152_INSTALLER`、`HEW_OLD_INSTALLER`、`HEW_E2E_OUTPUT`。详见 [docs/MAINTAINING.md](docs/MAINTAINING.md)。

## 目录

```text
dsh-skp-viewer/
  index.js                     host 入口：注册 /dsh-skp-viewer/hew/status 与 /action
  cordis.patch.yml             bundle patch（host 行）
  package.json                 DSH bundle / client / exports / files 声明（含 vendor 清单）
  build.mjs                    esbuild 打包 + ModuleLoader 包装
  src/client.tsx               查看器 React 组件、HewPanel、three 渲染、DSH 注册
  src/analyze.js               SKP 结构/材质/体检分析器（纯函数）
  src/styles.ts                作用域 CSS 与主题变量回退
  src/hew-overlay-runtime.js   浮层运行时源（构建进 lib/hew-overlay.js）
  lib/client.js                构建产物（DSH 加载用）
  lib/hew-host.js              Hew 服务：内置启动/关闭、CDP 注入、验签更新/解包替换
  lib/hew-overlay.js           已构建的中文悬浮层运行时（含词条）
  lib/hew-overlay-meta.json    悬浮层版本与词条统计
  i18n/hew/{en,zh-CN}/         Hew 1.5.2 界面词条与简体中文翻译（AGPL-3.0-only）
  vendor/hew/win-x64/          官方 Hew 1.5.2 未修改运行文件 + 许可证
  vendor/7zip/                 内置 7-Zip 解包器 + 许可证（仅用于提取官方安装包）
  licenses/                    随客户端 bundle 分发的第三方许可证全文
  scripts/build-hew-overlay.mjs  从词库生成悬浮层与元数据
  scripts/cdp-probe.mjs        Hew CDP 探测脚本
  scripts/e2e-update.mjs       临时副本真实更新链路测试（1.5.1 → 1.5.2）
  locale/{zh,en}.json          插件标题与只读标签
  icon.svg                     插件图标
  test/                        分析器、构建产物契约、Hew host、harness 与 fixtures
  docs/MAINTAINING.md          词库、测试环境变量与发布维护指南
  .github/workflows/ci.yml     Windows CI：测试 + harness 构建 + 打包检查
  CHANGELOG.md                 版本变更记录
  CONTRIBUTING.md              贡献指南
  SECURITY.md                  安全策略与报告渠道
  THIRD_PARTY_NOTICES.md       第三方组件与许可证说明
  LICENSE                      GNU AGPL v3.0
```

## 贡献与许可

欢迎提交 Issue 与 Pull Request；开始前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要先创建公开 Issue。

本项目以 **AGPL-3.0-only** 发布。你可以依许可证使用、修改和分发；若你分发修改版或通过网络向用户提供修改版，需按 AGPL 履行对应源码提供义务。内置 Hew 1.5.2 为其作者的作品，按 AGPL-3.0-only（及适用的 Hew Plugin API Exception）分发，源码见 <https://github.com/hew3d/hew>；其他第三方组件见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
