# 维护指南

## 中文浮层词库

浮层由两部分生成：

- 运行时源码：`src/hew-overlay-runtime.js`
- 自包含词库：`i18n/hew/en/messages.po` 与 `i18n/hew/zh-CN/messages.po`（来自 Hew 1.5.2 的界面文案及本项目的简体中文翻译）

```powershell
node scripts/build-hew-overlay.mjs
```

脚本会重写 `lib/hew-overlay.js` 与 `lib/hew-overlay-meta.json`。元数据里的 `source` 是
`bundled i18n/hew`，不包含本机路径。若你有一份包含 zh-CN 词库的 Hew 源码检出，也可以：

```powershell
node scripts/build-hew-overlay.mjs --source ..\hew-upstream
```

修改翻译时：

1. 只改 `msgstr`，保留 `{name}`、ICU plural/select 语法和数字标签占位符。
2. 重新生成浮层，确认 `skipped` 没有异常增加。
3. 运行 `npm test`。
4. Hew 升级后若版本号变化，需要同步更新 `scripts/build-hew-overlay.mjs` 中的 `payload.version`，并确认 `lib/hew-overlay-meta.json` 的版本与内置 Hew 匹配。

`node scripts/cdp-probe.mjs` 可在 Hew 以调试端口运行时检查页面与叠加层统计。

## 测试

```powershell
npm ci
npm run build
npm test
```

`npm test` 覆盖分析器、客户端构建产物契约、内置 Hew 服务与 Minisign 验签。

### 视觉回归 harness

```powershell
npm run harness:build
node test/serve-harness.mjs        # 终端 A，默认 http://127.0.0.1:48231
npm run test:visual                # 终端 B
```

`test:visual` 使用本机 Chrome/Chromium/Edge 的 headless + SwiftShader，对真实构建产物
`lib/client.js` 跑 21 个场景。可用环境变量：

| 变量 | 默认值 | 用途 |
|---|---|---|
| `CHROME_PATH` | 自动探测 Chrome/Edge/Chromium | 浏览器可执行文件 |
| `SKP_HARNESS_URL` | `http://127.0.0.1:48231` | harness 地址 |
| `SKP_HARNESS_PORT` | `48231` | serve-harness 监听端口 |
| `SKP_VISUAL_OUT_DIR` | `test/.output/visual` | 截图与结果 JSON 输出目录 |

输出目录已被 `.gitignore` 排除，请不要把本机截图提交到仓库。测试样本在 `test/fixtures/`，
体积很小，可直接用于复现。

### 可选：官方安装包相关测试

- `HEW_152_INSTALLER` 指向官方 `Hew_1.5.2_x64-setup.exe` 时，`npm test` 会额外验证固定签名；未提供时该用例自动跳过。也可把安装包放到 `test/.cache/Hew_1.5.2_x64-setup.exe`。
- 更新链路端到端测试需要一个官方 `Hew_1.5.1_x64-setup.exe`（仓库不随包分发）：

```powershell
node scripts/e2e-update.mjs D:\downloads\Hew_1.5.1_x64-setup.exe
```

它会从官方 GitHub Releases 发现 1.5.2、下载并验签，然后在临时目录里解包与替换，不会触碰真实
`vendor/`。报告默认写入 `test/.output/hew-update-e2e.json`，可用 `HEW_E2E_OUTPUT` 覆盖。

## 发布检查清单

1. 更新 `package.json` 版本与 `CHANGELOG.md`。
2. 如改了客户端，运行 `npm run build`；如改了浮层，运行 `node scripts/build-hew-overlay.mjs`。
3. 运行 `npm test`；有条件时运行视觉 harness 与真实 DSH Desktop 冒烟测试。
4. 运行 `npm pack`，确认 tarball 包含 `vendor/`、`lib/`、`licenses/`，且**不包含** `test/`、私有文档或本机路径。
5. 检查 `git status` 与 `git grep` 没有个人路径、令牌、缓存安装包或截图证据。
6. 提交、打标签并推送；将 tarball 附到 GitHub Release。

## 真实 DSH 验证建议

- 在 DSH 中打开一个 `.skp`，确认右侧栏 3D 预览、结构树、体检与材质标签。
- 点击「Hew 中文」，启动内置 Hew，确认进程路径位于插件自己的 `vendor/hew/win-x64/`，而不是系统安装目录。
- 切换叠加层开关，确认关闭后恢复英文、开启后恢复中文。
- 点击「检查更新」确认当前版本与更新说明；「关闭 Hew」只应关闭插件自带的 Hew。
