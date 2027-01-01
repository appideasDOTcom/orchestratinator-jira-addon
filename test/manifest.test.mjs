// The add-on has no code. What can be held here is its manifest, against the
// names in atlassian-names.json, and its README's promises. Rows that break a
// copy of the manifest show that the check fails and not only passes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shipped = path.join(here, '..', 'addon');
const names = path.join(here, 'atlassian-names.json');
const manifest = () => JSON.parse(readFileSync(path.join(shipped, 'addon.json'), 'utf8'));
const copy = mkdtempSync(path.join(tmpdir(), 'jira-manifest-'));
after(() => rmSync(copy, { recursive: true, force: true }));

const check = (folder, ...lists) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(here, 'check-names.mjs'), folder, ...(lists.length ? lists : [names])], { encoding: 'utf8' });
  return { status, said: stdout + stderr };
};

// Changes a copy of the shipped manifest and gives what the check says of it.
const broken = (change) => {
  const changed = manifest();
  change(changed.server);
  assert.notDeepEqual(changed, manifest(), 'the change changed nothing');
  writeFileSync(path.join(copy, 'addon.json'), JSON.stringify(changed));
  return check(copy);
};
const conditional = (server, tool) => server.everyday.find((entry) => entry.tool === tool);

test('the manifest names only tools Atlassian has, and asks where it was decided to', () => {
  const { status, said } = check(shipped);
  assert.equal(status, 0, said);
  assert.match(said, /^13 tools\. Nothing wrong\.$/m);
});

test('a tool that is not in the list fails the check', () => {
  const { status, said } = broken((server) => { server.tools[3] = 'getJiraIsue'; server.everyday[3] = 'getJiraIsue'; });
  assert.equal(status, 1);
  assert.match(said, /WRONG {2}getJiraIsue is not in the list/);
});

test('a misspelt argument in unless fails the check', () => {
  const { status, said } = broken((server) => { conditional(server, 'addOrEditJiraIssueComment').unless[0] = 'commentID'; });
  assert.equal(status, 1);
  assert.match(said, /addOrEditJiraIssueComment takes no argument "commentID"/);
});

for (const tool of ['addOrEditJiraIssueComment', 'transitionJiraIssue']) {
  for (const argument of conditional(manifest().server, tool)?.unless ?? []) {
    test(`${tool} without ${argument} in unless fails the check`, () => {
      const { status, said } = broken((server) => {
        const entry = conditional(server, tool);
        entry.unless = entry.unless.filter((name) => name !== argument);
      });
      assert.equal(status, 1);
      assert.ok(said.includes(`${tool} runs without asking when given "${argument}"`), said);
    });
  }
}

test('a required argument in unless fails the check', () => {
  const { status, said } = broken((server) => { conditional(server, 'transitionJiraIssue').unless.push('cloudId'); });
  assert.equal(status, 1);
  assert.match(said, /"cloudId" is required, so it always asks/);
});

test('a tool that runs without asking and is not offered fails the check', () => {
  const { status, said } = broken((server) => { server.everyday.push('executeWrite'); });
  assert.equal(status, 1);
  assert.match(said, /executeWrite runs without asking and is not in server\.tools/);
});

test('no tool that runs others by name, and no scope that deletes', () => {
  const { tools, scopes } = manifest().server;
  assert.deepEqual(tools.filter((name) => /^(discover|execute)/.test(name)), []);
  assert.deepEqual(scopes.filter((scope) => scope.startsWith('delete:')), []);
});

test('an entry with no unless, a misspelt one, or a tool named twice fails the check', () => {
  const rows = [
    [(server) => { delete conditional(server, 'transitionJiraIssue').unless; }, /transitionJiraIssue is in server\.everyday with no "unless"/],
    [(server) => { const entry = conditional(server, 'transitionJiraIssue'); entry.unles = entry.unless; delete entry.unless; }, /transitionJiraIssue is in server\.everyday with no "unless"/],
    [(server) => { server.everyday.unshift('transitionJiraIssue'); }, /transitionJiraIssue is in server\.everyday twice/],
    [(server) => { server.tools.push('getJiraIssue'); }, /getJiraIssue is in server\.tools twice/],
  ];
  for (const [change, words] of rows) {
    const { status, said } = broken(change);
    assert.equal(status, 1, said);
    assert.match(said, words);
  }
});

test('every tool offered runs without asking', () => {
  const { everyday, tools } = manifest().server;
  assert.deepEqual(everyday.map((entry) => (typeof entry === 'string' ? entry : entry.tool)), tools);
});

// check-names.mjs with a second list, in the form a service answers in.
const { tools: listed } = JSON.parse(readFileSync(names, 'utf8'));
const answered = (change) => {
  const tools = listed.map(({ name, asks = [], runs = [], required = [] }) => ({
    name,
    inputSchema: { properties: Object.fromEntries([...asks, ...runs].map((argument) => [argument, {}])), required },
  }));
  change(new Map(tools.map((tool) => [tool.name, tool])));
  const file = path.join(copy, 'answered.json');
  writeFileSync(file, JSON.stringify({ tools }));
  return file;
};

