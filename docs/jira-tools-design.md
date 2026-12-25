# Jira tools: design note

Status: built, 2026-12-24, and not yet run against a Jira site. This note
names the tools the add-on's connector gives an agent and the Jira Cloud
request behind each. It is written from Atlassian's public documentation
only. The connector is `addon/connector.js`; its tests run against a stand-in
(see `docs/testing.md`). Anything marked **to measure** is a claim the
documents leave open and a live run must settle.

## Sources

| What | Where | Read |
|---|---|---|
| Jira Cloud platform REST API v3, OpenAPI 3.0.1 | `https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json` | 2026-12-24 |
| Basic auth for REST APIs | `https://developer.atlassian.com/cloud/jira/platform/basic-auth-for-rest-apis/` | 2026-12-24 |
| Manage API tokens | `https://support.atlassian.com/atlassian-account/docs/manage-api-tokens-for-your-atlassian-account/` | 2026-12-24 |
| Rate limiting | `https://developer.atlassian.com/cloud/jira/platform/rate-limiting/` | 2026-12-24 |
| Atlassian Document Format | `https://developer.atlassian.com/cloud/jira/platform/apis/document/structure/` | 2026-12-24 |
| How to find a site's Cloud ID | `https://support.atlassian.com/jira/kb/retrieve-my-atlassian-sites-cloud-id/` | 2026-12-24 |

The OpenAPI file as read: 2,553,777 bytes, sha256
`79fbaba4331dd35327b3487699d0b653daab3a4169f5aa70d1e7bb2ba8602aa2`,
`info.version` `1001.0.0-SNAPSHOT-b645a4b125af27868e93be51f0205cb9f3c1026d`,
435 paths. Every path, parameter, schema name and status code below was read
from that file with `jq`, not from memory. The file is not in this repository
yet (see Open points).

## What a person supplies

| Setting | Kind | Required | Notes |
|---|---|---|---|
| `site` | text | yes | The Jira Cloud host, for example `your-domain.atlassian.net`. It must be one name under `atlassian.net`. |
| `email` | text | yes | The Atlassian account's email address. |
| `api_token` | secret | yes | Created at `https://id.atlassian.com/manage-profile/security/api-tokens`. |
| `cloud_id` | text | no | Only for a token created with scopes. |

How they are used: `Authorization: Basic base64(email:api_token)` on every
request, as the basic-auth page describes. Passwords are not accepted.

Facts about tokens that shape the design:

- **The site is held to `atlassian.net`.** The add-on tells people it connects
  to `atlassian.net` and `api.atlassian.com`, and that is only true if the
  connector refuses anything else. So `site` may be typed with `https://` in
  front or a slash behind, but a port, a path, a second level of name, plain
  `http` or any other domain is refused before a request is made, and a
  redirect is never followed. A Jira site on a company's own domain is not
  supported.
- **Tokens expire.** One to 365 days, one year by default. Every install will
  meet an expired token eventually, so the refused-token path is a main path.
- **Tokens come with or without scopes**, and Atlassian recommends scopes. The
  two call different addresses with the same header:

  | Token | Address | Chosen when |
  |---|---|---|
  | Without scopes | `https://<site>/rest/api/3/...` | `cloud_id` is empty |
  | With scopes | `https://api.atlassian.com/ex/jira/<cloud_id>/rest/api/3/...` | `cloud_id` is filled |

  Both are supported, because a token limited to Jira is the safer thing to
  hand a program, and the second address costs one setting.
- **The person supplies the Cloud ID; the connector does not look it up.**
  Atlassian's page gives `https://<site>/_edge/tenant_info` as something a
  person opens in a browser, and the admin console's address as another way.
  Neither is offered as an API for a program, so the connector calls neither.
  The setting's help link is that page.
- **Scopes a scoped token needs**, read per operation from the OpenAPI file
  (the "classic" set): `read:jira-work`, `write:jira-work`, `read:jira-user`.
  What a token missing one of them is answered with is **to measure**.

## Tools

Names are lower case with underscores. Every tool that takes an issue takes
its key (`PROJ-123`) as a required argument. Text goes in and comes out as
plain text: Jira's `description` and comment bodies are Atlassian Document
Format (ADF), so the connector wraps plain text into ADF on the way in, one
paragraph a line, and flattens ADF to text on the way out. Only the paragraph
and text nodes are written, the two the ADF page read here documents.
Formatting, mentions and attachments are lost in v1.

### Reading

