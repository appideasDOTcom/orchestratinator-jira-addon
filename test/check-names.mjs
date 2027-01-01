// Holds an add-on that signs in to the names of its service's tools.
//
//   node test/check-names.mjs <add-on folder> <names.json> [another list ...]
//
// The add-ons list's own tools read the folder only. This reads what they
// cannot: whether each named tool is one the service has, whether each
// argument in `unless` is one the tool takes, and whether every argument
// decided to ask is in there. It calls nothing.
//
// A list is this repository's own (test/atlassian-names.json) or the answer a
// service gave to tools/list. Given both, it also holds the arguments in one
// to those in the other, so a new argument from the service shows up here.
// It ends with 1 when anything is wrong, a tool in none of the lists included.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const [folder, ...listFiles] = process.argv.slice(2);
if (!folder || !listFiles.length) {
  process.stderr.write('Give the add-on folder, then one or more lists of names.\n');
  process.exit(2);
}
const say = (line) => process.stdout.write(`${line}\n`);
let wrong = 0;
const fault = (line) => { wrong += 1; say(`WRONG  ${line}`); };

// What one list says of a tool. `takes` is null when it does not say.
function read(tool) {
  if (tool.inputSchema) {
    return { takes: Object.keys(tool.inputSchema.properties || {}), required: tool.inputSchema.required || [], asks: null };
  }
  if (tool.asks) return { takes: [...tool.asks, ...tool.runs], required: tool.required, asks: tool.asks };
  return { takes: null, required: [], asks: null };
}

const known = new Map();
for (const file of listFiles) {
  const answer = JSON.parse(readFileSync(file, 'utf8'));
  for (const tool of Array.isArray(answer) ? answer : answer.tools) {
    if (!known.has(tool.name)) known.set(tool.name, []);
    known.get(tool.name).push(read(tool));
  }
}

const { server } = JSON.parse(readFileSync(path.join(folder, 'addon.json'), 'utf8'));
const entries = (server.everyday || []).map((entry) => (typeof entry === 'string' ? { tool: entry, unless: [] } : entry));
const twice = (list) => new Set(list.filter((name, at) => list.indexOf(name) !== at));

for (const name of twice(server.tools)) fault(`${name} is in server.tools twice`);
for (const name of twice(entries.map(({ tool }) => tool))) fault(`${name} is in server.everyday twice`);
for (const { tool, unless } of entries) {
  if (!Array.isArray(unless)) fault(`${tool} is in server.everyday with no "unless" that can be read`);
}
const everyday = new Map(entries.map(({ tool, unless }) => [tool, Array.isArray(unless) ? unless : []]));

for (const name of everyday.keys()) {
  if (!server.tools.includes(name)) fault(`${name} runs without asking and is not in server.tools`);
}
for (const name of server.tools) {
  const unless = everyday.get(name);
  say(`${name}: ${!unless ? 'always asks' : unless.length ? `asks with ${unless.join(', ')}` : 'never asks'}`);
  const lists = known.get(name);
  if (!lists) {
    fault(`${name} is not in the list`);
    continue;
  }
  const told = lists.filter((entry) => entry.takes);
  for (const { takes } of told.slice(1)) {
    const differ = [...new Set([...told[0].takes, ...takes])].filter((argument) => !told[0].takes.includes(argument) || !takes.includes(argument));
    if (differ.length) fault(`${name}: the lists differ on ${differ.join(', ')}`);
  }
  if (!unless) continue;
  if (unless.length && !told.length) fault(`${name}: no list gives its arguments, so its unless is unchecked`);
  for (const argument of unless) {
    if (told.some(({ takes }) => !takes.includes(argument))) fault(`${name} takes no argument "${argument}"`);
    if (told.some(({ required }) => required.includes(argument))) fault(`${name}: "${argument}" is required, so it always asks`);
  }
  for (const argument of told.flatMap(({ asks }) => asks || [])) {
    if (!unless.includes(argument)) fault(`${name} runs without asking when given "${argument}", which was decided to ask`);
  }
}
say(wrong ? `${wrong} wrong.` : `${server.tools.length} tools. Nothing wrong.`);
process.exitCode = wrong ? 1 : 0;
