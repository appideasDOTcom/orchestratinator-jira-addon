// Does a test catch anything? Breaks the connector in one way at a time and
// runs the tests on each: every break must turn at least one row red.
//
//   npm run test:breakages
//
// It works in a temporary copy of addon/ and test/, so the connector in this
// repository is only read. It takes about a minute: each break is a whole run
// of the tests, four at a time, each with its own copy and port (47312-47315).
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Each is a name, the text as it ships and the text that breaks it. The
// shipped text must be there exactly once, so a break that no longer applies
// stops the run and does not pass unnoticed.
const BREAKAGES = [
  ['add_comment writes without confirming the Cloud ID\'s site', 'async add_comment(args, budget) {\n    await sameSite(budget);', 'async add_comment(args, budget) {'],
  ['an empty search is believed without asking who is signed in', '    if (!issues.length) await signedIn(budget);\n', ''],
  ['a refusal is passed on without asking who is signed in', '  if ([400, 403, 404].includes(response.status)) await signedIn(budget);\n', ''],
  ['the example query leaves the key unquoted', 'project = "PROJ"', 'project = PROJ'],
  ['a bare key is sent bare', 'jql: quoteKeys(args.jql),', 'jql: args.jql,'],
  ['a key inside quoted text is changed', 'String.raw`${QUOTED}|(?<!', 'String.raw`(?<!'],
  ['the check\'s line is missing from its structured answer', '{ ...structured, message: text }', 'structured'],
  ['a redirect is followed', "redirect: 'manual'", "redirect: 'follow'"],
  ['the token appears in an error\'s words', 'The token may be wrong, expired or revoked.', 'The token ${TOKEN} may be wrong, expired or revoked.'],
  ['any host is taken as the site', "\\.atlassian\\.net$/.test(name) ? name : ''", '\\.atlassian\\.net$/.test(name) ? name : name'],
  ['the first of two same-named things is picked', 'if (found.length === 1) return found[0];', 'if (found.length >= 1) return found[0];'],
  ['a move that needs a field filled is made anyway', 'if (needed.length) throw', 'if (needed.length > 99) throw'],
  ['the check has no time limit of its own', 'const CHECK_BUDGET_MS = 8000;', 'const CHECK_BUDGET_MS = 60000;'],
  ['an argument the tool does not have is ignored', 'if (!Object.hasOwn(properties, key)) {', 'if (key === null) {'],
  ['the check does not confirm the Cloud ID\'s site', '      await sameSite(budget);\n      return result(`Connected', '      return result(`Connected'],
  ['a rate limit is not reported as unreachable', 'if (me.status === 429 || me.status >= 500) return', 'if (me.status >= 500) return'],
  ['a long description is listed before the labels', "      remove_labels: LABELS('Labels to take off.'),\n      description: TEXT('The new body, as plain text. It replaces the old one.', 30000),", "      description: TEXT('The new body, as plain text. It replaces the old one.', 30000),\n      remove_labels: LABELS('Labels to take off.'),"],
];

const say = (line) => process.stdout.write(`${line}\n`);
const AT_ONCE = 4;
const FIRST_PORT = 47312;
const work = realpathSync(mkdtempSync(path.join(tmpdir(), 'jira-breakages-')));
const shipped = readFileSync(path.join(root, 'addon', 'connector.js'), 'utf8');
let missed = 0;

// One run of the tests on one version of the connector, in a copy and on a
// port of its own. Gives the number of red rows.
async function failures(lane, connector) {
  const folder = path.join(work, String(lane));
  writeFileSync(path.join(folder, 'addon', 'connector.js'), connector);
  const run = spawn(process.execPath, ['--test', 'test/connector.test.mjs'], {
    cwd: folder, env: { ...process.env, JIRA_STAND_IN_PORT: String(FIRST_PORT + lane) }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  for (const stream of [run.stdout, run.stderr]) stream.setEncoding('utf8').on('data', (text) => { out += text; });
  await once(run, 'close');
  const count = /^\S+ fail (\d+)$/m.exec(out);
  if (!count) throw new Error(`The tests did not run to their end:\n${out}`);
  return Number(count[1]);
}

try {
  for (const [name, from] of BREAKAGES) {
    if (shipped.split(from).length !== 2) throw new Error(`This break no longer applies to the connector: ${name}`);
  }
  const waiting = [['nothing broken', '', ''], ...BREAKAGES];
  await Promise.all(Array.from({ length: AT_ONCE }, async (_, lane) => {
    for (const name of ['addon', 'test']) cpSync(path.join(root, name), path.join(work, String(lane), name), { recursive: true });
    while (waiting.length) {
      const [name, from, to] = waiting.shift();
      const red = await failures(lane, from ? shipped.replace(from, () => to) : shipped);
      if (!from) {
        if (red) throw new Error('The tests fail before anything is broken.');
        continue;
      }
      if (red === 0) missed += 1;
      say(`${red ? 'caught' : 'MISSED'}  ${String(red).padStart(2)} red  ${name}`);
    }
  }));
} finally {
  rmSync(work, { recursive: true, force: true });
}
say(missed ? `${missed} of ${BREAKAGES.length} were not caught.` : `All ${BREAKAGES.length} were caught.`);
process.exitCode = missed ? 1 : 0;
