// The Jira add-on's connector: a small program that gives agents twelve
// tools for Jira Cloud.
//
// It speaks MCP over stdin and stdout, one JSON-RPC message a line, and uses
// nothing but Node itself: no packages, no second file. Orchestratinator
// starts it as
//
//   node --permission --allow-fs-read=<this folder> --disallow-code-generation-from-strings connector.js
//
// It reads no file and writes none. It talks to two hosts and no other:
// the person's own <name>.atlassian.net, or api.atlassian.com when a Cloud
// ID is set. Every request is to Jira Cloud's documented REST API, version 3.
// It keeps nothing in memory from one call to the next.
'use strict';

const ID = 'jira';
const VERSION = '0.1.0';

// ---------------------------------------------------------------- settings
// These four come from addon.json's server.mcp_config.env. The email and
// the token are never written to stderr and never returned from a tool.

// The site may be pasted with https:// in front or a slash behind. It must
// be one name under atlassian.net: the token is sent nowhere else.
function siteHost(raw) {
  const name = String(raw || '').trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/+$/, '');
  return /^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/.test(name) ? name : '';
}

const SITE = siteHost(process.env.JIRA_SITE);
const EMAIL = String(process.env.JIRA_EMAIL || '').trim();
const TOKEN = String(process.env.JIRA_API_TOKEN || '').trim();
const CLOUD_ID = String(process.env.JIRA_CLOUD_ID || '').trim();
const CLOUD_ID_OK = /^[A-Za-z0-9-]{1,64}$/.test(CLOUD_ID);

// A token made with scopes must call api.atlassian.com with the site's
// Cloud ID. A token without scopes calls the site itself.
const HOST = CLOUD_ID ? 'api.atlassian.com' : SITE;
const BASE = CLOUD_ID ? `https://api.atlassian.com/ex/jira/${CLOUD_ID}` : `https://${SITE}`;

// A setting that cannot be right, found before anything is sent.
function settingFault() {
  if (!SITE) return { field: 'site', text: 'The Jira site setting must be a Jira Cloud address like your-team.atlassian.net.' };
  if (!EMAIL) return { field: 'email', text: 'The Email setting is empty.' };
  if (!TOKEN) return { field: 'api_token', text: 'The API token setting is empty.' };
  if (CLOUD_ID && !CLOUD_ID_OK) return { field: 'cloud_id', text: 'The Cloud ID setting has characters a Cloud ID never has.' };
  return null;
}

// ----------------------------------------------------------------- results
// A result is always text, since that is what an agent reads, and it stays
// under about 20 KB.
const RESULT_MAX = 20000;

function clip(text, max) {
  const s = String(text);
  return s.length <= max ? s : `${s.slice(0, max)}\n[Cut here: ${s.length - max} more characters.]`;
}

const result = (text, structured) => ({
  content: [{ type: 'text', text: clip(text, RESULT_MAX) }],
  // An agent handed both is shown only the structured part, so it says it all.
  ...(structured ? { structuredContent: { ...structured, message: text } } : {}),
});
const failure = (text) => ({ content: [{ type: 'text', text: clip(text, RESULT_MAX) }], isError: true });

// What went wrong, in words an agent can act on. `kind` is for the check.
class Fault extends Error {
  constructor(kind, text) {
    super(text);
    this.kind = kind;
  }
}

// ---------------------------------------------------------------- requests
// Every tool call has a time budget, and every request is cut off when the
// budget runs out, so a tool always answers.
const TOOL_BUDGET_MS = 25000;
const CHECK_BUDGET_MS = 8000;
const REQUEST_MAX_MS = 10000;

const newBudget = (ms) => ({ until: Date.now() + ms });

async function request(budget, method, path, query, body) {
  const left = budget.until - Date.now();
  if (left <= 0) throw new Fault('unreachable', `${HOST} took too long to answer.`);
  const url = new URL(BASE + path);
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const headers = {
    Authorization: `Basic ${Buffer.from(`${EMAIL}:${TOKEN}`, 'utf8').toString('base64')}`,
    Accept: 'application/json',
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  let text;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      // A redirect is never followed: Jira's API does not send one, and the
      // header above must not travel to wherever one points.
      redirect: 'manual',
      signal: AbortSignal.timeout(Math.min(left, REQUEST_MAX_MS)),
    });
    text = await response.text();
  } catch {
    throw new Fault('unreachable', `Could not reach ${HOST}.`);
  }
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }
  return { status: response.status, headers: response.headers, data };
}

