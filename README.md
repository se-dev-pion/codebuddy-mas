# codebuddy-mas

[English](README.en.md) | 中文

为 [CodeBuddy CLI](https://www.codebuddy.ai)（`@tencent-ai/codebuddy-code`）提供多账号会话管理的轻量包装器。

CodeBuddy CLI 原生只维护一份全局登录态。`codebuddy-mas` 用一个会话名把「配置目录 + 凭据 + 路由环境」打包隔离，让你可以像切分支一样切账号：

```bash
codebuddy-mas -s ai -p "解释这个仓库"     # 国际版账号
codebuddy-mas -s cn -p "解释这个仓库"     # 国内版账号
codebuddy-mas -s work1                    # 自己添加的第三个账号
```

会话必须用 `-s/--session` 显式指定，没有默认会话——这是有意为之，避免用错账号。

## 功能特性

- **多账号隔离**：每个会话拥有独立的配置目录、凭据文件和路由环境，互不污染
- **零默认会话**：不指定 `-s` 直接报错并列出可用会话，杜绝误用账号
- **零配置启动**：会话配置文件与配置目录缺失时自动创建，无需手动 `mkdir`/`cp`
- **内置双版本**：开箱即用的 `ai`（国际版）与 `cn`（国内版），复用本机客户端已登录的凭据
- **自定义会话**：一条交互式命令新增账号，凭据可内联、可引用文件、也可留空后走 `/login`
- **凭据回收**：`sync` 把 CLI 落盘的最新凭据写回 `sessions.json`
- **参数全透传**：除 `-s/--session` 与子命令外的所有参数原样交给 `codebuddy`
- **双语输出**：帮助、提示与错误信息支持中英文，用 `language` 子命令切换并持久化，默认中文
- **单文件实现**：一个 Bash 脚本，无编译，仅依赖 Node.js 读写 JSON

## 环境要求

- **操作系统**：仅支持 macOS 与 Linux
- **Bash ≥ 3.2**：兼容 macOS 自带的 `/bin/bash`，无需升级；脚本以 `#!/usr/bin/env bash` 启动
- **Node.js ≥ 14**：仅用于读写 JSON（不依赖 `jq`），需在 `PATH` 中
- **CodeBuddy CLI**：即 npm 包 `@tencent-ai/codebuddy-code`，安装、登录与配置见官方文档：[快速入门](https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/quickstart.md) · [完整文档](https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/README.md)
- 除此之外只用系统自带的 `sed`、`tr`、`dirname`、`mkdir` 等命令

## 快速开始

```bash
# 1. 把包装器放到 PATH
chmod +x codebuddy-mas
ln -s "$PWD/codebuddy-mas" /usr/local/bin/codebuddy-mas

# 2. 直接运行——会话配置与目录缺失时会自动创建（含内置 ai/cn）
codebuddy-mas sessions

# 3. 若 CodeBuddy 包路径与默认值不同，设置它
export CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"

# 4. 日常使用
codebuddy-mas -s ai -p "总结这个项目"    # 一次性提问
codebuddy-mas -s cn                     # 交互式界面
codebuddy-mas add                       # 新增自定义账号
codebuddy-mas sync -s work1             # 回收 /login 后的凭据
codebuddy-mas language en               # 切换到英文输出（默认中文）
```

## 会话配置

所有配置统一放在 `~/.codebuddy-mas/`（可用 `CODEBUDDY_MAS_HOME` 覆盖）：会话全部保存在 `sessions.json`，其它设置（当前为输出语言）保存在 `settings.json`。

`~/.codebuddy-mas/sessions.json` **无需手动创建**：首次运行时若文件或其父目录不存在，会自动生成并预置内置会话 `ai`/`cn`（权限 `600`）；各会话的 `configDir` 与 `<configDir>/auth` 也按需创建。旧位置 `~/.config/codebuddy` 下的配置会在首次运行时自动迁移。文件结构如下：

```json
{
  "sessions": {
    "ai": {
      "description": "国际版（www.codebuddy.ai）",
      "configDir": "~/.codebuddy-ai",
      "clientAuthFile": "~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/Tencent-Cloud.coding-copilot.info",
      "internetEnvironment": "external"
    },
    "work1": {
      "description": "第二个国际版账号",
      "configDir": "~/.codebuddy-work1",
      "internetEnvironment": "external",
      "credentials": { "auth": { "accessToken": "..." } }
    }
  }
}
```

- `clientAuthFile` 存在即为**内置会话**（引用本机客户端凭据，不可删除）
- 无 `clientAuthFile` 的是**自定义会话**，凭据内联在 `credentials`；为 `null` 时先 `/login` 再 `sync`

## 更多

完整说明——会话字段、子命令细节、凭据来源、环境变量、参数透传规则与退出码——见：

```bash
codebuddy-mas help           # 中文（默认）
codebuddy-mas language en    # 切换到英文，之后所有命令都用英文
codebuddy-mas language       # 不带参数时交互式选择语言
```

`language` 子命令把选择保存到 `~/.codebuddy-mas/settings.json` 的 `language` 字段（可用 `CODEBUDDY_SETTINGS_FILE` 覆盖），之后的命令沿用该设置。它只在作为第一个参数时被识别为子命令，出现在其他位置会照常透传给 CodeBuddy。

## 安全提示

`~/.codebuddy-mas/sessions.json` 内含自定义会话的**明文凭据**。请设 `600` 权限，且不要提交到 Git（仓库 `.gitignore` 已忽略该文件名）。

## 许可证

[MIT](LICENSE)
