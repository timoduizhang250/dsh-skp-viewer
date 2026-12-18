# Security Policy

## 报告问题

如果你发现安全问题，请**不要**先创建公开 Issue。请使用本仓库 GitHub 的
[Security Advisories](https://github.com/timoduizhang250/dsh-skp-viewer/security/advisories/new)
私下报告，并附上受影响版本、复现步骤和影响范围。

## 安全边界

- 内置 Hew 更新只接受 `https://github.com/hew3d/hew/...` 的下载地址，并使用固定的官方 Tauri updater 公钥做 Minisign（Blake2b-512 + Ed25519）验签；签名缺失或不匹配会被拒绝。
- 更新只提取 `hew.exe` 与 `hew-cli.exe` 到插件自己的 `vendor/hew/win-x64/`，不运行安装程序、不修改系统安装的 Hew。更新前需要先关闭内置 Hew。
- 中文叠加层需要 WebView2 的本机回环 CDP 端口（默认从 `9333–9343` 选择空闲端口）。本机其他进程理论上可以访问该调试端口，因此只应在可信的本机环境使用，不要把端口暴露到网络。
- 插件的 Hew 路由要求同源请求头 `x-dsh-skp-viewer: 1`，并只接受 JSON POST 动作；它只管理插件自带的 Hew 副本。
- `.skp` 查看器为只读，不会写回模型文件。

受支持的版本以 GitHub Releases 中的最新版本为准。
