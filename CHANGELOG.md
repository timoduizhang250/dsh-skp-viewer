# Changelog

本项目遵循语义化版本；日期为发布/修订日期。

## 0.4.1 — 2026-12-19

### Changed

- **重新定位 README**：先说明为什么借用开源 Hew 让 AI 建模并交付可人工修改的 `.skp`，再用 Tidewatch Cottage 同规格实测对比传统 AI 直接驱动 SketchUp 的方案，最后介绍查看、中文浮层、更新等功能。
- **对比加入实测数据**：Hew 1.5.2 端到端 14 分 32.9 秒、F1–F12 12/12；SketchUp Pro 2022 端到端 25 分 47.5 秒、11/12（自动重开验收未通过）。同时保留首次保存仅差 27.9 秒、总 Token 高约 5.0%、Credits 高约 6.25% 等限制与反向指标，并说明 `.skp` 导出并非无损。
- **运行环境与多实例对比**：补充“插件内置官方 Hew，AI 建模不依赖本机 SketchUp”“SketchUp 桌面端不能多实例并行建模，Hew 可多实例运行、并行建模”的对照。

### Added

- **`skills/hew-component-delivery/`**：公开 Hew 主线的组件化建模与 `.skp` 交付技能，覆盖 Kickoff 规格、组件树与共享实例、真实贴图、显式顺纹 UV、标签、导出验收与人工接手检查；移除维护者机器上的私有路径，改为项目内工作目录与通用 `hew-cli` / `openskp` 安装说明。
- **`docs/BENCHMARK.md`**：公开版同规格实测说明，记录方法、时间、功能验收、Token/Credits、F11 的诚实边界和未测项。
- npm 发布包纳入 `skills/`、`docs/BENCHMARK.md` 与 `docs/MAINTAINING.md`，安装插件后可把技能复制到 DSH 技能目录使用。

## 0.4.0 — 2026-12-18

### Changed

- **Hew 改为插件内置**：`vendor/hew/win-x64/` 随包携带官方未修改的 Hew 1.5.2 Windows x64 运行文件（`hew.exe`、`hew-cli.exe` 与官方许可证），解压即用，不再查找、启动或依赖系统安装的 Hew。
- **只管理自带 Hew**：启动、关闭、叠加层只作用于插件目录下的内置 Hew；本机另有 Hew 运行时拒绝启动并给出警告，不会关闭或接管其他 Hew。内置文件缺失时不再回退系统安装版。
- **内置 Hew 官方更新**：`check-update` 读取官方 `latest.json`；`download-update` 下载官方安装包并用固定官方公钥做 Minisign（Blake2b-512 + Ed25519）验签；`install-update` 用内置 7-Zip 只提取 `hew.exe` / `hew-cli.exe`，核对版本后暂存替换插件自带副本（失败回滚），不运行系统安装程序、不改动系统安装的 Hew。
- **更新与词库匹配提示**：面板显示「内置官方版 · 中文浮层」、当前内置版本；若内置 Hew 版本与中文词库版本不一致会警告新文案可能暂时为英文；更新就绪、签名校验、解包、其他 Hew 冲突、内置文件缺失等状态均有独立界面反馈。
- **面板文案与按钮**：主操作改为「更新内置 Hew」；加载态显示检查/下载/验签/解包/替换进度；`run-installer` 仅保留为 `install-update` 的兼容别名。
- **依赖与打包**：`package.json` 增加 `vendor/` 文件清单，移除 `private`，声明 AGPL-3.0-only、仓库与 Node 版本要求；新增内置 `vendor/7zip/`（含许可证）。

### Added

- `scripts/e2e-update.mjs`：在临时目录以官方 Hew 1.5.1 安装包为起点，真实执行 1.5.1 → 1.5.2 的检查、下载、验签、解包、替换、状态刷新全链路；不修改真实 `vendor/`。
- `test/hew-host.test.mjs`：Minisign 验签与篡改拒绝、官方 1.5.2 安装包可选验签、内置 Hew 状态与词库匹配、缺失 vendor 不回退系统版。
- 视觉 harness 新增 5 个场景（更新就绪深/浅色、词库不匹配、其他 Hew 运行、内置文件缺失），共 21 个场景。
- **开源发布准备**：自包含词库源 `i18n/hew/`、公开测试样本 `test/fixtures/`、许可证全文 `licenses/`、第三方声明、贡献指南、安全策略、维护指南与 Windows CI。
- **可移植构建与测试**：测试、harness 与更新 E2E 不再依赖维护者机器的绝对路径；浮层构建默认读取仓库内词库，`--source` 仅作为维护者可选项。
- 中文浮层新增 615 条动态模板（762 个变体），覆盖带插值的提示与状态文本。

