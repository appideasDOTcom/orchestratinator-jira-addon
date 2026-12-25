// Runs the connector as Orchestratinator does, against the stand-in Jira.
//
// The connector is started with the app's own flags (--permission, read
// access to its own folder only, no code from strings) and an environment
// holding only what addon.json names. The one addition is test/reroute.cjs,
// which sends its requests to the stand-in on this computer.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { after, before, beforeEach, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLOUD_ID, EMAIL, OTHER_CLOUD_ID, PORT, TOKEN, startStandIn } from './stand-in-jira.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const folder = path.join(here, '..', 'addon');
const shim = path.join(here, 'reroute.cjs');
const manifest = JSON.parse(readFileSync(path.join(folder, 'addon.json'), 'utf8'));
const GOOD = { JIRA_SITE: 'good.atlassian.net', JIRA_EMAIL: EMAIL, JIRA_API_TOKEN: TOKEN };

let jira;
const open = new Set();

// Starts a connector and speaks MCP to it. Everything it writes is kept, so
// a test can hold all of it against the settings.
function start(env) {
  const child = spawn(process.execPath, [
    '--permission',
    `--allow-fs-read=${folder}`,
    `--allow-fs-read=${shim}`,
    '--disallow-code-generation-from-strings',
    '--require', shim,
    path.join(folder, manifest.server.entry_point),
  ], { env: { ...env, STAND_IN_PORT: String(PORT) }, stdio: ['pipe', 'pipe', 'pipe'] });
  const waiting = new Map();
  const written = { stdout: '', stderr: '' };
  let rest = '';
  let nextId = 1;
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (chunk) => { written.stderr += chunk; });
  child.stdout.on('data', (chunk) => {
    written.stdout += chunk;
    rest += chunk;
    for (let at = rest.indexOf('\n'); at >= 0; at = rest.indexOf('\n')) {
      const message = JSON.parse(rest.slice(0, at));
      rest = rest.slice(at + 1);
      const resolve = waiting.get(message.id);
      waiting.delete(message.id);
      if (resolve) resolve(message);
    }
  });
  const ended = new Promise((resolve) => { child.on('exit', (code) => resolve(code)); });
  const connector = {
    written,
    ended,
    notify: (method) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`),
    request(method, params) {
      const id = nextId;
      nextId += 1;
      return new Promise((resolve) => {
        waiting.set(id, resolve);
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      });
    },
    // A tool's result, with its text joined for reading.
    async call(name, args) {
      const message = await connector.request('tools/call', { name, arguments: args });
      assert.ok(message.result, `tools/call ${name} answered an error: ${JSON.stringify(message.error)}`);
      return { ...message.result, text: message.result.content.map((part) => part.text).join('\n') };
    },
    close() {
      open.delete(connector);
      child.stdin.end();
      return ended;
    },
  };
  open.add(connector);
  return connector;
}

const sent = (method, pathEnd) => jira.state.requests.filter((r) => r.method === method && r.path.endsWith(pathEnd));
const writes = () => jira.state.requests.filter((r) => r.method !== 'GET' && !r.path.endsWith('/search/jql'));

before(async () => { jira = await startStandIn(); });
beforeEach(() => jira.reset());
after(async () => {
  for (const connector of [...open]) await connector.close();
  await jira.close();
});

describe('the protocol', () => {
  test('lists exactly the tools the manifest names, each described', async () => {
    const c = start(GOOD);
    const { result } = await c.request('tools/list');
    assert.deepEqual(result.tools.map((tool) => tool.name), manifest.server.tools);
    assert.ok(manifest.server.tools.includes(manifest.server.check_tool));
    for (const tool of result.tools) {
      assert.ok(tool.description.length > 10, tool.name);
      assert.equal(tool.inputSchema.type, 'object', tool.name);
      assert.match(tool.name, /^[a-z0-9_]{1,40}$/);
    }
    await c.close();
  });

  // A description or a comment's body can be pages long. A JQL query is not
  // held to this: it is the thing being decided on, so it comes first.
  test('each tool lists its body text last, since a permission prompt is cut at 300 characters', async () => {
    const c = start(GOOD);
    const { result } = await c.request('tools/list');
    for (const tool of result.tools) {
      const lengths = Object.values(tool.inputSchema.properties).map((rule) => rule.maxLength || 0);
      const long = lengths.findIndex((length) => length > 5000);
      assert.ok(long === -1 || long === lengths.length - 1, `${tool.name}: ${Object.keys(tool.inputSchema.properties).join(', ')}`);
    }
    await c.close();
  });

  test('answers initialize with the version asked for when it knows it, else its newest, and names itself as the manifest does', async () => {
    const c = start(GOOD);
    const known = await c.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
    assert.equal(known.result.protocolVersion, '2025-06-18');
    assert.deepEqual(known.result.serverInfo, { name: manifest.id, version: manifest.version });
    const unknown = await c.request('initialize', { protocolVersion: '2099-01-01' });
    assert.equal(unknown.result.protocolVersion, '2025-11-25');
    await c.close();
  });

  test('answers ping, refuses a request it does not know, and says nothing to a notification', async () => {
    const c = start(GOOD);
    c.notify('notifications/initialized');
    assert.deepEqual((await c.request('ping')).result, {});
    assert.equal((await c.request('server/discover')).error.code, -32601);
    assert.equal((await c.request('tools/call', { name: 'delete_everything', arguments: {} })).error.code, -32602);
    assert.equal(c.written.stdout.trim().split('\n').length, 3);
    await c.close();
  });

  test('answers calls that are open at once, each by its own id', async () => {
    const c = start(GOOD);
    const [one, two, three] = await Promise.all([c.call('get_issue', { issue: 'EX-1' }), c.call('get_issue', { issue: 'EX-2' }), c.call('list_spaces', {})]);
    assert.match(one.text, /^EX-1 on/);
    assert.match(two.text, /^EX-2 on/);
    assert.match(three.text, /2 spaces/);
    await c.close();
  });

  test('ends when its input closes', async () => {
    const c = start(GOOD);
    await c.request('ping');
    assert.equal(await c.close(), 0);
  });
});

describe('check', () => {
  const check = async (env) => {
    const c = start(env);
    const out = await c.call('check', {});
    await c.close();
    assert.notEqual(out.isError, true);
    assert.equal(out.content.length, 1);
    assert.ok(!out.text.includes('\n'), 'one line of text');
    // An agent is handed the structured part alone, so it carries the line too.
    const { message, ...state } = out.structuredContent;
    assert.equal(message, out.text);
    return { ...out, state };
  };

  test('ok with a working token, saying which site and which account', async () => {
    const out = await check(GOOD);
    assert.deepEqual(out.state, { status: 'ok' });
    assert.equal(out.text, 'Connected to good.atlassian.net as Robin Example.');
    assert.deepEqual(jira.state.requests.map((r) => `${r.method} ${r.scheme}://${r.host}${r.path}`), ['GET https://good.atlassian.net/rest/api/3/myself']);
  });

  test('takes the site with https:// in front and a slash behind', async () => {
    assert.deepEqual((await check({ ...GOOD, JIRA_SITE: ' https://Good.atlassian.net/ ' })).state, { status: 'ok' });
  });

  test('a refused token is refused with the token\'s setting', async () => {
    assert.deepEqual((await check({ ...GOOD, JIRA_API_TOKEN: 'expired-or-wrong' })).state, { status: 'refused', field: 'api_token' });
  });

  for (const site of ['evil.example.com', 'good.atlassian.net.evil.example', 'good.atlassian.net/x', 'user@good.atlassian.net', 'http://good.atlassian.net', 'a.b.atlassian.net', 'good.atlassian.net:8443', '']) {
    test(`a site that is not one name under atlassian.net is refused before anything is sent: "${site}"`, async () => {
      assert.deepEqual((await check({ ...GOOD, JIRA_SITE: site })).state, { status: 'refused', field: 'site' });
      assert.equal(jira.state.requests.length, 0);
    });
  }

  test('a host that answers, but not as Jira, is refused with the site\'s setting', async () => {
    assert.deepEqual((await check({ ...GOOD, JIRA_SITE: 'notjira.atlassian.net' })).state, { status: 'refused', field: 'site' });
    assert.deepEqual((await check({ ...GOOD, JIRA_SITE: 'unknown.atlassian.net' })).state, { status: 'refused', field: 'site' });
  });

  test('a redirect is not followed, and reads as not Jira', async () => {
    assert.deepEqual((await check({ ...GOOD, JIRA_SITE: 'moved.atlassian.net' })).state, { status: 'refused', field: 'site' });
    assert.deepEqual(jira.state.requests.map((r) => r.host), ['moved.atlassian.net']);
  });

  test('no answer, a limit and an error of Jira\'s own are each unreachable, naming the host', async () => {
    for (const name of ['down', 'limited', 'broken']) {
      assert.deepEqual((await check({ ...GOOD, JIRA_SITE: `${name}.atlassian.net` })).state, { status: 'unreachable', host: `${name}.atlassian.net` }, name);
    }
  });

  test('a host that never answers is unreachable inside the ten seconds a check has', async () => {
    const began = Date.now();
    assert.deepEqual((await check({ ...GOOD, JIRA_SITE: 'slow.atlassian.net' })).state, { status: 'unreachable', host: 'slow.atlassian.net' });
    assert.ok(Date.now() - began < 9500, `took ${Date.now() - began} ms`);
  });

  test('with a Cloud ID it calls api.atlassian.com and confirms the site is the same one', async () => {
    const out = await check({ ...GOOD, JIRA_CLOUD_ID: CLOUD_ID });
    assert.deepEqual(out.state, { status: 'ok' });
    assert.deepEqual(jira.state.requests.map((r) => `${r.method} ${r.host}${r.path}`), ['GET api.atlassian.com/rest/api/3/myself', 'GET api.atlassian.com/rest/api/3/serverInfo']);
  });

  test('a Cloud ID Jira does not know, one of another site, and one that is not shaped like one are each refused with its setting', async () => {
    for (const id of ['00000000-0000-0000-0000-000000000000', OTHER_CLOUD_ID, '../../rest']) {
      assert.deepEqual((await check({ ...GOOD, JIRA_CLOUD_ID: id })).state, { status: 'refused', field: 'cloud_id' }, id);
    }
  });
});

