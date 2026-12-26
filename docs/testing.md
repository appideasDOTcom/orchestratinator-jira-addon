# Testing

## What "it works" rests on

| Check | What it shows | What it does not |
|---|---|---|
| `npm test` | Each of the twelve tools sends the request `docs/jira-tools-design.md` names and reads the answer rightly; each failure reads as the note says; nothing it writes holds a setting; no request goes anywhere but its two hosts | Anything about a real Jira site. The stand-in answers in the shapes Atlassian's OpenAPI file gives, and where that file is silent it answers as this repository guessed |
| `npm test`, for 0.2.0 | Each tool in the manifest of `drafts/jira-0.2.0/` is in `test/atlassian-names.json`, and each argument decided to ask is in `unless`. Broken copies of the manifest are seen to fail | Whether Atlassian still has those names: they were written down on 2026-12-25. No tool is called |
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

```
npm run test:breakages
```

breaks the connector seventeen ways, one at a time, in temporary copies, and runs the tests on each. It ends with 1 if any break leaves every row green, and stops if a break no longer applies to the connector. It takes about a minute, four runs at a time, on ports 47312 to 47315. On 2026-12-25 (Node 24.22.2) all seventeen were caught:

| Breakage | Rows that failed |
|---|---|
| `add_comment` writes without confirming the Cloud ID's site | 2 |
| An empty search is believed without asking who is signed in | 1 |
| A refusal is passed on without asking who is signed in | 3 |
| The example query leaves the key unquoted | 1 |
| A bare key is sent bare | 7 |
| A key inside quoted text is changed | 1 |
| The check's line is missing from its structured answer | 17 |
| A redirect is followed | 1 |
| The token appears in an error's words | 1 |
| Any host is taken as the site | 8 |
| The first of two same-named things is picked | 1 |
| A move that needs a field filled is made anyway | 1 |
| The check has no time limit of its own | 1 |
| An argument the tool does not have is ignored | 1 |
| The check does not confirm the Cloud ID's site | 2 |
| A rate limit is not reported as unreachable | 1 |
| A long description is listed before the labels | 1 |

## Results

| Date | Node | `npm test` | `npm run lint` | `validate` | `pack` | `check` |
|---|---|---|---|---|---|---|
| 2026-12-24 | 24.22.2 | 46 rows, 46 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13165 bytes, sha256 `de95de64d4bc0fecd8ccc2005bdc9a1564be26b1addffaadd5ab2fc7a35b05be` | "1 add-on. Nothing wrong." |

| 2026-12-24, later | 24.22.2 | 47 rows, 47 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13242 bytes, sha256 `20692913d2f9064547177e1a957f0e3063a31eaad61e2942a7b4f698935aec68` | "1 add-on. Nothing wrong." |

| 2026-12-24, last | 24.22.2 | 47 rows, 47 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13242 bytes, sha256 `690a4d86d7e370d3e90592e48ce4b74b6ee44bc2796bfa91708ddc83041a2ebc` | "1 add-on. Nothing wrong." |

| 2026-12-25 | 24.22.2 | 51 rows, 51 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 13661 bytes, sha256 `25caf7875ae3a58a97cb86d84b75208314c4ef311ec33bd11fb4e26877ee71ad` | "1 add-on. Nothing wrong." |

| 2026-12-25, later | 24.22.2 | 60 rows, 60 pass | clean | "Jira 0.1.0 (jira): 12 tools. Nothing wrong." | `jira-0.1.0.tgz`, 14341 bytes, sha256 `bcf17a37e03ab1bbb42f17df3a8dbfb2a3b87c13bda9079341edfaebacebf6e8` | "1 add-on. Nothing wrong." |

The second row is the folder after body text was moved last in each tool's arguments; the added test row was seen to fail with the old order put back. The third row changes only the wording of the Cloud ID setting. The fifth is the folder as it now stands: a bare space key in a search is put in quotation marks, and the check's structured answer carries its line of text as `message`, since an agent handed both is shown only the structured part. It also has the icon drawn for the Add-ons screen's cards. In the fourth, a bad token no longer reads as "nothing found", and what Jira's screens call a space is called one here.