| Tool | Arguments | Returns | Request |
|---|---|---|---|
| `check` | none | Whether the settings work, and as whom: display name and account id. It is the health check, and an agent may call it too. | `GET /rest/api/3/myself`; with a `cloud_id`, also `GET /rest/api/3/serverInfo` |
| `search_issues` | `jql` (required), `max_results` (optional), `next_page_token` (optional) | A page of issues: key, summary, status, type, priority, assignee, updated. `is_last`, and `next_page_token` when there is more. | `POST /rest/api/3/search/jql` with `jql`, `fields`, `maxResults`, `nextPageToken` |
| `get_issue` | `issue` (required) | Key, summary, description as text, status, type, priority, assignee, reporter, labels, parent, created, updated. | `GET /rest/api/3/issue/{issueIdOrKey}?fields=...` |
| `list_comments` | `issue` (required), `start_at` (optional), `max_results` (optional) | Comments, newest first: id, author, created, body as text; `total`. | `GET /rest/api/3/issue/{issueIdOrKey}/comment?orderBy=-created` |
| `list_spaces` | `query` (optional) | Spaces the account can see: key, name. | `GET /rest/api/3/project/search` |
| `list_issue_types` | `space` (required) | The issue types that can be created in that space: id, name, whether it is a subtask. | `GET /rest/api/3/issue/createmeta/{projectIdOrKey}/issuetypes` |
| `list_transitions` | `issue` (required) | The moves open to this account from the issue's current status: transition name, the status it leads to, whether it has a screen. | `GET /rest/api/3/issue/{issueIdOrKey}/transitions` |

Notes:

- `search_issues` uses the enhanced search. The older `/rest/api/3/search` is
  marked deprecated in the file with the summary "Currently being removed", so
  it is not used. The enhanced search needs a bounded query (a JQL with only
  `order by` is refused with 400), returns only `id` unless `fields` is sent,
  and pages by token, not by offset. A page token lasts seven days.
- **A bare space key is put in quotation marks** before the query is sent,
  after `project =`, `!=`, `in (...)` and `not in (...)`. A key can be a word
  of JQL: on 2026-12-25 a real site refused `project = OR`. Quoted text,
  numbers, `EMPTY`, `NULL`, a list holding a function, and every other part
  go as written.
- Search results can lag behind a write. An agent that creates an issue and
  searches at once may not see it. The tool description says so.
- `get_issue` and others answer 404 both when the issue does not exist and
  when the account may not see it. The tool reports exactly that pair, never
  "does not exist".

### Writing

| Tool | Arguments | Returns | Request |
|---|---|---|---|
| `create_issue` | `space` (key, required), `issue_type` (name, required), `summary` (required), `description` (optional), `labels` (optional), `parent` (issue key, optional) | The new issue's key. | `GET .../createmeta/{projectIdOrKey}/issuetypes` to find the type's id, then `POST /rest/api/3/issue` with `fields` |
| `add_comment` | `issue` (required), `body` (required) | The comment's id and created time. | `POST /rest/api/3/issue/{issueIdOrKey}/comment` |
| `edit_issue` | `issue` (required), and at least one of `summary`, `description`, `add_labels`, `remove_labels` | The issue's key and which fields were changed. | `PUT /rest/api/3/issue/{issueIdOrKey}` with `fields` (summary, description) and `update.labels` |
| `assign_issue` | `issue` (required), `assignee` (required): `me`, `unassigned`, or an account id | The issue's key and who holds it now. | `PUT /rest/api/3/issue/{issueIdOrKey}/assignee` with `accountId`; `me` is the id from `GET /rest/api/3/myself`, `unassigned` is `null` |
| `transition_issue` | `issue` (required), `transition` (name, required) | The status the issue is in afterwards. | `GET .../transitions` to find the id, then `POST /rest/api/3/issue/{issueIdOrKey}/transitions` with `transition.id`, then `GET .../issue/{issueIdOrKey}?fields=status` |

Notes:

- **Targets are named, never guessed.** `create_issue` has no default space
  and no default issue type; `assign_issue` has no default assignee.
  `issue_type` and `transition` are matched by name against what Jira lists
  for that space or issue; no match, or more than one, is an error that
  lists the names on offer. Nothing is chosen by position.
- **Tool and argument names are words a person reads.** A permission prompt
  shows the tool's name and every argument on one line, cut at 300
  characters. That is why arguments carry names and keys, not internal ids,
  and why each tool lists its short arguments first and its body text last:
  the issue, the space and the labels are read before a long description
  runs off the end.
- **Every write result says where it went**: the site's host, so an agent's
  transcript shows which Jira was changed. It does not name the account,
  which would cost a request on every write; `check` says who that is.
- **With a Cloud ID, every write first asks Jira which site this is**
  (`GET /rest/api/3/serverInfo`) and stops, with nothing written, when it is
  not the site in the settings.
- **An argument a tool does not have is refused**, not ignored, so a misspelt
  argument on a write cannot be dropped silently.
