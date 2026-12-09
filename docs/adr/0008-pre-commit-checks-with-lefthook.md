# 0008: Pre-commit checks with lefthook

Status: accepted
Date: 2026-12-09

## Context

CLAUDE.md asks for `pnpm typecheck`, `pnpm lint`, `pnpm format:check` and `pnpm test` before every commit, but nothing enforced it. Twice in December 2026 a commit went in with a lint error, because the command chain that ran the checks went on to commit after lint failed. CI caught nothing in time either, as both commits were still local; they were amended before pushing.

The repo is a pnpm workspace with three TypeScript packages (`apps/mobile`, `apps/api`, `packages/shared`), each with its own ESLint config and `tsconfig`, plus Terraform in `infra/`. The phone and the API import the shared package.

## Options considered

1. lefthook: one config file and one binary, commands that can run per package (`root`) on matching staged files (`glob`), in parallel
2. husky with lint-staged: husky only runs the hook, lint-staged picks the files; two tools and two configs, and per-package commands need one lint-staged config per package
3. Nothing in git, and rely on CI: CI runs after pushing, which is too late for a commit that should never have been made

## Decision

Option 1. `lefthook.yml` runs, in parallel, before each commit:

- Prettier, check only, on the staged files it handles (`--ignore-unknown`, respecting `.prettierignore`)
- ESLint in each package on its staged files, with the package's config
- TypeScript on each whole package with staged files, since a type error can come from a file that didn't change; a staged file in `packages/shared` checks all three packages. The check is incremental, with its state in `node_modules/.cache/tsc/`
- `terraform fmt -check` on staged `.tf` files

Tests don't run in the hook: they take about a minute and run before pushing and in CI.

## Consequences

- A commit with a lint, type or formatting error is refused, with the error. Formatting is never fixed by the hook, so a commit holds exactly what was staged.
- Measured on 2026-12-09, warm, with one staged file: 0.5 to 0.6 s for docs only, 2.2 to 2.9 s for the phone, 2.0 s for the API, 2.4 to 2.5 s for the shared package (all three typechecked). Without the incremental state, the first phone check took 7 to 8 s, alongside ESLint.
- The hook checks staged files as they are on disk, so unstaged edits in the same file are checked too, and typecheck sees the whole package as it is on disk. CI still runs everything on what was pushed.
- `pnpm install` installs the hook through the root `prepare` script, which skips it when there's no `.git` (EAS builds and other copies without git). lefthook's own postinstall is declined in `pnpm-workspace.yaml`.
- `git commit --no-verify` skips the hook. It's for emergencies only.

## References

- [lefthook configuration](https://lefthook.dev/configuration/)
