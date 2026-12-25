# Version 0.2.0: Atlassian's hosted tools

Written 2026-12-25. The list's `validate`, `pack` and `check` pass on the folder; its first real sign-in, the same day, is in `docs/testing.md`. "Measured" means read from the server's own tool list, taken on a real site that day; "documented" means read on Atlassian's pages ([supported tools](https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/), [getting started](https://support.atlassian.com/atlassian-rovo-mcp-server/docs/getting-started-with-the-atlassian-remote-mcp-server/)).

## What it is

The person signs in at Atlassian in the browser. Agents then get tools from the server Atlassian runs, `https://mcp.atlassian.com/v2/mcp`. The add-on is a manifest, an icon and a README, in `drafts/jira-0.2.0/`. `addon/` stays the version with a program.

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

## Open points

1. Settled 2026-12-25: `?tools=all` answers and holds the four documented names. A permission line names the site only by its id, so a person with two sites cannot tell from it which one is meant.
2. Whether a search with a bare key that is a word of JQL (`project = OR`) is refused there too. The server's own example leaves the key bare.
3. Whether sign-in works without `read:me` and `read:account`, which the pages read do not mention.
4. Companies: Atlassian documents that an administrator has to allow the domain of a tool that is not one of its partners, and lists a blocked localhost redirect among the faults.
5. How a person takes back the access they gave. Remove is to do it (above); the README must say so once it runs.
6. Atlassian can change the tools without a new version of this add-on.
