# Dots Connect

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
