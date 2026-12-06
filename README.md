# codebuddy-mas

[English](README.en.md) | 中文

为 [CodeBuddy CLI](https://www.codebuddy.ai)（`@tencent-ai/codebuddy-code`）提供多账号会话管理的轻量包装器。

CodeBuddy CLI 原生只维护一份全局登录态，切换国际版 / 国内版或在不同账号之间来回切，就得反复 `/login`。`codebuddy-mas` 用一个会话名把「配置目录 + 凭据 + 路由环境」打包隔离，让你可以像切分支一样切账号：

```bash
codebuddy-mas -s ai -p "解释这个仓库"     # 国际版账号
codebuddy-mas -s cn -p "解释这个仓库"     # 国内版账号
codebuddy-mas -s work1                    # 自己添加的第三个账号
```

会话必须用 `-s/--session` 显式指定，没有默认会话——这是有意为之，避免用错账号。

---

## 目录

- [功能特性](#功能特性)
- [工作原理](#工作原理)
- [环境要求](#环境要求)
- [安装](#安装)
- [快速开始](#快速开始)
- [会话配置](#会话配置)
- [子命令参考](#子命令参考)
- [参数透传规则](#参数透传规则)
- [环境变量](#环境变量)
- [凭据的三种来源](#凭据的三种来源)
- [常见工作流](#常见工作流)
- [故障排查](#故障排查)
- [安全注意事项](#安全注意事项)
- [已知限制](#已知限制)
- [许可证](#许可证)

---

## 功能特性

| 能力 | 说明 |
| --- | --- |
| 多账号隔离 | 每个会话拥有独立的配置目录、凭据文件和路由环境，互不污染 |
| 零默认会话 | 不指定 `-s` 直接报错并列出可用会话，杜绝误用账号 |
| 内置双版本 | 开箱即用的 `ai`（国际版）与 `cn`（国内版），直接复用本机客户端已登录的凭据 |
| 自定义会话 | 一条交互式命令新增账号，凭据可内联、可引用文件、也可留空后走 `/login` |
| 凭据回收 | `sync` 把 CLI 落盘的最新凭据写回 `sessions.json`，实现「登录一次，配置即持久」 |
| 参数全透传 | 除 `-s/--session` 外的所有参数原样交给 `codebuddy`，`-p`、`--model`、`-c` 等都能用 |
| 单文件实现 | 一个 Bash 脚本，无编译、无运行时依赖（除 Node.js，用于安全读写 JSON） |

## 工作原理

`codebuddy-mas` 不修改 CodeBuddy 本体，只是在启动 CLI 前做三件事：

1. 从 `sessions.json` 读取指定会话的配置；
2. 通过环境变量把 CLI 的配置目录、凭据路径、路由环境指向该会话；
3. `exec` 真正的 `codebuddy` 可执行文件，参数原样传递。

```text
codebuddy-mas -s work1 -p "hi"
        │
        ├─ 读取 sessions.json["work1"]
        │
        ├─ CODEBUDDY_CONFIG_DIR          = ~/.codebuddy-work1
        ├─ CODEBUDDY_AUTH_FILE_PATH      = <configDir>/auth/inline.info
        ├─ CODEBUDDY_INTERNET_ENVIRONMENT = external | internal
        │
        └─ exec <PKG_DIR>/bin/codebuddy -p "hi"
```

凭据解析分两种情况：

- **内置会话**（`ai` / `cn`）：`clientAuthFile` 指向本机 CodeBuddy 客户端 / 插件已有的凭据文件，直接引用，不复制。你在客户端登录后，CLI 立刻可用。
- **自定义会话**：凭据以 JSON 内联在 `sessions.json` 的 `credentials` 字段。首次使用时写入 `<configDir>/auth/inline.info`（权限 `600`），之后由 CLI 自行维护刷新。若 `credentials` 为空，脚本照常启动，你在 CLI 里执行 `/login` 即可，登录后运行 `sync` 把凭据收回 `sessions.json`。

## 环境要求

- **Bash**（需支持数组、`[[ ]]`、`${var/#pat/repl}`，即 Bash 3.2+；macOS 自带的 `/bin/bash` 可用）
- **Node.js**（用于解析 / 写入 JSON，脚本内部调用 `node -e`）
- **CodeBuddy CLI**，即 npm 包 `@tencent-ai/codebuddy-code`
- macOS 或 Linux

## 安装

1. 安装 CodeBuddy CLI：

   ```bash
   npm install -g @tencent-ai/codebuddy-code
   ```

2. 把 `codebuddy-mas` 放到 `PATH` 中并赋予执行权限：

   ```bash
   chmod +x codebuddy-mas
   ln -s "$PWD/codebuddy-mas" /usr/local/bin/codebuddy-mas
   ```

3. 准备会话配置。脚本默认读取 `~/.config/codebuddy/sessions.json`：

   ```bash
   mkdir -p ~/.config/codebuddy
   cat > ~/.config/codebuddy/sessions.json <<'JSON'
   {
     "sessions": {
       "ai": {
         "description": "国际版（www.codebuddy.ai）",
         "configDir": "~/.codebuddy-ai",
         "clientAuthFile": "~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/Tencent-Cloud.coding-copilot.info",
         "internetEnvironment": "external"
       },
       "cn": {
         "description": "国内版（www.codebuddy.cn）",
         "configDir": "~/.codebuddy-cn",
         "clientAuthFile": "~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/codebuddy-cn.info",
         "internetEnvironment": "internal"
       }
     }
   }
   JSON
   chmod 600 ~/.config/codebuddy/sessions.json
   ```

   若仓库根目录已存在 `sessions.json`（示例模板，已被 `.gitignore` 忽略），也可直接复制过去再按需修改。自定义会话的 `credentials` 是明文，务必只改你自己机器上的那份。

4. 确认 CodeBuddy 包路径。脚本内 `PKG_DIR` 的默认值是：

   ```text
   ~/.nvm/versions/node/v24.21.0/lib/node_modules/@tencent-ai/codebuddy-code
   ```

   如果你的 Node 版本或安装方式不同，用 `CODEBUDDY_PKG_DIR` 覆盖（推荐写进 shell 配置）：

   ```bash
   export CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"
   ```

5. 验证：

   ```bash
   codebuddy-mas sessions
   ```

   应看到类似输出：

   ```text
     ai                [内置]  国际版（www.codebuddy.ai）
     cn                [内置]  国内版（www.codebuddy.cn）
   ```

## 快速开始

```bash
# 列出会话
codebuddy-mas sessions

# 用国际版账号跑一次性提问
codebuddy-mas -s ai -p "总结一下这个项目的结构"

# 用国内版账号进入交互式界面
codebuddy-mas -s cn

# 用国内版继续最近一次对话
codebuddy-mas -s cn -c

# 新增一个自定义账号
codebuddy-mas add
```

## 会话配置

`~/.config/codebuddy/sessions.json` 结构：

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

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `description` | 否 | 会话说明，`sessions` 列表和启动时显示 |
| `configDir` | 是 | 该会话的独立配置目录，支持 `~` 展开。自定义会话建议用 `~/.codebuddy-<name>` |
| `clientAuthFile` | 否 | 内置会话专用：指向本机客户端凭据文件。存在此字段即为「内置」，不可删除 |
| `internetEnvironment` | 否 | 路由环境：`external`（国际版）或 `internal`（国内版） |
| `credentials` | 否 | 自定义会话的凭据对象。为空 / `null` 表示尚未登录，首次使用后走 `/login` 再 `sync` |

会话名规则：以字母或数字开头，只允许字母、数字、下划线、连字符。

注意 `sessions` / `add` / `remove` / `sync` 是子命令关键字：脚本只看第一个参数是不是它们。因此 `-s sync` 这样的用法没问题，但 `codebuddy-mas sync` 永远会被当成子命令，建议避免用这四个名字以免混淆。

内置会话的 `clientAuthFile` 是 macOS 上 CodeBuddy 客户端 / 插件的默认位置。若本机路径不同，请改成实际存在的凭据文件（可在客户端登录后查找 `*.info`）。

## 子命令参考

### `sessions`

列出所有会话，并标注类型（`[内置]` / `[内联]`）。

```bash
codebuddy-mas sessions
```

### `add`

交互式添加自定义会话。

```bash
codebuddy-mas add
codebuddy-mas add -s work1        # 预填会话名
```

交互流程：

1. 会话名（若未通过 `-s` 给出）
2. 描述
3. 路由环境：`1` 国际版 / `2` 国内版
4. 凭据来源：`1` 粘贴 JSON / `2` 读取本机文件 / `3` 留空占位

添加后自动生成 `configDir: ~/.codebuddy-<name>` 并写入 `sessions.json`。

### `remove -s <name>`

从 `sessions.json` 删除自定义会话。内置会话不可删除；`configDir` 不会被清理，需要时手动删除：

```bash
codebuddy-mas remove -s work1
rm -rf ~/.codebuddy-work1
```

### `sync -s <name>`

把 CLI 已落盘的最新凭据（`<configDir>/auth/inline.info`）回收进 `sessions.json` 的 `credentials` 字段。适用于「留空占位 → `/login` 登录 → 回收」的流程，也可用于定期备份最新凭据。

```bash
codebuddy-mas sync -s work1
```

内置会话（引用 `clientAuthFile`）无需也无法 sync。

## 参数透传规则

除会话选择外，所有参数原样传给 `codebuddy`：

```bash
codebuddy-mas -s work1 -p "hello" --model gpt-5.5
codebuddy-mas -s work1 --permission-mode plan
codebuddy-mas -s work1 -c
```

解析细节：

- 只有**第一个出现在位置参数之前**的 `-s/--session`（或 `--session=NAME`）会被识别为会话选择。
- 之后的 `-s`、`--session` 一律透传给 CLI（例如 CLI 自身的同名参数）。
- `-s` 必须放在提示词等位置参数之前。`codebuddy-mas -p hi -s work1` 中的 `-s work1` 会被透传，不会切换会话。
- 未提供 `-s` 时打印用法并列出可用会话，退出码 `2`。
- 脚本使用 `exec` 启动 CLI，因此退出码就是 CodeBuddy 的退出码。

## 环境变量

| 变量 | 作用 | 默认值 |
| --- | --- | --- |
| `CODEBUDDY_PKG_DIR` | CodeBuddy CLI 包目录 | `~/.nvm/versions/node/v24.21.0/lib/node_modules/@tencent-ai/codebuddy-code` |
| `CODEBUDDY_SESSIONS_FILE` | 会话配置文件路径 | `~/.config/codebuddy/sessions.json` |
| `CODEBUDDY_CONFIG_DIR` | **由脚本导出**给 CLI，当前会话的配置目录 | — |
| `CODEBUDDY_AUTH_FILE_PATH` | **由脚本导出**给 CLI，当前会话的凭据文件 | — |
| `CODEBUDDY_INTERNET_ENVIRONMENT` | **由脚本导出**给 CLI，`external` / `internal` | — |

启动前脚本会清除 `CODEBUDDY_BASE_URL`、`CODEBUDDY_AUTH_TOKEN`、`CODEBUDDY_API_KEY`，防止父 shell 中的环境变量串味到当前会话。

## 凭据的三种来源

`add` 时可以选择：

1. **粘贴凭据 JSON**
   从客户端或另一台机器的 CLI 凭据文件复制内容，结尾单独一行输入 `END`。脚本会校验 JSON 合法性后内联。

2. **从本机凭据文件读取**
   输入文件路径，脚本读取并内联。若检测到 `auth.accessToken` 是加密对象（`$wbEncrypted`），会拒绝并提示改用 CLI 登录产生的明文凭据——加密凭据 CLI 无法解密。

3. **留空占位**
   `credentials` 写入 `null`。之后直接：

   ```bash
   codebuddy-mas -s work1     # 进入 CLI
   # 在 CLI 中执行 /login
   codebuddy-mas sync -s work1
   ```

   凭据即写回 `sessions.json`。

## 常见工作流

### 新增第二个国际版账号

```bash
codebuddy-mas add
# 会话名: work1
# 描述:   第二个国际版账号
# 路由:   1
# 凭据:   3（留空）
codebuddy-mas -s work1
# 在 CLI 中 /login
codebuddy-mas sync -s work1
```

### 从已有凭据文件导入

```bash
codebuddy-mas add -s oldacct
# 路由: 1
# 凭据: 2
# 路径: ~/backup/oldacct.info
```

### 迁移到新机器

1. 复制 `~/.config/codebuddy/sessions.json` 到新机器同路径。
2. 确保内置会话的 `clientAuthFile` 路径在新机器上存在（否则在客户端重新登录）。
3. 自定义会话的凭据已内联在 JSON 中，可直接使用；首次运行会自动落盘到新机器的 `configDir`。

### 在脚本中使用

```bash
codebuddy-mas -s cn -p "只输出 JSON" --output-format json
```

注意退出码和 stdout/stderr 的区分：会话提示信息（`[codebuddy-mas] ...`）走 stderr，不会污染 CLI 的输出。

## 故障排查

| 现象 | 原因与处理 |
| --- | --- |
| `错误: 必须用 -s/--session 显式指定会话` | 脚本无默认会话，加 `-s <name>` |
| `错误: 配置文件不存在: ~/.config/codebuddy/sessions.json` | 按「安装」第 3 步创建，或设置 `CODEBUDDY_SESSIONS_FILE` |
| `错误: sessions.json 中没有 session "x"` | 会话名拼错，先跑 `codebuddy-mas sessions` 查看 |
| `No such file or directory: .../bin/codebuddy` | `PKG_DIR` 路径不对，设置 `CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"` |
| `该会话尚无凭据文件，进入后请运行 /login 登录` | 自定义会话凭据为空。在 CLI 中 `/login`，然后 `codebuddy-mas sync -s <name>` |
| `落盘凭据不存在: ...（该会话还没用过？）` | `sync` 前该会话还没启动过，或 `/login` 尚未完成 |
| `"x" 是内置会话（引用客户端凭据），不能删除` | 内置会话不能 remove；如需停用，从 `sessions.json` 手动删掉该条目 |
| `该凭据是加密 dict（$wbEncrypted），CLI 解不开` | 换用 CLI 登录生成的明文凭据，或改用「留空 + `/login`」 |
| 切换账号后仍显示旧账号 | 检查父 shell 是否残留 `CODEBUDDY_*` 变量；脚本会清掉 `BASE_URL`/`AUTH_TOKEN`/`API_KEY`，但其他变量需自行清理 |
| `sessions` 报 `ENOENT` / Node 堆栈 | 配置文件不存在。先按「安装」第 3 步创建；`sessions` 子命令不会替你建文件 |

## 安全注意事项

- **`sessions.json` 内含明文凭据**（自定义会话的 `credentials` 字段）。脚本只对落盘的 `inline.info` 设 `600` 权限，不会修改 `sessions.json` 的权限。请自行保护：

  ```bash
  chmod 600 ~/.config/codebuddy/sessions.json
  ```

- 不要把含真实凭据的 `sessions.json` 提交到 Git。仓库自带的 `sessions.json` 仅为模板；`.gitignore` 已忽略该文件名，但请确认你的副本未被强制跟踪。
- 备份 `sessions.json` 等同于备份账号凭据，妥善保管。
- 凭据会随 `sync` 刷新，删除某个会话前若需保留登录态，先备份。

## 已知限制

- 默认 `PKG_DIR` 硬编码了 Node v24.21.0 的 nvm 路径，其他环境必须显式设置 `CODEBUDDY_PKG_DIR`。
- 内置会话 `ai` / `cn` 的默认凭据路径是 macOS 客户端 / 插件路径，Linux 用户需按实际安装位置修改。
- 不支持 Windows（依赖 Bash 与 Unix 路径）。
- `sessions` / `add` / `remove` / `sync` 作为第一个参数时会被当作子命令，不宜用作会话名。
- 会话名解析只认位置参数之前的第一个 `-s`，见[参数透传规则](#参数透传规则)。

## 许可证

[MIT](LICENSE)
