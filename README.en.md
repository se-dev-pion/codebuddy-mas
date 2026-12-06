# codebuddy-mas

English | [中文](README.md)

A lightweight wrapper that gives [CodeBuddy CLI](https://www.codebuddy.ai) (`@tencent-ai/codebuddy-code`) multi-account session management.

CodeBuddy CLI keeps a single global login state. Switching between the international and China editions, or between accounts, means running `/login` over and over. `codebuddy-mas` bundles "config directory + credentials + routing environment" behind a session name, so you can switch accounts the way you switch branches:

```bash
codebuddy-mas -s ai -p "explain this repo"     # international account
codebuddy-mas -s cn -p "explain this repo"     # China account
codebuddy-mas -s work1                         # a third account you added
```

A session must always be chosen explicitly with `-s/--session`. There is no default session — deliberately, so you never run against the wrong account by accident.

---

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Session configuration](#session-configuration)
- [Subcommands](#subcommands)
- [Argument passing rules](#argument-passing-rules)
- [Environment variables](#environment-variables)
- [Three ways to supply credentials](#three-ways-to-supply-credentials)
- [Common workflows](#common-workflows)
- [Troubleshooting](#troubleshooting)
- [Security notes](#security-notes)
- [Known limitations](#known-limitations)
- [License](#license)

---

## Features

| Capability | Description |
| --- | --- |
| Multi-account isolation | Every session gets its own config directory, credential file and routing environment; no cross-contamination |
| No default session | Running without `-s` prints usage and lists available sessions, preventing accidental account misuse |
| Built-in editions | `ai` (international) and `cn` (China) work out of the box and reuse credentials already present on this machine |
| Custom sessions | One interactive command adds an account; credentials can be inlined, read from a file, or left empty until `/login` |
| Credential capture | `sync` writes the latest CLI-on-disk credentials back into `sessions.json`, so "log in once, keep the config" |
| Full pass-through | Everything except `-s/--session` is forwarded verbatim to `codebuddy` — `-p`, `--model`, `-c` all work |
| Single file | One Bash script, nothing to compile, no runtime deps beyond Node.js (used to read/write JSON safely) |

## How it works

`codebuddy-mas` does not patch CodeBuddy. Before starting the CLI it:

1. reads the requested session from `sessions.json`;
2. points the CLI's config directory, credential path and routing environment at that session via environment variables;
3. `exec`s the real `codebuddy` binary, passing arguments through untouched.

```text
codebuddy-mas -s work1 -p "hi"
        │
        ├─ read sessions.json["work1"]
        │
        ├─ CODEBUDDY_CONFIG_DIR          = ~/.codebuddy-work1
        ├─ CODEBUDDY_AUTH_FILE_PATH      = <configDir>/auth/inline.info
        ├─ CODEBUDDY_INTERNET_ENVIRONMENT = external | internal
        │
        └─ exec <PKG_DIR>/bin/codebuddy -p "hi"
```

Credential resolution differs by session type:

- **Built-in sessions** (`ai` / `cn`): `clientAuthFile` points at the credential file the CodeBuddy client or extension already keeps on this machine. It is referenced, never copied, so once you log in through the client the CLI works immediately.
- **Custom sessions**: credentials are stored inline under `credentials` in `sessions.json`. On first use they are written to `<configDir>/auth/inline.info` with mode `600`, after which the CLI maintains and refreshes them. If `credentials` is empty, the script still launches and you run `/login` inside the CLI; then `sync` captures the credentials back into `sessions.json`.

## Requirements

- **Bash** (needs arrays, `[[ ]]`, `${var/#pat/repl}` — Bash 3.2+; the `/bin/bash` shipped with macOS works)
- **Node.js** (used via `node -e` to parse and write JSON)
- **CodeBuddy CLI**, the npm package `@tencent-ai/codebuddy-code`
- macOS or Linux

## Installation

1. Install the CodeBuddy CLI:

   ```bash
   npm install -g @tencent-ai/codebuddy-code
   ```

2. Put `codebuddy-mas` on your `PATH` and make it executable:

   ```bash
   chmod +x codebuddy-mas
   ln -s "$PWD/codebuddy-mas" /usr/local/bin/codebuddy-mas
   ```

3. Prepare the session config. The script reads `~/.config/codebuddy/sessions.json` by default:

   ```bash
   mkdir -p ~/.config/codebuddy
   cat > ~/.config/codebuddy/sessions.json <<'JSON'
   {
     "sessions": {
       "ai": {
         "description": "International (www.codebuddy.ai)",
         "configDir": "~/.codebuddy-ai",
         "clientAuthFile": "~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/Tencent-Cloud.coding-copilot.info",
         "internetEnvironment": "external"
       },
       "cn": {
         "description": "China (www.codebuddy.cn)",
         "configDir": "~/.codebuddy-cn",
         "clientAuthFile": "~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/codebuddy-cn.info",
         "internetEnvironment": "internal"
       }
     }
   }
   JSON
   chmod 600 ~/.config/codebuddy/sessions.json
   ```

   If a `sessions.json` already exists in the repo root (a template, ignored by `.gitignore`), you can copy it over and adjust as needed. Credentials for custom sessions are plaintext, so only edit the copy on your own machine.

4. Verify the CodeBuddy package path. The default `PKG_DIR` is:

   ```text
   ~/.nvm/versions/node/v24.21.0/lib/node_modules/@tencent-ai/codebuddy-code
   ```

   If your Node version or install method differs, override it with `CODEBUDDY_PKG_DIR` (put it in your shell profile):

   ```bash
   export CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"
   ```

5. Verify:

   ```bash
   codebuddy-mas sessions
   ```

   Expected output:

   ```text
     ai                [内置]  国际版（www.codebuddy.ai）
     cn                [内置]  国内版（www.codebuddy.cn）
   ```

## Quick start

```bash
# List sessions
codebuddy-mas sessions

# One-shot question on the international account
codebuddy-mas -s ai -p "summarize this project's structure"

# Interactive session on the China account
codebuddy-mas -s cn

# Continue the most recent conversation on the China account
codebuddy-mas -s cn -c

# Add a custom account
codebuddy-mas add
```

## Session configuration

`~/.config/codebuddy/sessions.json` looks like this:

```json
{
  "sessions": {
    "ai": {
      "description": "International (www.codebuddy.ai)",
      "configDir": "~/.codebuddy-ai",
      "clientAuthFile": "~/Library/Application Support/CodeBuddyExtension/Data/Public/auth/Tencent-Cloud.coding-copilot.info",
      "internetEnvironment": "external"
    },
    "work1": {
      "description": "Second international account",
      "configDir": "~/.codebuddy-work1",
      "internetEnvironment": "external",
      "credentials": { "auth": { "accessToken": "..." } }
    }
  }
}
```

| Field | Required | Description |
| --- | --- | --- |
| `description` | No | Human-readable label shown in `sessions` and at startup |
| `configDir` | Yes | This session's isolated config directory; `~` is expanded. Custom sessions conventionally use `~/.codebuddy-<name>` |
| `clientAuthFile` | No | Built-in sessions only: path to an on-disk client credential file. Its presence marks the session as built-in, and makes it undeletable |
| `internetEnvironment` | No | Routing environment: `external` (international) or `internal` (China) |
| `credentials` | No | Credential object for custom sessions. Empty / `null` means "not logged in yet": launch, run `/login`, then `sync` |

Session name rules: must start with a letter or digit and contain only letters, digits, underscores and hyphens.

Note that `sessions` / `add` / `remove` / `sync` are subcommand keywords — only the first argument is checked. So `-s sync` is fine, but a bare `codebuddy-mas sync` is always treated as the subcommand. Avoid those four names to stay unambiguous.

For built-in sessions, `clientAuthFile` is the default location used by the CodeBuddy client / extension on macOS. If your paths differ, point them at the credential files that actually exist (look for `*.info` after logging in through the client).

## Subcommands

### `sessions`

List every session, tagged by type (`[内置]` = built-in, `[内联]` = inline credentials).

```bash
codebuddy-mas sessions
```

### `add`

Add a custom session interactively.

```bash
codebuddy-mas add
codebuddy-mas add -s work1        # pre-fill the session name
```

Prompts:

1. Session name (unless given via `-s`)
2. Description
3. Routing environment: `1` international / `2` China
4. Credential source: `1` paste JSON / `2` read a local file / `3` leave empty

The command creates `configDir: ~/.codebuddy-<name>` and writes the entry to `sessions.json`.

### `remove -s <name>`

Delete a custom session from `sessions.json`. Built-in sessions cannot be removed. The `configDir` is not cleaned up; delete it yourself if you want:

```bash
codebuddy-mas remove -s work1
rm -rf ~/.codebuddy-work1
```

### `sync -s <name>`

Copy the latest CLI-on-disk credentials (`<configDir>/auth/inline.info`) back into the `credentials` field of `sessions.json`. This is the second half of the "leave empty → `/login` → capture" flow, and also works as a periodic credential backup.

```bash
codebuddy-mas sync -s work1
```

Built-in sessions (those with `clientAuthFile`) neither need nor support `sync`.

## Argument passing rules

Everything other than session selection is forwarded verbatim to `codebuddy`:

```bash
codebuddy-mas -s work1 -p "hello" --model gpt-5.5
codebuddy-mas -s work1 --permission-mode plan
codebuddy-mas -s work1 -c
```

Parsing details:

- Only the **first** `-s/--session` (or `--session=NAME`) that appears **before any positional argument** selects the session.
- Any later `-s` / `--session` is passed through to the CLI (for example, a same-named CLI option).
- `-s` must come before the prompt or any other positional argument. In `codebuddy-mas -p hi -s work1`, the `-s work1` is forwarded and does not switch sessions.
- With no `-s`, the script prints usage plus available sessions and exits with status `2`.
- The script uses `exec`, so the exit status is CodeBuddy's exit status.

## Environment variables

| Variable | Purpose | Default |
| --- | --- | --- |
| `CODEBUDDY_PKG_DIR` | CodeBuddy CLI package directory | `~/.nvm/versions/node/v24.21.0/lib/node_modules/@tencent-ai/codebuddy-code` |
| `CODEBUDDY_SESSIONS_FILE` | Session config file path | `~/.config/codebuddy/sessions.json` |
| `CODEBUDDY_CONFIG_DIR` | **Exported by the script** to the CLI: current session's config dir | — |
| `CODEBUDDY_AUTH_FILE_PATH` | **Exported by the script** to the CLI: current session's credential file | — |
| `CODEBUDDY_INTERNET_ENVIRONMENT` | **Exported by the script** to the CLI: `external` / `internal` | — |

Before launching, the script clears `CODEBUDDY_BASE_URL`, `CODEBUDDY_AUTH_TOKEN` and `CODEBUDDY_API_KEY` so variables leaked from the parent shell don't bleed into the session.

## Three ways to supply credentials

During `add` you choose one:

1. **Paste credential JSON**
   Copy the contents of a credential file from the client or another machine, then enter `END` on its own line. The script validates the JSON and inlines it.

2. **Read from a local credential file**
   Enter a path; the script reads and inlines it. If `auth.accessToken` is an encrypted object (`$wbEncrypted`), it refuses and tells you to use plaintext credentials produced by a CLI login — the CLI cannot decrypt an encrypted blob.

3. **Leave empty**
   `credentials` is written as `null`. Then:

   ```bash
   codebuddy-mas -s work1     # enter the CLI
   # run /login inside the CLI
   codebuddy-mas sync -s work1
   ```

   Credentials are written back into `sessions.json`.

## Common workflows

### Add a second international account

```bash
codebuddy-mas add
# name:   work1
# desc:   Second international account
# route:  1
# creds:  3 (leave empty)
codebuddy-mas -s work1
# run /login inside the CLI
codebuddy-mas sync -s work1
```

### Import from an existing credential file

```bash
codebuddy-mas add -s oldacct
# route: 1
# creds: 2
# path:  ~/backup/oldacct.info
```

### Move to a new machine

1. Copy `~/.config/codebuddy/sessions.json` to the same path on the new machine.
2. Make sure the `clientAuthFile` paths for built-in sessions exist there (otherwise log in again in the client).
3. Custom sessions' credentials are already inlined in the JSON, so they work immediately; on first run they are written to the new machine's `configDir`.

### Use from scripts

```bash
codebuddy-mas -s cn -p "output JSON only" --output-format json
```

Note that status messages (`[codebuddy-mas] ...`) go to stderr, so they never pollute the CLI's stdout. Exit status is CodeBuddy's.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| `错误: 必须用 -s/--session 显式指定会话` | There is no default session; add `-s <name>` |
| `错误: 配置文件不存在: ~/.config/codebuddy/sessions.json` | Create it as in Installation step 3, or set `CODEBUDDY_SESSIONS_FILE` |
| `错误: sessions.json 中没有 session "x"` | Session name typo; run `codebuddy-mas sessions` first |
| `No such file or directory: .../bin/codebuddy` | Wrong `PKG_DIR`; set `CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"` |
| `该会话尚无凭据文件，进入后请运行 /login 登录` | Custom session has no credentials. Run `/login` in the CLI, then `codebuddy-mas sync -s <name>` |
| `落盘凭据不存在: ...（该会话还没用过？）` | The session was never started before `sync`, or `/login` didn't finish |
| `"x" 是内置会话（引用客户端凭据），不能删除` | Built-in sessions can't be removed; to retire one, delete its entry from `sessions.json` by hand |
| `该凭据是加密 dict（$wbEncrypted），CLI 解不开` | Use plaintext credentials from a CLI login, or use "leave empty + `/login`" |
| Still shows the old account after switching | Check the parent shell for leftover `CODEBUDDY_*` variables; the script clears `BASE_URL` / `AUTH_TOKEN` / `API_KEY`, but any others are yours to clear |
| `sessions` fails with `ENOENT` / a Node stack trace | The config file doesn't exist. Create it as in Installation step 3; the `sessions` subcommand won't create it for you |

## Security notes

- **`sessions.json` holds plaintext credentials** (the `credentials` field of custom sessions). The script sets mode `600` on the on-disk `inline.info`, but does not change the permissions of `sessions.json`. Protect it yourself:

  ```bash
  chmod 600 ~/.config/codebuddy/sessions.json
  ```

- Never commit a `sessions.json` containing real credentials. The one in this repo is a template only; `.gitignore` ignores that filename, but confirm your copy isn't force-tracked.
- Backing up `sessions.json` is equivalent to backing up account credentials — store it accordingly.
- Credentials are refreshed by `sync`; back them up before deleting a session if you want to keep the login state.

## Known limitations

- The default `PKG_DIR` hardcodes the nvm path for Node v24.21.0; other environments must set `CODEBUDDY_PKG_DIR` explicitly.
- The default `clientAuthFile` paths for `ai` / `cn` are macOS client/extension paths; Linux users must adjust them to the actual install location.
- Windows is not supported (requires Bash and Unix paths).
- `sessions` / `add` / `remove` / `sync` are treated as subcommands when they are the first argument, so they are poor choices as session names.
- Session selection only recognizes the first `-s` before any positional argument; see [Argument passing rules](#argument-passing-rules).

## License

[MIT](LICENSE)
