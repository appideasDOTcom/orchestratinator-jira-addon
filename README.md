# Jira add-on for Orchestratinator

An add-on that gives the agents on an [Orchestratinator](https://appideas.com/orchestratinator/) board tools for Jira Cloud: find issues, file them, comment, edit, assign and move them.

It is not made or endorsed by Atlassian. Jira is a trademark of Atlassian.

## What is here

| Path | What it is |
|---|---|
| `drafts/jira-0.2.0/` | The current add-on, version 1.2.0; it was numbered 0.2.0 while it was a draft, and the notes here still call it that. People sign in at Atlassian, and their agents get Atlassian's own Jira tools. It has no program: a manifest, an icon, a license and the README people read |
| `addon/` | Version 0.1.0, which has a program of its own, `connector.js`, and asks for an API token. Kept as an example, not to be listed |
| `test/` | The tests of 0.1.0's connector and the stand-in Jira they run against, and the check of 0.2.0's manifest against the names of Atlassian's tools |
| `docs/hosted-tools-design.md` | 0.2.0: which of Atlassian's tools it names, which run without asking, and why |
| `docs/jira-tools-design.md` | 0.1.0: the tools, the Jira request behind each, and what is still unproven |
| `docs/testing.md` | How to check a change, and the last recorded results |
| `docs/qa-audit-2026-12-25.md` | An independent audit of both versions: the figures, what was fixed and the known gaps |

0.1.0's connector is one hand-written file that uses only what comes with Node. There is no build step.

## Check a change

You need [Node](https://nodejs.org) 24 or later.

```
npm install
npm test
npm run lint
```

`npm install` fetches the linter only. The tests start the connector the way Orchestratinator does and point it at a stand-in Jira on this computer (port 47311). No test talks to a real Jira site, and none needs an account.

0.2.0 has no code to run, so its tests hold its manifest: every tool it names is one Atlassian has, and the calls that should ask first do. Check either folder with the add-ons list's own tools, as `docs/testing.md` describes.
