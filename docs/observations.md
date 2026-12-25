# Observations

Things noticed about this repository that were outside the task in hand. One line each.

- 2026-12-24: The repository has no LICENSE of its own; only `addon/LICENSE` (MIT) exists, and `package.json` says MIT. Which licence the repository carries is its owner's choice.
- 2026-12-24: `addon/README.md` names three OAuth scope names for a token with scopes. They are read from Atlassian's OpenAPI file, not from the page where a person picks scopes for a token.
- 2026-12-24: Atlassian's OpenAPI file is kept in `.captures/`, which git ignores, so a fresh clone does not have it; the design note pins it by checksum. Whether Atlassian's terms allow a copy here is unchecked.
