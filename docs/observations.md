# Observations

Things noticed about this repository that were outside the task in hand. One line each.

- 2026-12-24: The repository has no LICENSE of its own; only `addon/LICENSE` (MIT) exists, and `package.json` says MIT. Which licence the repository carries is its owner's choice.
- 2026-12-24: `addon/README.md` names three OAuth scope names for a token with scopes. They are read from Atlassian's OpenAPI file, not from the page where a person picks scopes for a token.
- 2026-12-24: The breakage table in `docs/testing.md` was made by hand. Nothing reruns it, so it will go stale as the connector changes.
- 2026-12-24: A copy of Atlassian's OpenAPI file is not in the repository; the design note pins it by checksum only. Whether Atlassian's terms allow a copy here is unchecked.
