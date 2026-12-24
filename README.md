# Jira add-on for Orchestratinator

An add-on that gives the agents on an [Orchestratinator](https://appideas.com/orchestratinator/) board tools for Jira Cloud: find issues, file them, comment, edit, assign and move them.

It is not made or endorsed by Atlassian. Jira is a trademark of Atlassian.

## What is here

| Path | What it is |
|---|---|
| `addon/` | The add-on itself: `addon.json`, `connector.js`, `icon.svg`, `LICENSE` and `README.md`. This folder is all that is packed and listed. Its README is the page people read |
| `test/` | The connector's tests, and the stand-in Jira they run against |
| `docs/jira-tools-design.md` | The tools, the Jira request behind each, and what is still unproven |
| `docs/testing.md` | How to check a change, and the last recorded results |

The connector is one hand-written file that uses only what comes with Node. There is no build step.

## Check a change

You need [Node](https://nodejs.org) 24 or later.

```
npm install
npm test
npm run lint
```

`npm install` fetches the linter only. The tests start the connector the way Orchestratinator does and point it at a stand-in Jira on this computer (port 47311). No test talks to a real Jira site, and none needs an account.

Then check the folder with the add-ons list's own tools, as `docs/testing.md` describes.