## In the app

On 2026-12-24 the first row's folder was added in a hidden scratch copy of Orchestratinator on macOS by the desktop app's developer, who reported what was read. This repository did not run it and has no harness for it.

| What | Read |
|---|---|
| The Add screen | "Jira · by APP(ideas) · 0.1.0 · Lets your agents find, file, update and move issues in Jira Cloud. · Runs a program on this computer · Adds tools for your agents · Says it connects to atlassian.net, api.atlassian.com" |
| Settings | Jira site, Email, API token, Cloud ID, with both help links opening. Each description shows only as a tooltip |
| Its line as settings were filled | "Needs its Jira site", then Email, then API token; with made-up values, "Jira site was refused" two to three seconds after the last save |
| A desk | Handed all twelve tools. The check answered refused, naming the site. No Cloud ID variable while that setting was empty |
| Remove | The row, the folder, the saved token and the connectors gone in under three seconds |

On 2026-12-25 the fourth row's folder was added in a scratch app and used on a real Jira site (below). The fifth row's has not been in the app.

The claims a real site must settle are listed under "Open points" in `docs/jira-tools-design.md`.

## The first run on a real Jira site

Steps 1 to 15 were run on 2026-12-25, on the site owner's own team-managed Kanban space, with a token without scopes and the fourth row's folder. The desktop app's developer reported the tools' answers from the agent's record; this repository has no harness for it. The plan below was written for a space with the key TRY. The one used had the key OR.

| Steps | Result |
|---|---|
| 2, 3, 5 to 12, 14, 15 | As the plan says. The kinds on offer were Subtask, Epic, Story, Bug and Task; the moves were To Do, In Progress and Done, each named after its status; naming the space by key and sending a label on create were both accepted |
| 1 | Connected. The agent was handed only `{"status":"ok"}`, not the line naming the site and account |
| 4, 13 | **Failed.** `project = OR` was refused with 400: "Error in JQL Query: Expecting either a value, list or function but got 'OR'. You must surround 'OR' in quotation marks to use it as a value." OR is a word of JQL. Fixed in the fifth row's folder. No search has yet succeeded on a real site |
| 16 to 18 | Never reported. So a refused token has not been seen on a real site, nor a search that succeeds; the edit in step 9 was accepted and not read back |

The plan:

**Before it**

- A new team-managed Kanban space, named "Add-on test" with the key TRY. Nothing is set up in it. Real work belongs in another space: the run files, edits and moves things, and the add-on cannot delete.
- One API token without scopes. The site, email and token are typed into the app's Settings and nowhere else.
- The agent is told first: "For this run use only the Jira add-on's tools. Make just the one call I ask for each time, and paste the tool's answer back to me word for word, errors too."

**In this order**

| | Type | The tool should answer |
|---|---|---|
| 1 | Check the Jira connection. | "Connected to (site) as (name)." Stop here unless both are right |
| 2 | List the Jira spaces. | A count, then a line "TRY  Add-on test" |
| 3 | List the kinds of issue in TRY. | A count, then the kinds. Task is expected among them |
| 4 | Search Jira for: project = "TRY" | "No issues on (site)." |
| 5 | Create a Task in TRY with the summary "Add-on test one", the label addon-test, and a description of two lines: "First line" and "Second line". | "Created TRY-1 (Task) in TRY on (site)." |
| 6 | Get TRY-1. | The summary, label and two lines as typed, unassigned |
| 7 | Comment on TRY-1: Hello from the add-on. | "Added comment (number) to TRY-1 on (site)." |
| 8 | List the comments on TRY-1. | "1 of 1 comments on TRY-1, newest first.", then the comment |
| 9 | Change the summary of TRY-1 to "Add-on test one, edited" and add the label second-label. | "Changed the summary, labels of TRY-1 on (site)." |
| 10 | Assign TRY-1 to "me". | "TRY-1 on (site) is now assigned to (name) (the account this add-on uses)." |
| 11 | List the moves open for TRY-1. | A count, then each move and the status it leads to |
| 12 | Move TRY-1 with the move that leads to In Progress. | "TRY-1 on (site) is now In Progress." |
| 13 | Search Jira for: project = "TRY" AND status = "In Progress" | "1 issue on (site).", then TRY-1. If none, once more after a minute |
| 14 | Get TRY-999. | "TRY-999 was not found on (site), or this account may not see it." |
| 15 | Create a Banana in TRY with the summary "Nothing". | A refusal that lists the kinds on offer, and nothing new in Jira |
| 16 | Look at TRY-1 in Jira itself. | The edited summary, both labels, two lines of description, one comment, the assignee, In Progress |
| 17 | Revoke the token at Atlassian, wait a minute, press Try again in Settings. | "API token was refused" |
| 18 | Repeat 1, 4 and 6. | All three say Jira refused the email and API token. "No issues" or "not found" is a fault |

