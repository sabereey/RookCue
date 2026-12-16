# 更新日志

[English](CHANGELOG.md) | 简体中文

## 0.1.0-beta.12

- 新增 Claude Code 插件与源码市场清单（`.claude-plugin/marketplace.json` 与 `plugins/growth-memory/.claude-plugin/plugin.json`），并纳入源码包与插件归档。
- 共享安装器现在会将已启用的 Claude Code 插件识别为 `plugin-managed`，避免重复建立全局软链接；在宿主中停用插件后可平滑迁移至共享技能。
- 修复 `rookcue help`（及 `rookcue help <子命令>`）在输出帮助信息后返回退出码 `64` 的问题，统一正常退出为 `0`。
- 版本一致性校验覆盖 Claude Code 插件清单，升级验收基线更新至 `0.1.0-beta.11`。

下载与升级见 [beta.12 发布说明](docs/releases/0.1.0-beta.12.md)。

## 0.1.0-beta.11

- 共享安装器会自动接入已检测到的 Antigravity。
- 可以按项目开启静默记录。任务结项时，若有证据支持的可复用经验，共用项目记录的助手只发出一次快速复盘邀请。
- 用户分别确认是否复盘、是否将具体经验存入个人知识库。
- 安装验收覆盖从 beta.10 升级，以及通过 Antigravity 的共享技能恢复任务。

下载与升级见 [beta.11 发布说明](docs/releases/0.1.0-beta.11.md)。

## 0.1.0-beta.10

- 跨 Agent 保存进度时可以核对所读取的检查点。若另一方已更新检查点或结项，旧写入会被拒绝。
- 共享技能默认指导 Agent 在保存时核对检查点，并在冲突后重读和合并进度。
- beta.9 升级验收覆盖已有任务和知识、共享技能接入，以及检查点冲突后的恢复。

下载与升级见 [beta.10 发布说明](docs/releases/0.1.0-beta.10.md)。

## 0.1.0-beta.9

- Grok、Claude Code 和符合条件的 Codex 安装共用一份技能。
- 结构化任务交接：按步骤保留执行者、产物、约束、本轮范围及待验收事项；兼容旧 checkpoint。
- 中英双语入门与发布文档。
- 统一更新版本号、固定运行时源码、自动检查并通过标签触发发布。
- 全新安装及从 beta.8 升级的验证，保留项目和个人数据。
- Zod 升级至 4.6.7，包含受约束集合校验的安全修复。

安装包和升级说明见[发布说明](docs/releases/0.1.0-beta.9.md)。
此前的 beta 工作早于自动发布流程；旧版本号不代表一定存在对应的不可变 GitHub Release。
