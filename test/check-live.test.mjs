// scripts/check-live.mjs, run as a person runs it against a stand-in page on
// this computer. Nothing here asks Atlassian.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { tools } = JSON.parse(readFileSync(path.join(root, 'addon', 'addon.json'), 'utf8')).server;
const page = (names) => names.map((name) => `| \`${name}\` | What it does |`).join('\n');

async function live(status, text) {
  const server = http.createServer((request, response) => { response.writeHead(status); response.end(text); });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [path.join(root, 'scripts', 'check-live.mjs'), `http://127.0.0.1:${server.address().port}/tools`]);
      let said = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => { said += data; });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, said }));
    });
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

const written = tools;

test('a page with every tool passes', async () => {
  const { code, said } = await live(200, page(written));
  assert.equal(code, 0, said);
});

test('a tool that is gone fails, also when a longer name still holds it', async () => {
  const { code, said } = await live(200, page([...written.filter((name) => name !== 'getJiraIssue'), 'getJiraIssue-again', 'old-getJiraIssue']));
  assert.equal(code, 1, said);
  assert.match(said, /WRONG {2}Atlassian no longer names: getJiraIssue$/m);
});

test('a page that names none of them, and a refusal, fail', async () => {
  const other = await live(200, 'Welcome');
  assert.equal(other.code, 1, other.said);
  assert.match(other.said, /names none of the tools/);
  const refused = await live(404, page(written));
  assert.equal(refused.code, 1, refused.said);
  assert.match(refused.said, /answered 404/);
});
