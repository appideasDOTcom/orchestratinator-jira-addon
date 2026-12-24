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

Not yet done, by anyone: adding the folder in Orchestratinator's Settings, and any call to a real Jira site. The claims a real site must settle are listed under "Open points" in `docs/jira-tools-design.md`.
