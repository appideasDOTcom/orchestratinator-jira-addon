# Rules version 0.1.0's connector kept

Moved here from the repository's brief when the version was retired, 2027-01-01.

Each is held by a test row; do not relax one without its reason going too.

- **The token goes to `<name>.atlassian.net` or `api.atlassian.com` and
  nowhere else.** The site setting is refused, before any request, unless it
  is one name under `atlassian.net`; a redirect is never followed. The add-on
  tells people those are the hosts it connects to, and nothing else makes
  that true.
- **`connector.js` has no test switch.** The tests load `test/reroute.cjs` in
  front of it. What is tested is the file that ships.
- **With a Cloud ID, every write first asks Jira which site this is**, and
  stops with nothing written when it is not the site in the settings.
- **"Nothing found" is never passed on unproven.** Jira can answer a bad token
  as an anonymous visitor: an empty search, a 404. The connector asks who is
  signed in before it reports an empty or refused answer.
- **Nothing is picked for the person.** A space, an issue type, a move and
  an assignee are each named in the call, matched by name, and refused when
  the name matches none or more than one.
- **No setting is ever written out**: not in a result, an error or stderr.
