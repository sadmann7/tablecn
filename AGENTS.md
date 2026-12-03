# Agents

- Every file under `src/registry/bases/radix` has copies in `base` and `aria`. Make each change in all three; `pnpm check:bases` fails on drift.
- Default to no comment. Write one only for a constraint, an external quirk, or an invariant the code can't show, never to restate names, narrate steps, or explain the fix. `pnpm lint` checks the form.
- Before handing back, run `pnpm check` and `pnpm test`.
