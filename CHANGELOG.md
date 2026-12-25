# Dots Connect

## v0.2.0-dev.3 · private review only

Setup · 241819 bytes · SHA-256 `9fa8c6b7538a6d4c007c400adf70c74aceede1517e224b171bbe5d3acf1507d0`

- Relay 0.1.33 rechecks bot identity and webhook coverage before pilot sends and reactions. On transport_unverified, reconcile first and retain the original request key.
- Work-first requires fresh, consistent Scheduled and Relay evidence for the original Work before approval or reuse.
- Local Chromium checks intercept redirects with CDP. Native acceptance remains pending.

## v0.2.0-dev.2 · private review only

Setup · 241384 bytes · SHA-256 `605f9282145c8de4cfbeb19a5a06c0ef8f2046f53c7208f6b07ecbad29ea1a27`

[WF-1](plugins/dots-connect/skills/connect-telegram/references/steps.md#wf-1) · Relay 0.1.32, schema 4. Use a clean isolated Relay. No migration. This pilot only accepts the paired owner’s private messages. Missing or altered TELEGRAM_INBOX_GROUPS=none pauses the Relay. New eligible messages require fresh Telegram checks, adding latency and an external dependency.

- Verify and approve webhook changes in the widget only. Preserve pending updates. Cancel leaves prior delivery unchanged.
- Choose Customize → paired owner DM only → Connect Work. Check both inventories and native approval in the original Work.
- An accepted exact OK reply to the original private test remains unverified until a matching Scheduled run and the original Work binding are independently established. Never resend to fix missing evidence.
- Local simulations only. Native platform acceptance pending.

## v0.2.0-dev · local only

Setup · 240393 bytes · SHA-256 `681f4dd13ed687781ec49f797ecac278ddaeaab2881f82aab5b70399a14966c6`

[WF-1](plugins/dots-connect/skills/connect-telegram/references/steps.md#wf-1) · One Work, one monitor, one verified bot. Owner DM pilot only. Setup resumes pending Secret checks, requires renewed intent after expiry and blocks incomplete webhook coverage. Relay 0.1.31, event schema 4. No migration or remote update. Native activation, permissions and Scheduled delivery still need independent verification.

## v0.1.2 · Setup candidate · unreleased

- Confirm the account and plugin before connecting. One request covers the new Relay, private checks and public HTTPS. Native approvals still apply.
- Skip a saved Secret. Check status on return. Confirm identity and destination separately. Pending Telegram updates are preserved unless explicitly discarded on a fresh connection.
- Pair directly after webhook verification. Return to private Setup for one Work request. Verify a fresh private “Reply OK” against the Scheduled run, open and accepted reply.
- Fresh test installation only. Relay 0.1.30 keeps event schema 4 and the existing migrations. Earlier installs stay untouched. Web and physical iOS still require acceptance.

`Dots-Connect-Setup-v0.1.2.zip` · 238217 bytes · SHA-256 `746cbbfa60c23dec352574fa47e43f8b5c9ed4cd92e3745b301eb25c466c6def`

## v0.1.1 · Fresh Setup package · 2026-12-24

- Install **Dots Connect** from `Dots-Connect-Setup-v0.1.1.zip`. The old preview reused the `dots-in-telegram` identifier. Setup now uses `dots-connect` and version `0.1.1` throughout the manifest, local marketplace and build. GitHub source archives are for building only.
- The Setup card and Relay interface use the new name. The Telegram Relay remains on 0.1.29 with event schema 4, the same storage migrations and the same Connect Telegram entry point.
- Use a separate test bot and an empty Relay. This package does not migrate any pilot. Verify a real import and delivery separately on each client. See the [pilot checks](docs/pilot-checks.md).
- Setup ZIP SHA-256 · `ca8b9a0b3b3c93fc8012add902767b6a03fd81cd0dd49ae270fdabb8ae088ee2` (235,076 bytes).

## v0.1.0 · Source preview · 2026-12-24

Adapted from the Dots in Telegram project by EVO 5. The [English](README.md) and [Ukrainian](README.uk.md) guides describe the first source preview. This snapshot keeps the 0.1.29 label. Use a clean test installation only.

- Retained the Relay, schema, migrations, dependency locks, 13 skills, two original icons and [GPL v3](LICENSE) text. External dependencies retain their own licenses. The project name and its marks do not imply third-party endorsement.
- Omitted the release workflow and historical pilot and research material. Use [Dots-Connect](https://github.com/EVO-5/Dots-Connect) for source and [Issues](https://github.com/EVO-5/Dots-Connect/issues) for reproducible bugs. Check the file manifest before building. The source-only upgrade helper has no network transport. Local integrity, queue and handoff checks remain available.
- The bilingual documentation tests now enforce local build instructions. The release parser has a reserved offline test origin. No signed release or update channel is provided.

[Documentation index](docs/README.md) · [Setup diagram](docs/onboarding/README.md) · [Checks](docs/pilot-checks.md)