- `transition_issue`: the transitions on offer depend on the issue's status
  and the account's permissions. A transition whose screen has a required
  field (a resolution, for example) is refused in v1 with the field's name;
  filling transition screens is a later addition.
- `create_issue`: a space can require fields beyond summary. Jira answers
  400 with an `errors` object naming each field; the tool passes those names
  through in plain words. Reading required fields ahead of time
  (`GET .../createmeta/{projectIdOrKey}/issuetypes/{issueTypeId}`) is a later
  addition.
- `edit_issue` changes summary, description and labels only in v1. An edit
  emails the issue's watchers, as any edit in Jira does. `description`
  replaces the whole description, and the formatting the old one had is lost,
  since text goes in as plain paragraphs. The tool description says so.
- `assign_issue` to someone else needs their account id. Finding a person by
  name (`GET /rest/api/3/user/assignable/search`) is a later addition.
- No tool deletes anything.

### "Respond"

The brief lists "respond" beside "comment". Jira Cloud platform has no reply
to a comment: comments on an issue are a flat list. The working reading is
"act on an issue someone raised": comment on it, edit its fields, take it.
That is `add_comment`, `edit_issue` and `assign_issue` above. The reading is
not yet confirmed by the person who asked for it.

Answering a customer in Jira Service Management is a different API
(`/rest/servicedeskapi/...`) and a different product from the one read here,
and is not planned.

## The health check

The add-on interface lets a connector name one tool the board calls itself:
when a setting is saved, on "Try again", when the board's host starts, and
after a call made for a window fails. It has ten seconds and three answers.
How Jira's answers map onto them:

| What happened | Answer |
|---|---|
| A setting that cannot be right as typed (a site not under `atlassian.net`, a Cloud ID with characters one never has) | `refused`, that setting, with no request made |
| `GET /myself` is 200 (and, with a `cloud_id`, `serverInfo` names the same site) | `ok` |
| 401 | `refused`, setting `api_token` |
| The host answers, but not as a Jira site (**to measure** what a mistyped `atlassian.net` name answers) | `refused`, setting `site` |
| With a `cloud_id`: the address is not found, or `serverInfo.baseUrl` is a different host from `site` | `refused`, setting `cloud_id` |
| 429, a 5xx, a timeout, no network, or the host's name does not resolve | `unreachable`, with the host that was called |

The board draws the line a person reads; the check carries no words of its
own. So "expired", "wrong" and "revoked" all read as a refused token.
A name that does not resolve cannot be told from having no network, so it
reads as unreachable and not as a wrong site.

With a `cloud_id`, requests go to `api.atlassian.com` and the `site` setting
is not in the address. The `serverInfo` comparison is what keeps "which Jira
this is connected to" true: without it, a Cloud ID for one site and a `site`
naming another would write to the first and report the second.

## How failure shows

What the documents say:

