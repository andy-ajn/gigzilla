# App factory rules

This repository uses the app factory: a pipeline of specialist agents that turns a
requirement into released software. These rules are installed by the app-factory kit and
apply to every session in this repo. App-specific facts (stack, commands, constraints)
live in the repo's own `CLAUDE.md`; when the two disagree, `CLAUDE.md` wins.

## The pipeline

| Stage | Command | Agent | Writes | Status after |
| --- | --- | --- | --- | --- |
| Requirement | `/spec` | `analyst` | `docs/specs/REQ-NNN-*.md` | `draft`, then `approved` by the user |
| Build | `/build REQ-NNN` | `builder` | code on branch `req/REQ-NNN-*`, docs | `built` |
| Test | `/verify REQ-NNN` | `tester` | tests, `docs/test-reports/REQ-NNN.md` | `verified` or `failed` |
| Build + test loop | `/deliver REQ-NNN` | builder, then tester | as above | `verified` or stops for the user |
| Review and merge | `/ship` (built in) | - | pull request | user merges |
| Release | `/release` | `release` | version bump, `CHANGELOG.md`, tag | `released` |

`/factory-status` shows where every spec is and what to do next.

## Handoffs are files, not conversation

Each agent starts with a fresh context and does not see earlier conversation. Everything
the next stage needs must be written to the repo:

- The **spec** is the contract between requirement and build. Builders build what the spec
  says, not what was discussed. If the spec is wrong or unclear, stop and say so.
- The **test report** is the contract between test and release, and between a failed test
  run and the next build round.
- When delegating to an agent, pass the spec path and branch name, and only facts that are
  also written down in the repo.

## Spec statuses

`draft` → `approved` → `in-build` → `built` → `verified` | `failed` → `released`
(also `dropped`). The status lives in the spec's front matter and in the index table in
`docs/specs/README.md`; keep both in step.

- Only the user approves a spec. Set `approved` only after the user explicitly says so in
  this conversation, and record the date in `approved:`.
- `/build` needs `approved` or `failed`. Do not build a `draft` spec.
- A change of scope after approval goes back to `draft` until the user approves again.

## Git and GitHub

- One branch per spec: `req/REQ-NNN-short-name`, created from an up-to-date `main`.
- Commit messages start with the spec id: `REQ-004: follow the rotation sensor`.
- Commit early on the branch; never commit directly to `main`. The one exception is
  approving a spec: `/spec approve` commits that spec file and the index to `main`, with
  the user's go-ahead, so the builder's branch starts from it.
- Never merge pull requests, force-push, rewrite published history, delete branches, or push
  tags unless the user asks for that exact step in this conversation.
- Pull requests use `.github/pull_request_template.md` and link the spec and test report.
- Never commit secrets: keystores (`*.jks`, `*.keystore`), `.env` files, API keys, passwords.
  If one is needed, tell the user where to put it (a GitHub Actions secret or a local,
  git-ignored file) and let them do it.

## Definition of done (every stage)

Before handing off, the agent doing the work makes sure:

1. The spec's status and the index in `docs/specs/README.md` are updated.
2. User-visible changes are described under `## [Unreleased]` in `CHANGELOG.md`.
3. `README.md` still tells the truth: setup, usage and anything a user would notice.
4. A non-obvious technical choice (a library, an architecture change, a trade-off) has a
   short record in `docs/decisions/NNNN-title.md`, using the template in
   `.claude/factory/templates/decision.md`.
5. The work is committed on the spec's branch with a clear message.
6. The agent's final message says what was done, what was not, and the next command to run.

## Working rules

- Read `CLAUDE.md` first. Use the commands in its **Commands** table to build, test and run.
  If a command is missing, find it in the repo (build files, README, CI workflows), and add
  it to the table in the same commit.
- Keep changes inside the spec's scope. Note anything else you notice as a suggestion for a
  future spec in your final message; don't fix it now.
- Prefer small, reversible steps. Run the build and the unit tests before every commit.
- If something fails twice in the same way, stop, explain what you tried, and ask.
- Templates for specs, decisions and test reports are in `.claude/factory/templates/`.
  Starter CI workflows and release setup notes are in `.claude/factory/starters/`.
- The kit's own files are listed in `.claude/factory/MANIFEST` and are replaced when the
  kit is updated, so don't edit them here. Put app-specific changes in `CLAUDE.md` (or your
  own agents, skills and rules beside the kit's), or change the kit itself in the
  app-factory repo.
