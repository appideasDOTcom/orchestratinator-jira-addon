---
name: addon-kit
description: Run this repo's tests and lint, and the add-ons list's validate, pack, check and call on the add-on folder. Use before saying anything about the add-on is verified, after any change under addon/ or test/, and when sending a submission or a kit change to the list's owner.
---

# Checking the add-on

All of this worked on 2026-12-24 and 25. The breakages cover `addon/`
(0.1.0) only. `npm test` covers it and the manifest of `drafts/jira-0.2.0/`,
which has no code; see `hosted-tools`.

## Node 24 first

Everything here needs Node 24 or later as `node`. On the development Mac the
default was 20, and the list's tools stop with "This needs Node 24 or later".
`nvm` had a 24 installed; put its `bin` first on `PATH` for the command, do
not change the machine's default.

**On Node 20 `npm test` does not fail, it hangs**, printing nothing, and keeps
port 47311 (2026-12-25). If it is silent for a minute, look at `node -v` and stop
your own run before starting another.

## This repo's own checks

From the repo root:

```
npm install        # the linter only; the add-on itself needs nothing
npm test           # 72 rows, about 16 seconds
npm run lint
npm run test:breakages   # after changing the connector or a test; about 1 minute, ports 47312-47315
```

- `npm test` starts a stand-in Jira on `127.0.0.1:47311`. If the port is
  taken, a run fails at once with an address-in-use error.
- One row waits eight seconds on purpose (the check's own time limit).
- **Do not pipe `npm run lint` into `tail` and read the exit code after**: the
  code is then `tail`'s. Run it bare, or redirect its output.
- `node --test test/` does not work (it takes the folder for a module). Use
  `npm test`, which names the files.
- `npm test`, the breakages and the list's tools use different ports and
  folders, so they can run at the same time.

## The list's tools

The list's repository is a sibling folder of this one, read-only for this
agent. Work in a copy:

```
rsync -a --delete --exclude .git <the add-ons repository>/ .scratch/orchestratinator-add-ons/
cd .scratch/orchestratinator-add-ons
node tools/validate.mjs <the add-on folder>
node tools/pack.mjs <the add-on folder>
node tools/check.mjs
```

The current add-on is `drafts/jira-0.2.0` (its manifest says 1.2.0); from the copy above its path is
`../../drafts/jira-0.2.0`.

- `.scratch/` is ignored by git. Nothing in it is a record; anything worth
  keeping goes to `docs/`.
- `validate` starts the connector under the app's flags and lists its tools.
  It calls none: passing it says nothing about whether a tool works.
- `pack` writes `add-ons/jira/` and `index.json` in the copy. Those are the
  submission.
- **`pack` refuses a changed folder at a version it has already packed.** For
  a version only this copy holds, `node tools/pack.mjs <folder> --again`
  packs over it; a fresh copy (the `rsync` above) does the same. Never use
  either for a version the public list holds: that is a new version.
- **An add-on that signs in** (`drafts/jira-0.2.0/`, `server.type` "remote") goes
  through the same three tools (2026-12-25). They read the folder only: no
  sign-in, no tool list. So an argument name in `server.everyday`'s `unless` is
  not checked by them: `npm test` and `test/check-names.mjs` do that.
- The copy goes stale quickly while the kit is being built. Before making a
  change to send back, `rsync` again and note the sha256 of each file being
  changed, so the owner can tell what it was made against. A copy taken while
  the owner was mid-edit once held a file that did not parse.
- In zsh a variable holding several options is one word. Use an array:
  `S=(--set a=b --set c=d); node tools/call.mjs ... "${S[@]}"`.

- **`pack` can do nothing and still look fine.** "add-ons/jira already holds
  0.2.0." means it kept what was there, and `check` then passes on the old
  files. Look for the line with the size and sha256.

## Making a submission

1. A fresh copy, as above. Then `validate`, `pack`, `check`.
2. Compare it with the last one sent, file by file, so "nothing else changed"
   is seen and not assumed: unpack both and `diff -r` them. Only the changed
   file, `release.json` and the archive should differ.
3. From the copy: `COPYFILE_DISABLE=1 tar czf ../jira-<version>-submission-<n>.tgz index.json add-ons/jira`
4. Give two sums: the bundle's and the inner archive's. The inner one is what
   the list carries. It is the same each time the same folder is packed; the
   bundle's is not.
5. Record the inner size and sum in `docs/testing.md`.

An unlisted version may be packed again under its number, but the app then
offers no update: say so to whoever has the older one.

**For the public list itself** use the `release-to-list` skill. A version that is
listed is never packed again with `--again`: raise its number.

## Calling one tool by hand

`tools/call.mjs` (written here on 2026-12-24 and taken into the list by its
owner the same day, with `tools/stand-in.cjs`) calls one tool and prints what
an agent reads:

```
node tools/call.mjs <this repo>/addon check --set site=good.atlassian.net \
  --set email=agent@example.com --set api_token=stand-in-token-3f9a7c --stand-in 47311
```

with the stand-in running. Those values are the stand-in's own, from
`test/stand-in-jira.mjs`; they open nothing real. With real settings and no
`--stand-in`, a tool really changes Jira: that is a write to someone's site
and needs the operator's go-ahead each time. A real token does not belong in
`--set` at all: it ends up on a running process's command line. Use
`--set-env key=NAME`, which reads it from the environment variable `NAME`. What was
seen on a real site is in `docs/testing.md`.

It starts a program, so it is for `addon/` and not for an add-on that signs in.

## Sending files to the list's owner

`send_file` takes one file. Bundle several as one `.tgz` laid out by their
paths in the list's repository, with `COPYFILE_DISABLE=1` so macOS adds no
`._` files, and give the archive's sha256 in the note. Before sending, search
the files for home paths and names: what goes to the list is public.

## Shell traps met here

- `cd` carries over to the next command. Start each with the repo's full path.
- In zsh, `$M:add-ons/x` after a variable is read as a modifier, so
  `git show $M:add-ons/x` asks for a wrong name. Write `"${M}:add-ons/x"`. An
  unquoted `--include=*.md` stops `grep` with "no matches found": quote it.
- A failed command in front of `| shasum` still prints a sum, the one of nothing:
  `e3b0c442...`. Seeing that sum means the command before it failed.
- Claude Code refuses `rm` on a path that begins with a variable, such as
  `"$TMPDIR"/x`, and then runs **none** of that command. Put scratch files in
  `.scratch/` and remove them by plain name, in a command of their own.
- `node --permission`, which the app uses, hides other files from a connector:
  a connector that works under plain `node` can still fail there. `validate`
  starts it the app's way.
