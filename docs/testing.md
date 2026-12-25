# Testing

## What "it works" rests on

| Check | What it shows | What it does not |
|---|---|---|
| `npm test` | Each of the twelve tools sends the request `docs/jira-tools-design.md` names and reads the answer rightly; each failure reads as the note says; nothing it writes holds a setting; no request goes anywhere but its two hosts | Anything about a real Jira site. The stand-in answers in the shapes Atlassian's OpenAPI file gives, and where that file is silent it answers as this repository guessed |
| `npm run lint` | ESLint's recommended rules and six more, with inline switches turned off | |
| The list's `validate` | The folder is a well-formed add-on, and the connector starts under the app's flags and lists exactly the manifest's tools | No tool is called |
| The list's `pack` and `check` | The archive and the files beside it are byte-equal, and the index matches the manifest | |

The connector under test is `addon/connector.js` exactly as it ships. It has no test switch. `test/reroute.cjs` is loaded in front of it by the tests and sends its requests to the stand-in, with the host each was meant for kept, so the tests can hold every request to the two hosts the add-on names.

## Run it

Node 24 or later must be the `node` on your path.

```
npm install
npm test
npm run lint
```

The stand-in listens on `127.0.0.1:47311` while the tests run. One row waits eight seconds on purpose: it is the check being cut off by its own time limit.

## Check it as the public list does

The list's tools live in the add-ons repository, `https://github.com/appideasDOTcom/orchestratinator-add-ons`. In a clone of it:

```
node tools/validate.mjs <path to this repository>/addon
node tools/pack.mjs <path to this repository>/addon
node tools/check.mjs
```

`pack` writes `add-ons/jira/` and `index.json` in that clone. Those two are what a submission holds.

## Does a test catch anything

On 2026-12-24 the connector was broken ten ways, one at a time, and the tests were run on each. Every one was caught:

| Breakage | Rows that failed |
|---|---|
| `add_comment` writes without confirming the Cloud ID's site | 2 |
| A redirect is followed | 2 |
| The token appears in an error's words | 1 |
| Any host is taken as the site | 8 |
| The first of two same-named things is picked | 1 |
| A move that needs a field filled is made anyway | 1 |
| The check has no time limit of its own | 1 |
| An argument the tool does not have is ignored | 1 |
| The check does not confirm the Cloud ID's site | 2 |
| A rate limit is not reported as unreachable | 1 |

This was done by hand and is not part of `npm test`.

## Results

| Date | Node | `npm test` | `npm run lint` | `validate` | `pack` | `check` |
|---|---|---|---|---|---|---|
| 2026-12-24 | 24.22.2 | 46 rows, 46 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13165 bytes, sha256 `de95de64d4bc0fecd8ccc2005bdc9a1564be26b1addffaadd5ab2fc7a35b05be` | "1 add-on. Nothing wrong." |

| 2026-12-24, later | 24.22.2 | 47 rows, 47 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13242 bytes, sha256 `20692913d2f9064547177e1a957f0e3063a31eaad61e2942a7b4f698935aec68` | "1 add-on. Nothing wrong." |

| 2026-12-24, last | 24.22.2 | 47 rows, 47 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13242 bytes, sha256 `690a4d86d7e370d3e90592e48ce4b74b6ee44bc2796bfa91708ddc83041a2ebc` | "1 add-on. Nothing wrong." |

The second row is the folder after body text was moved last in each tool's arguments; the added test row was seen to fail with the old order put back. The third row changes only the wording of the Cloud ID setting, and is the folder as it now stands.

## In the app

On 2026-12-24 the first row's folder was added in a hidden scratch copy of Orchestratinator on macOS by the desktop app's developer, who reported what was read. This repository did not run it and has no harness for it.

| What | Read |
|---|---|
| The Add screen | "Jira · by APP(ideas) · 0.1.0 · Lets your agents find, file, update and move issues in Jira Cloud. · Runs a program on this computer · Adds tools for your agents · Says it connects to atlassian.net, api.atlassian.com" |
| Settings | Jira site, Email, API token, Cloud ID, with both help links opening. Each description shows only as a tooltip |
| Its line as settings were filled | "Needs its Jira site", then Email, then API token; with made-up values, "Jira site was refused" two to three seconds after the last save |
| A desk | Handed all twelve tools. The check answered refused, naming the site. No Cloud ID variable while that setting was empty |
| Remove | The row, the folder, the saved token and the connectors gone in under three seconds |

The second and third rows' folders have not been in the app.

Not yet done, by anyone: any call to a real Jira site. The claims a real site must settle are listed under "Open points" in `docs/jira-tools-design.md`.
