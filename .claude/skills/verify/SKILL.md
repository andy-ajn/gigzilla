---
name: verify
description: Independently test a built spec. Hands the spec to the tester agent, which writes tests from the acceptance criteria and a test report.
argument-hint: "REQ-NNN"
disable-model-invocation: true
---

# /verify: test stage

Spec to verify: `$ARGUMENTS`

1. Find the spec file `docs/specs/$ARGUMENTS-*.md` and check its status is `built`. If it
   isn't, say what status it has and which command comes first.
2. Delegate to the `tester` agent with only: the spec path and the branch name
   `req/REQ-NNN-<short-name>`. Do not pass the builder's summary or your own view of the
   code; the tester's independence is the point of this stage.
3. Show the user the result: verified or failed, the table of acceptance criteria and
   results, and the manual checks they still need to do on a device.
4. Next step:
   - **Verified**: ask the user to do the manual checks, then run `/ship` to open the pull
     request, get it reviewed and fix any failing checks. They merge it themselves.
   - **Failed**: suggest `/build REQ-NNN` for a fix round, which hands the test report to
     the builder.
