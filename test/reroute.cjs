// Loaded in front of the connector by the tests, and by nothing else. It
// sends every request the connector makes to the stand-in Jira on this
// computer, with the host it was meant for in front of the path, so the
// connector under test is the file exactly as it ships.
'use strict';

const port = process.env.STAND_IN_PORT;
const real = globalThis.fetch;

globalThis.fetch = (input, init) => {
  const url = new URL(String(input));
  // A host that is "down": what fetch does when nothing answers.
  if (url.hostname === 'down.atlassian.net') return Promise.reject(new TypeError('fetch failed'));
  return real(`http://127.0.0.1:${port}/${url.protocol.slice(0, -1)}/${url.hostname}${url.pathname}${url.search}`, init);
};
