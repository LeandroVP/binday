# Contributing

## Workflow

1. Every change starts from a **GitHub issue** (user story, feature, bug or chore).
2. Create a branch from `main`:
   - `feat/<issue>-short-name` — new functionality
   - `fix/<issue>-short-name` — bug fix
   - `docs/<issue>-short-name` — documentation
   - `chore/<issue>-short-name` — tooling, CI, dependencies
3. Commit using [Conventional Commits](https://www.conventionalcommits.org/): `feat(reminders): allow several reminders per waste type`.
4. Open a pull request using the template. Link the issue with `Closes #<n>`.
5. The `ci` check must pass and all review conversations must be resolved.
6. The product owner reviews and merges (squash merge). Nobody pushes directly to `main`.

## Definition of done

- Acceptance criteria of the linked issue are met.
- Unit tests added or updated; CI is green.
- UI changes include screenshots in the PR.
- User-facing texts exist in German and English.
- Docs updated if behaviour or architecture changed.