describe('reading', () => {
  let c;
  beforeEach(() => { c = start(GOOD); });

  test('search_issues sends the query to the enhanced search and lists what it found', async () => {
    const out = await c.call('search_issues', { jql: 'project = EX ORDER BY updated DESC' });
    const [request] = sent('POST', '/rest/api/3/search/jql');
    assert.deepEqual(request.body, { jql: 'project = "EX" ORDER BY updated DESC', maxResults: 20, fields: ['summary', 'status', 'issuetype', 'priority', 'assignee', 'updated'] });
    assert.deepEqual(out.text.split('\n'), [
      '3 issues on good.atlassian.net.',
      'EX-1  [To Do]  Login fails after password reset  (Bug, High, unassigned, updated 2026-12-01 23:30 UTC)',
      'EX-2  [In Progress]  Write the release notes  (Task, Medium, assigned to Robin Example, updated 2026-12-03 00:00 UTC)',
      'EX-3  [To Do]  A very long one  (Task, no priority, unassigned, updated 2026-12-04 00:00 UTC)',
    ]);
    await c.close();
  });

  test('search_issues pages by the token Jira gave', async () => {
    const first = await c.call('search_issues', { jql: 'project = EX', max_results: 2 });
    assert.match(first.text, /^2 issues on good\.atlassian\.net, and there are more\./);
    assert.match(first.text, /next_page_token: page-2$/);
    const second = await c.call('search_issues', { jql: 'project = EX', max_results: 2, next_page_token: 'page-2' });
    assert.equal(sent('POST', '/search/jql')[1].body.nextPageToken, 'page-2');
    assert.match(second.text, /^1 issue on good\.atlassian\.net\.\nEX-3/);
    await c.close();
  });

  test('the example query agents are shown has its key in quotation marks, and works', async () => {
    const { result } = await c.request('tools/list');
    const { description } = result.tools.find((tool) => tool.name === 'search_issues').inputSchema.properties.jql;
    const example = /like: (project = .+? DESC)\./.exec(description)[1];
    assert.match(example, /^project = "PROJ" /);
    const out = await c.call('search_issues', { jql: example });
    assert.notEqual(out.isError, true, out.text);
    assert.equal(sent('POST', '/search/jql')[0].body.jql, example);
    await c.close();
  });

  for (const key of ['OR', 'AND', 'IN', 'NOT', 'EX', 'or']) {
    test(`a bare key is put in quotation marks: ${key}`, async () => {
      const pairs = [
        [`project = ${key}`, `project = "${key}"`],
        [`project=${key} AND status = "To Do"`, `project="${key}" AND status = "To Do"`],
        [`status = Done OR project != ${key} ORDER BY updated DESC`, `status = Done OR project != "${key}" ORDER BY updated DESC`],
        [`(project = ${key}) AND priority = High`, `(project = "${key}") AND priority = High`],
        [`PROJECT in (${key})`, `PROJECT in ("${key}")`],
        [`project in (ABC, ${key},"OR", 10001) order by key`, `project in ("ABC", "${key}","OR", 10001) order by key`],
        [`project not in ( ${key} , ABC ) AND assignee = currentUser()`, `project not in ( "${key}" , "ABC" ) AND assignee = currentUser()`],
      ];
      for (const [written, wanted] of pairs) {
        const out = await c.call('search_issues', { jql: written });
        assert.notEqual(out.isError, true, `${written}: ${out.text}`);
        assert.equal(sent('POST', '/search/jql').at(-1).body.jql, wanted);
      }
      await c.close();
    });
  }

  test('everything else in a query goes to Jira as it was written', async () => {
    const queries = [
      'project = "OR"', "project = 'OR' AND status = Done", 'project = 10001', 'project = EMPTY', 'project is not EMPTY', 'project in (EMPTY)',
      'project in (projectsLeadByUser())', 'project in (ABC, projectsLeadByUser())', 'project = My Team', 'project = ABC-1',
      'summary ~ "project = OR"', "summary ~ 'project in (OR, ABC)'", 'summary ~ "say \\"project = OR\\" twice"', '"my project" = ABC', 'myproject = ABC', 'issue.project = ABC',
      'status = Done AND labels in (ABC, DEF)', 'key = ABC-1',
    ];
    for (const jql of queries) {
      await c.call('search_issues', { jql });
      assert.equal(sent('POST', '/search/jql').at(-1).body.jql, jql);
    }
    await c.close();
  });

  test('a reserved word bare elsewhere is refused in Jira\'s own words, and they reach the agent', async () => {
    const out = await c.call('search_issues', { jql: 'status = OR' });
    assert.equal(out.isError, true);
    assert.match(out.text, /Expecting either a value, list or function but got 'OR'\. You must surround 'OR' in quotation marks to use it as a value\. \(line 1, character 10\)$/);
    await c.close();
  });

  test('search_issues passes on Jira\'s own words when a query is refused', async () => {
    const out = await c.call('search_issues', { jql: 'order by created' });
    assert.equal(out.isError, true);
    assert.match(out.text, /Unbounded JQL queries are not allowed here/);
    await c.close();
  });

  test('get_issue reads the fields and turns the description into plain text, with times in UTC', async () => {
    const out = await c.call('get_issue', { issue: 'EX-1' });
    assert.equal(sent('GET', '/issue/EX-1')[0].query.fields, 'summary,description,status,issuetype,priority,assignee,reporter,labels,parent,created,updated');
    assert.deepEqual(out.text.split('\n'), [
      'EX-1 on good.atlassian.net',
      'Summary: Login fails after password reset',
      'Status: To Do',
      'Type: Bug',
      'Priority: High',
      'Assignee: unassigned',
      'Reporter: Sam Sample',
      'Labels: login',
      'Created: 2026-11-30 22:15 UTC',
      'Updated: 2026-12-01 23:30 UTC',
      '',
      'Description:',
      'Steps to reproduce:',
      '- Reset the password',
      '- Sign in',
      'with the new one',
      'Seen by @Sam Sample',
    ]);
    await c.close();
  });

  test('get_issue says both things a 404 can mean', async () => {
    const out = await c.call('get_issue', { issue: 'EX-999' });
    assert.equal(out.isError, true);
    assert.equal(out.text, 'EX-999 was not found on good.atlassian.net, or this account may not see it.');
    await c.close();
  });

  test('a long description is cut, and says so, so a result stays small', async () => {
    const out = await c.call('get_issue', { issue: 'EX-3' });
    assert.ok(out.text.length < 20000, String(out.text.length));
    assert.match(out.text, /\[Cut here: 26000 more characters\.\]$/);
    await c.close();
  });

  test('list_comments asks for the newest first and gives each as text', async () => {
    const out = await c.call('list_comments', { issue: 'EX-1' });
    assert.deepEqual(sent('GET', '/issue/EX-1/comment')[0].query, { orderBy: '-created', startAt: '0', maxResults: '20' });
    assert.deepEqual(out.text.split('\n'), [
      '2 of 2 comments on EX-1, newest first.',
      '',
      'Comment 20002 by Robin Example, 2026-12-01 23:00 UTC:',
      'Second comment.',
      'On two lines.',
      '',
      'Comment 20001 by Sam Sample, 2026-11-30 23:00 UTC:',
      'First comment.',
    ]);
    await c.close();
  });

  test('list_spaces, list_issue_types and list_transitions name what Jira offers', async () => {
    assert.equal((await c.call('list_spaces', { query: 'req' })).text, '1 space on good.atlassian.net.\nREQ  Requests');
    assert.equal((await c.call('list_issue_types', { space: 'EX' })).text, '3 kinds of issue can be created in EX.\nBug\nTask\nSub-task  (a subtask: needs a parent)');
    assert.equal((await c.call('list_transitions', { issue: 'EX-1' })).text, [
      '3 moves are open for EX-1. Name, then the status it leads to:',
      'Start Progress  ->  In Progress',
      'Resolve  ->  Done',
      'Escalate  ->  Escalated  (not available now)',
    ].join('\n'));
    const none = await c.call('list_issue_types', { space: 'NOPE' });
    assert.equal(none.isError, true);
    assert.equal(none.text, 'Space NOPE was not found on good.atlassian.net, or this account may not see it.');
    await c.close();
  });
});

