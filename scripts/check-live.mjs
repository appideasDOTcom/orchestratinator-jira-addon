// Holds the add-on's tools to the page where Atlassian writes down its server's
// tools, as it is right now. It signs in to nothing.
//
//   node scripts/check-live.mjs [<the page's address>]
//
// It ends with 1 when a tool the add-on names is no longer on the page. The page
// is documentation: it can be behind the server, and arguments are not read.
// What the server gives a signed-in person is held by test/check-names.mjs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 30000;
const address = process.argv[2] || 'https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/';
const say = (line) => process.stdout.write(`${line}\n`);
const stop = (line) => { say(`WRONG  ${line}`); process.exit(1); };

let text;
try {
  const answer = await fetch(address, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (answer.status !== 200) stop(`${address} answered ${answer.status}`);
  text = await answer.text();
} catch (error) {
  stop(`${address} could not be read: ${error.message}`);
}

// A name stands alone: "getJiraIssue" is not in a longer one.
const onPage = (name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(text);
const folder = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'addon');
const names = JSON.parse(readFileSync(path.join(folder, 'addon.json'), 'utf8')).server.tools;
const gone = names.filter((name) => !onPage(name));
if (gone.length === names.length) stop(`${address} names none of the tools: it is another page now`);
if (gone.length) say(`WRONG  Atlassian no longer names: ${gone.join(', ')}`);
say(`${names.length - gone.length} of ${names.length} tools are at ${address}`);
process.exitCode = gone.length ? 1 : 0;
