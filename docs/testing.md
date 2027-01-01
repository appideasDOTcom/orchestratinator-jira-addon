# Testing

The add-on is a manifest, an icon, a license and a README. It has no program: its behaviour is Atlassian's server and the app. The retired version 0.1.0 and its results are in [`docs/retired/jira-0.1.0/`](retired/jira-0.1.0/testing.md).

## What "it works" rests on

| Check | What it shows | What it does not |
|---|---|---|
| `npm test` | Every tool the manifest names is in `test/atlassian-names.json`; every argument decided to ask is in `unless`. The server's address, the six scopes, `sites` and the lowest app version are as written down. Twelve of the README's promises and warnings are there word for word (`promises` in `test/manifest.test.mjs`). Broken copies of the manifest are seen to fail | Whether Atlassian still has those names: they were written down on 2026-12-25. No tool is called. Whether a README sentence is true, or is contradicted by a new one elsewhere |
| `npm run check:live` | Each tool is still named on Atlassian's public page of supported tools. It needs no sign-in | Any argument. The page is documentation, so it can be behind the server |
| `npm run test:breakages` | Breakages of a copy, one at a time, each of which turns a test red | A fault nobody thought to make |
| `npm run lint` | ESLint's recommended rules and six more, with inline switches turned off | |
| The list's `validate`, `pack` and `check` | The folder is a well-formed add-on, and the archive holds exactly its files | They read the folder only: no sign-in, no tool |
| A run on a real site (below) | What the tools do | |

## Run it

Node 24 or later must be the `node` on your path.

```
npm install
npm test
npm run test:breakages
npm run lint
npm run check:live
```

## Check it as the public list does

The list's tools live in the add-ons repository, `https://github.com/appideasDOTcom/orchestratinator-add-ons`. In a clone of it:

```
node tools/validate.mjs <path to this repository>/addon
node tools/pack.mjs <path to this repository>/addon
node tools/check.mjs
```

`pack` writes `add-ons/jira/` and `index.json` in that clone. Those two are what a submission holds. While the version is one that is listed, `pack` has to make the listed archive again, byte for byte: a change to the folder needs a new version first.

On 2027-01-01 (Node 24.22.2, macOS), after the folder was moved here from `drafts/jira-0.2.0/`: `npm test` 37 of 37, 46 of 46 breakages red, lint clean, and `pack` made `jira-1.2.0.tgz`, 3130 bytes, sha256 `9a2c3fbdcdaf48afd750f939cb1aab6ffdf5b53e2cb571d9d61f00e5f7057d0f`, which is the listed archive.

## Readings of Atlassian's tools

| Date | How | Seen |
|---|---|---|
| 2026-12-25 | The server's list at its plain address, signed in | 9 of 13, arguments too. The other four are not at that address |
| 2027-01-01 | `npm run check:live` | 13 of 13 |
| 2027-01-01 | The tools an agent in the app was given, signed in, 1.2.0 | 13 of 13. The arguments of the four that change something are the ones in `test/atlassian-names.json` |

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
node test/check-names.mjs addon test/atlassian-names.json <the server's list>
```

It ends with 1 when a tool is in neither, when an argument in `unless` is not one the tool takes, when one decided to ask is missing from `unless`, or when the two lists give a tool different arguments. With the list of 2026-12-25 it said "13 tools. Nothing wrong."
