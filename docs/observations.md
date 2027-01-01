# Observations

Things noticed about this repository that were outside the task in hand. One line each.

- 2026-12-24: The repository has no LICENSE of its own; only the add-on's own `LICENSE` (MIT) exists, and `package.json` says MIT. Which licence the repository carries is its owner's choice. Settled 2027-01-01: MIT, in `LICENSE`.
- 2026-12-24: 0.1.0's README (now in `docs/retired/jira-0.1.0/addon/`) names three OAuth scope names for a token with scopes. They are read from Atlassian's OpenAPI file, not from the page where a person picks scopes for a token.
- 2026-12-24: Atlassian's OpenAPI file is kept in `.captures/`, which git ignores, so a fresh clone does not have it; the design note pins it by checksum. Whether Atlassian's terms allow a copy here is unchecked.
- 2026-12-25: 0.1.0's README says a person sees each tool call before it is sent. That is so only for an agent that asks first. Put right in 0.2.0's README; 0.1.0's was left, since it is not to be listed.
- 2026-12-25: `npm test` holds 0.2.0's manifest to names written down on that date. Its behaviour is Atlassian's server and the app, and no test here covers that. The server's list kept has 13 tools, not the longer one, so four names are held only by the documentation and the real run.
- 2026-12-25: No test holds `addon/` to what is listed. A change made there without raising the version passes `npm test`, and is refused only when it is packed for the list.
