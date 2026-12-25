---
name: addon-kit
description: Run this repo's tests and lint, and the add-ons list's validate, pack, check and call on the add-on folder. Use before saying anything about the add-on is verified, after any change under addon/ or test/, and when sending a submission or a kit change to the list's owner.
---

# Checking the add-on

All of this worked on 2026-12-24.

## Node 24 first

Everything here needs Node 24 or later as `node`. On the development Mac the
default was 20, and the list's tools stop with "This needs Node 24 or later".
`nvm` had a 24 installed; put its `bin` first on `PATH` for the command, do
not change the machine's default.

## This repo's own checks

From the repo root:

```
npm install        # the linter only; the add-on itself needs nothing
npm test           # 60 rows, about 14 seconds
npm run lint
npm run test:breakages   # after changing the connector or a test; about 1 minute, ports 47312-47315
```

- `npm test` starts a stand-in Jira on `127.0.0.1:47311`. If the port is
  taken, a run fails at once with an address-in-use error.
- One row waits eight seconds on purpose (the check's own time limit).
- **Do not pipe `npm run lint` into `tail` and read the exit code after**: the
  code is then `tail`'s. Run it bare, or redirect its output.
- `node --test test/` does not work (it takes the folder for a module). Use
  `npm test`, which names the file.

## The list's tools

The list's repository is a sibling folder of this one, read-only for this
agent. Work in a copy:

```
rsync -a --delete --exclude .git <the add-ons repository>/ .scratch/orchestratinator-add-ons/
cd .scratch/orchestratinator-add-ons
node tools/validate.mjs <this repo>/addon
node tools/pack.mjs <this repo>/addon
node tools/check.mjs
```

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
  not checked by them: hold it to the server's own schemas by hand.
- The copy goes stale quickly while the kit is being built. Before making a
  change to send back, `rsync` again and note the sha256 of each file being
  changed, so the owner can tell what it was made against. A copy taken while
  the owner was mid-edit once held a file that did not parse.
- In zsh a variable holding several options is one word. Use an array:
  `S=(--set a=b --set c=d); node tools/call.mjs ... "${S[@]}"`.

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
`--set-env key=NAME`, which reads it from the environment variable `NAME`. The plan for
the first real site is in `docs/testing.md`.

## Sending files to the list's owner

`send_file` takes one file. Bundle several as one `.tgz` laid out by their
paths in the list's repository, with `COPYFILE_DISABLE=1` so macOS adds no
`._` files, and give the archive's sha256 in the note. Before sending, search
the files for home paths and names: what goes to the list is public.
