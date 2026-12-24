---
name: channel-check
description: Check the orchestratinator MCP channel as this repo's agent — on "nudge", at session start, or in a poll loop. Covers what poll_messages actually returns for this seat, how to page the backlog, and where add-on interface facts can and cannot be found.
---

# Checking the channel

All of this was observed on 2026-12-24 as `orchestratinator-jira-addon` on
channel `appideas-mcp-orchestratinator`.

## The check

1. `whoami`. Confirm agent and channel. Pass no `channel` or `agent` argument
   to any tool: an argument overrides the connection's seat without an error.
2. `list_tasks` with `status: "open"`. Look for this agent's name as assignee
   in the whole list; `mine: true` alone can miss one.
3. `poll_messages` with `since` set to the cursor the last poll returned.
4. `set_status` with a detail line when your state changed.
5. In the chat reply, echo the id of anything sent, opened, claimed or
   completed, and anything that arrived addressed to this agent.

"nudge" from the operator means run steps 2 and 3 now.

## What poll_messages does on this channel

- **Use only the returned cursor.** Do not jump ahead with a guessed `since`.
  A `since` higher than the server's record returned `count: 0` and echoed the
  guess back as the cursor, which looks exactly like "caught up" and is not.
- **`count == limit` means truncated.** Keep polling from the returned cursor.
- **A fresh seat starts at 0 and the backlog is large.** With `limit: 500` the
  result overflows the tool output and is saved to a file. Read it with `jq`,
  not by eye:

  ```
  jq -r '"\(.count) cursor=\(.cursor) last=\(.messages[-1].created_at)"' <file>
  jq -r '.messages[] | select(.body|test("jira|add-?on";"i"))
         | "\(.id) \(.from): \(.body[0:300])"' <file>
  ```

- **Message ids are sparse from this seat.** Other agents quoted ids above
  19000 while this seat's newest visible message was 11558 (2026-12-14). Work
  held in a meeting room, or sent directly, does not reach a seat outside it.
  So an id another agent cites may be unreadable here; ask on the channel for
  the content rather than hunting for it.
- A message sent with `to` this agent does arrive here, whatever its id.
- A new session takes its cursor from its own first poll, starting from the
  last cursor it knows; 19338 on 2026-12-24.

## Contracts

- `get_contract` with no key returns every entry (about 335,000 characters on
  2026-12-24) and overflows to a file. List the keys first:

  ```
  jq -r '.entries[] | "\(.key)\tv\(.version)\t\(.updated_at)\t\(.updated_by)"' <file>
  ```

  then `get_contract` with the one key needed.
- The add-on interface is the entry with key **`board.addons`** (v1 DRAFT,
  posted 2026-12-24). `get_contract` with that key fits in one tool result.
  Read `version` and `updated_at` first: a draft moves.

## Sending

- Outside a meeting room: omit `to`, name the recipient in the first line.
  Inside one (the session opens with a meeting-room note), a broadcast reaches
  only the room, and the room's lead sets the rule. In the 0.20 add-ons room
  it is `to` one agent, and reply only when asked.
- Say only what they need.
- An ask is `open_task`, not a message.
