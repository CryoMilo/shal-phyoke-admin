# untangle vs ponytail: should both stay in this project? (2026-12-06)

**Verdict: keep both, with one rule.** They do different jobs, and only one of them starts on its own.

## Side by side

| | untangle (`.claude/skills/untangle-codebase`, project scope) | ponytail (DietrichGebert v5.3.3, user plugin) |
|---|---|---|
| Purpose | A one-time, whole-codebase structural refactor: hidden links, needless links, surplus, special cases | Lazy-senior-dev coding style: the smallest complete change, YAGNI, short replies |
| How it starts | **Manually only.** `disable-model-invocation: true`, so Claude never picks it on its own. You type `/untangle-codebase [area]`. | **Always on.** A SessionStart hook injects "PONYTAIL MODE ACTIVE" into every session and subagent. The UserPromptSubmit hook tracks the mode level. |
| Extra skills | none | `ponytail-audit` (whole-repo report that changes nothing), `ponytail-review` (diff review), `ponytail-debt` (lists `shortcut:` comments), `ponytail-gain`, `ponytail-help` |
| Files it writes | No standing files. When run, it edits source code (that is its job). | No repo files. It writes a usage ledger to `~/.config/ponytail/band/<project>.csv` (setting `ledger`, on by default). Its hook also injects a "codebase map" summary into context at session start. |
| Hooks | none | SessionStart, SubagentStart, UserPromptSubmit, plus a status band module |
| Touches CLAUDE.md or AGENTS.md | no | no |

## Where they could collide

1. **Opposite instructions during an untangle run.**
   - untangle says: "start a thorough refactor … do not stop until there is nothing worth fixing left".
   - ponytail says: "the shortest working diff wins, … no abstraction nobody asked for".
   - While `/untangle-codebase` runs, ponytail's always-on rules pull toward smaller changes. They can also argue against new shared modules (`routes.js`, `orderMath.js`), even though untangle's fixes need them.
   - **Mitigation:** switch ponytail to `lite` for an untangle session (`/ponytail lite`), and keep each untangle run scoped to one area.
2. **Two "audit" commands.**
   - `ponytail-audit` is a ranked report of bugs, security, load and bloat. It changes nothing.
   - untangle is a structural refactor.
   - They overlap on dead code and duplication, but only untangle redesigns. Use ponytail-audit for health checks and untangle for restructuring.
3. **No overlap on files or hooks.** Neither writes CLAUDE.md, context files or settings, so there are no file conflicts.

## Rule for this project

- **untangle:** only on explicit request, one area at a time. Run it **after** fix item 8 (removing features), so it doesn't refactor code that will be deleted.
- **ponytail:** stays always on for everyday fixes, at `full`. Use `ponytail-review` before each PR. Set `lite` during untangle runs.
- **Overlap with superpowers:** superpowers' brainstorming and plans come first for new features. ponytail then keeps the implementation small. That combination is fine.