### Fixed

- 启动前先校验插件自带的 Hew 运行文件是否存在，再扫描其他 Hew 进程；修复内置文件缺失时可能被误报为「其他 Hew 正在运行（`other-hew-running`）」的问题，缺失时稳定返回 `hew-not-installed`，且仍不会回退到系统安装的 Hew。
- 修复真实 DSH 亮色主题下 `.hew-btn.primary` 深底黑字不可读的问题（改为白字）。
- 修复 `index.js` 缺少 `inject = ['webServer']` 导致 DSH 热重载时报 `cannot get property "webServer" without inject`。

### Verified

- `npm test` 全部通过（10 项；官方 1.5.2 安装包验签为可选测试，未提供安装包时跳过）；`npm run test:visual` 21/21 场景 ready。
- 真实 DSH Desktop（Windows x64）：打开 SKP 预览、Hew 面板显示、启动内置 Hew、中文叠加层开关、重新应用、检查更新（1.5.2 已是最新）、关闭内置 Hew 全部通过；运行的是插件 `vendor/hew/win-x64/` 下的官方副本。
- 真实 Hew 1.5.2 启动后 CDP 统计 `enabled: true, locale: 'zh-CN', staticMessages: 2419`，菜单与工具标签中文显示正常。
- 真实官方包更新链路：官方 1.5.1 临时副本 → 发现 1.5.2 → 下载 17,604,387 字节并通过官方签名校验（keyId `7d1ab068250f57b7`）→ 替换成功且词库匹配 → 更新后的 `hew.exe` / `hew-cli.exe` SHA-256 与插件内置官方 1.5.2 完全一致。

### Notes

- 当前官方最新版即 1.5.2，因此没有在真实 DSH 界面里对「更新版本」点击升级；该界面分支由 21 场景视觉回归覆盖，下载/验签/解包/替换由临时副本真实官方包 E2E 覆盖。
- 内置 Hew 目前仅 Windows x64；非 Windows x64 上 Hew 面板提示不支持，不回退系统 Hew。macOS/Linux 未实机验证。
- 插件目录需可写才能应用内置 Hew 更新；只读位置会安全失败并保留旧版。

## 0.3.0 — 2026-12-18

### Added

- **Hew 中文面板**：在 SKP 预览顶栏加入「Hew 中文」入口，打开右侧栏管理面板。
- **官方 Hew 托管**：查找并启动已安装的官方 Hew（不修改、不重打包），支持关闭 Hew 并显示版本、PID、运行状态与 CDP 端口。
- **简体中文悬浮层**：通过 WebView2 回环 CDP 注入 `lib/hew-overlay.js`，可在面板内即时开关；关闭恢复英文，开启恢复中文；偏好持久化到 `%LOCALAPPDATA%\dsh-skp-viewer\hew-state.json`。
- **官方更新入口**：读取 Hew 官方 GitHub Releases `latest.json`，比较已安装版本；有新版本时下载官方安装包并在关闭 Hew 后运行官方安装程序。
- **Host 路由**：`index.js` 通过 `webServer` 注册 `/dsh-skp-viewer/hew/status` 与 `/action`，要求 `x-dsh-skp-viewer: 1` 请求头，动作支持 `status` / `launch` / `close` / `set-overlay` / `check-update` / `download-update` / `run-installer`。
- **构建与测试**：`scripts/build-hew-overlay.mjs`、`scripts/cdp-probe.mjs`；视觉 harness 扩展为 16 个场景（含 5 个 Hew 面板状态）。

### Verified

- `npm test` 6/6 通过；`npm run test:visual` 16/16 场景 ready。
- 真实 DSH Desktop：打开 SKP 预览、Hew 面板显示、叠加层开关、重新应用、检查更新（1.5.2 已是最新）、关闭 Hew、从面板启动 Hew 并自动注入中文全部通过。

### Notes

- 更新下载/运行安装程序分支在 1.5.2 已是最新时没有真实新版本可升级，仅完成代码与模拟界面回归验证。
- Hew 集成的真机验证范围为 Windows + WebView2 + Hew 1.5.2；macOS/Linux 未实机验证。

## 0.2.0 — 2026-12-18

- 新增 `dsh-better-sidebar` 文件查看器适配（`registerFileViewer` + 分页读字节）。
- 完善结构体检、材质/贴图标签、窄栏与深浅主题视觉回归。

## 0.1.0 — 2026-12-18

- 初始 SKP 只读查看器：OpenSKP 解析、three.js 3D 渲染、结构/体检/材质面板、DSH `documentPreviews` 原生预览注册。
