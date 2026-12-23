---
name: spec
description: Start or refine a requirement. Interviews the user, has the analyst agent draft a testable spec in docs/specs/, and records the user's approval.
argument-hint: "[idea in a few words | REQ-NNN | approve REQ-NNN]"
disable-model-invocation: true
---

# /spec: requirement stage

You run this stage in the main conversation because it needs the user. Arguments:
`$ARGUMENTS`

Read `.claude/rules/factory.md` and `docs/specs/README.md` first.

## Decide what was asked

- **`approve REQ-NNN`**: open that spec. Show its title, acceptance criteria and open
  questions in a few lines. If open questions remain, ask whether to resolve them first.
  Only when the user confirms approval in this conversation, set `status: approved` and
  `approved: <today>` in the front matter and update the index. The builder branches from
  `origin/main`, so the approved spec must be on `main`: tell the user you'll commit just
  the spec file and the index to `main` as `REQ-NNN: approve spec` and push, and do it
  once they agree. Then suggest `/build REQ-NNN` or `/deliver REQ-NNN`.
- **`REQ-NNN`** (an existing spec): ask what should change, then delegate a revision to the
  `analyst` agent as below. A revised `approved` spec goes back to `draft`.
- **Anything else, or nothing**: a new requirement. Continue below.

## New requirement

1. Pick the next free id: the highest `REQ-NNN` in `docs/specs/` plus one, starting at
   `REQ-001`. Agree a short kebab-case name with the user (for example `rotation-sensor`).
2. Interview the user. Ask a few questions at a time (use the question tool where it is
   available), and stop as soon as you can write testable acceptance criteria. Cover:
   - The problem and who has it: what happens today, and why that's not good enough.
   - The behaviour wanted, as concrete examples ("when I ..., it should ...").
   - Edge cases and failure cases that matter.
   - Constraints: devices, OS or browser versions, offline use, libraries, performance.
   - How the user will judge it done, including anything they will check by hand.
   - What is explicitly out of scope.
   Don't ask what you can find out from the code; look it up instead.
3. Delegate to the `analyst` agent. Pass the id, the short name and the user's answers in
   full, written out as notes. The agent can't see this conversation.
4. When it returns, show the user: the spec path, the summary, the acceptance criteria
   (one line each) and the open questions. Ask them to read the file, then either answer
   the open questions, ask for changes, or approve with `/spec approve REQ-NNN` or by
   saying so.
5. Offer once to create a GitHub issue that links the spec (`gh issue create` with the
   `requirement` label if it exists). Don't create it unless they say yes.

Do not write product code in this stage.
