# Version 0.2.0: Atlassian's hosted tools

Written 2026-12-25. It is released as 1.2.0; 0.2.0 was its number as a draft. The list's `validate`, `pack` and `check` pass on the folder; its first real sign-in, the same day, is in `docs/testing.md`. "Measured" means read from the server's own tool list, taken on a real site that day; "documented" means read on Atlassian's pages ([supported tools](https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/), [getting started](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/)).

The server's own list, 13 tools at the plain address, is kept in `.captures/atlassian-mcp-tools.2026-12-25.json`, which git ignores; sha256 `76b8d749c626c386bda7b6e48e6f430e68775e8e45dd3b2eafec1573e681a01c`. `test/check-names.mjs` holds the manifest to it, and `npm test` holds the manifest to the names in `test/atlassian-names.json`.

## What it is

The person signs in at Atlassian in the browser. Agents then get tools from the server Atlassian runs, `https://mcp.atlassian.com/v2/mcp`. The add-on is a manifest, an icon and a README, in `addon/`. The version with a program is in `docs/retired/jira-0.1.0/`.

## The tools it names

| For | Tools | Seen |
|---|---|---|
| Which site, who am I | `getAccessibleAtlassianResources`, `atlassianUserInfo` | Measured |
| Finding and reading | `searchJiraIssuesUsingJql`, `getJiraIssue`, `listJiraIssueComments` | Measured |
| What is on offer | `listJiraProjects`, `listJiraProjectIssueTypesMetadata`, `listJiraIssueTransitions`, `lookupJiraAccountId` | Offered to an agent, 2026-12-25 |
| Changing | `createJiraIssue`, `addOrEditJiraIssueComment`, `editJiraIssue`, `transitionJiraIssue` | Measured |

- **The address ends in `?tools=all`** because the plain one lists only nine Jira and account tools and four general ones. With it, Atlassian documents a flat list, in pages, of every tool by name. If it does not work, the nine measured tools at the plain address are the fallback.
- **The general tools are left out**: `discover`, `executeRead`, `executeWrite`, `executeDestructive`. They run any of some 476 operations across Atlassian's products. The documents put them in no permission group and do not say whether Jira scopes hold them to Jira. A person who always allows `executeWrite` has allowed every write it reaches.
- **Nothing it asks for allows deleting.** Deleting has a scope of its own, off until an administrator enables it.

## Against the twelve tools of 0.1.0

From the tools' descriptions, not from trying them.

| | Gains | Loses |
|---|---|---|
| File | Formatting, priority, assignee, custom fields, sprint | |
| Respond | Formatting, editing a comment | On a service desk space a comment may be visible to the customer |
| Move | Straight to a named status, required fields, sprints | |
| Assign | By name or email | Its own name in the prompt: it is `editJiraIssue` |
| Edit | Nearly every field | Labels are replaced as a whole list, so an agent can drop some |

The wording is Atlassian's, says "project", and is longer: about 40,000 characters for the nine measured tools against 7,000 for the twelve.

## Settled with the list's owner, 2026-12-25

- These 13 tools, none of the general four, and `?tools=all`. A named tool the server does not have is left out, not an error.
- `sites` is `atlassian.com`: signing in is at `auth.atlassian.com`, the tools at `mcp.atlassian.com`, and the app refuses an address `sites` does not cover.
- The buttons read "Add and sign in", and "Sign in" on a row that is not signed in.
- Remove is to end the sign-in at Atlassian too, when it can be reached. The README says so only once that has been seen to work.

## Which tools run without asking

The operator ruled on 2026-12-25 that an add-on's expected tool calls should not ask each time. The manifest names them in `server.everyday`. It holds only for an add-on from the public list, on the ticked floors, and never for a tool that deletes or does what cannot be undone.

All thirteen are named, two of them with a condition: an entry `{ "tool": ..., "unless": [...] }` runs without asking unless the call gives one of those arguments.

| Tool | Asks when given | Why |
|---|---|---|
| `addOrEditJiraIssueComment` | `commentId` | It makes the call an edit, which replaces the whole comment. Jira's history records nothing of the old text ([JRACLOUD-94821](https://jira.atlassian.com/browse/JRACLOUD-94821), seen in search results) |
| | `commentVisibility`, `jsmCommentType` | They set who can see it: a group or role, and internal or visible to the customer |
| `transitionJiraIssue` | `update` | It takes any of Jira's update operations. An older Atlassian guide for Jira Server shows that form editing and removing comments. Whether this tool lets that through is not known; an ordinary move never needs it |
| | `fields` | It sets any field on the move's screen, which is more than a move. Added after the audit of 2026-12-25. The tool says some moves need one, "most often resolution", so on a site with such a workflow closing an issue asks |
| | `historyMetadata` | Free-form, and written into the issue's history. An ordinary move never needs it |

The names are from the server's own schemas, which take no argument they do not list. **Not covered**: a comment on a service desk space with `jsmCommentType` left out. The tool says that gives "existing Jira behavior"; whether that is visible to the customer was not found.

`editJiraIssue` needs no condition: an issue's History keeps each field's old value, the description's included (seen on a real site, 2026-12-25).

`createJiraIssue` has none for its `fields`, which also takes any field. Everyday filing needs it: the tool has no other input for components, fix versions, due date or story points, or for a custom field a space requires. The issue is new, so nothing is overwritten, and `editJiraIssue` can set such fields unasked anyway. Whether either tool can set an issue's security level has not been tried.

A move's `sprint`, `assignToBacklog` and `board` say where the issue goes, so they do not ask.

## Open points

1. Settled 2026-12-25: `?tools=all` answers and holds the four documented names. A permission line names the site only by its id, so a person with two sites cannot tell from it which one is meant.
2. Settled 2026-12-25: a search with a bare key that is a word of JQL (`project = OR`) is refused there too. The agent then quoted the key by itself.
3. Whether sign-in works without `read:me` and `read:account`, which the pages read do not mention.
4. Companies: Atlassian documents that an administrator has to allow the domain of a tool that is not one of its partners, and lists a blocked localhost redirect among the faults.
5. How a person takes back the access they gave. Whether Remove ends it at Atlassian has not been shown, so the README does not say.
6. Atlassian can change the tools without a new version of this add-on.