test('a service\'s list that fits passes, and an argument it adds or drops fails the check', () => {
  const same = check(shipped, names, answered(() => {}));
  assert.equal(same.status, 0, same.said);
  const more = check(shipped, names, answered((tools) => { tools.get('transitionJiraIssue').inputSchema.properties.notify = {}; }));
  assert.equal(more.status, 1);
  assert.match(more.said, /WRONG {2}transitionJiraIssue: the lists differ on notify$/m);
  const fewer = check(shipped, names, answered((tools) => { delete tools.get('createJiraIssue').inputSchema.properties.priority; }));
  assert.equal(fewer.status, 1);
  assert.match(fewer.said, /WRONG {2}createJiraIssue: the lists differ on priority$/m);
});

test('the check without a list to hold the names to is an error', () => {
  const { status } = spawnSync(process.execPath, [path.join(here, 'check-names.mjs'), shipped], { encoding: 'utf8' });
  assert.equal(status, 2);
});

test('an unless that no list can check fails the check', () => {
  const bare = path.join(copy, 'bare.json');
  writeFileSync(bare, JSON.stringify(listed.map(({ name }) => ({ name }))));
  const { status, said } = check(shipped, bare);
  assert.equal(status, 1);
  assert.match(said, /WRONG {2}transitionJiraIssue: no list gives its arguments, so its unless is unchecked/);
});

// What the sign-in rests on. A change here can mean that nobody can sign in,
// and only a person's try would show it, so each is written down a second time.
test('the sign-in is to Atlassian\'s own server, with the longer tool list, and sites covers it', () => {
  const { server, sites } = manifest();
  assert.equal(server.type, 'remote');
  assert.equal(server.url, 'https://mcp.atlassian.com/v2/mcp?tools=all');
  assert.deepEqual(sites, ['atlassian.com']);
});

test('it asks for these six scopes', () => {
  assert.deepEqual([...manifest().server.scopes].sort(), [
    'offline_access',
    'read:account',
    'read:jira:agent-interface',
    'read:me',
    'search:jira:agent-interface',
    'write:jira:agent-interface',
  ]);
});

test('the lowest app version it names is 0.20.0', () => {
  assert.deepEqual(manifest().compatibility, { orchestratinator: '>=0.20.0' });
});

test('package.json and its lock have the manifest\'s version', () => {
  const read = (file) => JSON.parse(readFileSync(path.join(here, '..', file), 'utf8'));
  const { version } = manifest();
  const lock = read('package-lock.json');
  assert.deepEqual([read('package.json').version, lock.version, lock.packages[''].version], [version, version, version]);
});

// The README's promises and warnings, word for word. A new wording is a new
// reading against the tool list and the manifest: change the sentence here only
// after that. This cannot see a sentence added elsewhere that says the opposite.
const promises = {
  'what it cannot do': 'The add-on does not delete issues or handle attachments.',
  'labels': 'When an agent changes labels, it sends the whole new list, so a label it leaves out is removed.',
  'what runs without asking': 'When you add Jira from the public list, agents on the floors you choose find, read, file, edit, assign, move and comment on issues **without asking you**.',
  'what still asks': 'They **still ask** before they change a comment that is already there, set who can see a comment, or fill in other fields as part of a move.',
  'filing and editing any field': 'Filing and editing can set any field Jira lets you set there, and don\'t ask.',
  'a changed comment': 'Jira keeps no copy of a comment\'s old text, which is why changing one asks.',
  'a service desk': 'On a service desk space, a comment may be visible to your customer, and one an agent adds without saying who may see it does not ask first.',
  'a zip or a folder': 'If you add Jira from a zip or a folder, none of this applies: your agents ask as they do for any other tool.',
  'other people\'s words': '**Text other people write in Jira reaches your agents.** An issue or a comment can hold words meant to steer an agent, and the agent can then change issues as you.',
  'guests on a floor': '**People you invite to a floor can ask its agents to use Jira too**, and the agents then act as you, not as them.',
  'acting as you': 'The agents act as you, and can see and change what you can in Jira on the sites you chose.',
  'what Atlassian can change': 'Atlassian can change what its tools do without a new version of this add-on.',
};
for (const [what, sentence] of Object.entries(promises)) {
  test(`the README says, word for word: ${what}`, () => {
    const readme = readFileSync(path.join(shipped, 'README.md'), 'utf8');
    assert.ok(readme.includes(sentence), `not in the README: ${sentence}`);
  });
}

test('the README\'s sentence on what still asks fits the manifest', () => {
  const { server } = manifest();
  assert.deepEqual(conditional(server, 'addOrEditJiraIssueComment').unless, ['commentId', 'commentVisibility', 'jsmCommentType']);
  assert.deepEqual(conditional(server, 'transitionJiraIssue').unless, ['update', 'fields', 'historyMetadata']);
});
