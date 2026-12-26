// The add-on that ships, drafts/jira-0.2.0, has no code. What can be held here
// is its manifest, against the names in atlassian-names.json. Each row after
// the first breaks a copy of the manifest in one way, so the check is seen to
// fail and not only to pass.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shipped = path.join(here, '..', 'drafts', 'jira-0.2.0');
const names = path.join(here, 'atlassian-names.json');
const manifest = () => JSON.parse(readFileSync(path.join(shipped, 'addon.json'), 'utf8'));
const copy = mkdtempSync(path.join(tmpdir(), 'jira-manifest-'));
after(() => rmSync(copy, { recursive: true, force: true }));

const check = (folder) => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(here, 'check-names.mjs'), folder, names], { encoding: 'utf8' });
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

test('the shipping manifest names only tools Atlassian has, and asks where it was decided to', () => {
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
