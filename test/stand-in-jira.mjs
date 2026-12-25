// A stand-in for Jira Cloud's REST API v3, for the tests. It answers on this
// computer only, in the shapes Atlassian's OpenAPI file gives for each
// operation (see docs/jira-tools-design.md for the file and its checksum).
// It is not Jira: what a real site does where the documents are silent is
// listed in that note as "to measure".
import http from 'node:http';

export const PORT = Number(process.env.JIRA_STAND_IN_PORT) || 47311;
export const EMAIL = 'agent@example.com';
export const TOKEN = 'stand-in-token-3f9a7c';
export const CLOUD_ID = '11111111-2222-3333-4444-555555555555';
export const OTHER_CLOUD_ID = '99999999-8888-7777-6666-555555555555';

const ME = { accountId: '5f0000000000000000000001', accountType: 'atlassian', active: true, displayName: 'Robin Example', emailAddress: EMAIL };
const doc = (...lines) => ({ type: 'doc', version: 1, content: lines.map((text) => ({ type: 'paragraph', content: [{ type: 'text', text }] })) });

const freshIssues = () => ({
  'EX-1': {
    id: '10001',
    key: 'EX-1',
    fields: {
      summary: 'Login fails after password reset',
      description: {
        type: 'doc',
        version: 1,
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Steps to reproduce:' }] },
          { type: 'bulletList', content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Reset the password' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Sign in' }, { type: 'hardBreak' }, { type: 'text', text: 'with the new one' }] }] },
          ] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Seen by ' }, { type: 'mention', attrs: { id: 'x', text: '@Sam Sample' } }] },
        ],
      },
      status: { id: '1', name: 'To Do' },
      issuetype: { id: '1', name: 'Bug', subtask: false },
      priority: { id: '2', name: 'High' },
      assignee: null,
      reporter: { accountId: '5f0000000000000000000002', displayName: 'Sam Sample' },
      labels: ['login'],
      created: '2026-12-01T09:15:00.000+1100',
      updated: '2026-12-02T10:30:00.000+1100',
    },
    comments: [
      { id: '20001', author: { displayName: 'Sam Sample' }, body: doc('First comment.'), created: '2026-12-01T10:00:00.000+1100' },
      { id: '20002', author: { displayName: 'Robin Example' }, body: doc('Second comment.', 'On two lines.'), created: '2026-12-02T10:00:00.000+1100' },
    ],
  },
  'EX-2': {
    id: '10002',
    key: 'EX-2',
    fields: {
      summary: 'Write the release notes',
      description: null,
      status: { id: '3', name: 'In Progress' },
      issuetype: { id: '2', name: 'Task', subtask: false },
      priority: { id: '3', name: 'Medium' },
      assignee: { accountId: ME.accountId, displayName: ME.displayName },
      reporter: { accountId: ME.accountId, displayName: ME.displayName },
      labels: [],
      created: '2026-12-03T00:00:00.000+0000',
      updated: '2026-12-03T00:00:00.000+0000',
    },
    comments: [],
  },
  'EX-3': {
    id: '10003',
    key: 'EX-3',
    fields: {
      summary: 'A very long one',
      description: doc('x'.repeat(40000)),
      status: { id: '1', name: 'To Do' },
      issuetype: { id: '2', name: 'Task', subtask: false },
      priority: null,
      assignee: null,
      reporter: null,
      labels: [],
      created: '2026-12-04T00:00:00.000+0000',
      updated: '2026-12-04T00:00:00.000+0000',
    },
    comments: [],
  },
});

const ISSUE_TYPES = {
  EX: [{ id: '1', name: 'Bug', subtask: false }, { id: '2', name: 'Task', subtask: false }, { id: '5', name: 'Sub-task', subtask: true }],
  // A project that requires a priority, to see Jira's own words come through.
  REQ: [{ id: '2', name: 'Task', subtask: false }],
  // A project with two kinds of the same name.
  DUP: [{ id: '7', name: 'Task', subtask: false }, { id: '8', name: 'task', subtask: false }],
};

const TRANSITIONS = {
  'To Do': [
    { id: '11', name: 'Start Progress', hasScreen: false, isAvailable: true, to: { id: '3', name: 'In Progress' }, fields: {} },
    { id: '31', name: 'Resolve', hasScreen: true, isAvailable: true, to: { id: '5', name: 'Done' }, fields: { resolution: { required: true, hasDefaultValue: false, name: 'Resolution', key: 'resolution' } } },
    { id: '41', name: 'Escalate', hasScreen: false, isAvailable: false, to: { id: '9', name: 'Escalated' }, fields: {} },
  ],
  'In Progress': [{ id: '21', name: 'Stop Progress', hasScreen: false, isAvailable: true, to: { id: '1', name: 'To Do' }, fields: {} }],
};

const SITES = { 'good.atlassian.net': CLOUD_ID, 'other.atlassian.net': OTHER_CLOUD_ID };
const notSeen = { errorMessages: ['Issue does not exist or you do not have permission to see it.'], errors: {} };