// Jira's own words for a refused request: { errorMessages: [], errors: {} }.
function jiraWords(data) {
  if (!data || typeof data !== 'object') return '';
  const words = [];
  if (Array.isArray(data.errorMessages)) {
    for (const message of data.errorMessages) if (typeof message === 'string') words.push(message);
  }
  if (data.errors && typeof data.errors === 'object') {
    for (const [field, message] of Object.entries(data.errors)) if (typeof message === 'string') words.push(`${field}: ${message}`);
  }
  return clip(words.join(' '), 1500);
}

function tokenFault(headers) {
  const locked = /AUTHENTICATION_DENIED/i.test(headers.get('x-seraph-loginreason') || '');
  return new Fault('token', `Jira refused the email and API token. The token may be wrong, expired or revoked.${locked ? ' Jira may want a sign-in through a browser first.' : ''} A person has to fix this in the add-on's settings.`);
}

// Jira answers most requests as an anonymous visitor when the token is no
// good: a search finds nothing and an issue is "not found", with no word of
// the token. So an answer that found nothing, or refused the request, is not
// passed on until Jira has said who is asking. This one request has no anonymous answer.
async function signedIn(budget) {
  const me = await request(budget, 'GET', '/rest/api/3/myself');
  if (me.status === 401 || me.status === 403) throw tokenFault(me.headers);
  if (me.status === 429 || me.status >= 500) throw refuse(me, 'read its own account');
  if (me.status !== 200 || !me.data || typeof me.data.accountId !== 'string') throw new Fault('place', `${HOST} answered, but not as Jira's API does.`);
}

// Turns an answer that is not a success into a Fault. `doing` finishes the
// sentence "this account may not ..."; `missing` is what a 404 means here.
function refuse(response, doing, missing) {
  const { status, headers, data } = response;
  const words = jiraWords(data);
  if (status === 401) return tokenFault(headers);
  if (status === 429) {
    const wait = Number.parseInt(headers.get('retry-after') || '', 10);
    return new Fault('unreachable', `Jira is limiting requests.${Number.isFinite(wait) && wait >= 0 ? ` Try again in ${wait} seconds.` : ' Try again later.'}`);
  }
  if (status >= 500) return new Fault('unreachable', `Jira answered with an error of its own (${status}). Try again later.`);
  if (status >= 300 && status < 400) return new Fault('place', `${HOST} answered, but not as Jira's API does.`);
  if (status === 404) return new Fault('missing', missing || `Jira did not find that.${words ? ` It said: ${words}` : ''}`);
  if (status === 403) return new Fault('other', `Jira refused: this account may not ${doing}.${words ? ` It said: ${words}` : ''}`);
  if (status === 409) return new Fault('other', 'The issue changed while this was being sent. Read it again, then retry.');
  return new Fault('other', `Jira did not accept the request to ${doing} (${status}).${words ? ` It said: ${words}` : ''}`);
}

async function ask(budget, method, path, { query, body, doing, missing } = {}) {
  const response = await request(budget, method, path, query, body);
  // Jira may also say it in a header, beside an answer that looks like a success.
  if (/AUTHENTICATED_FAILED/i.test(response.headers.get('x-seraph-loginreason') || '')) throw tokenFault(response.headers);
  if ([400, 403, 404].includes(response.status)) await signedIn(budget);
  if (response.status < 200 || response.status >= 300) throw refuse(response, doing, missing);
  if (response.status !== 204 && (response.data === null || typeof response.data !== 'object')) {
    throw new Fault('place', `${HOST} answered, but not as Jira's API does.`);
  }
  return response.data;
}

// A space's key can be a word of JQL (OR, IN, NOT), and Jira refuses such a
// word bare. This puts quotation marks round a bare key in the plain cases:
// project = KEY, project != KEY, project in (KEY, ...), project not in (...).
// Anything already in quotation marks, a function, a number, EMPTY and NULL,
// and every other part of the query go to Jira as they were written.
const QUOTED = String.raw`"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'`;
const BARE_KEY = /^(?!(?:empty|null)$)[a-z][a-z0-9_]*$/i;
const PROJECT_IS = new RegExp(String.raw`${QUOTED}|(?<![\w.\]-])(project\s*!?=\s*)([a-z][a-z0-9_]*)(?=\s*(?:$|\)|&&|\|\||(?:and|or|order)\b))|(?<![\w.\]-])(project\s+(?:not\s+)?in\s*\()((?:${QUOTED}|[^"'()])*)(?=\))`, 'gi');
const LIST_PART = new RegExp(String.raw`${QUOTED}|[^,"']+`, 'g');
function quoteKeys(jql) {
  const quote = (word) => (BARE_KEY.test(word) ? `"${word}"` : word);
  return jql.replace(PROJECT_IS, (whole, is, key, within, list) => {
    if (is) return is + quote(key);
    if (within) return within + list.replace(LIST_PART, (part) => part.replace(part.trim(), () => quote(part.trim())));
    return whole;
  });
}

