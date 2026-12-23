---
name: factory-status
description: Show where every spec is in the app factory pipeline (draft, approved, built, verified, released), open pull requests and the latest release, and suggest the next command. Use when the user asks what's in progress, what's next, or where things are up to.
allowed-tools: Bash(git status *) Bash(git branch *) Bash(git log *) Bash(git tag *) Bash(git show *) Bash(gh pr list *) Bash(gh release list *) Bash(gh run list *)
---

# /factory-status

1. Read the index in `docs/specs/README.md` and the front matter of each file in
   `docs/specs/` (the files are the source of truth if the index disagrees; say so if it
   does). Work in progress updates the spec on its branch, so for any spec with a
   `req/REQ-NNN-*` branch, read the status from that branch with
   `git show <branch>:docs/specs/<file>` (try `origin/<branch>` too).
2. Gather: `git status --short`, the current branch, `git branch --list "req/*" "release/*"`,
   `gh pr list --state open`, `gh release list --limit 3` and the latest tag
   (`git tag --sort=-creatordate | head -1`). Skip any that fail and say which.
3. Show one table: id, title, status, branch, open pull request. Then the latest release,
   anything uncommitted, and the last CI run on `main` if it failed (`gh run list --branch
   main --limit 1`).
4. Finish with the one or two most useful next commands, for example
   `/spec approve REQ-003` or `/deliver REQ-002`.

Read only; change nothing.
