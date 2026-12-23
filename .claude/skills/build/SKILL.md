---
name: build
description: Build an approved spec. Hands the spec to the builder agent, which implements it on its own branch and keeps docs current.
argument-hint: "REQ-NNN"
disable-model-invocation: true
---

# /build: build stage

Spec to build: `$ARGUMENTS`

1. Find the spec file `docs/specs/$ARGUMENTS-*.md`. If no id was given, list the specs with
   status `approved` or `failed` and ask which one.
2. Check its status is `approved` or `failed`. If it is `draft`, tell the user it needs
   approval first (`/spec approve REQ-NNN`) and stop.
3. Check the working tree is clean with `git status`. If it isn't, show the user what's
   uncommitted and ask what to do; don't stash or discard anything yourself.
4. If a test report exists at `docs/test-reports/REQ-NNN.md` and the status is `failed`,
   this is a fix round: include the report path.
5. Delegate to the `builder` agent with: the spec path, the branch name
   `req/REQ-NNN-<short-name from the file name>`, and the test report path if any. Wait for
   it to finish.
6. Show the user the builder's summary: branch, what was done, doubts, manual steps. Then
   suggest the next command: `/verify REQ-NNN`.