| What Jira answers | Meaning (Atlassian's words, shortened) | What the tool says |
|---|---|---|
| 401 | Credentials incorrect or missing. | "Jira refused the email and API token." The health check reports the token setting as refused. |
| 401 with header `X-Seraph-LoginReason: AUTHENTICATION_DENIED` | The login was rejected without checking the token; after repeated failures a CAPTCHA blocks REST logins until the person signs in through a browser. | The same, plus "sign in to Jira in a browser once, then try again". |
| 403 | The account lacks the permission. | Names the action that was refused. |
| 404 on an issue | Not found, or the account may not see it. | Says both. |
| 400, 422 | Invalid request; body is `{ errorMessages, errors }`. | Jira's own messages, field by field. |
| 409 on a transition | A conflicting update. | "The issue changed while this was sent. Read it again." |
| 429 | Rate limit. `Retry-After` gives seconds to wait. | "Jira is limiting requests. Try again in N seconds." |
| No answer, DNS failure, TLS failure, timeout | | "Could not reach `<site>`." The health check reports the host as unreachable. |

Design consequences:

- **The health check uses `/myself` because it cannot be read anonymously.**
  Most other operations are marked in the file as open to anonymous access. A
  request that reaches them without working credentials could be answered as
  an anonymous visitor (an empty search, a 404) instead of a 401, which would
  read as "no work" when the truth is "not signed in". Atlassian's
  support article "Jira Cloud: JQL search REST API returns 200 OK without API
  token" says a search with no token does exactly that, by design; that a bad
  token is treated the same is reported by users and is **to measure**. So
  when a search or the list of spaces comes back empty, or Jira answers 400,
  403 or 404, the connector asks `/myself` before passing it on, and reports
  a refused token if that is refused. The header `x-seraph-loginreason:
  AUTHENTICATED_FAILED` on any answer is read the same way.
- **An expired token is expected to look the same as a wrong one**: 401. The
  token page does not say what the caller sees, so this is **to measure**.
  The tool cannot tell "wrong", "expired" and "revoked" apart from a 401
  alone, and will not claim to.
- **A 401 cannot say which of email and token is wrong.** The check names the
  token, since that is the one that expires.
- **A mistyped site** is **to measure**: what a host that is not a Jira site
  answers is not in the documents read.
- **No automatic retry of a write.** Atlassian's advice is to retry only an
  idempotent request that came back with `Retry-After`. The connector keeps
  nothing between calls and must answer within a bounded time, so in v1 it
  retries nothing and tells the agent how long to wait.
- **Every request has a timeout.** A tool answers within 30 seconds whatever
  Jira does, and the health check within 10, so the per-request timeout is
  set under those with room for the tools that make two or three requests.
- **Results are small.** A tool's text stays under about 20 KB: searches and
  comment lists are paged and long descriptions are cut with a note saying so.
- **Times are written in UTC.** The connector is not told the person's time
  zone.
- **A person who reaches the internet only through a company proxy is not
  served** in v1: the connector is given no proxy setting.
- **Nothing a person supplied is echoed.** No tool result, error text or log
  line carries the email, the token or the header.

## The add-on's manifest, as planned

| Field | Plan |
|---|---|
| `id`, `name` | `jira`, "Jira". The public list allows another company's name and not its logo (ruled 2026-12-25), so the icon is a mark of this add-on's own. |
| `license` | MIT, unless the repository's owner says otherwise. |
| `author` | "APP(ideas)", `https://appideas.com`, to be confirmed. |
| `sites` | `atlassian.net` and `api.atlassian.com` |
| Tools | The twelve above, `check` among them and named as the health check. |
| A window | None: the first version is tools only (ruled 2026-12-25). |
| Setting wording | A description is shown only as a tooltip, and a title is used in the app's own sentences ("Cloud ID was refused"), so it stays the bare noun. Who needs a setting goes in the label of its help link, which is always on screen: the Cloud ID's reads "Find it (scoped tokens only)". |

## Open points

1. Whether "respond" is read rightly (above).
2. Whether the captured OpenAPI file may be in this public repository.
   Atlassian's terms have not been checked for it, so the copy whose checksum
   is above is kept in `.captures/`, which git ignores, and is not published.
   Atlassian replaces the file at its address, so a new download will not
   match the checksum.
3. The **to measure** items, which need a Jira site. Seven:
   1. a wrong token on an operation open to anonymous access;
   2. an expired token;
   3. a mistyped site. Seen once, on 2026-12-24, in a scratch copy of the
      app: a well-formed name under `atlassian.net` that is no one's site
      answered, and not as Jira, so the check read "Jira site was refused".
      Which status came back was not recorded;
   4. a scoped token missing a scope;
   5. a wrong Cloud ID;
   6. settled 2026-12-25: `create_issue` may name the project by key
      (`fields.project.key`);
   7. which scope names the token page offers for a token with scopes. The
      add-on's README gives the three names the OpenAPI file lists per
      operation.
4. A default query for "my work". The agent supplies JQL in v1. The one
   example in a tool description, `project = "PROJ" AND status = "To Do" ORDER
   BY updated DESC`, was held to Atlassian's documents on 2026-12-24, part by
   part: the OpenAPI file gives `project = SSP AND issuetype = Bug` and an
   `order by ... desc`, and the JQL fields page gives `status` by name with
   `=`, `updated` as a field, and quote marks round a value with a space.
   The whole query has not been run.
5. Whether the issue's web address (`https://<site>/browse/<key>`) is a
   documented form that a tool may return. Until checked, tools return the
   key alone.
6. Atlassian's words are changing. Its JQL page now says "work item" for issue
   and "space" for project, while the REST API still says issue and project.
   Decided 2026-12-25: a tool, argument or message says **space**, because
   Jira's screens do. JQL keeps `project =`, which that page says still works;
   it also says some new-word queries may not yet. **Issue** stays, and the
   add-on's README says it is a work item on screen. Whether people read
   "issue" easily is to be seen on the first real site.
7. Two ways to make the settings simpler, kept for if signing in at Atlassian
   (`docs/hosted-tools-design.md`) fails. Neither is built:
   - drop the Cloud ID field: when the site refuses the token, read the ID from
     `https://<site>.atlassian.net/_edge/tenant_info`, which Atlassian's
     support article on finding a Cloud ID gives, and try `api.atlassian.com`;
   - take any address copied from Jira as the site, keeping only its host and
     still refusing one that is not a single name under `atlassian.net`.
