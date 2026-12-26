---
name: release-to-list
description: Put a new version of the Jira add-on on the public add-ons list, from raising the version to the merged pull request. Covers what must be true first, who may do which git step, packing in a clone of the fork, what GitHub checks and what still blocks or lets a merge through, and why a push can be refused. Use when a listed add-on needs a change, when asked to release or list a version, or when a push or pull request for it is refused.
---

# Releasing a version to the public list

Done once, on 2026-12-25: Jira 1.2.0, pull request 1 of the add-ons list. What
is on the list's `main` is live: the app reads it directly.

## Before anything

1. **A listed version never changes.** After any change under the add-on's
   folder, even to its README, raise `version` in `addon.json` first. 1.2.0 is
   listed, so the next is 1.2.1 or higher. The operator chooses the number's
   first two parts.
2. Run the checks in `addon-kit`, and in `hosted-tools` for the tools' names.
3. **Read the README's claims against the manifest**, above all which calls
   "still ask". QA's one serious finding was a sentence that promised more.
4. Have the exact pack measured by QA: its size and sha256. Then leave the
   folder still. The same folder gives the same bytes every time.
5. **Git needs the operator's yes for that release**, naming the branch, the
   commit, the push and the pull request. `CLAUDE.md` grants none. A yes covers
   what it names once. The operator merges; an agent never does.

## The pull request

One GitHub account can't own a repository and its fork. So the fork belongs to
the operator's other account, and the account signed in here has write access
to it. Pull request 1 shows which fork.

1. Work in a clone of the fork, in a folder inside no other repository.
2. **Start from the public list's `main`, not the fork's**, which falls behind:

   ```
   git fetch https://github.com/appideasDOTcom/orchestratinator-add-ons.git main
   git switch --no-track -c add-jira-<version> FETCH_HEAD
   ```

3. Follow "Share it" in the list's README: `pack`, commit, then
   `check --base <the main you started from>`. That check reads commits, so run
   before the commit it says nothing about the change.
4. Only `add-ons/jira/` and `index.json` may differ. Compare the archive's
   sha256 inside the commit with the one QA measured.
5. Push the commit by its id to the named branch, over an address that signs in
   as the account with write access. A clone made over https may not.
6. In the description, say what runs without asking and what was not tried.
   "Not used in the app yet" was in the first one, and QA held it to that.

## What GitHub does with it

- `check` runs the pull request's own copy of the tools, and `judge` runs
  `main`'s. **`judge` is the verdict**, and starts only after `check` has ended.
- Both are required, the branch must be up to date with `main`, and a change to
  `.github/`, `tools/` and a few others needs the owner's approval. Tried on
  2026-12-25 with a pull request that rigged its own check and then faked both
  names: blocked each time. In the last case only the approval stopped it.
- **An administrator can merge past all of it.** Never press merge to see.
- Somebody's first pull request may wait until a maintainer presses "Approve
  and run workflows". Until then it looks blocked and is only waiting.
- "Update branch" on the page adds a merge commit, so a branch may have moved
  since your push. Read the branch before you delete it, and guard the delete:
  `git push --force-with-lease=<branch>:<the id you read> <address> --delete <branch>`.

## When a push is refused here

Seen in Claude Code's auto mode on 2026-12-25:

- "Repeat the identical Bash call once now": nothing ran. Send the same command
  again, unchanged. It came before every push.
- "Permission for this action was denied": stop. Don't try another tool or
  smaller steps. Tell the operator in this session exactly what would be pushed
  and where, and ask. A yes relayed on the channel did not get the test's push
  through; a yes typed here did.
- Give each push a command of its own, so the operator can see what it does.

## Afterwards

Read back that the pull request is merged and that the archive on the list has
the expected sha256. Then update `CLAUDE.md` and `docs/testing.md`, and mark the
permission as used up.
