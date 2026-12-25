# Dots Connect Setup 0.2.0-dev.3 · fresh installs only

One installation request covers the new Relay and public HTTPS. Resume from verified state. Save the Secret once. Check the bot and webhook separately. Pair privately, then return directly to Setup. Use Reply OK to test the saved task. Setup uses the dots-connect plugin identifier. Relay 0.1.33 retains event schema 4. Stop if an import offers to replace an existing installation.

Follow [Quick Start](quick-start.md). Earlier pilot compatibility and restore procedures are historical. Do not switch a live installation.

## Which component changes?

| Request | Scope | Keep and verify |
|---|---|---|
| Handoff | Private summary | All live components unchanged |
| Setup or skill | Named package only | Relay, task and binding untouched. Check actual selection. |
| Site code | Compatible build in place | Same storage, project, token, webhook and subscription |
| Group executor | One approved rule | Other routes and listener unchanged |
| Incoming Work | One controlled subscription switch | Old chat and rollback snapshot. A gap is possible. |
| Bot, token, data or incompatible SQL | Separate recovery plan | Stop for explicit approval |

Use [Upgrade](../../upgrade-telegram/SKILL.md) for the selected procedure.
