# dsh-su-studio · SU 建模工作台

[![License: AGPL-3.0-only](https://img.shields.io/badge/license-AGPL--3.0--only-blue.svg)](LICENSE)
[![CI](https://github.com/timoduizhang250/dsh-su-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/timoduizhang250/dsh-su-studio/actions/workflows/ci.yml)

借用开源建模器 **Hew**，让 AI 在 DSH 里建模，并交付可继续人工修改的 `.skp` 文件。

`dsh-su-studio`（SU 建模工作台）把开源项目 Hew 的建模能力接入 DSH：AI 用 Hew 创建和修改实体模型，产出 `.skp` 和 `.hew`；你可以在 DSH 右侧栏直接查看三维模型、结构树和结构体检，验收后再到 SketchUp 或 Hew 里继续人工修改。它本质上是一个围绕 SketchUp 建模工作流的 DSH 插件，因此从 0.5.0 起由 `dsh-skp-viewer` 更名为 `dsh-su-studio`。

插件不修改 Hew 本体，只负责把官方 Hew 随包带好，补齐查看、中文界面和更新体验；同时通过 [hew-component-delivery](skills/hew-component-delivery/SKILL.md) 建模交付规范约束 AI 的建模习惯——组件化组织、清晰命名、共享实例、显式材质/UV 和交付前结构检查——让 AI 生成的模型结构更规整，后续人工接手和修改更容易。

- 当前版本：`0.5.0`
- `.skp` 查看器：`openskp@1.11.0`（MIT，解析 `.skp` 并构建场景/GLB）+ `three@0.180.0`（WebGL 渲染）；`.hew` 查看器：随包分发的官方 Hew Viewer 1.5.2
- **Hew 由本插件随包分发**：`vendor/hew/win-x64/` 是官方 Hew 1.5.2 Windows x64 的**未修改原版**运行文件（`hew.exe`、`hew-cli.exe` 与官方许可证）。插件不调用系统安装的 Hew，也不修改或重新打包 Hew；中文只通过运行时悬浮层覆盖界面文字。
- 许可证：**AGPL-3.0-only**，详见 [LICENSE](LICENSE) 与 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

> 本包目前只内置 **Windows x64** 版 Hew。查看器本身可在 DSH Web 支持的平台使用；Hew 面板在非 Windows x64 上会明确提示不支持，不会回退去启动系统安装的 Hew。

## 和传统 AI 接 SketchUp 比，实测差在哪？

传统做法通常是通过 Ruby API 或插件，让 AI 驱动本机 SketchUp 建模。我们拿同一个样例 **Tidewatch Cottage** 做过同规格实测：同一份只读规格，两名独立子智能体使用同一个模型（`deepseek-v4.1-flash`，reasoning max），分别通过 Hew 官方 MCP 和 SketchUp Pro 2022 的 Ruby 桥接从零建模。计时包含思考、工具调用、返工、保存和验收，是 Agent 端到端耗时，不是纯内核跑分。

| 对比项 | 传统方案：AI 直接接 SketchUp | 本插件：Hew 建模 + `.skp` 交付 |
|---|---|---|
| 运行环境 | 依赖每台电脑各自的 SketchUp 版本、授权和插件环境 | 插件内置官方 Hew，AI 建模不依赖本机 SketchUp |
| 自动化与多实例 | SketchUp 桌面端不能多实例并行建模，自动化受桌面实例限制 | Hew 可多实例运行、并行建模，独立于 SketchUp 桌面实例，更适合 AI 自动化调用 |
| 自动化方式（同规格实测） | Ruby API 驱动独立 SketchUp 桌面 GUI 进程 | 官方 MCP；CLI 内嵌同一套 Rust 内核，可原生无头运行 |
| 首次保存（开工后） | 9 分 43.9 秒 | 9 分 16.0 秒 |
| 端到端总耗时 | 25 分 47.5 秒 | **14 分 32.9 秒** |
| F1–F12 功能验收 | 11/12；保存后的自动重开验收未通过 | **12/12 通过** |
| 模型调用 / 总 Token / Credits | 104 次 / 10,710,959 / 75.67 | 106 次 / 11,245,165 / 80.40 |

> 实测范围：Hew 1.5.2、SketchUp Pro 2022 22.0.316；双方均为纯色概念展示模型（无贴图、无重型渲染），两名子智能体各自独立完成。多实例行是运行机制对比，本次端到端实测为单任务，不包含多实例并发压测。完整口径与限制见 [docs/BENCHMARK.md](docs/BENCHMARK.md)。

这组实测里，Hew 的端到端用时是 SketchUp 的 **56.4%**，F1–F12 全部通过；SketchUp 的建模和保存都成功了，卡住的是保存后的自动重开验收，最终文件经 Hew 第三方读回仍是 22 个封闭实体、0 孔洞，不是建模失败或文件损坏。

但数据也要看全：两边首次保存只差 **27.9 秒**，主要耗时差在保存后的验收排障阶段（SketchUp 约 16 分钟），所以不能简单写成“Hew 建模快 44%”。成本上也不是一边倒：Hew 总 Token 多约 **5.0%**、输出 Token 多 **8.1%**、Credits 多 **6.25%**，不过非缓存输入反而少 **31.16%**。

更根本的差别在架构：Hew 的 CLI 默认在同一套 Rust 几何内核上无头运行，能直接返回结构化几何、健康计数和快照，更适合 AI 自己生成、读回、自检；SketchUp 的建模 API 在桌面 GUI 进程内，没有官方无头模式，本次每个 SU 任务都要单独起进程、端口和 profile，原装 `dsh-su` 插件只有一个 `host:port` 和共享数据目录，并不天然支持多实例。

**结论**：这组实测支持的是 Hew 更适合 **AI 端到端概念建模、快速迭代和无头生成**，不是“Hew 全面替代 SketchUp”。SketchUp 仍是更成熟的生产工具，复杂曲面、原生生态和最终交付更稳；Hew 还年轻，`.skp` 导出也不是无损往返。所以我们采用 **Hew 负责 AI 建模 → 交付 `.skp` → 在目标 SketchUp 版本打开复核并继续人工修改** 的路线，重要项目保留 `.hew` 母版。

## 建模交付规范（技能）

[`hew-component-delivery`](skills/hew-component-delivery/SKILL.md) 是配合 Hew 主线的建模与 `.skp` 交付规范，目标是让 AI 建出的模型“结构正确、习惯正确、人工愿意接手改”：

- **先规格后建模**：先写 `work/spec.md`（部件树、尺寸、共享关系、材质/贴图、验收计划），再动第一笔几何；
- **组件化**：顶层只留一个总成组件，同款部件共享叶子组件定义，定义与实例使用语义化命名，不留自动名或游离几何；
- **真实材质与显式 UV**：按规范使用真实贴图；木纹等方向性纹理逐面指定 UV，并用预览目视与导出回读确认；
- **交付前验收**：检查 Hew 源水密与组件结构，回读 `.skp` 做结构体检，核对贴图/UV、尺寸和材质，报告必须如实写明偏差与未验证项；
- **交付物**：`.skp`（`skp2020`）+ `.hew` 母版 + 预览图 + 验收报告 + 可重跑脚本。

使用方式：把 `skills/hew-component-delivery/` 复制到 DSH 的技能目录（例如 `%USERPROFILE%\.dsh\skills\`），在 AI 建模会话中调用该技能。技能只规定工作方法和验收标准，不修改 Hew 本体。

## 功能

### `.skp` / `.hew` 只读查看器

- **3D 预览**：真实透视相机，保留材质基础色与贴图；左键拖动旋转、右键拖动平移、滚轮缩放；「重置视角」重新适配模型；「收起面板 / 展开面板」切换 3D 区域高度。
- **顶栏信息**：文件名、`只读预览`、结构体检徽标（快速预览时提示体检待运行）、容器版本、单位、文件大小、标签数、场景数、解析耗时；右侧「Hew 中文」入口。打开文件时先显示**快速预览**：从建模网格与渲染场景直接给出统计卡和层级树，不再等待第二次原始模型解析。
- **统计卡**：快速预览显示顶层实例数、放置实例总数与最大深度、渲染网格三角面数、渲染材质与贴图数；运行完整结构体检后升级为顶层实例数（组 / 组件）、放置实例、三角面与原始面数、定义数、材质数与贴图数。
- **结构树**：从根实例展开的部件树：实例名、定义名、Group/Component 标记、所属标签、放置次数、隐藏标记、直接面/边数；共享实例标 `×N`；可逐级展开/收起，点击节点高亮对应实例。
- **结构体检**：8 项可程序判断的启发式检查（见下表）。打开时先显示快速预览；在「体检」页点击 **「运行完整结构体检」** 后才会做原始模型解析，给出原始定义、自动命名、未使用定义、共享组件、完整材质列表与检查结果。检查器只读，不修改模型。
- **材质**：名称、色块、透明度、是否有贴图；贴图文件名、物理尺寸（mm）与数据大小。
- **`.hew` 原生预览**：`.hew` 文件按官方 Hew Viewer 1.5.2（WebAssembly + WebGL）只读渲染，支持旋转、平移、缩放与 X-ray；查看器脚本与 WASM 由插件本机提供，文件不上传。模型只读，不会回写。
- **读取方式**：`.skp` 不再让 DSH 一次性整文件读入，而是由查看器通过 `workspaceFiles.readBytes` 的 `range` 分页读取（每页至多 2 MiB，遇到宿主上限自动缩小分页）；拿到第一页的总大小与文件版本后，剩余分页以最多 6 个并发请求读取并按偏移校验、拼接（若宿主不返回总大小则退回顺序读取）。因此超过 DSH 默认 32 MiB 整文件上限的 `.skp` 也能打开；文件大小、解析与渲染进度在加载态显示，失败可点「重新尝试」。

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

1. 从 [GitHub Releases](https://github.com/timoduizhang250/dsh-su-studio/releases) 下载 `dsh-su-studio-<版本>.tgz`。
2. 在 DSH 的插件管理中安装该包并启用 `dsh-su-studio`（SU 建模工作台）；客户端 bundle 更新后刷新页面（`Ctrl+R`）即可。
3. 在 DSH 工作区中打开任意 `.skp` 或 `.hew` 文件：右侧文档预览会按扩展名路由到对应查看器。若安装了 `dsh-better-sidebar` 且由它接管文件打开，`.skp` 也会通过它公开的 `registerFileViewer` 进入同一个查看器（可选，不装不影响原生预览）。
4. 在预览顶栏点击 **「Hew 中文」**，从面板启动内置 Hew。

> 插件目录需对当前用户可写，内置 Hew 更新才会成功写入 `vendor/hew/win-x64/`。

### 让 DSH 自动在后台启动 Hew（Windows，可选）

如果希望开始建模时不用手动打开 Hew 窗口，可以让 DSH 的 Hew MCP 连接器在加载或重连时自动拉起它，并隐藏 Hew 主窗口：

1. 在源码目录运行安装脚本（需要 Windows 自带的 .NET Framework 4.x；脚本只写入当前用户的 `%USERPROFILE%\.dsh\hew-launcher\`，不会改动 Hew 或 DSH 的其他文件）：

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\hew-background-launcher\install.ps1
   ```

2. 在 DSH 的 MCP 连接器设置中把 Hew 连接（`custom-hew` / serverName `hew`）配置为：
   - command：插件的 `vendor\hew\win-x64\hew-cli.exe`
   - args：`mcp`、`--live`、`--launch`
   - env：`HEW_APP=%USERPROFILE%\.dsh\hew-launcher\hew-background.exe`

之后 DSH 启动（或重连 Hew 连接）时，如果本机还没有运行中的 Hew，`hew-cli --launch` 会调用该启动器；启动器启动插件自带的内置 Hew，并把它的主窗口隐藏。已有 Hew 实例时 `--launch` 直接复用现有实例，不会重复启动。`--launch` 是 DSH 连接器启动时触发，不是第一次调用建模工具时才触发；若 Hew 在会话中途被关闭并导致工具注销，请重连该连接器或重启 DSH。

后台实例是原版 Hew，不带中文叠加层的调试端口，也没有托盘图标；需要可见界面时，先结束这个隐藏的 `hew.exe`，再从插件面板点击「启动 Hew（中文）」。该脚本仅适用于 Windows，并依赖内置 Hew 的 Tauri 窗口类名 `Tauri Window`；上游若改动窗口结构，需要同步调整启动器源码。

### 从源码运行

要求 Node.js 20 或更新版本、npm；Windows x64 上使用 Hew 面板还需要 WebView2 Runtime（Windows 11 与多数 Windows 10 已自带）。

```powershell
npm ci
npm run build
npm test
npm pack --dry-run
```

开发时修改 `src/*` 后重新 `npm run build`；DSH 直接加载构建产物 `lib/client.js`，因此需要提交构建产物或重新打包。修改 `index.js` 或 `lib/hew-host.js` 后，在 DSH 插件管理中关闭再启用本插件（或重启 DSH）；仅客户端 bundle 更新时刷新页面即可。

从 `dsh-skp-viewer` 升级：插件包名改为 `dsh-su-studio`，安装目录可与旧版相同；原 `%LOCALAPPDATA%\dsh-skp-viewer` 状态目录与 `DSH_SKP_VIEWER_HOME` 继续兼容读取，新的环境变量是 `DSH_SU_STUDIO_HOME`。

## 中文叠加层的工作方式

- 内置 Hew 保持官方原版。插件以环境变量 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port> --remote-allow-origins=*` 启动 `vendor/hew/win-x64/hew.exe`（端口在 `9333–9343` 中自动选择空闲端口，只绑定本机回环地址）。
- 通过 CDP 注入 `lib/hew-overlay.js`，对 Hew 的 WebView2 页面做界面文本的中文覆盖。运行时源码在 `src/hew-overlay-runtime.js`，自包含词库在 `i18n/hew/`，构建产物为 `lib/hew-overlay.js` 与 `lib/hew-overlay-meta.json`（当前标识 `1.5.2-zh-CN.1`，静态词条 2,419、动态模板 615 条 / 762 个变体）。
- 如果内置 Hew 已经在没有调试端口的情况下运行，面板会提示无法注入。请先在 Hew 中保存并正常退出，再从面板点击「启动 Hew（中文）」。
- 偏好状态保存在 `%LOCALAPPDATA%\dsh-skp-viewer\hew-state.json`（沿用旧目录以保留已有设置；可用环境变量 `DSH_SU_STUDIO_HOME` 或旧的 `DSH_SKP_VIEWER_HOME` 覆盖根目录）；下载的更新包在 `%LOCALAPPDATA%\dsh-skp-viewer\updates\`，校验安装成功后会删除。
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
- 大文件：OpenSKP 的解析/构建/转 GLB 目前仍在渲染主线程同步执行，尚未做 Worker 化；首次快速预览期间界面会短暂无响应。2026-12-21 的优化去掉打开时的重复原始解析（先 `buildScene({includeCurveSets:false})` 直接出快速预览，完整体检按需再 `parse()`），并让分页读取在收到第一页后并发执行。同一台机器、同一个 86,979,609 字节（约 82.95 MB）样本在 Chrome 无头 harness 中：优化前约 8.8 秒（页眉解析耗时 7.1 秒），优化后三次约 5.9–6.0 秒（页眉解析耗时 4.4–4.5 秒），约快 33%；渲染后的统计为 5,539 个放置实例、最深 4 层、787,978 个渲染三角面、183 个渲染材质（其中 83 个带贴图）。点击「运行完整结构体检」后在同一视图上升级为完整报告（约 3–4 秒，期间主线程同步解析；页眉的累计解析耗时从约 4.6 秒升到约 7.6 秒），GLB 不重建。耗时依赖文件、机器和浏览器；渲染场景的层级/材质数量与原始模型可能不同，所以快速预览与完整体检的数值要分别看待。树最多存 3000 节点、深度 24，超出会标记截断。
- 文件读取与内存上限：`.skp` 通过分页读取绕开 DSH 的 32 MiB 整文件上限，并受查看器自己的 100 MiB（104,857,600 字节）安全上限保护——超过后会明确报错，不尝试分配可能耗尽浏览器内存的巨大 GLB。实测 83 MB 文件可在浏览器中正常渲染（约 1.3 GB JS 堆）；229 MB 样本在 8 GB Node 堆下可解析但内存占用约 6.3 GB，159 MB 样本曾在连续解析时 OOM，因此暂不放开 100 MiB 以上文件的浏览器内解析。被 100 MiB 上限拒绝的 `.skp` 仍可用桌面版 SketchUp 或 Hew 打开。
- 结构检查是启发式，不覆盖规范全部验收项；对导入的历史 SU 模型可能出现大量 Group/自动命名提醒，这是有意暴露事实，不是查看器错误。
- better-sidebar 适配已实现并通过构建产物契约测试与模拟容器视觉验证；若版本没有 `registerFileViewer` 或 `remote.workspaceFiles.readBytes` 行为不同，原生右侧栏预览仍可用。
- Hew 集成的实机验证范围是 **Windows x64 + WebView2 + 内置官方 Hew 1.5.2**；macOS/Linux 未打包 Hew、未实机验证。若 Hew 升级后其 WebView 内部 DOM/菜单结构大改，悬浮层词条可能需要重新适配（见 [docs/MAINTAINING.md](docs/MAINTAINING.md)）。
- 更新写入 `vendor/hew/win-x64/`，需要当前用户对插件目录有写权限；若插件安装位置只读，替换会失败并保留旧版运行文件，不会改去安装系统版。更新流程针对当前官方 Tauri 安装包布局（提取根目录 `hew.exe` / `hew-cli.exe`）；若上游未来改变打包结构或签名密钥，会在校验/解包/版本核对阶段安全失败，需要更新插件后再适配。
- 第三方组件及许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)；Hew 上游源码见 <https://github.com/hew3d/hew>。

## 架构

```text
DSH 文档预览（documentPreviews: extensions ['skp','hew'], loading 'renderer'）
        │  content = {kind:'renderer', revision, loaded, failed, reload}；正文自管加载状态
        ├─ .skp → SkpDocumentBody（src/client.tsx）
        │     readWorkspaceModelFile 用 tab.signal 取消，经 ctx.remote.workspaceFiles.readBytes
        │     分页读取 {range:{offset,length}}（页宽 2 MiB，超宿主上限对半缩小到 64 KiB；总上限 100 MiB）
        │     → SkpBytesDocument（解析 / 3D / 结构面板）
        └─ .hew → HewDocumentBody（src/client.tsx）→ RemoteModelDocument 分页读字节
              动态 import 插件本机的官方模块（/dsh-su-studio/hew/viewer/hew-viewer.js）
              → HewBytesDocument 创建 Blob URL → <hew-viewer src=blob autoload view="fit" theme="auto"> 官方阅读器

better-sidebar 文件标签页（仅 .skp）─┐
  registerFileViewer({ exts:['skp'], fetchStrategy:'custom', load })
  load 同样用 workspaceFiles.readBytes 分页读字节 → customData
  → SkpFileViewerBody ───────────────┴─► SkpBytesDocument

SkpBytesDocument（src/client.tsx）内部：
   ├─ openskp: SkpFile.fromBuffer(bytes).buildScene({includeCurveSets:false}) → scene
   │  toGLB(scene, {textures:true}) → GLB bytes
   ├─ analyzeSkpScene(scene, {scene, byteLength, timings}) → 快速预览报告（src/analyze.js）
   ├─ 用户点击「运行完整结构体检」时按需执行 SkpFile.fromBuffer(bytes).parse() → model
   │  analyzeSkpModel(model, {scene, byteLength, timings}) → 完整报告；不重建 GLB
   └─ three: GLTFLoader.parse(glb) → WebGLRenderer canvas（轨道控制、材质、贴图）

Hew 管理面板（HewPanel，src/client.tsx）
   ├─ fetch /dsh-su-studio/hew/status（同源 + x-dsh-su-studio:1）
   └─ POST /dsh-su-studio/hew/action
         { action: 'status' | 'launch' | 'close' | 'set-overlay' | 'check-update'
                   | 'download-update' | 'install-update' }
         ▼
index.js host（inject: ['webServer']）──► lib/hew-host.js（createHewService）
   ├─ 同源静态路由 /dsh-su-studio/hew/viewer/* ──► vendor/hew/viewer/{hew-viewer.js, hew-viewer.wasm}
   ├─ 只解析插件自带 vendor/hew/win-x64（不回退系统 Hew），读版本；只统计/关闭与自带 exe 路径一致的内置 Hew 进程
   ├─ 以 WebView2 远程调试端口启动/连接内置 Hew（9333–9343 回环端口）
   ├─ CDP 注入/开关 lib/hew-overlay.js，状态写入 %LOCALAPPDATA%\dsh-skp-viewer\hew-state.json
   ├─ 读取官方 GitHub latest.json → semver 比较 → 下载官方安装包到 updates/ → Minisign 验签
   └─ 内置 7z 提取 hew.exe / hew-cli.exe → 核对版本 → 暂存替换 vendor（失败回滚）；不运行安装器
```

- `index.js` 为 host 入口：`inject: ['webServer']`，注册同源 `/dsh-su-studio/hew/status`、`/action` 与 `/viewer/` 静态资源路由（只允许白名单内的 `hew-viewer.js` / `hew-viewer.wasm`）；API 请求必须带 `x-dsh-su-studio: 1` 头，`/action` 仅接受 `application/json` 的 POST。路由用 `ctx.effect` 管理释放。
- `package.json` 的 `dsh.bundle.patch` 指向 `cordis.patch.yml`（插入 host 行 id `su-studio`、name `dsh-su-studio`）；`dsh.client.platform: "web"` + `exports["./client"]` 让 DSH 的 client module carrier 加载 `lib/client.js`。
- 客户端 `apply(ctx)` 用 `ctx.locale.register`、`ctx.documentPreviews.register`、`ctx.slots.register({ name: 'sidebar.right.tab.document', key: 'dsh-su-studio', locale })` 注册；再用 Cordis 可选注入 `ctx.inject(['betterSidebar'], …)` 调用 `betterSidebar.registerFileViewer` 注册 `.skp` 文件查看器（`id: 'dsh-su-studio:file'`，`priority: 100`，`fetchStrategy: 'custom'`）。better-sidebar 不存在时自动跳过，不影响原生预览；全部通过 `ctx.effect` 管理释放。不修改 better-sidebar 本体。
- 两种 `.skp` 入口复用同一套只读视图：better-sidebar 的 `load(path, scope, signal)` 用 DSH 公开的 `remote.workspaceFiles.readBytes` 按绝对路径分页读取（必要时把分页缩小到宿主允许的窗口；同样受 100 MiB 安全上限约束），把 `{bytes, byteLength}` 或错误放入 `customData`；`SkpFileViewerBody` 在 better-sidebar 的 flex 列中通过 `.skp-root.is-embedded` 填满容器。
- `.hew` 预览不把整文件塞进 DOM：查看器先把字节当作 Blob，再把 Blob URL 交给官方 `hew-viewer` 自定义元素。加载失败时显示插件的错误面板（含错误详情、重试与文件大小），模型渲染中的错误则由官方查看器自带的「Try again」处理。官方查看器的界面文案只有英文与德文，外层加载/错误说明使用插件的中文界面。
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
dsh-su-studio/（本地源码目录名可为任意名称；插件包名与 host id 为 dsh-su-studio）
  index.js                     host 入口：注册 /dsh-su-studio/hew/status、/action 与 /viewer/ 静态资源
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
  vendor/hew/viewer/           官方 Hew Viewer 1.5.2（hew-viewer.js / .wasm / 许可证与第三方声明）
  vendor/7zip/                 内置 7-Zip 解包器 + 许可证（仅用于提取官方安装包）
  licenses/                    随客户端 bundle 分发的第三方许可证全文
  scripts/build-hew-overlay.mjs  从词库生成悬浮层与元数据
  scripts/cdp-probe.mjs        Hew CDP 探测脚本
  scripts/e2e-update.mjs       临时副本真实更新链路测试（1.5.1 → 1.5.2）
  locale/{zh,en}.json          插件标题与只读标签
  icon.svg                     插件图标
  test/                        分析器、构建产物契约、Hew host、harness 与 fixtures
  docs/MAINTAINING.md          词库、测试环境变量与发布维护指南
  docs/BENCHMARK.md            同规格实测说明（Hew 1.5.2 vs SketchUp Pro 2022）
  skills/hew-component-delivery/  组件化建模与 .skp 交付规范技能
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