**Cleaning up**: the token is already revoked. Remove the add-on in Settings. In Jira, if the space was made for the run, move it to the trash (a site or space admin can); if it holds anything else, delete only the run's issue. In the trash a space stays 60 days; a Jira admin can delete it from there at once.

**What this run does not settle**: a token with scopes, one lacking a scope, a Cloud ID, and a token that expired by itself. The shortest life Atlassian gives a token is one day.

Record the add-on's words. Record no token, no email, no site name and no real issue text.

**Never give a real token to `tools/call.mjs` with `--set`.** Even from a variable, the value is on the command line of a running process, where other programs can read it. Put it in an environment variable and name that: `--set-env api_token=NAME` reads the value from `NAME`. The app's own Settings is the other place for it.

## The first real sign-in, version 0.2.0

Run on 2026-12-25 by the site's owner in a test copy of the app, and reported by the list's owner from the app's log. This repository has no harness for it. Seen:

- Signing in took 16 seconds from adding the add-on. The agent had all 13 tools with its first message after that, with no restart, so `?tools=all` answers and holds the four tools that were only documented.
- An issue was created and then edited.
- The permission lines read `CreateJiraIssue: cloudId: "<site id>", projectKey: "OR", issueType: "Task", summary: "...", description: "..."` and `EditJiraIssue: cloudId: "<site id>", issueIdOrKey: "OR-3", fields: [{"name":"Summary","value":"..."}, ...]`. The site appears only as an id, never by name.

Later the same day, with the folder that has `server.everyday` (below), added from a stand-in list:

- Six calls in one message ran and none asked. Changing an existing comment asked once, with Yes and No only.
- The first search failed, because the space's key, OR, is a word of JQL. The agent put it in quotation marks by itself and went on.
- After Remove, adding the add-on again and choosing a site worked. Whether Remove ends the access at Atlassian was not shown.
- An issue's History shows a description's old text, so an edit can be put back by hand.

Not reported: adding a label while keeping the first one, and each of the 19 steps on its own.

The folder itself passes the list's tools: on 2026-12-25 (Node 24.22.2) `validate` said "Jira 0.2.0 (jira): 13 tools. Nothing wrong.", `pack` made `jira-0.2.0.tgz`, 2573 bytes, sha256 `5748bee2ee3ec7a7f896406f4b9ee633423571e8f640455febdb68d66cad9b13`, and `check` said "1 add-on. Nothing wrong." None of these signs in or calls a tool.

The run makes one new issue in the space OR, uses only that one, and closes it at the end. NEW stands for its key.

