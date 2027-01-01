---
name: hosted-tools
description: Build, change or check an add-on that signs in to a service's own MCP server instead of carrying a program (server.type "remote"), such as the one in addon/. Covers choosing which tools to name, deciding which run without asking, checking names against the service's list, and what only a real sign-in shows.
---

# An add-on that signs in

How `addon/` was made on 2026-12-25. The rules are the add-ons
repository's: REFERENCE.md, "A sign-in instead of a connector" and "Everyday
tools". This is what those pages do not say.

## Before writing anything

1. Get the service's own tool list (its `tools/list` answer) as a file. It
   needs a person's sign-in. The script for it is core's, in its
   `work-on-add-ons` skill (19825): ask `coordinator-2`. Atlassian's is `.captures/atlassian-mcp-tools.2026-12-25.json`
   (git ignores it; sha256 `76b8d749c626c386bda7b6e48e6f430e68775e8e45dd3b2eafec1573e681a01c`).
   It was read at the plain address, so it has 13 tools and not the longer list.
   **Once the add-on is listed it is easier:** an agent in the app, on a floor that has
   the add-on signed in, already holds the server's tools. Their names and arguments,
   written in the form of a `tools/list` answer, are a list for `check-names.mjs`. Done
   for Jira and Trello on 2027-01-01.
2. Read the service's documentation for a longer list at another address.
   Atlassian's plain address hid spaces, kinds and moves behind general tools;
   `?tools=all` gives each by name.
   **Look for a server of the product's own too.** Atlassian's `discover` tool
   says it searches Trello, but Atlassian's pages say Trello is not on that
   server: it has its own, `https://mcp.trello.com/v1` (19952). A tool's
   description is not proof of what it reaches.
3. Check that sign-in can work at all: the service must let a program register
   itself with no secret. Atlassian's usual sign-in (OAuth 3LO) needs a
   secret; its MCP server does not.

## Which tools to name

- Name the few that do the job. **Leave out any tool that runs other tools by
  name** (`executeWrite`): one "don't ask again" on it allows everything.
- Ask for the fewest scopes, and none for deleting.

## Which run without asking

The rule is that nothing which cannot be undone runs unasked. An exception is
the operator's to make, and the add-on's README then says what can be lost
(Trello's rewording, 20026). `unless` sees which arguments a call gives, not
their values, so it cannot tell two actions of one tool apart. For each tool
that changes something, read **every argument**, not the description:

- Does one turn "add" into "replace"? (`commentId`.) Does the service keep the
  old value? Look it up, then have it seen on a real site.
- Does one change who can see the result? (`commentVisibility`.)
- Is one free-form? (`update`, `fields` and `historyMetadata` on a move.) Put it
  in `unless` when everyday calls work without it. `update` was missed at
  first, and the other two until QA's audit: write a decision down for **every**
  argument, in `test/atlassian-names.json`, and the test holds it.
- Then read the README's "still ask" sentence against `unless`, word by word.
  It once promised more than the manifest did.
- Does a list replace the whole list? (Labels.) Say so in the README.

The service's own `destructiveHint` is no guide: the comment tool, which can
overwrite for good, says false.

## Check it

```
npm test   # the manifest against test/atlassian-names.json, and the README's promises
node test/check-names.mjs addon test/atlassian-names.json .captures/atlassian-mcp-tools.2026-12-25.json
```

The second also holds our names to the server's own list, so run it when there
is a newer one. It ends with 1 for a tool in neither list, an `unless` argument
the tool does not take, one decided to ask that is missing, or arguments that
differ between the lists. With the capture alone it ends with 1, since four
reading tools are not in it. Then run the list's own tools, as
in the `addon-kit` skill.

## What only a real sign-in shows

Everything about behaviour. No test here covers it, and an agent cannot sign
in: a person does, in the app. Write the steps so each can be typed as it
stands, name the tool and the expected answer, and make one new issue that the
run closes itself. The Jira steps and results are in `docs/testing.md`.

- **Use a space whose key is a word of the query language.** `project = OR`
  broke search in 0.1.0 after every test had passed, and is refused by
  Atlassian's server too.
- `server.everyday` works only for an add-on from a list, not from a folder.
- Say in the README that the service can change its tools, that text written by
  others reaches the agents, and that guests on a floor use the owner's sign-in.