describe('writing', () => {
  let c;
  beforeEach(() => { c = start(GOOD); });

  test('create_issue finds the kind of issue by name and files it in the space that was named, which Jira is sent as its project', async () => {
    const out = await c.call('create_issue', { space: 'EX', issue_type: 'bug', summary: ' Search is slow ', description: 'First line.\n\nSecond line.', labels: ['perf'], parent: 'EX-1' });
    assert.equal(out.text, 'Created EX-4 (Bug) in EX on good.atlassian.net.');
    assert.deepEqual(sent('POST', '/rest/api/3/issue')[0].body, {
      fields: {
        project: { key: 'EX' },
        issuetype: { id: '1' },
        summary: 'Search is slow',
        description: { version: 1, type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First line.' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'Second line.' }] }] },
        labels: ['perf'],
        parent: { key: 'EX-1' },
      },
    });
    await c.close();
  });

  test('create_issue picks nothing when the kind of issue is not there, or is there twice', async () => {
    const none = await c.call('create_issue', { space: 'EX', issue_type: 'Story', summary: 'x' });
    assert.equal(none.isError, true);
    assert.equal(none.text, 'No kind of issue is called "Story" in EX. On offer: Bug, Task, Sub-task.');
    const twice = await c.call('create_issue', { space: 'DUP', issue_type: 'Task', summary: 'x' });
    assert.equal(twice.text, 'More than one kind of issue is called "Task" in DUP. On offer: Task, task.');
    assert.deepEqual(writes(), []);
    await c.close();
  });

  test('create_issue passes on the fields Jira says are missing', async () => {
    const out = await c.call('create_issue', { space: 'REQ', issue_type: 'Task', summary: 'x' });
    assert.equal(out.isError, true);
    assert.equal(out.text, 'Jira did not accept the request to create an issue in REQ (400). It said: priority: Priority is required.');
    await c.close();
  });

  test('add_comment sends each line as a paragraph', async () => {
    const out = await c.call('add_comment', { issue: 'EX-2', body: 'Done.\nSee the branch.' });
    assert.equal(out.text, 'Added comment 20003 to EX-2 on good.atlassian.net.');
    assert.deepEqual(sent('POST', '/issue/EX-2/comment')[0].body, {
      body: { version: 1, type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Done.' }] }, { type: 'paragraph', content: [{ type: 'text', text: 'See the branch.' }] }] },
    });
    await c.close();
  });

  test('edit_issue changes only what was given', async () => {
    const out = await c.call('edit_issue', { issue: 'EX-1', summary: 'Login fails after a reset', add_labels: ['auth'], remove_labels: ['login'] });
    assert.equal(out.text, 'Changed the summary, labels of EX-1 on good.atlassian.net.');
    assert.deepEqual(sent('PUT', '/issue/EX-1')[0].body, { fields: { summary: 'Login fails after a reset' }, update: { labels: [{ add: 'auth' }, { remove: 'login' }] } });
    assert.deepEqual(jira.state.issues['EX-1'].fields.labels, ['auth']);
    await c.close();
  });

  test('edit_issue with nothing to change sends nothing', async () => {
    const out = await c.call('edit_issue', { issue: 'EX-1' });
    assert.equal(out.isError, true);
    assert.deepEqual(jira.state.requests, []);
    await c.close();
  });

  test('assign_issue to "me" uses the account Jira says the token is', async () => {
    const out = await c.call('assign_issue', { issue: 'EX-1', assignee: 'me' });
    assert.equal(out.text, 'EX-1 on good.atlassian.net is now assigned to Robin Example (the account this add-on uses).');
    assert.deepEqual(sent('PUT', '/issue/EX-1/assignee')[0].body, { accountId: '5f0000000000000000000001' });
    await c.close();
  });

  test('assign_issue to nobody, to an account id, and to one Jira does not know', async () => {
    assert.equal((await c.call('assign_issue', { issue: 'EX-2', assignee: 'unassigned' })).text, 'EX-2 on good.atlassian.net is now assigned to nobody.');
    assert.deepEqual(sent('PUT', '/issue/EX-2/assignee')[0].body, { accountId: null });
    assert.equal((await c.call('assign_issue', { issue: 'EX-2', assignee: '557058:aaaa-bbbb' })).text, 'EX-2 on good.atlassian.net is now assigned to account 557058:aaaa-bbbb.');
    const unknown = await c.call('assign_issue', { issue: 'EX-2', assignee: 'nobody-has-this-id' });
    assert.equal(unknown.isError, true);
    assert.match(unknown.text, /It said: The user does not exist\.$/);
    await c.close();
  });

  test('transition_issue finds the move by name, makes it, and reads the new status back', async () => {
    const out = await c.call('transition_issue', { issue: 'EX-1', transition: 'start progress' });
    assert.equal(out.text, 'EX-1 on good.atlassian.net is now In Progress.');
    assert.deepEqual(sent('POST', '/issue/EX-1/transitions')[0].body, { transition: { id: '11' } });
    await c.close();
  });

  test('transition_issue makes no move it was not given by name, cannot fill, or Jira says is unavailable', async () => {
    const none = await c.call('transition_issue', { issue: 'EX-1', transition: 'Done' });
    assert.equal(none.text, 'No move is called "Done" for EX-1 from its present status. On offer: Start Progress, Resolve, Escalate.');
    const screen = await c.call('transition_issue', { issue: 'EX-1', transition: 'Resolve' });
    assert.equal(screen.text, '"Resolve" needs Resolution filled in, which this tool cannot do. Nothing was changed. A person can make this move in Jira.');
    const away = await c.call('transition_issue', { issue: 'EX-1', transition: 'Escalate' });
    assert.equal(away.text, '"Escalate" is not available for EX-1 now.');
    for (const out of [none, screen, away]) assert.equal(out.isError, true);
    assert.deepEqual(writes(), []);
    assert.equal(jira.state.issues['EX-1'].fields.status.name, 'To Do');
    await c.close();
  });
});

describe('with a Cloud ID', () => {
  test('a write goes to api.atlassian.com after Jira has said it is the same site', async () => {
    const c = start({ ...GOOD, JIRA_CLOUD_ID: CLOUD_ID });
    const out = await c.call('add_comment', { issue: 'EX-2', body: 'Hello.' });
    assert.equal(out.text, 'Added comment 20003 to EX-2 on good.atlassian.net.');
    assert.deepEqual(jira.state.requests.map((r) => `${r.method} ${r.host}${r.path}`), ['GET api.atlassian.com/rest/api/3/serverInfo', 'POST api.atlassian.com/rest/api/3/issue/EX-2/comment']);
    await c.close();
  });

  test('a Cloud ID of another site changes nothing, for every tool that writes', async () => {
    const c = start({ ...GOOD, JIRA_CLOUD_ID: OTHER_CLOUD_ID });
    const calls = {
      create_issue: { space: 'EX', issue_type: 'Bug', summary: 'x' },
      add_comment: { issue: 'EX-1', body: 'x' },
      edit_issue: { issue: 'EX-1', summary: 'x' },
      assign_issue: { issue: 'EX-1', assignee: 'me' },
      transition_issue: { issue: 'EX-1', transition: 'Start Progress' },
    };
    for (const [name, args] of Object.entries(calls)) {
      const out = await c.call(name, args);
      assert.equal(out.isError, true, name);
      assert.match(out.text, /belongs to a different Jira site than good\.atlassian\.net\. Nothing was changed\./, name);
    }
    assert.deepEqual(writes(), []);
    await c.close();
  });
});

describe('what it refuses to send', () => {
  test('an argument the tool does not have, one that is missing and one that is misshapen are said, and nothing is sent', async () => {
    const c = start(GOOD);
    const cases = [
      ['add_comment', { issue: 'EX-1', body: 'x', visibility: 'all' }, 'add_comment has no argument "visibility". It takes: issue, body.'],
      ['add_comment', { issue: 'EX-1' }, 'add_comment needs body.'],
      ['add_comment', { issue: 'EX-1', body: '   ' }, 'body is empty.'],
      ['get_issue', { issue: '../../myself' }, 'issue does not look right: The issue\'s key, like PROJ-123.'],
      ['get_issue', { issue: 12 }, 'issue must be text.'],
      ['search_issues', { jql: 'project = EX', max_results: 500 }, 'max_results must be a whole number from 1 to 50.'],
      ['create_issue', { space: 'EX', issue_type: 'Bug', summary: 'x', labels: ['two words'] }, 'labels does not look right: Labels to put on it. A label has no spaces.'],
      ['create_issue', { space: 'EX', issue_type: 'Bug', summary: 'x', labels: 'perf' }, 'labels must be a list.'],
      ['check', { deep: true }, 'check has no argument "deep". It takes none.'],
    ];
    for (const [name, args, words] of cases) {
      const out = await c.call(name, args);
      assert.equal(out.isError, true, words);
      assert.equal(out.text, words);
    }
    assert.deepEqual(jira.state.requests, []);
    await c.close();
  });

  test('a tool with a setting that cannot be right says so and sends nothing', async () => {
    const c = start({ ...GOOD, JIRA_SITE: 'evil.example.com' });
    const out = await c.call('get_issue', { issue: 'EX-1' });
    assert.equal(out.isError, true);
    assert.match(out.text, /^The Jira site setting must be a Jira Cloud address/);
    assert.deepEqual(jira.state.requests, []);
    await c.close();
  });
});

describe('faults an agent meets', () => {
  const failing = async (env, words) => {
    const c = start(env);
    const out = await c.call('get_issue', { issue: 'EX-1' });
    await c.close();
    assert.equal(out.isError, true);
    assert.equal(out.text, words);
    return c;
  };

  test('a refused token, a locked sign-in, a limit, an error of Jira\'s own, no answer and a host that is not Jira each read plainly', async () => {
    const fix = ' A person has to fix this in the add-on\'s settings.';
    await failing({ ...GOOD, JIRA_API_TOKEN: 'wrong' }, `Jira refused the email and API token. The token may be wrong, expired or revoked.${fix}`);
    await failing({ ...GOOD, JIRA_API_TOKEN: 'locked-out' }, `Jira refused the email and API token. The token may be wrong, expired or revoked. Jira may want a sign-in through a browser first.${fix}`);
    await failing({ ...GOOD, JIRA_SITE: 'limited.atlassian.net' }, 'Jira is limiting requests. Try again in 30 seconds.');
    await failing({ ...GOOD, JIRA_SITE: 'broken.atlassian.net' }, 'Jira answered with an error of its own (503). Try again later.');
    await failing({ ...GOOD, JIRA_SITE: 'down.atlassian.net' }, 'Could not reach down.atlassian.net.');
    await failing({ ...GOOD, JIRA_SITE: 'notjira.atlassian.net' }, 'notjira.atlassian.net answered, but not as Jira\'s API does.');
    await failing({ ...GOOD, JIRA_SITE: 'moved.atlassian.net' }, 'moved.atlassian.net answered, but not as Jira\'s API does.');
  });

  // Atlassian documents that a search, and most other reads, are answered as
  // an anonymous visitor when the caller is not signed in: found nothing, 200.
  for (const token of ['wrong-or-expired', 'refused-by-header', 'refused-by-400']) {
    test(`a bad token never reads as "nothing found", with the token "${token}"`, async () => {
      const c = start({ ...GOOD, JIRA_API_TOKEN: token });
      const calls = [['search_issues', { jql: 'project = EX' }], ['list_spaces', {}], ['get_issue', { issue: 'EX-1' }], ['list_comments', { issue: 'EX-1' }], ['list_transitions', { issue: 'EX-1' }], ['list_issue_types', { space: 'EX' }], ['add_comment', { issue: 'EX-1', body: 'x' }]];
      for (const [name, args] of calls) {
        const out = await c.call(name, args);
        assert.equal(out.isError, true, name);
        assert.match(out.text, /^Jira refused the email and API token\./, name);
      }
      await c.close();
    });
  }

  test('with a good token, a search that finds nothing says so', async () => {
    jira.state.issues = {};
    const c = start(GOOD);
    const out = await c.call('search_issues', { jql: 'project = EX' });
    assert.notEqual(out.isError, true);
    assert.equal(out.text, 'No issues on good.atlassian.net.');
    await c.close();
  });

  test('nothing it writes ever holds the token, the email or the header, and every request goes to one of its two hosts', async () => {
    const header = Buffer.from(`${EMAIL}:${TOKEN}`).toString('base64');
    const all = [];
    for (const env of [GOOD, { ...GOOD, JIRA_CLOUD_ID: CLOUD_ID }, { ...GOOD, JIRA_SITE: 'limited.atlassian.net' }, { ...GOOD, JIRA_SITE: 'notjira.atlassian.net' }, { ...GOOD, JIRA_SITE: 'down.atlassian.net' }]) {
      const c = start(env);
      await c.request('initialize', { protocolVersion: '2025-11-25' });
      await c.request('tools/list');
      for (const [name, args] of [['check', {}], ['get_issue', { issue: 'EX-1' }], ['search_issues', { jql: 'project = EX' }], ['add_comment', { issue: 'EX-1', body: 'x' }], ['assign_issue', { issue: 'EX-1', assignee: 'me' }], ['get_issue', { issue: 'EX-404' }]]) await c.call(name, args);
      await c.close();
      all.push(c.written.stdout, c.written.stderr);
    }
    const everything = all.join('\n');
    for (const secret of [TOKEN, EMAIL, header]) assert.ok(!everything.includes(secret), 'a setting was written out');
    assert.ok(jira.state.requests.length > 20);
    for (const r of jira.state.requests) {
      assert.equal(r.scheme, 'https');
      assert.ok(r.host === 'api.atlassian.com' || /^[a-z0-9-]+\.atlassian\.net$/.test(r.host), r.host);
    }
  });
});
