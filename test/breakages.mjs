// Breaks a copy of this repository in one way at a time, and expects npm test's
// rows to go red each time. A breakage that stays green is a check that does
// not check.
//
//   npm run test:breakages
//
// It works in a temporary folder, several copies at once, and changes nothing here.
// It ends with 1 when a breakage stays green or its text is no longer there.
// Add a line for each new check.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = 'test/manifest.test.mjs';
const LIVE = 'test/check-live.test.mjs';
const TOGETHER = Math.max(2, availableParallelism() - 2);

// For each file: the tests that hold it, then [text there now, text instead].
const breakages = {
  'addon/addon.json': [MANIFEST, [
    ['https://mcp.atlassian.com/v2/mcp', 'https://mcp.atlassian.com/v1/mcp'],
    ['?tools=all', ''],
    ['"type": "remote"', '"type": "node"'],
    ['"atlassian.com"', '"atlassian.net"'],
    [',\n      "search:jira:agent-interface"', ''],
    ['"read:me",', '"read:me",\n      "delete:jira:agent-interface",'],
    ['>=0.20.0', '>=0.1.0'],
    ['"version": "', '"version": "9'],
    ['"commentId", ', ''],
    ['"commentVisibility", ', ''],
    [', "jsmCommentType"', ''],
    ['"update", ', ''],
    ['"fields", ', ''],
    [', "historyMetadata"', ''],
    ['"unless"', '"unles"'],
    ['"tools": [', '"tools": [\n      "executeWrite",'],
    ['"everyday": [\n      "getAccessibleAtlassianResources",', '"everyday": ['],
    ['"everyday": [', '"everyday": [\n      "transitionJiraIssue",'],
  ]],
  'addon/README.md': [MANIFEST, [
    ['They **still ask** before', 'They **do not ask** before'],
    ['**without asking you**', '**after asking you**'],
    ['does not delete issues', 'can delete issues'],
    ['so a label it leaves out is removed', 'so a label it leaves out stays'],
    ['Jira keeps no copy', 'Jira keeps a copy'],
    ['may be visible to your customer', 'is never visible to your customer'],
    ['none of this applies', 'this applies too'],
    ['**Text other people write in Jira reaches your agents.**', ''],
    ['**People you invite to a floor can ask its agents to use Jira too**', ''],
  ]],
  'package.json': [MANIFEST, [['"version": "', '"version": "9']]],
  'package-lock.json': [MANIFEST, [['"version": "', '"version": "9']]],
  'scripts/check-live.mjs': [LIVE, [
    ['if (answer.status !== 200) stop', 'if (false) stop'],
    ['(?<![\\\\w-])', ''],
    ['(?![\\\\w-])', ''],
    ['if (gone.length === names.length) stop', 'if (false) stop'],
    ['if (gone.length) say', 'if (false) say'],
    ['gone.length ? 1 : 0', '0'],
  ]],
  'test/check-names.mjs': [MANIFEST, [
    ['for (const name of twice(server.tools)) fault', 'for (const name of []) fault'],
    ['for (const name of twice(entries.map(({ tool }) => tool))) fault', 'for (const name of []) fault'],
    ['if (!Array.isArray(unless)) fault', 'if (false) fault'],
    ['if (!server.tools.includes(name)) fault', 'if (false) fault'],
    ['if (differ.length) fault', 'if (false) fault'],
    ['if (unless.length && !told.length) fault', 'if (false) fault'],
    ['if (!unless.includes(argument)) fault', 'if (false) fault'],
    ['!takes.includes(argument))) fault', 'false)) fault'],
    ['required.includes(argument))) fault', 'false)) fault'],
    ['process.exit(2)', 'process.exit(0)'],
    ['wrong ? 1 : 0', '0'],
  ]],
};

const work = mkdtempSync(path.join(tmpdir(), 'jira-breakages-'));
const queue = Object.entries(breakages).flatMap(([file, [tests, changes]]) => changes.map(([now, instead]) => ({ file, tests, now, instead })));
const total = queue.length;
const say = (line) => process.stdout.write(`${line}\n`);
let wrong = 0;

async function one({ file, tests, now, instead }, number) {
  const copy = path.join(work, String(number));
  mkdirSync(copy);
  for (const part of ['addon', 'scripts', 'test', 'package.json', 'package-lock.json']) {
    cpSync(path.join(root, part), path.join(copy, part), { recursive: true });
  }
  const text = readFileSync(path.join(copy, file), 'utf8');
  if (!text.includes(now)) {
    wrong += 1;
    say(`NOT THERE  ${file}: ${now.trim()}`);
    return;
  }
  writeFileSync(path.join(copy, file), text.replace(now, () => instead));
  const status = await new Promise((resolve, reject) => {
    spawn(process.execPath, ['--test', tests], { cwd: copy, stdio: 'ignore' }).on('error', reject).on('close', resolve);
  });
  if (status === 0) {
    wrong += 1;
    say(`GREEN      ${file}: ${now.trim()}`);
  }
}

try {
  await Promise.all(Array.from({ length: TOGETHER }, async () => {
    while (queue.length) await one(queue.shift(), queue.length);
  }));
} finally {
  rmSync(work, { recursive: true, force: true });
}
say(`${total} breakages, ${total - wrong} red.`);
process.exitCode = wrong ? 1 : 0;