const issuePath = (issue) => `/rest/api/3/issue/${encodeURIComponent(issue)}`;
const notSeen = (issue) => `${issue} was not found on ${SITE}, or this account may not see it.`;

// With a Cloud ID the site's name is not in the address, so before anything
// is changed the connector asks Jira which site this is. A Cloud ID that
// belongs to another site stops here, with nothing written.
async function sameSite(budget) {
  if (!CLOUD_ID) return;
  const info = await ask(budget, 'GET', '/rest/api/3/serverInfo', { doing: 'read which Jira site this is' });
  let host;
  try { host = new URL(String(info.baseUrl)).hostname.toLowerCase(); } catch { host = ''; }
  if (host !== SITE) throw new Fault('cloud_id', `The Cloud ID setting belongs to a different Jira site than ${SITE}. Nothing was changed. A person has to fix this in the add-on's settings.`);
}

// -------------------------------------------------------------------- text
// Jira keeps descriptions and comments as Atlassian Document Format. Plain
// text goes in as one paragraph a line, and comes out with its formatting,
// mentions and attachments reduced to their text.
function toDocument(text) {
  const lines = String(text).split(/\r?\n/).map((line) => line.trimEnd()).filter((line) => line.trim() !== '');
  return { version: 1, type: 'doc', content: lines.map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] })) };
}

function fromDocument(node) {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string') return node;
  if (typeof node !== 'object') return '';
  if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
  if (node.type === 'hardBreak') return '\n';
  if (node.type === 'mention' || node.type === 'emoji' || node.type === 'status' || node.type === 'date') {
    const attrs = node.attrs || {};
    return String(attrs.text || attrs.shortName || attrs.timestamp || '');
  }
  const inside = Array.isArray(node.content) ? node.content.map(fromDocument).join('') : '';
  if (node.type === 'listItem') return `- ${inside.trim()}\n`;
  if (['paragraph', 'heading', 'codeBlock', 'blockquote', 'tableRow', 'rule'].includes(node.type)) return `${inside.trimEnd()}\n`;
  if (node.type === 'tableCell' || node.type === 'tableHeader') return `${inside.trim()} | `;
  return inside;
}

const documentText = (node) => fromDocument(node).replace(/\n{3,}/g, '\n\n').trim();

