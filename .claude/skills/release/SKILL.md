---
name: release
description: Prepare a release (version bump, changelog, release pull request) or, after it is merged, tag it so CI publishes it.
argument-hint: "[patch | minor | major | tag]"
disable-model-invocation: true
---

# /release: package and deploy stage

Arguments: `$ARGUMENTS`

- **`tag`**: delegate to the `release` agent with phase `tag`. The agent asks the user before
  it pushes the tag; pass the user's answer back if you are relaying it.
- **`patch`, `minor`, `major` or nothing**: delegate to the `release` agent with phase
  `prepare` and the bump level, if one was given.

When the agent returns, show the user its summary and the next step:

- After `prepare`: review and merge the `Release vX.Y.Z` pull request on GitHub, then run
  `/release tag`.
- After `tag`: where the published build is (the GitHub Release or the live site), and the
  post-release pull request to merge.

If the agent stopped because the user has to set up something (a signing key, a secret, a
Pages setting), show those steps exactly as written and wait.
