# Jira add-on for Orchestratinator

An add-on that gives the agents on an [Orchestratinator](https://appideas.com/orchestratinator/) board tools for Jira Cloud: find issues, file them, comment, edit, assign and move them.

It is not made or endorsed by Atlassian. Jira is a trademark of Atlassian.

## What is here

| Path | What it is |
|---|---|
| `addon/` | The add-on, version 1.2.0. People sign in at Atlassian, and their agents get Atlassian's own Jira tools. It has no program: a manifest, an icon, a license and the README people read |
| `test/` | The tests of its manifest and README, and the names of Atlassian's tools they are held to |
| `scripts/check-live.mjs` | `npm run check:live`: whether Atlassian's public page still names the tools. It needs no account |
| `docs/hosted-tools-design.md` | Which of Atlassian's tools it names, which run without asking, and why |
| `docs/testing.md` | How to check a change, and the last recorded results |
| `docs/qa-audit-2026-12-25.md` | An independent audit: the figures, what was fixed and the known gaps |
| `docs/retired/jira-0.1.0/` | The version before it, with its tests and notes. It had a program of its own and asked for an API token. It is not listed |

There is no build step. Notes from before the release call this version 0.2.0, its number as a draft.

## Check a change

You need [Node](https://nodejs.org) 24 or later.

```
npm install
npm test
npm run lint
```

`npm install` fetches the linter only. The add-on has no code to run, so the tests hold its manifest and README: every tool it names is one Atlassian had when the names were written down, and the calls that should ask first do. No test talks to a real Jira site, and none needs an account. Check the folder with the add-ons list's own tools, as `docs/testing.md` describes.
