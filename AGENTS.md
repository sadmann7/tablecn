# Agents

- Every file under `src/registry/bases/radix` has copies in `base`, `aria` and `ui-sdk`. Make each change in all four; `pnpm check:bases` fails on drift.
- Default to no comment. Write one only for a constraint, an external quirk, or an invariant the code can't show, never to restate names, narrate steps, or explain the fix. `pnpm lint` checks the form.
- Before handing back, run `pnpm check` and `pnpm test`.

## Skills

`.agents/skills` holds the skills for this repo, and `.claude/skills` links to it. Read a skill's `SKILL.md` and follow it before the work it covers.

- `ui-sdk`: anything under `src/registry/bases/ui-sdk`. It links to the copy that ships in `@ui-sdk/core`, so it matches the installed version. Its docs are in `node_modules/@ui-sdk/react/docs`; start from `llms.txt`.
