# Current source checks

Start from the [reviewed revision](../README.md#build) with an isolated test bot, a new Relay and empty D1. Use only synthetic data. Verify one Work task, its scope and a fresh private test with separate evidence of open and reply. Record Web, iOS and Android separately. Mark unavailable steps as blocked or not run.

## Isolated source test

Build locally using the [English](../README.md#build) or [Ukrainian](../README.uk.md#build) guide. Check the archive digest, file manifest and generated Setup digest. Verify Dots Connect 0.1.1 (dots-connect), its Connect Telegram entry point, Relay 0.1.29 and schema 4 separately. A published source archive cannot be imported as Setup. Leave existing installations untouched.

1. Use an isolated account, a disposable bot without a webhook, a fresh Relay with empty D1 and one consenting test group. Limit group intake to that group's numeric ID with `TELEGRAM_INBOX_GROUPS`. Use synthetic data only.
2. Import Dots-Connect-Setup-v0.1.1.zip on Web where available. Stop on a duplicate or replacement prompt and preserve the existing plugin. Test **Setup** and **Connect Telegram** separately. Confirm the bot identity, verify the inline controls and keep owner access authenticated. Cancel and stop if a different webhook exists. Test Cancel and Resume without creating duplicate resources.
3. Pair the test owner privately. Check **Scheduled** and the Relay subscription. Only if both are absent, approve one Work task for `telegram.message.received` with `channel=inbox`. For this pilot use **Customize** for direct requests only. Disable reactions, notes, external tools, independent posts and delegation in the saved instructions. Verify those rules on the task. They do not revoke tool access.
4. On a physical iPhone, resume in the same account. Verify the same Site, bot, Secret and listener. Record direct iOS import separately. With permission, try one fresh owner DM and one direct question in the approved topic. Require a distinct run, an open and a single Telegram-confirmed reply to each original message. Record latency.
5. Test redelivery and an excluded group with synthetic fixtures. Expect no duplicate dispatch or send, and no stored event or callback for that group. Never replay a real send. Repeat independently with the same ZIP and checksum in a second isolated setup without sharing credentials.

Record PASS, FAIL or NOT RUN per step with UTC time, device, client version, ZIP digest and redacted evidence. Keep private details out of public reports. Follow the [security policy](../SECURITY.md) for sensitive reports.


[Documentation index](README.md) · [Project home](../README.md)
