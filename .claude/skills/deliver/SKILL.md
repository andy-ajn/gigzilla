---
name: deliver
description: Run build and test for an approved spec in one go, with up to two automatic fix rounds, then stop for the user's manual checks and /ship.
argument-hint: "REQ-NNN"
disable-model-invocation: true
---

# /deliver: build and test loop

Spec: `$ARGUMENTS`

This chains the build and test stages so the user can step away. Follow the same checks
as `/build` and `/verify` (read `.claude/skills/build/SKILL.md` and
`.claude/skills/verify/SKILL.md`).

1. Check the spec exists and its status is `approved` or `failed`, and the working tree is
   clean. Stop and ask if not.
2. Delegate to the `builder` agent (spec path, branch name, and test report path if this
   starts from `failed`). Wait for it.
3. If the builder stopped with a problem instead of finishing, stop here and show it.
4. Delegate to the `tester` agent with only the spec path and branch name. Wait for it.
5. If the result is `failed` and fewer than two fix rounds have run, go back to step 2 with
   the test report path. After two fix rounds, stop and show the user what still fails.
6. Finish with one summary: the branch, rounds run, acceptance criteria results, manual
   checks for the user, any doubts from either agent, and the next step: do the manual
   checks, then `/ship`.

Don't open the pull request or merge anything in this command.
