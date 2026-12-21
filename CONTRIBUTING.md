# Contributing

感谢愿意改进 `dsh-su-studio`（SU 建模工作台）。提交贡献即表示你同意以 **AGPL-3.0-only** 发布你的贡献。

## 开发环境

- Windows x64（内置 Hew 管理与更新流程仅支持 Windows x64）
- Node.js 20 或更新版本
- 建议使用真实 DSH Desktop 验证界面与宿主集成；仅运行单元测试不需要启动 DSH

```powershell
npm ci
npm run build
npm test
```

## 修改约定

- 客户端源码在 `src/`；修改后运行 `npm run build`，并提交更新后的 `lib/client.js`，因为 DSH 直接加载该构建产物。
- Hew 宿主服务源码在 `lib/hew-host.js`；内置更新器的安全校验（固定官方公钥、Minisign 验签、只接受官方 GitHub 下载地址）不应被削弱。
- 中文浮层由 `src/hew-overlay-runtime.js` 与 `i18n/hew/` 词库生成。修改后运行 `node scripts/build-hew-overlay.mjs`，并提交 `lib/hew-overlay.js`、`lib/hew-overlay-meta.json`。详见 [docs/MAINTAINING.md](docs/MAINTAINING.md)。
- 新增第三方依赖或二进制文件前，请先确认许可证与 AGPL-3.0-only 兼容，并更新 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- 不要提交本机绝对路径、截图证据、官方安装包缓存、私有交接文档或任何令牌。`test/.cache/`、`test/.output/` 与私有文档已在 `.gitignore` 中排除。
- 请不要在 Issue 或 PR 中粘贴 Hew 的私有内容、个人路径或未公开的模型文件。

## 提交前检查

```powershell
npm test
npm run harness:build
# 可选：启动 test/serve-harness.mjs 后运行 npm run test:visual
```

请在 Pull Request 中说明改动目的、验证方式，以及是否影响 Windows x64 上的 Hew 面板或更新链路。
