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
- **Custom sessions**: one interactive command adds an account; credentials can be inlined, read from a file, or left empty until `/login`
- **Credential capture**: `sync` writes the latest CLI-on-disk credentials back into `sessions.json`
- **Full pass-through**: everything except `-s/--session` and `-l/--language` is forwarded verbatim to `codebuddy`
- **Bilingual output**: help, prompts and errors in Chinese or English, switched with `-l/--language` (Chinese by default)
- **Single file**: one Bash script, nothing to compile, with Node.js as the only runtime dependency (JSON handling)

## Requirements

- **OS**: macOS and Linux are supported; Windows is not fully verified — try WSL (treated as Linux) or Git Bash
- **Bash ≥ 3.2**: works with the system `/bin/bash` on macOS, no upgrade needed; the script starts with `#!/usr/bin/env bash`
- **Node.js ≥ 14**: used only for JSON handling (no `jq` dependency) and must be on `PATH`
- **CodeBuddy CLI**: the `@tencent-ai/codebuddy-code` npm package; see the official docs for install and sign-in
- Nothing else beyond the stock `sed`, `tr`, `dirname` and `mkdir` commands

## Quick start

For installing, signing in to and configuring the CodeBuddy CLI itself, see the official docs: [Quick start](https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/quickstart.md) · [Full documentation](https://cnb.cool/codebuddy/codebuddy-code/-/blob/main/docs/README.md).

```bash
# 1. Put the wrapper on your PATH
chmod +x codebuddy-mas
ln -s "$PWD/codebuddy-mas" /usr/local/bin/codebuddy-mas

# 2. Just run it — the session config and its directories are created automatically (with built-in ai/cn)
codebuddy-mas sessions

# 3. If your CodeBuddy package path differs from the default, set it
export CODEBUDDY_PKG_DIR="$(npm root -g)/@tencent-ai/codebuddy-code"

# 4. Switch output to English (Chinese is the default)
codebuddy-mas -l en help                # per invocation
alias codebuddy-mas='codebuddy-mas -l en'   # or add this to ~/.zshrc / ~/.bashrc to make it permanent

# 5. Daily use
codebuddy-mas -s ai -p "summarize this project"   # one-shot question
codebuddy-mas -s cn                     # interactive session
codebuddy-mas add                       # add a custom account
codebuddy-mas sync -s work1             # capture credentials after /login
```

## Session configuration

`~/.config/codebuddy/sessions.json` needs **no manual setup**: on first run, if the file or its parent directory is missing, it is generated with the built-in `ai`/`cn` sessions preloaded (mode `600`); each session's `configDir` and `<configDir>/auth` are created on demand. The schema is:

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

- A session with `clientAuthFile` is a **built-in session** (references a local client credential file, cannot be removed)
- A session without it is a **custom session**, with credentials inlined under `credentials`; when `null`, run `/login` first and then `sync`

## More

Full details — session fields, subcommand specifics, credential sources, environment variables, argument passing rules and exit codes — are in:

```bash
codebuddy-mas help           # Chinese (default)
codebuddy-mas -l en help     # English
```

`-l/--language` can be placed anywhere; it controls the language of help, prompts and errors, and is not forwarded to CodeBuddy.

## Security note

`sessions.json` holds **plaintext credentials** for custom sessions. Set `chmod 600` on it and never commit it (the repo's `.gitignore` already ignores that filename).

## License

[MIT](LICENSE)
