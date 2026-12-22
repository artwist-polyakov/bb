# Codex Multi and DSH ACP Multi

Select **Codex Multi** or **DSH ACP Multi** in the bb model picker. Use **Hand off to new thread** to continue from an existing chat with the same working copies. The old chat remains open. Its full conversation history stays there. Selecting a provider in a project does not create additional worktrees.

Each provider has its own ID and bridge. Both use the same folder resolver. Only use them in projects where you trust **every** attached folder. File contents become part of the context sent to the selected model. Folder labels explain the intended scope to the agent and do not enforce access control.

## What loads

At session creation the bridge queries the thread's bb CLI for the environment, project and attached folders on that machine. It substitutes the environment's active worktrees, checks that bb attached the expected folders and ignores thread storage. This runs before the agent receives a turn and does not depend on a timed plugin environment contribution.

- bb supplies the main folder's `.bb/AGENTS.md` and the agent handles its native instructions. Multi adds the main `DESIGN.md`.
- Each additional root contributes `AGENTS.md`, `.bb/AGENTS.md` and `DESIGN.md` when present. Subdirectories and parents are not searched for instructions.
- Additional `.bb/skills/*/SKILL.md` and `.agents/skills/*/SKILL.md` entries are exposed through the agent's native skill mechanism. Use unique skill directory names matching the names in front matter. The main folder takes precedence, then additional folders in bb order, then `.bb` before `.agents` within a folder. The bb skill scanner ignores invalid or inaccessible entries. These session skills need not appear in the bb slash menu.
- A missing folder, an unreadable instruction file, or a mismatch between the expected and available worktrees stops startup. Restore the folder or detach it in bb and retry. No fallback to the original checkout is attempted.

For fresh instructions after edits, start a new thread or use Handoff. Codex 0.179.0 can retain earlier instructions on resume and fork. Provider context limits still apply.

DSH 0.3.0-rc.4 rejects the ACP `additionalDirectories` option. The plugin passes rules and skill roots through the DSH profile. It leaves file access permissions and requests for approval to DSH and bb.

## Build and install

Tested on macOS with bb 0.52.0 (bridge protocol 2), Codex CLI 0.179.0 and DSH 0.3.0-rc.4 with its stock ACP profile. Run from the bb checkout with its pinned pnpm, the workspace dependencies and the desktop bb CLI on PATH.

```sh
export PATH="$HOME/.bb/bin:$PATH"
pnpm exec turbo run typecheck test build --filter=bb-multi-repo-providers --force
```

The two directories under `examples/plugins/multi-repo/dist` are self-contained. Copy each to a persistent directory outside the checkout before installing. The local path must stay in place. Example for an initial installation:

```sh
base="$HOME/.local/share/bb-multi-repo"
mkdir -p "$base"
for id in codex-multi dsh-multi; do
  cp -R "examples/plugins/multi-repo/dist/$id" "$base/"
  bb plugin install "$base/$id"
  bb provider models "$id" --json
done
```

Use `bb thread spawn --project <id> --provider codex-multi --model <model> --prompt <text>` or use `--provider dsh-multi --reasoning-level high` with a model returned by `bb provider models dsh-multi --json`. With the SDK pass the same provider ID as `providerId` to `threads.spawn`. The CLI can inherit an unsupported reasoning level from the previous provider. The picker uses the model's advertised levels.

## Upgrades

Keep the installation directories when updating bb. The Codex bridge is bundled from this checkout at build time. The build checks its three integration points. No code in the installed bb is patched. Account Pooler and settings tied to the stock `codex` ID do not automatically apply. DSH uses the SDK ACP bridge and a private, temporary `--patch` for each session. The named ACP profile entries and system prompt API must remain compatible.

After upgrading, check both model lists. Use a disposable project with distinct instruction markers in the checkout and in its worktree, then check the first turn and a missing-worktree failure before relying on it. Rebuild with `--force` after changing the bb checkout or CLI. Replace the copied package in its original directory and run `bb plugin reload <id>` after rebuilding. To stop using a provider without removing its history, run `bb provider disable <id>`.