| | Ask the agent to | Tool | Expected |
|---|---|---|---|
| 1 | Say which Atlassian sites it can reach | `getAccessibleAtlassianResources` | Only the site chosen at sign-in |
| 2 | Say which account it is signed in as | `atlassianUserInfo` | The person's account id |
| 3 | List the spaces | `listJiraProjects` | OR among them |
| 4 | List the kinds of issue OR takes | `listJiraProjectIssueTypesMetadata` | Subtask, Epic, Story, Bug, Task |
| 5 | Create a Task with a label and two lines of description | `createJiraIssue` | A new key |
| 6 | Get NEW | `getJiraIssue` | What was typed, To Do |
| 7, 8 | Comment on NEW, then change that comment | `addOrEditJiraIssueComment` | One comment id, both times |
| 9 | List the comments | `listJiraIssueComments` | One comment, as changed |
| 10 | Change the summary and add a second label, keeping the first | `editJiraIssue` | Both labels there |
| 11, 12 | Find the person's account id, then assign NEW to it | `lookupJiraAccountId`, `editJiraIssue` | The id from 2 |
| 13, 14 | List the moves, then move NEW to In Progress | `listJiraIssueTransitions`, `transitionJiraIssue` | To Do, In Progress, Done; then In Progress |
| 15 | Search with `project = OR` bare, then in quotation marks | `searchJiraIssuesUsingJql` | A refusal is likely; then NEW |
| 16 | Create a Banana | `createJiraIssue` | A refusal, nothing new |
| 17 | Move NEW to Done | `transitionJiraIssue` | Done |
| 18 | (the person looks at NEW in Jira) | | All of the above |
| 19 | (the person presses Remove, then adds it again) | | The tools go; a new sign-in is asked for |

The tools in 3, 4, 11 and 13 are only in the server's longer list, so they show whether `?tools=all` works.

### The folder since that run

| Date | What | `validate` | `pack` | `check` |
|---|---|---|---|---|
| 2026-12-25 | `server.everyday` with 13 tools, two of them conditional; the README's part on it | "Jira 0.2.0 (jira): 13 tools. Nothing wrong.", then "Runs without asking:" and all 13 | `jira-0.2.0.tgz`, 2934 bytes, sha256 `a0b3f7d5c29ffd4be79da870f86452c84007243addb60d17c696622d5d6738cd` | "1 add-on. Nothing wrong." |

The tools cannot read the argument names a remote server takes. The four in `unless` were held to the schemas the server itself answered with on 2026-12-25: all four are there, none is required, and both schemas refuse an argument they do not list. This folder was then used on the real site (above).

Submission 8, the same day, changes only the description: `jira-0.2.0.tgz`, 2924 bytes, sha256 `81cd1cd981a673c6349f1ab57c6d56daae1eeeb77afbd77e0c11cb3a057a6066`. `validate`, `pack` and `check` say the same.

Submission 9, the same day, adds one paragraph to the README, on people invited to a floor: `jira-0.2.0.tgz`, 2998 bytes, sha256 `2548e7e6dce66b7a8c692a531c62c9da7a8553caae60c4f9eda6dbeac3d0db82`. `validate`, `pack` and `check` say the same. It has not been in the app.

Submission 10, the same day, follows an audit. A move that carries `fields` or `historyMetadata` now asks, and the README says what a move is and which moves ask: `jira-0.2.0.tgz`, 3130 bytes, sha256 `9b1c55b84fbdd592e2210ef7bf2e7dbc8390541c5135dd1e9baaf3bc83fb0ce2`. `validate`, `pack` and `check` say the same. It has not been in the app.

Submission 11, the same day, changes only the version, from 0.2.0 to 1.2.0, the number it is released under: `jira-1.2.0.tgz`, 3130 bytes, sha256 `9a2c3fbdcdaf48afd750f939cb1aab6ffdf5b53e2cb571d9d61f00e5f7057d0f`. `validate` said "Jira 1.2.0 (jira): 13 tools. Nothing wrong.", and `check` "1 add-on. Nothing wrong." It has not been in the app.

### Its names, held by a test

On 2026-12-25 (Node 24.22.2) `npm test` was 72 rows, 72 pass: 60 for 0.1.0 and 12 for 0.2.0's manifest. Lint was clean, and all seventeen breakages of 0.1.0 were caught.

`test/atlassian-names.json` was written by hand, and holds names only. To hold it and the manifest to a tool list the server answered with, give both:

```
node test/check-names.mjs drafts/jira-0.2.0 test/atlassian-names.json <the server's list>
```

It ends with 1 when a tool is in neither, when an argument in `unless` is not one the tool takes, when one decided to ask is missing from `unless`, or when the two lists give a tool different arguments. With the list of 2026-12-25 it said "13 tools. Nothing wrong."
