# inventory-api

## Agent skills

### Issue tracker

Issues live as local markdown files under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Ticket workflow

Each ticket gets its own **ticket branch**, created from `main`. Name it after the ticket: the file number and slug for local markdown (`01-register`), the issue number and a short slug for an online tracker (`12-register`).

When I run `/implement`:

1. Create the ticket branch from `main` and switch to it.
2. Tell me the branch name, then write code. All work for the ticket goes on this branch.

After `/implement`, a ticket is **in review**: it waits for my review. Mark it done and merge only when I say the review passed. Then:

1. On the ticket branch, commit every uncommitted change of the ticket.
2. Local markdown: on the ticket branch, set `Status: done` in the ticket file and commit that change. If every ticket of the feature is now done, also set `Status: done` in `.scratch/<feature>/spec.md` in the same commit.
3. Merge the ticket branch into `main` with `git merge --no-ff`, then push `main`.
4. Online tracker (GitHub Issues and others): close the issue after the merge.

Write commit messages in English, in Conventional Commits format. Each commit of a ticket names the ticket: the file number and slug for local markdown, the issue number for GitHub Issues. Examples: `feat: add user registration (01-register)`, `feat: add user registration (#12)`.

A feature is **completed** when every ticket of it is done: in local markdown, every file in `.scratch/<feature>/issues/` has `Status: done`; in an online tracker, the spec issue and all its sub-issues are closed. Read specs and tickets only of features that are not completed. Treat a completed feature's spec as history: the code, `GLOSSARY.md` and `docs/adr/` describe the current state. Read a completed spec only when I name it.