// Jira writes times with the site's own offset. They are given in UTC.
function utc(value) {
  const at = new Date(String(value || ''));
  return Number.isNaN(at.getTime()) ? String(value || 'unknown') : `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

const named = (thing, otherwise) => (thing && typeof thing === 'object' && (thing.displayName || thing.name)) || otherwise;

// ------------------------------------------------------------------- tools
// The names here are the ones addon.json lists in server.tools; the two
// lists must be equal. A person sees a tool's name and its arguments when
// an agent asks to use it, so both are plain words. That line is cut at 300
// characters, so each tool lists its short arguments first and its long
// text last: what is being changed is read before how.

const ISSUE = { type: 'string', description: 'The issue\'s key, like PROJ-123.', pattern: '^[A-Za-z][A-Za-z0-9_]*-[0-9]+$', maxLength: 80 };
// Jira's own screens say "space" for what its API and its query language
// still call a project. People read "space"; Jira is sent "project".
const SPACE = { type: 'string', description: 'The key of the space (Jira\'s API calls it a project), like PROJ.', pattern: '^[A-Za-z][A-Za-z0-9_]*$', maxLength: 50 };
const TEXT = (description, maxLength) => ({ type: 'string', description, minLength: 1, maxLength });
const LABELS = (description) => ({ type: 'array', description, items: { type: 'string', pattern: '^\\S+$', maxLength: 255 }, maxItems: 20 });
const schema = (properties, required) => ({ type: 'object', properties, required: required || [], additionalProperties: false });
const READS = { readOnlyHint: true };

const TOOLS = [
  {
    name: 'check',
    description: 'Say whether the add-on can reach Jira with its settings, and as which account.',
    inputSchema: schema({}),
    annotations: READS,
  },
  {
    name: 'search_issues',
    description: 'Find issues with a JQL query. Jira needs a query that narrows the search, such as a space, an assignee or a status: one that only sorts is refused. Returns each issue\'s key, summary, status, type, priority, assignee and last update. An issue created or changed a moment ago may not show yet.',
    inputSchema: schema({
      jql: TEXT('The JQL query. A space is called project in it, like: project = "PROJ" AND status = "To Do" ORDER BY updated DESC. Always put a key or a name in quotation marks: some, such as OR, are words of JQL itself and are refused without them.', 4000),
      max_results: { type: 'integer', description: 'How many issues to return, 1 to 50. 20 when left out.', minimum: 1, maximum: 50 },
      next_page_token: TEXT('For the next page: the token the page before returned.', 2000),
    }, ['jql']),
    annotations: READS,
  },
  {
    name: 'get_issue',
    description: 'Read one issue: summary, description, status, type, priority, assignee, reporter, labels, parent and dates.',
    inputSchema: schema({ issue: ISSUE }, ['issue']),
    annotations: READS,
  },
  {
    name: 'list_comments',
    description: 'Read the comments on an issue, newest first.',
    inputSchema: schema({
      issue: ISSUE,
      max_results: { type: 'integer', description: 'How many comments to return, 1 to 50. 20 when left out.', minimum: 1, maximum: 50 },
      start_at: { type: 'integer', description: 'How many of the newest comments to skip. 0 when left out.', minimum: 0, maximum: 100000 },
    }, ['issue']),
    annotations: READS,
  },
  {
    name: 'list_spaces',
    description: 'List the Jira spaces (once called projects) this account can see, with their keys.',
    inputSchema: schema({ query: TEXT('Only spaces whose name or key contains this text.', 200) }),
    annotations: READS,
  },
  {
    name: 'list_issue_types',
    description: 'List the kinds of issue that can be created in a space, such as Bug or Task.',
    inputSchema: schema({ space: SPACE }, ['space']),
    annotations: READS,
  },
  {
    name: 'list_transitions',
    description: 'List the moves open for an issue from its present status, and the status each leads to.',
    inputSchema: schema({ issue: ISSUE }, ['issue']),
    annotations: READS,
  },
  {
    name: 'create_issue',
    description: 'File a new issue in a space. Use list_issue_types for the kinds a space takes. A space may require more fields than these; Jira then names them.',
    inputSchema: schema({
      space: SPACE,
      issue_type: TEXT('The kind of issue by name, like Bug or Task.', 100),
      summary: TEXT('The one-line title.', 255),
      parent: { ...ISSUE, description: 'The key of the issue this one belongs under, like PROJ-100.' },
      labels: LABELS('Labels to put on it. A label has no spaces.'),
      description: TEXT('The body, as plain text. Each line becomes a paragraph.', 30000),
    }, ['space', 'issue_type', 'summary']),
  },
  {
    name: 'add_comment',
    description: 'Add a comment to an issue. Everyone who can see the issue can read it.',
    inputSchema: schema({ issue: ISSUE, body: TEXT('The comment, as plain text. Each line becomes a paragraph.', 30000) }, ['issue', 'body']),
  },
  {
    name: 'edit_issue',
    description: 'Change an issue\'s summary, description or labels. A new description replaces the whole old one, and the formatting the old one had is lost. Jira emails the issue\'s watchers.',
    inputSchema: schema({
      issue: ISSUE,
      summary: TEXT('The new one-line title.', 255),
      add_labels: LABELS('Labels to add.'),
      remove_labels: LABELS('Labels to take off.'),
      description: TEXT('The new body, as plain text. It replaces the old one.', 30000),
    }, ['issue']),
    annotations: { readOnlyHint: false, destructiveHint: true },
  },
  {
    name: 'assign_issue',
    description: 'Give an issue to someone: to the account this add-on uses, to nobody, or to another person by their Atlassian account id.',
    inputSchema: schema({
      issue: ISSUE,
      assignee: { type: 'string', description: '"me" for the account this add-on uses, "unassigned" for nobody, or an Atlassian account id.', pattern: '^[A-Za-z0-9:_-]+$', maxLength: 128 },
    }, ['issue', 'assignee']),
  },
  {
    name: 'transition_issue',
    description: 'Move an issue to another status by one of the moves list_transitions shows for it.',
    inputSchema: schema({ issue: ISSUE, transition: TEXT('The move\'s name exactly as list_transitions shows it, like Start Progress.', 200) }, ['issue', 'transition']),
  },
];

// Holds the arguments to the tool's own schema, so a misspelt argument is
// said and not silently dropped. Returns what is wrong, or '' for nothing.
function argumentFault(tool, args) {
  const { properties, required } = tool.inputSchema;
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return `${tool.name} takes its arguments as an object.`;
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(properties, key)) {
      const known = Object.keys(properties);
      return `${tool.name} has no argument "${clip(key, 60)}". ${known.length ? `It takes: ${known.join(', ')}.` : 'It takes none.'}`;
    }
  }
  for (const key of required) if (args[key] === undefined || args[key] === null) return `${tool.name} needs ${key}.`;
  for (const [key, rule] of Object.entries(properties)) {
    const value = args[key];
    if (value === undefined || value === null) continue;
    const values = rule.type === 'array' ? value : [value];
    const each = rule.type === 'array' ? rule.items : rule;
    if (!Array.isArray(values)) return `${key} must be a list.`;
    if (rule.maxItems !== undefined && values.length > rule.maxItems) return `${key} takes ${rule.maxItems} entries at most.`;
    for (const one of values) {
      if (each.type === 'integer') {
        if (!Number.isInteger(one) || one < each.minimum || one > each.maximum) return `${key} must be a whole number from ${each.minimum} to ${each.maximum}.`;
      } else {
        if (typeof one !== 'string') return `${key} must be text.`;
        if (each.minLength && one.trim().length < each.minLength) return `${key} is empty.`;
        if (one.length > each.maxLength) return `${key} is longer than ${each.maxLength} characters.`;
        if (each.pattern && !new RegExp(each.pattern).test(one)) return `${key} does not look right: ${rule.description}`;
      }
    }
  }
  return '';
}

const issueLine = (issue) => {
  const f = issue.fields || {};
  return `${issue.key}  [${named(f.status, 'no status')}]  ${f.summary || '(no summary)'}  (${named(f.issuetype, 'no type')}, ${named(f.priority, 'no priority')}, ${f.assignee ? `assigned to ${named(f.assignee, 'someone')}` : 'unassigned'}, updated ${utc(f.updated)})`;
};

// One way to find a thing by the name a person gave: exactly one match, or
// an error that lists what is on offer. Nothing is ever picked by position.
function byName(list, wanted, nameOf, kind, where) {
  const want = wanted.trim().toLowerCase();
  const found = list.filter((item) => String(nameOf(item) || '').trim().toLowerCase() === want);
  if (found.length === 1) return found[0];
  const offer = list.map((item) => String(nameOf(item) || '')).filter(Boolean).join(', ') || 'none';
  throw new Fault('other', `${found.length ? `More than one ${kind} is` : `No ${kind} is`} called "${wanted.trim()}" ${where}. On offer: ${offer}.`);
}

async function transitionsOf(budget, issue, withFields) {
  const data = await ask(budget, 'GET', `${issuePath(issue)}/transitions`, {
    query: withFields ? { expand: 'transitions.fields' } : {},
    doing: `read the moves open for ${issue}`,
    missing: notSeen(issue),
  });
  return Array.isArray(data.transitions) ? data.transitions : [];
}

const RUN = {
  // The check: no arguments, one line of text, and a status the board draws.
  // refused names the setting to fix; unreachable names the host.
  async check() {
    const refused = (field, text) => result(text, { status: 'refused', field });
    const bad = settingFault();
    if (bad) return refused(bad.field, bad.text);
    const place = CLOUD_ID ? 'cloud_id' : 'site';
    const notJira = () => refused(place, CLOUD_ID ? 'Jira did not know the Cloud ID.' : `${SITE} answered, but not as a Jira site.`);
    const budget = newBudget(CHECK_BUDGET_MS);
    try {
      const me = await request(budget, 'GET', '/rest/api/3/myself');
      if (me.status === 401 || me.status === 403) return refused('api_token', 'Jira refused the email and API token.');
      if (me.status === 429 || me.status >= 500) return result(`${HOST} is not answering requests just now.`, { status: 'unreachable', host: HOST });
      if (me.status !== 200 || !me.data || typeof me.data.accountId !== 'string') return notJira();
      await sameSite(budget);
      return result(`Connected to ${SITE} as ${named(me.data, 'an account with no name')}.`, { status: 'ok' });
    } catch (fault) {
      if (!(fault instanceof Fault)) throw fault;
      if (fault.kind === 'unreachable') return result(fault.message, { status: 'unreachable', host: HOST });
      if (fault.kind === 'token') return refused('api_token', 'Jira refused the email and API token.');
      if (fault.kind === 'cloud_id') return refused('cloud_id', `The Cloud ID belongs to a different Jira site than ${SITE}.`);
      return notJira();
    }
  },

  async search_issues(args, budget) {
    const data = await ask(budget, 'POST', '/rest/api/3/search/jql', {
      body: {
        jql: quoteKeys(args.jql),
        maxResults: args.max_results || 20,
        fields: ['summary', 'status', 'issuetype', 'priority', 'assignee', 'updated'],
        ...(args.next_page_token ? { nextPageToken: args.next_page_token } : {}),
      },
      doing: 'search for issues',
    });
    const issues = Array.isArray(data.issues) ? data.issues : [];
    if (!issues.length) await signedIn(budget);
    const lines = issues.map(issueLine);
    const more = typeof data.nextPageToken === 'string' && data.nextPageToken && data.isLast !== true;
    lines.unshift(`${issues.length === 0 ? 'No issues' : issues.length === 1 ? '1 issue' : `${issues.length} issues`} on ${SITE}${more ? ', and there are more' : ''}.`);
    if (more) lines.push(`For the next page, send the same jql with next_page_token: ${data.nextPageToken}`);
    return result(lines.join('\n'));
  },

  async get_issue(args, budget) {
    const data = await ask(budget, 'GET', issuePath(args.issue), {
      query: { fields: 'summary,description,status,issuetype,priority,assignee,reporter,labels,parent,created,updated' },
      doing: `read ${args.issue}`,
      missing: notSeen(args.issue),
    });
    const f = data.fields || {};
    const lines = [
      `${data.key || args.issue} on ${SITE}`,
      `Summary: ${f.summary || '(none)'}`,
      `Status: ${named(f.status, 'none')}`,
      `Type: ${named(f.issuetype, 'none')}`,
      `Priority: ${named(f.priority, 'none')}`,
      `Assignee: ${f.assignee ? named(f.assignee, 'someone') : 'unassigned'}`,
      `Reporter: ${f.reporter ? named(f.reporter, 'someone') : 'none'}`,
      `Labels: ${Array.isArray(f.labels) && f.labels.length ? f.labels.join(', ') : 'none'}`,
    ];
    if (f.parent && f.parent.key) lines.push(`Parent: ${f.parent.key}`);
    lines.push(`Created: ${utc(f.created)}`, `Updated: ${utc(f.updated)}`, '', 'Description:', clip(documentText(f.description) || '(none)', 14000));
    return result(lines.join('\n'));
  },

  async list_comments(args, budget) {
    const data = await ask(budget, 'GET', `${issuePath(args.issue)}/comment`, {
      query: { orderBy: '-created', startAt: args.start_at || 0, maxResults: args.max_results || 20 },
      doing: `read the comments on ${args.issue}`,
      missing: notSeen(args.issue),
    });
    const comments = Array.isArray(data.comments) ? data.comments : [];
    const total = Number.isInteger(data.total) ? data.total : comments.length;
    const lines = [`${comments.length} of ${total} comments on ${args.issue}, newest first.`];
    for (const comment of comments) {
      lines.push('', `Comment ${comment.id} by ${named(comment.author, 'someone')}, ${utc(comment.created)}:`, clip(documentText(comment.body) || '(empty)', 2000));
    }
    return result(lines.join('\n'));
  },

  async list_spaces(args, budget) {
    const data = await ask(budget, 'GET', '/rest/api/3/project/search', {
      query: { maxResults: 50, orderBy: 'key', ...(args.query ? { query: args.query } : {}) },
      doing: 'list spaces',
    });
    const spaces = Array.isArray(data.values) ? data.values : [];
    if (!spaces.length) await signedIn(budget);
    const lines = spaces.map((space) => `${space.key}  ${space.name || ''}`);
    lines.unshift(`${spaces.length} ${spaces.length === 1 ? 'space' : 'spaces'} on ${SITE}${data.isLast === false ? ', and there are more: narrow it with query' : ''}.`);
    return result(lines.join('\n'));
  },

  async list_issue_types(args, budget) {
    const types = await issueTypesOf(budget, args.space);
    const lines = types.map((type) => `${type.name}${type.subtask ? '  (a subtask: needs a parent)' : ''}`);
    lines.unshift(`${types.length} ${types.length === 1 ? 'kind' : 'kinds'} of issue can be created in ${args.space}.`);
    return result(lines.join('\n'));
  },

  async list_transitions(args, budget) {
    const transitions = await transitionsOf(budget, args.issue, false);
    if (!transitions.length) return result(`No moves are open for ${args.issue} to this account from its present status.`);
    const lines = transitions.map((t) => `${t.name}  ->  ${named(t.to, 'an unnamed status')}${t.isAvailable === false ? '  (not available now)' : ''}`);
    lines.unshift(`${transitions.length} ${transitions.length === 1 ? 'move is' : 'moves are'} open for ${args.issue}. Name, then the status it leads to:`);
    return result(lines.join('\n'));
  },

  async create_issue(args, budget) {
    await sameSite(budget);
    const types = await issueTypesOf(budget, args.space);
    const type = byName(types, args.issue_type, (t) => t.name, 'kind of issue', `in ${args.space}`);
    const fields = { project: { key: args.space }, issuetype: { id: String(type.id) }, summary: args.summary.trim() };
    if (args.description) fields.description = toDocument(args.description);
    if (args.labels && args.labels.length) fields.labels = args.labels;
    if (args.parent) fields.parent = { key: args.parent };
    const made = await ask(budget, 'POST', '/rest/api/3/issue', {
      body: { fields },
      doing: `create an issue in ${args.space}`,
      missing: `Space ${args.space} was not found on ${SITE}, or this account may not see it.`,
    });
    return result(`Created ${made.key} (${type.name}) in ${args.space} on ${SITE}.`);
  },

  async add_comment(args, budget) {
    await sameSite(budget);
    const made = await ask(budget, 'POST', `${issuePath(args.issue)}/comment`, {
      body: { body: toDocument(args.body) },
      doing: `comment on ${args.issue}`,
      missing: notSeen(args.issue),
    });
    return result(`Added comment ${made.id} to ${args.issue} on ${SITE}.`);
  },

  async edit_issue(args, budget) {
    const fields = {};
    const changed = [];
    if (args.summary) { fields.summary = args.summary.trim(); changed.push('summary'); }
    if (args.description) { fields.description = toDocument(args.description); changed.push('description'); }
    const labels = [...(args.add_labels || []).map((add) => ({ add })), ...(args.remove_labels || []).map((remove) => ({ remove }))];
    if (labels.length) changed.push('labels');
    if (!changed.length) return failure('edit_issue needs at least one of summary, description, add_labels and remove_labels.');
    await sameSite(budget);
    await ask(budget, 'PUT', issuePath(args.issue), {
      body: { fields, ...(labels.length ? { update: { labels } } : {}) },
      doing: `edit ${args.issue}`,
      missing: notSeen(args.issue),
    });
    return result(`Changed the ${changed.join(', ')} of ${args.issue} on ${SITE}.`);
  },

  async assign_issue(args, budget) {
    await sameSite(budget);
    let accountId = args.assignee;
    let who = `account ${args.assignee}`;
    if (args.assignee === 'unassigned') {
      accountId = null;
      who = 'nobody';
    } else if (args.assignee === 'me') {
      const me = await ask(budget, 'GET', '/rest/api/3/myself', { doing: 'read its own account' });
      if (typeof me.accountId !== 'string') throw new Fault('place', `${HOST} answered, but not as Jira's API does.`);
      accountId = me.accountId;
      who = `${named(me, 'the account this add-on uses')} (the account this add-on uses)`;
    }
    await ask(budget, 'PUT', `${issuePath(args.issue)}/assignee`, {
      body: { accountId },
      doing: `assign ${args.issue}`,
      missing: notSeen(args.issue),
    });
    return result(`${args.issue} on ${SITE} is now assigned to ${who}.`);
  },

  async transition_issue(args, budget) {
    await sameSite(budget);
    const transitions = await transitionsOf(budget, args.issue, true);
    const move = byName(transitions, args.transition, (t) => t.name, 'move', `for ${args.issue} from its present status`);
    if (move.isAvailable === false) throw new Fault('other', `"${move.name}" is not available for ${args.issue} now.`);
    // A move whose screen has a field that must be filled is left alone:
    // this tool sends no fields.
    const needed = Object.values(move.fields && typeof move.fields === 'object' ? move.fields : {})
      .filter((field) => field && field.required === true && field.hasDefaultValue !== true)
      .map((field) => field.name || field.key || 'a field');
    if (needed.length) throw new Fault('other', `"${move.name}" needs ${needed.join(', ')} filled in, which this tool cannot do. Nothing was changed. A person can make this move in Jira.`);
    await ask(budget, 'POST', `${issuePath(args.issue)}/transitions`, {
      body: { transition: { id: String(move.id) } },
      doing: `move ${args.issue}`,
      missing: notSeen(args.issue),
    });
    try {
      const now = await ask(budget, 'GET', issuePath(args.issue), { query: { fields: 'status' }, doing: `read ${args.issue}`, missing: notSeen(args.issue) });
      return result(`${args.issue} on ${SITE} is now ${named((now.fields || {}).status, 'in a status with no name')}.`);
    } catch (fault) {
      if (!(fault instanceof Fault)) throw fault;
      return result(`Moved ${args.issue} on ${SITE} with "${move.name}". Its new status could not be read back.`);
    }
  },
};

