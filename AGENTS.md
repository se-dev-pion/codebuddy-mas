# AGENTS.md

本文件面向在本仓库中工作的 AI 编码代理与新贡献者，说明项目结构、约定与验证方式。**本仓库默认开发语言为中文**：文档与 Git 提交信息均使用中文（英文 README 为对照版本，需与中文版同步）；提交信息同时须符合 [Conventional Commits](https://www.conventionalcommits.org/) 规范，详见 [Git 提交约定](#git-提交约定)。

## 项目简介

`codebuddy-mas` 是 CodeBuddy CLI（npm 包 `@tencent-ai/codebuddy-code`）的多账号会话包装器。它是一个单文件 Bash 脚本，通过环境变量把 CLI 的配置目录、凭据文件与路由环境指向指定会话，然后 `exec` 真正的 `codebuddy` 可执行文件。

核心约束：**会话必须用 `-s/--session` 显式指定，没有默认会话**。这是有意的安全设计，不要添加默认会话。

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `codebuddy-mas` | 核心实现，单文件 Bash 脚本，可执行 |
| `codebuddy-mas-ui.js` | 本地 Web 控制台（`codebuddy-mas ui` 启动）。Node 标准库实现，零第三方依赖；默认仅监听 `127.0.0.1`，`ui --lan`/`CODEBUDDY_UI_HOST` 开放局域网——开发阶段暂无访问控制（访问令牌实现留在 git 历史，发布前需恢复），数据复用 session 子命令，凭据与 token 不出现在页面或接口响应中，不要默认公网监听或引入构建步骤 |
| `README.md` | 中文文档（主文档），只保留功能概要与最小使用指南 |
| `README.en.md` | 英文文档，内容须与中文版逐节对应 |
| `sessions.json` | 会话配置模板。**已被 `.gitignore` 忽略**，不要提交真实凭据 |
| `LICENSE` | MIT |

运行时用户配置统一位于 `~/.codebuddy-mas/`（可用 `CODEBUDDY_MAS_HOME` 覆盖）：所有会话（含内置与自定义）保存在该目录下的 `sessions.json`（可用 `CODEBUDDY_SESSIONS_FILE` 覆盖），其它设置（当前为输出语言）保存在 `settings.json`（可用 `CODEBUDDY_SETTINGS_FILE` 覆盖）；自定义会话的配置目录与凭据统一放在该目录下的 `sessions/<name>/` 子目录中（`clientAuthFile` 为 `<name>/auth/inline.info`），内置会话的独立配置目录仍位于 `~/.codebuddy-<name>`。**配置文件或其父目录缺失时由脚本自动创建**（`ensure_sessions_file()`，预置内置 `ai`/`cn`，权限 `600`），不要改回「报错退出」，也不要让 README 要求用户手动 `mkdir`/`cp`。旧的 `~/.config/codebuddy` 配置与旧版内联 `credentials` 会话**不再支持、不做迁移**，不要再加回兼容代码。

## 文档分层原则

README 只放「是什么 + 怎么开始」：功能特性概要、环境要求（操作系统、Bash、Node.js 与 CodeBuddy CLI）、快速开始（含包装器自身的安装步骤）、会话配置骨架、安全提示。**详细说明一律下沉到 `codebuddy-mas help`**（脚本内的 `full_help()`），包括会话字段含义、子命令细节、凭据来源、环境变量、参数透传规则与退出码。

CodeBuddy CLI 本体（`@tencent-ai/codebuddy-code`）的安装、登录与配置**不要写进 README**，只在「环境要求」里贴官方文档链接：快速入门 `https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/quickstart.md`，完整文档 `https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/README.md`；快速开始只讲包装器自身。

因此新增或修改细节时：

1. 先更新 `full_help()`；
2. README 仅在「概要或最小指南确实变化」时才改，不要重新长成大文档；
3. 两份 README 同步，保持章节对应。

## 常用命令

```bash
# 语法检查（macOS 自带 Bash 3.2 与系统 Bash 都要过）
/bin/bash -n codebuddy-mas
bash -n codebuddy-mas

# 查看完整帮助（改细节后必须核对输出）
./codebuddy-mas help
./codebuddy-mas language en   # 切换为英文输出（会持久化到 ~/.codebuddy-mas/settings.json）

# 列出会话（sessions.json 缺失时会自动创建）
./codebuddy-mas session list

# 本地 Web 控制台（127.0.0.1:5217，需同目录的 codebuddy-mas-ui.js）
./codebuddy-mas ui
```

仓库没有测试框架，验证靠「假 CLI + 临时配置」手动跑通（见下）。

## 修改脚本时的注意事项

1. **`set -euo pipefail` 是全局生效的。** 不要在 `if`/`||` 之外写 `rc=$?` 之类的赋值——`$?` 求值前若引用了未定义变量，`set -u` 会直接终止脚本。需要捕获退出码时写成：

   ```bash
   if node -e '...'; then rc=0; else rc=$?; fi
   ```

   历史上就踩过这个坑：空凭据会话本该继续启动让用户 `/login`，却因 `rc=$?` 直接退出。

2. **JSON 读写统一用 `node -e`。** 不要引入 `jq` 依赖；Node.js 已是脚本的既有依赖（最低 Node 14，脚本里用到了可选链 `?.`），提高最低版本要求时同步更新两份 README 的「环境要求」。

3. **参数解析顺序有语义。** 只有出现在任何位置参数之前的**第一个** `-s/--session` 才会被识别为会话选择，其余一律透传给 CLI。改动解析循环时保持这个行为，并同步更新 README 的「参数透传规则」。

   子命令的识别范围同理：`help`、`session`、`language` 只在**第一个位置参数**时被识别。`session` 后必须紧跟 `add`/`remove`/`list`/`quota`，裸 `session` 与未知动作都按用法错误退出（`rc=2`），不要加回 `sessions`/`add`/`remove` 这类顶层子命令。

   `language` 子命令与它不同：它不是全局选项，只在 `language` 作为**第一个位置参数**时被识别为子命令（`language [zh|en]`），不带参数时交互式选择；选择会写入 `~/.codebuddy-mas/settings.json` 的 `language` 字段（可用 `CODEBUDDY_SETTINGS_FILE` 覆盖），脚本启动时读取，默认中文。不要重新加回 `-l/--language` 全局选项。

4. **凭据落盘权限固定为 `600`**（自定义会话的 `<会话目录>/auth/inline.info`）。不要放宽。

5. **兼容 Bash 3.2**（macOS 自带）。避免使用 Bash 4+ 特性（关联数组、`${var,,}` 等）。

6. **`session add` 的凭据来源有三种**：粘贴 JSON、读取本机文件、留空。前两种直接写入 `<会话目录>/auth/inline.info`（权限 `600`），`sessions.json` 只记录路径、不存明文；留空时只建目录、不建凭据文件，脚本必须继续启动 CLI，让用户 `/login` 由 CLI 写入。不要再把凭据内联回 `sessions.json`。

7. **会话分类不看字段有无，看路径归属。** 自定义会话 = `configDir` 位于 `<配置目录>/sessions/` 之下；其余（内置与手工写入的会话）均视为内置。`session remove` 只删除本工具管理的自定义会话，其余一律拒绝，删除时连同其会话目录一起清理。`list_sessions` 的 `[内置]/[自定义]` 标签用同一规则判定。旧版带 `credentials` 内联字段的会话已不再支持。

8. **所有面向用户的输出都要国际化，默认中文。** 实现分三层，新增字符串必须同时补齐 zh 与 en：

   | 层 | 位置 | 做法 |
   | --- | --- | --- |
   | 短消息（提示/错误） | `m()` 消息表 | 新增 `zh:<key>` 与 `en:<key>` 两条 `case` 分支 |
   | 用法与完整帮助 | `usage_zh()`/`usage_en()`、`full_help_zh()`/`full_help_en()` | 成对维护，用 `<<'HELP'` 引号 heredoc（`$wbEncrypted` 等保持字面量） |
   | 会话列表标签 | `list_sessions()` | 按 `$LANG_CODE` 选 `[内置]/[自定义]` 或 `[builtin]/[custom]` |

   - 传给 `node -e` 的消息用 `mn`（`m "$@" | tr -d '\n'`）取值，避免 `console.error` 重复补换行；消息文本一律作为 `process.argv` 参数传入，不要拼进 JS 源码，免得转义踩坑。
   - 新增语言时只需扩展 `set_lang()` 的 `case` 与消息表，不要散落写死文案。

## 验证方式

不要用真实的 `~/.codebuddy-mas/sessions.json`、`~/.config/codebuddy/` 或真实账号做测试。用临时 `HOME` 与 `CODEBUDDY_MAS_HOME` 隔离，并把 `CODEBUDDY_PKG_DIR` 指向一个假的 CLI。注意未显式指定时脚本会自动探测 PATH 上的 `codebuddy` 所在包目录，探测失败才回退硬编码的历史 nvm 路径，因此测试时必须显式覆盖该变量、避免误碰真实 CLI：

```bash
TMP=$(mktemp -d)
mkdir -p "$TMP/pkg/bin" "$TMP/home"
printf '#!/usr/bin/env bash\nprintf "ARG:<%%s>\\n" "$@"\n' > "$TMP/pkg/bin/codebuddy"
chmod +x "$TMP/pkg/bin/codebuddy"

node -e 'const fs=require("fs");fs.writeFileSync(process.argv[1],JSON.stringify({sessions:{
  builtin:{description:"内置",configDir:process.argv[2]+"/.cb-builtin",clientAuthFile:process.argv[2]+"/auth.info",internetEnvironment:"external"},
  noauth:{description:"无凭据字段",configDir:process.argv[2]+"/.cb-noauth"}
}}))' "$TMP/s.json" "$TMP/home"

export HOME="$TMP/home" CODEBUDDY_PKG_DIR="$TMP/pkg" CODEBUDDY_SESSIONS_FILE="$TMP/s.json"
./codebuddy-mas -s builtin   # 凭据文件缺失时应继续启动 CLI 并提示 /login
./codebuddy-mas -s noauth    # 未配置 clientAuthFile 时也应继续启动 CLI
./codebuddy-mas -s builtin -p hi -s noauth  # 第二个 -s 应透传

# 新版自定义会话：目录与凭据都在 ~/.codebuddy-mas/sessions/<name>/
printf 'work1\n描述\n1\n1\n{"auth":{"accessToken":"tok"}}\nEND\n' | ./codebuddy-mas session add
./codebuddy-mas -s work1     # 直接读取会话目录中的凭据文件
./codebuddy-mas session list     # 内置/自定义标签正确
./codebuddy-mas session remove -s work1   # 条目与会话目录一并删除

# 配置目录与语言持久化（不指定 CODEBUDDY_SESSIONS_FILE 时走 ~/.codebuddy-mas）
unset CODEBUDDY_SESSIONS_FILE
./codebuddy-mas session list      # 自动创建 ~/.codebuddy-mas/sessions.json
./codebuddy-mas language en       # 写入 ~/.codebuddy-mas/settings.json
rm -rf "$TMP"
```

提交前至少确认：

- [ ] `/bin/bash -n codebuddy-mas` 通过
- [ ] `./codebuddy-mas help` 正常输出且退出码为 `0`
- [ ] `./codebuddy-mas session list` 正常列出会话
- [ ] 无 `-s` 时打印用法、列出会话、退出码为 `2`
- [ ] 凭据文件缺失的会话能继续启动 CLI 并提示 `/login`（不退出）
- [ ] 未配置 `clientAuthFile` 的会话也能继续启动 CLI
- [ ] `session add` 后会话目录为 `~/.codebuddy-mas/sessions/<name>`，凭据在 `auth/inline.info`（权限 `600`），`sessions.json` 中无明文
- [ ] 非本工具管理的会话 `session remove` 被拒绝；自定义会话 `session remove` 删除条目并清理会话目录
- [ ] `session list` 的 `[内置]/[自定义]` 标签正确
- [ ] `session list --json` 输出合法 JSON（含 name/description/custom）
- [ ] `session quota -s <无凭据会话>` 报缺少凭据、rc=1，不发起网络请求
- [ ] `session quota -s <不存在会话>` 报会话不存在、rc=1
- [ ] `session quota` 无 `-s` 列出全部；部分会话失败时继续查其余、rc=1，全部成功 rc=0
- [ ] `session quota --json` 输出合法 JSON，任何输出（含错误对象）都不含 token
- [ ] `-s 池名` 先会话后池：order/remain/expiry 策略选路；无凭据/查询失败/剩余≤0/成员缺失逐条提示；全部不可用回退第一个成员并警告；空池或成员全缺失 rc=1
- [ ] `session list`/`list --json`/UI 会话表显示池（`[池]` 徽章、成员与策略）；`session quota -s 池名` 输出每成员；UI 池的积分按钮聚合每成员 detail
- [ ] 池选路只在进程边界：无请求级代理、无 BASE_URL/token 注入
- [ ] `relay: true` 的池：首次启动注入 `--session-id`；换成员启动时转录迁移（源成员 configDir → 目标成员 configDir 同路径）并注入 `-r`；用户自带 resume 参数时不注入；状态写入 pool-state.json（600）
- [ ] relay 池的 `-p` 任务：配额类错误（429/quota/额度等特征）退出时按偏好顺序自动换成员重试并封顶成员数；非配额错误原样退出；状态最终成员正确
- [ ] `-s x session quota` 中的 `quota` 属于透传参数，不被识别为子命令
- [ ] `codebuddy-mas ui` 默认仅监听 `127.0.0.1`（`ss -tln` 核对）；缺同目录 `codebuddy-mas-ui.js` 时报错且 rc=1
- [ ] `ui --lan`（或 `CODEBUDDY_UI_HOST`）监听 `0.0.0.0`；当前开发阶段无访问控制，仅限可信网络验证
- [ ] UI 的 add/remove 走 `session add/remove` 子命令：目录与凭据规则一致（`600`、`sessions.json` 无明文、remove 连目录清理）
- [ ] UI 的 quota 接口返回与 `session quota --json` 相同结构，任何响应不含 token
- [ ] 裸 `session`、`session <未知动作>` 均报错且退出码为 `2`；`sessions`/`add`/`remove` 不再是子命令（走缺 `-s` 用法错误，rc=2）
- [ ] `-s builtin session list` 中的 `session` 属于透传参数，不被识别为子命令
- [ ] `./codebuddy-mas language en` 之后 `help`/`session list` 输出全英文，设置写入 `~/.codebuddy-mas/settings.json`
- [ ] `./codebuddy-mas language zh` 切回中文；不带参数的 `language` 可交互选择
- [ ] `./codebuddy-mas language xx` 报「不支持的语言」且退出码为 `2`
- [ ] `language` 子命令不传给假 CLI（`-s builtin language en` 中的 `language` 属于透传参数）
- [ ] 指向不存在的 `CODEBUDDY_SESSIONS_FILE` 时自动创建（含 `ai`/`cn`，权限 `600`），已存在的文件不被改动
- [ ] 未指定任何环境变量时，`~/.codebuddy-mas/sessions.json`（权限 `600`）与 `settings.json`（权限 `600`）在需要时自动创建
- [ ] 旧版 `~/.config/codebuddy/` 配置不会被读取或迁移
- [ ] 会话未配置 `configDir` 时回退到 `~/.codebuddy-<name>`，且目录自动创建

## 文档约定

- 中文文档为主（`README.md`），英文为对照（`README.en.md`）。
- 修改任一文档时，同步更新另一份，保持章节结构一一对应。
- 文档中的命令、字段名、退出码必须与脚本实际行为一致；不要凭记忆写。
- README 保持精简（功能概要 + 最小使用指南）；细节写入 `full_help()`，见[文档分层原则](#文档分层原则)。
- 涉及凭据的示例一律使用占位值，禁止写入真实 token。

## 开发计划

README 的「开发计划」章节记录了四个后续方向，当前版本均未实现：会话级模型选择持久化；把整个工具重构为 npm 发布的 CLI 以支持 Windows（明确不新增原生 Windows 入口）；Paseo Provider 插件（让 Paseo 发现并调度本工具管理的多账号会话）；多账号模型路由组（同名模型归组、组内智能切换与故障回退——与已实现的账号级会话池互补，仍只在包装层/进程边界实现，不做请求级代理）。除非用户明确要求，不要提前实现这些功能，也不要在帮助或文档里把它们写成已有能力。

会话池与额度感知调度**已实现**（详见 `codebuddy-mas help` 的「会话池」章节）：pools 定义在 sessions.json 的 "pools" 键，`-s` 先会话后池，策略 expiry（默认）/order/remain 基于官网额度数据选成员，选路只在进程边界。`"relay": true` 开启任务接力：池在 ~/.codebuddy-mas/pool-state.json 维护固定会话 UUID 与上次活跃成员，启动时把转录（projects/<cwd编码>/<uuid>.jsonl，实测不含账号绑定字段）复制到新成员 configDir 并自动注入 `-r`；-p 非交互任务在配额类错误退出时按偏好顺序自动换成员重试（封顶成员数）。设计边界是长期约束：**绝不引入请求级代理或令牌改写**（多账号在请求层跳转有封号风险）；额度接口不可用时选路必须容错降级。

积分查询接口已实测可用（2026-12，只读）：`POST https://www.workbuddy.cn/billing/meter/get-user-resource`（国际站为 `www.workbuddy.ai`），`Authorization: Bearer <clientAuthFile 里的 accessToken>`，站点由会话的 `internetEnvironment` 决定（internal→国内 / external→国际）。响应 `data.Response.Data.Accounts[]` 的 `CycleCapacityRemainPrecise`（本周期余量）、`CycleEndTime`（到期时间）、`Status`（0=生效，3=耗尽）即调度所需字段。该接口属官网页面接口而非公开 API，可能变动，实现时必须容错降级。

## Git 提交约定

**提交信息必须符合 [Conventional Commits](https://www.conventionalcommits.org/) 规范，且正文使用中文。**

格式：

```text
<type>[(<scope>)][!]: <subject>

[正文：说明为什么改、怎么改、验证方式]

[footer：BREAKING CHANGE / Refs / Co-Authored-By 等]
```

- **type** 必填，取以下之一：
  | type | 用途 |
  | --- | --- |
  | `feat` | 新功能 |
  | `fix` | 缺陷修复 |
  | `docs` | 仅文档变更 |
  | `refactor` | 重构（不改变外部行为） |
  | `perf` | 性能优化 |
  | `test` | 测试相关 |
  | `build` | 构建系统或依赖 |
  | `ci` | CI 配置 |
  | `style` | 格式调整（不影响逻辑） |
  | `chore` | 杂项维护 |
  | `revert` | 回退提交 |
- **scope** 可选，小写，用括号包裹，例如 `cli`、`docs`、`deps`。
- **subject** 使用中文，祈使式，结尾不加句号，建议不超过 50 字。
- **正文** 空一行后书写，说明「为什么改」以及验证方式；可分段。
- 破坏性变更：在 type/scope 后加 `!`，并在 footer 写 `BREAKING CHANGE: <说明>`。
- 一个提交聚焦一件事；文档与脚本修复尽量分开。
- **提交必须标记协作者。** 每次提交都必须在 footer 中添加 `Co-Authored-By: <协作者姓名> <邮箱>`，列出所有实际参与者（含 AI 编码代理），不得省略。
- 不要提交 `sessions.json`、`*.info`、任何真实凭据或 `~/.codebuddy-*` 下的内容。
- 提交前用 `git status --short` 确认未误加被忽略文件。

示例：

```text
fix: 修复空凭据会话无法启动 CLI 的问题

set -euo pipefail 下 `rc=$?` 在变量未定义时触发 set -u 直接退出，
导致留空占位的会话无法进入 /login 流程。改为 if/else 捕获退出码。

验证：假 CLI + 临时 sessions.json，空凭据会话可正常启动。

Co-Authored-By: <协作者姓名> <邮箱>
```

```text
feat: 添加多账号会话包装脚本与中英文文档

新增单文件 Bash 包装器，通过 -s/--session 显式选择会话，
并用环境变量隔离各账号的配置目录、凭据与路由环境。

验证：假 CLI 跑通内置/无凭据两种会话。

Co-Authored-By: <协作者姓名> <邮箱>
```