export function startStandIn() {
  const state = { issues: freshIssues(), requests: [], nextIssue: 4, nextComment: 20003 };

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const url = new URL(req.url, 'http://stand-in');
      const [, scheme, host, ...rest] = url.pathname.split('/');
      let path = `/${rest.join('/')}`;
      const text = Buffer.concat(chunks).toString('utf8');
      const body = text ? JSON.parse(text) : undefined;
      const entry = { method: req.method, scheme, host, path, query: Object.fromEntries(url.searchParams), body, authorization: req.headers.authorization || '' };
      state.requests.push(entry);
      const send = (status, data, headers = {}) => {
        res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
        res.end(data === undefined ? '' : JSON.stringify(data));
      };

      // Hosts that are not a working Jira site.
      if (host === 'notjira.atlassian.net') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body>Your site was not found.</body></html>');
        return;
      }
      if (host === 'moved.atlassian.net') return send(302, undefined, { Location: `http://127.0.0.1:${PORT}/https/elsewhere.example/landing` });
      if (host === 'limited.atlassian.net') return send(429, { errorMessages: ['Rate limit exceeded.'] }, { 'Retry-After': '30' });
      if (host === 'broken.atlassian.net') return send(503, undefined);
      if (host === 'slow.atlassian.net') return undefined;

      // Which site is being asked for.
      let site = host;
      if (host === 'api.atlassian.com') {
        const match = /^\/ex\/jira\/([^/]+)(\/.*)$/.exec(path);
        site = match ? Object.keys(SITES).find((name) => SITES[name] === match[1]) : undefined;
        if (!site) return send(404, { code: 404, message: 'No message available' });
        path = match[2];
        entry.path = path;
        entry.site = site;
      } else if (!Object.hasOwn(SITES, host)) {
        return send(404, undefined);
      }

      const expected = `Basic ${Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64')}`;
      if (req.headers.authorization !== expected) {
        const sentToken = (token) => req.headers.authorization === `Basic ${Buffer.from(`${EMAIL}:${token}`).toString('base64')}`;
        if (sentToken('locked-out')) return send(401, undefined, { 'X-Seraph-LoginReason': 'AUTHENTICATION_DENIED' });
        // What Atlassian documents for operations open to anonymous access:
        // a request that is not signed in is answered as an anonymous
        // visitor, who on most sites may see nothing.
        const anonymous = /^\/rest\/api\/3/.test(path) && path !== '/rest/api/3/myself';
        const said = sentToken('refused-by-header') ? { 'X-Seraph-LoginReason': 'AUTHENTICATED_FAILED' } : {};
        // A guess: a query that names a space the visitor may not see is a 400.
        if (sentToken('refused-by-400') && path.endsWith('/search/jql')) return send(400, { errorMessages: ["The value 'EX' does not exist for the field 'project'."], errors: {} });
        if (anonymous && path.endsWith('/search/jql')) return send(200, { issues: [], isLast: true }, said);
        if (anonymous && path.endsWith('/project/search')) return send(200, { values: [], isLast: true, total: 0 }, said);
        if (anonymous && /\/issue\//.test(path)) return send(404, notSeen, said);
        return send(401, undefined);
      }

      const api = path.replace(/^\/rest\/api\/3/, '');
      if (api === path) return send(404, undefined);
      const issueMatch = /^\/issue\/([^/]+)(\/[a-z]+)?$/.exec(api);

      if (req.method === 'GET' && api === '/myself') return send(200, ME);
      if (req.method === 'GET' && api === '/serverInfo') return send(200, { baseUrl: `https://${site}`, deploymentType: 'Cloud', serverTitle: 'Stand-in' });

      if (req.method === 'POST' && api === '/search/jql') {
        if (/^\s*order by/i.test(body.jql)) return send(400, { errorMessages: ['Unbounded JQL queries are not allowed here. Please add a search restriction to your query.'], errors: {} });
        // Seen on a real site on 2026-12-25, in these words, for a space whose key is OR.
        // The rule for the other words, and inside a list, is taken to be the same.
        const blanked = body.jql.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (text) => '_'.repeat(text.length));
        const reserved = /(?:=\s*|\bin\s*\((?:[^()]*,)?\s*)(OR|AND|NOT|IN)\b/i.exec(blanked);
        if (reserved) return send(400, { errorMessages: [`Error in JQL Query: Expecting either a value, list or function but got '${reserved[1]}'. You must surround '${reserved[1]}' in quotation marks to use it as a value. (line 1, character ${reserved.index + reserved[0].length - reserved[1].length + 1})`], errors: {} });
        const all = Object.values(state.issues);
        const size = body.maxResults || 50;
        const from = body.nextPageToken ? Number(body.nextPageToken.replace('page-', '')) : 0;
        const page = all.slice(from, from + size).map((issue) => ({
          id: issue.id,
          key: issue.key,
          fields: Object.fromEntries((body.fields || []).map((name) => [name, issue.fields[name]])),
        }));
        const isLast = from + size >= all.length;
        return send(200, { issues: page, isLast, ...(isLast ? {} : { nextPageToken: `page-${from + size}` }) });
      }

      if (req.method === 'GET' && api === '/project/search') {
        const values = [{ id: '1', key: 'EX', name: 'Example' }, { id: '2', key: 'REQ', name: 'Requests' }]
          .filter((project) => !url.searchParams.get('query') || `${project.key} ${project.name}`.toLowerCase().includes(url.searchParams.get('query').toLowerCase()));
        return send(200, { values, isLast: true, total: values.length, startAt: 0, maxResults: 50 });
      }

      const metaMatch = /^\/issue\/createmeta\/([^/]+)\/issuetypes$/.exec(api);
      if (req.method === 'GET' && metaMatch) {
        const types = ISSUE_TYPES[decodeURIComponent(metaMatch[1])];
        if (!types) return send(404, { errorMessages: ['No project could be found with that key.'], errors: {} });
        return send(200, { issueTypes: types, startAt: 0, maxResults: 50, total: types.length });
      }

      if (req.method === 'POST' && api === '/issue') {
        const fields = body.fields || {};
        const project = fields.project && fields.project.key;
        if (!ISSUE_TYPES[project]) return send(400, { errorMessages: [], errors: { project: 'Specify a valid project ID or key' } });
        if (project === 'REQ' && !fields.priority) return send(400, { errorMessages: [], errors: { priority: 'Priority is required.' } });
        const type = ISSUE_TYPES[project].find((one) => one.id === (fields.issuetype && fields.issuetype.id));
        if (!type) return send(400, { errorMessages: [], errors: { issuetype: 'Specify an issue type' } });
        const key = `${project}-${state.nextIssue}`;
        state.nextIssue += 1;
        state.issues[key] = { id: `1${key.length}000`, key, fields: { ...fields, status: { id: '1', name: 'To Do' }, issuetype: type, assignee: null }, comments: [] };
        return send(201, { id: state.issues[key].id, key, self: `https://${site}/rest/api/3/issue/${state.issues[key].id}` });
      }

      if (issueMatch) {
        const issue = state.issues[decodeURIComponent(issueMatch[1])];
        const part = issueMatch[2] || '';
        if (!issue) return send(404, notSeen);
        if (req.method === 'GET' && part === '') {
          const names = (url.searchParams.get('fields') || '').split(',').filter(Boolean);
          return send(200, { id: issue.id, key: issue.key, fields: Object.fromEntries(names.map((name) => [name, issue.fields[name] === undefined ? null : issue.fields[name]])) });
        }
        if (req.method === 'PUT' && part === '') {
          Object.assign(issue.fields, body.fields || {});
          for (const change of (body.update && body.update.labels) || []) {
            if (change.add) issue.fields.labels = [...new Set([...issue.fields.labels, change.add])];
            if (change.remove) issue.fields.labels = issue.fields.labels.filter((label) => label !== change.remove);
          }
          return send(204);
        }
        if (req.method === 'GET' && part === '/comment') {
          const newest = [...issue.comments].reverse();
          const startAt = Number(url.searchParams.get('startAt') || 0);
          const max = Number(url.searchParams.get('maxResults') || 50);
          return send(200, { comments: newest.slice(startAt, startAt + max), startAt, maxResults: max, total: newest.length });
        }
        if (req.method === 'POST' && part === '/comment') {
          const comment = { id: String(state.nextComment), author: { displayName: ME.displayName }, body: body.body, created: '2026-12-24T00:00:00.000+0000' };
          state.nextComment += 1;
          issue.comments.push(comment);
          return send(201, comment);
        }
        if (req.method === 'GET' && part === '/transitions') return send(200, { transitions: TRANSITIONS[issue.fields.status.name] || [] });
        if (req.method === 'POST' && part === '/transitions') {
          const move = (TRANSITIONS[issue.fields.status.name] || []).find((one) => one.id === (body.transition && body.transition.id));
          if (!move) return send(400, { errorMessages: ['Transition id is not valid for this issue.'], errors: {} });
          issue.fields.status = move.to;
          return send(204);
        }
        if (req.method === 'PUT' && part === '/assignee') {
          if (body.accountId === 'nobody-has-this-id') return send(400, { errorMessages: ['The user does not exist.'], errors: {} });
          issue.fields.assignee = body.accountId === null ? null : { accountId: body.accountId, displayName: body.accountId === ME.accountId ? ME.displayName : 'Someone Else' };
          return send(204);
        }
      }
      return send(404, undefined);
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve({
      state,
      reset() {
        state.issues = freshIssues();
        state.requests.length = 0;
        state.nextIssue = 4;
        state.nextComment = 20003;
      },
      close: () => new Promise((done) => {
        server.closeAllConnections();
        server.close(done);
      }),
    }));
  });
}