// The kinds of issue a space takes. Jira gives them a page at a time.
async function issueTypesOf(budget, space) {
  const types = [];
  for (let page = 0; page < 4; page += 1) {
    const data = await ask(budget, 'GET', `/rest/api/3/issue/createmeta/${encodeURIComponent(space)}/issuetypes`, {
      query: { startAt: types.length, maxResults: 50 },
      doing: `read the kinds of issue in ${space}`,
      missing: `Space ${space} was not found on ${SITE}, or this account may not see it.`,
    });
    const got = Array.isArray(data.issueTypes) ? data.issueTypes : [];
    types.push(...got);
    if (!got.length || !Number.isInteger(data.total) || types.length >= data.total) break;
  }
  return types;
}

async function call(name, args) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return null;
  const wrong = argumentFault(tool, args);
  if (wrong) return failure(wrong);
  if (name === 'check') return RUN.check();
  const bad = settingFault();
  if (bad) return failure(`${bad.text} A person has to fix this in the add-on's settings.`);
  try {
    return await RUN[name](args, newBudget(TOOL_BUDGET_MS));
  } catch (fault) {
    if (fault instanceof Fault) return failure(fault.message);
    throw fault;
  }
}

// ---------------------------------------------------------------- protocol
const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

function receive(line) {
  let m;
  try { m = JSON.parse(line); } catch { return; }
  // No id: a notification (notifications/initialized). Nothing is answered.
  if (!m || typeof m !== 'object' || m.id === undefined || m.id === null) return;
  const answer = (value) => send({ jsonrpc: '2.0', id: m.id, result: value });
  const refuseRequest = (code, message) => send({ jsonrpc: '2.0', id: m.id, error: { code, message } });
  if (m.method === 'initialize') {
    // The version asked for when this connector knows it, else its newest.
    const asked = m.params && m.params.protocolVersion;
    answer({ protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: ID, version: VERSION } });
  } else if (m.method === 'ping') {
    answer({});
  } else if (m.method === 'tools/list') {
    answer({ tools: TOOLS });
  } else if (m.method === 'tools/call') {
    const params = m.params && typeof m.params === 'object' ? m.params : {};
    // Several calls can be open at once: each is answered by its own id.
    call(params.name, params.arguments === undefined ? {} : params.arguments).then(
      (out) => (out ? answer(out) : refuseRequest(-32602, `Unknown tool: ${clip(String(params.name), 60)}`)),
      (fault) => {
        // Only the kind of fault is written: a message could hold a setting.
        process.stderr.write(`jira: ${clip(String(params.name), 60)} stopped on an unexpected ${fault && fault.name ? fault.name : 'fault'}\n`);
        answer(failure('The Jira add-on hit a fault of its own. Nothing more is known; try again.'));
      },
    );
  } else {
    // A request it does not know gets an error, not silence.
    refuseRequest(-32601, `Method not found: ${clip(String(m.method), 60)}`);
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;
  for (let at = buffer.indexOf('\n'); at >= 0; at = buffer.indexOf('\n')) {
    const line = buffer.slice(0, at).trim();
    buffer = buffer.slice(at + 1);
    if (line) receive(line);
  }
});
// It ends when its input closes, and when it is asked to.
process.stdin.on('end', () => process.exit(0));
process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
