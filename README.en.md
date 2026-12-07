# codebuddy-mas

English | [中文](README.md)

A lightweight wrapper that gives [CodeBuddy CLI](https://www.codebuddy.ai) (`@tencent-ai/codebuddy-code`) multi-account session management.

CodeBuddy CLI keeps a single global login state. `codebuddy-mas` bundles "config directory + credentials + routing environment" behind a session name, so you can switch accounts the way you switch branches:

```bash
codebuddy-mas -s ai -p "explain this repo"     # international account
codebuddy-mas -s cn -p "explain this repo"     # China account
codebuddy-mas -s work1                         # a third account you added
```

A session must always be chosen explicitly with `-s/--session`. There is no default session — deliberately, so you never run against the wrong account by accident.

## Features

- **Multi-account isolation**: every session gets its own config directory, credential file and routing environment
- **No default session**: running without `-s` errors out and lists available sessions
- **Zero setup**: the session config file and its directories are created automatically when missing — no manual `mkdir`/`cp`
- **Built-in editions**: `ai` (international) and `cn` (China) work out of the box, reusing credentials already on this machine
- **Custom sessions**: one interactive command adds an account; each session keeps its config and credentials in its own `~/.codebuddy-mas/sessions/<name>/` directory
- **One format**: built-in and custom sessions both reference paths via `configDir` + `clientAuthFile`; `sessions.json` holds no plaintext credentials
- **Credit queries**: `session quota` shows each account's credit remain and earliest expiry (read-only official endpoint, `--json` for machine output)
- **Session pools**: define pools and policies in `sessions.json` (expiring-first by default; also list order and most remain); `-s <pool>` automatically launches a member with credits; `"relay": true` keeps one conversation across member switches — process boundary only, no request-level proxying
- **Full pass-through**: everything except `-s/--session` and the subcommands is forwarded verbatim to `codebuddy`
- **Bilingual output**: help, prompts and errors in Chinese or English, switched and persisted with the `language` subcommand (Chinese by default)
- **Local console**: `codebuddy-mas ui` opens a web page to view each account's credit composition and expiry detail, and to add/remove sessions (LAN-accessible by default, no access control during development; `CODEBUDDY_UI_HOST=127.0.0.1` for loopback only)
- **Zero-dependency build**: the core is a single Bash script and the console is a dependency-free Node file; nothing to compile, no third-party packages, Node.js is the only runtime dependency

## Requirements

- **OS**: macOS and Linux only
- **Bash ≥ 3.2**: works with the system `/bin/bash` on macOS, no upgrade needed; the script starts with `#!/usr/bin/env bash`
- **Node.js ≥ 14**: used only for JSON handling (no `jq` dependency) and must be on `PATH`
- **CodeBuddy CLI**: the `@tencent-ai/codebuddy-code` npm package; see the official docs for install, sign-in and configuration: [Quick start](https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/quickstart.md) · [Full documentation](https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/README.md)
- Nothing else beyond the stock `sed`, `tr`, `dirname` and `mkdir` commands

## Quick start

```bash
# 1. Put the wrapper on your PATH
chmod +x codebuddy-mas
ln -s "$PWD/codebuddy-mas" /usr/local/bin/codebuddy-mas

# 2. Just run it — the session config and its directories are created automatically (with built-in ai/cn)
codebuddy-mas session list

# 3. If your CodeBuddy package path differs from the default, set it
export CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"

# 4. Switch output to English (Chinese is the default; the choice is remembered)
codebuddy-mas language en
codebuddy-mas language            # no argument: pick interactively

# 5. Daily use
codebuddy-mas -s ai -p "summarize this project"   # one-shot question
codebuddy-mas -s cn                     # interactive session
codebuddy-mas session add               # add a custom account
codebuddy-mas session remove -s work1   # remove a custom account (with its directory)
codebuddy-mas session quota             # show credit remain and expiry per account
codebuddy-mas ui                        # web console (LAN-accessible, port 5217)
```

## Session configuration

All configuration lives under `~/.codebuddy-mas/` (override with `CODEBUDDY_MAS_HOME`): every session is kept in `sessions.json`, other settings (currently the output language) in `settings.json`, and each custom session's config and credentials in its own `sessions/<name>/` subdirectory.

`~/.codebuddy-mas/sessions.json` needs **no manual setup**: on first run, if the file or its parent directory is missing, it is generated with the built-in `ai`/`cn` sessions preloaded (mode `600`); each session's `configDir` and credential directory are created on demand. The schema is:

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
      "configDir": "~/.codebuddy-mas/sessions/work1",
      "clientAuthFile": "~/.codebuddy-mas/sessions/work1/auth/inline.info",
      "internetEnvironment": "external"
    }
  }
}
```

- Built-in and custom sessions share **one format**, both referencing paths via `configDir` + `clientAuthFile`
- Built-in sessions (`ai`/`cn`) point `clientAuthFile` at the local client credentials and cannot be removed
- Custom sessions are created by `session add`; their config directory is `~/.codebuddy-mas/sessions/<name>` and credentials live only there (`auth/inline.info`, mode `600`), so `sessions.json` holds no plaintext

## Using it as a Paseo provider

`codebuddy-mas` can act as a [Paseo](https://paseo.sh/docs/custom-providers) custom provider directly: Paseo's ACP provider spawns whatever `command` you configure, and the wrapper forwards `--acp` to `codebuddy` verbatim, so each session becomes its own provider entry.

First make sure the session is already signed in from a terminal (ACP mode has no interactive `/login`):

```bash
codebuddy-mas -s ai    # run /login on first use
```

Then add one `extends: "acp"` entry per session under `agents.providers` in `~/.paseo/config.json`. The provider commands below call `codebuddy-mas` directly: [Quick start](#quick-start) already links it onto your `PATH` (`/usr/local/bin/codebuddy-mas`), so no absolute path is needed.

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

Run `paseo reload` after saving; the change applies to sessions started afterwards.

- A provider ID may only contain **lowercase letters, digits and hyphens**; `codebuddy-<session>` is a good convention
- `command` is not run through a shell; use the `codebuddy-mas` command name, which is already on `PATH` after the Quick start linking step
- Pass `CODEBUDDY_PKG_DIR`, `CODEBUDDY_MAS_HOME` and similar through the entry's `env` when they differ from the defaults
- Models are reported by ACP at runtime, so there is no model list to declare

## More

Full details — session fields, subcommand specifics, credential sources, environment variables, argument passing rules and exit codes — are in:

```bash
codebuddy-mas help           # Chinese (default)
codebuddy-mas language en    # switch to English for all later commands
codebuddy-mas language       # interactive picker when no argument is given
```

The `language` subcommand saves the choice to the `language` field of `~/.codebuddy-mas/settings.json` (override with `CODEBUDDY_SETTINGS_FILE`), and later commands reuse it. It is only recognized as a subcommand in the first position; anywhere else it is forwarded to CodeBuddy like any other argument.

## Development plan

These are future directions and are not available in the current release.

- **Persistent per-session model selection**: Remember each session's last model, reuse it when `--model` is omitted, let explicit arguments win, and keep pass-through and config backward compatible.
- **Windows support**: Instead of adding a native Windows entry point, refactor the project into an npm-published CLI tool with one entry point for session management, language switching and argument pass-through on macOS, Linux and Windows.
- **Paseo provider plugin**: Package `codebuddy-mas` as a Paseo provider plugin so Paseo can discover and dispatch multi-account sessions managed by this tool.
- **Multi-account model routing groups**: Offer Magpie-style routing-group configuration that automatically groups same-named models across accounts; support intelligent switching and failover within a group while keeping explicit model choices first.

## Security note

`~/.codebuddy-mas/sessions.json` and the credential files under `~/.codebuddy-mas/sessions/` are sensitive. Keep them at mode `600` and never commit them (the repo's `.gitignore` already ignores `sessions.json`). The web console binds to all interfaces for LAN access by default; there is currently no access control (development stage) — use it on trusted networks only; set `CODEBUDDY_UI_HOST=127.0.0.1` for loopback only.

## License

[MIT](LICENSE)
