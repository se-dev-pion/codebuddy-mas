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
- **自定义会话**：一条交互式命令新增账号，每个会话在 `~/.codebuddy-mas/sessions/<name>/` 下独立存放配置与凭据
- **格式统一**：内置与自定义会话都用 `configDir` + `clientAuthFile` 引用路径，`sessions.json` 不保存明文凭据
- **额度查询**：`session quota` 查看各账号积分余量与最近到期时间（只读官网接口，支持 `--json` 机器输出）
- **会话池**：`sessions.json` 定义池与策略（默认最快到期先用，也支持顺序、余量最多），`-s 池名` 自动选择有额度的成员启动；`"relay": true` 开启任务接力——中途额度耗尽换号后继续同一会话，全程进程边界、不做请求级代理
- **参数全透传**：除 `-s/--session` 与子命令外的所有参数原样交给 `codebuddy`
- **双语输出**：帮助、提示与错误信息支持中英文，用 `language` 子命令切换并持久化，默认中文
- **本地控制台**：`codebuddy-mas ui` 打开网页查看各账号积分构成与到期明细、添加/删除会话（默认局域网可访问，开发阶段暂无访问控制；`CODEBUDDY_UI_HOST=127.0.0.1` 可仅本机）
- **零依赖实现**：核心是单个 Bash 脚本，控制台是一个零依赖 Node 文件；无编译、无第三方包，仅依赖 Node.js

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
codebuddy-mas session list

# 3. 若 CodeBuddy 包路径与默认值不同，设置它
export CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"

# 4. 日常使用
codebuddy-mas -s ai -p "总结这个项目"    # 一次性提问
codebuddy-mas -s cn                     # 交互式界面
codebuddy-mas session add               # 新增自定义账号
codebuddy-mas session remove -s work1   # 删除自定义账号（含会话目录）
codebuddy-mas session quota             # 查看各账号积分余量与到期时间
codebuddy-mas ui                        # Web 控制台（局域网可访问，端口 5217）
codebuddy-mas language en               # 切换到英文输出（默认中文）
```

## 会话配置

所有配置统一放在 `~/.codebuddy-mas/`（可用 `CODEBUDDY_MAS_HOME` 覆盖）：会话全部保存在 `sessions.json`，其它设置（当前为输出语言）保存在 `settings.json`，自定义会话的配置与凭据放在 `sessions/<name>/` 子目录中。

`~/.codebuddy-mas/sessions.json` **无需手动创建**：首次运行时若文件或其父目录不存在，会自动生成并预置内置会话 `ai`/`cn`（权限 `600`）；各会话的 `configDir` 与凭据目录也按需创建。文件结构如下：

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
      "configDir": "~/.codebuddy-mas/sessions/work1",
      "clientAuthFile": "~/.codebuddy-mas/sessions/work1/auth/inline.info",
      "internetEnvironment": "external"
    }
  }
}
```

- 内置与自定义会话**格式一致**，都通过 `configDir` + `clientAuthFile` 引用路径
- 内置会话（`ai`/`cn`）的 `clientAuthFile` 指向本机客户端凭据，不可删除
- 自定义会话由 `session add` 创建，配置目录为 `~/.codebuddy-mas/sessions/<name>`，凭据只存在该目录中（`auth/inline.info`，权限 `600`），`sessions.json` 不含明文

## 作为 Paseo Provider 接入

`codebuddy-mas` 可以直接作为 [Paseo](https://paseo.sh/zh-CN/docs/custom-providers) 的自定义 Provider：Paseo 的 ACP Provider 会启动配置的 `command`，包装器把 `--acp` 原样透传给 `codebuddy`，于是每个会话都能成为独立的 Provider 条目。

先确保会话已在终端完成登录（ACP 模式没有交互式 `/login` 入口）：

```bash
codebuddy-mas -s ai    # 首次使用先运行 /login
```

然后在 `~/.paseo/config.json` 的 `agents.providers` 下，为要接入的会话各加一个 `extends: "acp"` 条目。下面的 Provider 命令直接使用 `codebuddy-mas`：[快速开始](#快速开始) 已经把它链接到 `PATH`（`/usr/local/bin/codebuddy-mas`），无需再写绝对路径。

```json
{
  "agents": {
    "providers": {
      "codebuddy-ai": {
        "extends": "acp",
        "label": "CodeBuddy (ai)",
        "command": ["codebuddy-mas", "-s", "ai", "--acp"]
      },
      "codebuddy-cn": {
        "extends": "acp",
        "label": "CodeBuddy (cn)",
        "command": ["codebuddy-mas", "-s", "cn", "--acp"]
      }
    }
  }
}
```

保存后运行 `paseo reload`，改动对之后启动的会话生效。

- Provider ID 只能用**小写字母、数字和连字符**，建议按 `codebuddy-<会话名>` 命名
- `command` 不经过 shell，直接使用已加入 `PATH` 的 `codebuddy-mas` 命令名；这依赖于快速开始中的软链接安装步骤
- `CODEBUDDY_PKG_DIR`、`CODEBUDDY_MAS_HOME` 等与默认值不同时，在该条目的 `env` 中传入
- 模型列表由 ACP 在运行时上报，无需在配置里声明

## 更多

完整说明——会话字段、子命令细节、凭据来源、环境变量、参数透传规则与退出码——见：

```bash
codebuddy-mas help           # 中文（默认）
codebuddy-mas language en    # 切换到英文，之后所有命令都用英文
codebuddy-mas language       # 不带参数时交互式选择语言
```

`language` 子命令把选择保存到 `~/.codebuddy-mas/settings.json` 的 `language` 字段（可用 `CODEBUDDY_SETTINGS_FILE` 覆盖），之后的命令沿用该设置。它只在作为第一个参数时被识别为子命令，出现在其他位置会照常透传给 CodeBuddy。

## 开发计划

以下为后续开发方向，当前版本尚未提供。

- **持久化会话的模型选择**：让每个会话记住上次使用的模型，未显式传入 `--model` 时复用，显式参数优先，并保持参数透传与配置向后兼容。
- **Windows 支持**：不新增原生 Windows 入口，而是整体重构为基于 npm 发布的命令行工具，通过统一入口覆盖 macOS、Linux 与 Windows 的会话管理、语言切换和参数透传。
- **Paseo Provider 插件**：把 `codebuddy-mas` 封装为 Paseo 的 Provider 插件，让 Paseo 能发现并调度由本工具管理的多账号会话。
- **多账号模型路由组**：提供类似 Magpie 的路由组配置，自动将各账号中的同名模型归入同一路由组；支持组内模型智能切换与故障回退，并保留显式模型选择优先。

## 安全提示

`~/.codebuddy-mas/sessions.json` 与 `~/.codebuddy-mas/sessions/` 下的凭据文件均为敏感内容。请保持 `600` 权限，且不要提交到 Git（仓库 `.gitignore` 已忽略 `sessions.json`）。Web 控制台默认监听所有网卡供局域网访问，当前（开发阶段）无访问控制，请只在可信网络使用；设 `CODEBUDDY_UI_HOST=127.0.0.1` 可改为仅本机。

## 许可证

[MIT](LICENSE)
