// Holds an add-on that signs in to the tool list its service answered with.
//
//   node .claude/skills/hosted-tools/check-names.mjs <add-on folder> <tool list.json>
//
// The add-ons list's own tools read the folder only. This reads what they
// cannot: whether each named tool is in the service's list, and whether each
// argument in `unless` is one the tool takes. It then prints every argument a
// tool that changes something takes, for a person to read. It calls nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const [folder, listFile] = process.argv.slice(2);
if (!folder || !listFile) {
  process.stderr.write('Give the add-on folder, then the tool list.\n');
  process.exit(2);
}
const say = (line) => process.stdout.write(`${line}\n`);
const { server } = JSON.parse(readFileSync(path.join(folder, 'addon.json'), 'utf8'));
const answer = JSON.parse(readFileSync(listFile, 'utf8'));
const tools = new Map((Array.isArray(answer) ? answer : answer.tools).map((tool) => [tool.name, tool]));
const everyday = new Map((server.everyday || []).map((entry) => (typeof entry === 'string' ? [entry, []] : [entry.tool, entry.unless])));
let wrong = 0;

for (const name of server.tools) {
  const tool = tools.get(name);
  const asks = everyday.has(name) ? everyday.get(name) : null;
  if (!tool) {
    say(`NOT IN THE LIST  ${name}${asks && asks.length ? '  (so its unless is unchecked)' : ''}`);
    if (asks && asks.length) wrong += 1;
    continue;
  }
  const schema = tool.inputSchema || {};
  const takes = Object.keys(schema.properties || {});
  const reads = tool.annotations?.readOnlyHint === true;
  say(`${reads ? 'reads  ' : 'CHANGES'}  ${name}  ${asks === null ? 'always asks' : asks.length ? `asks with ${asks.join(', ')}` : 'never asks'}`);
  for (const argument of asks || []) {
    if (!takes.includes(argument)) { wrong += 1; say(`  WRONG: it takes no argument "${argument}"`); }
    if ((schema.required || []).includes(argument)) { wrong += 1; say(`  WRONG: "${argument}" is required, so it always asks`); }
  }
  if (!reads) {
    say(`  takes: ${takes.join(', ')}`);
    if (schema.additionalProperties !== false) say('  may take arguments it does not list, so a misspelt one could pass');
  }
}
say(wrong ? `${wrong} wrong.` : 'Every unless argument is one its tool takes.');
process.exitCode = wrong ? 1 : 0;
