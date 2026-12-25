# Current source checks

Start from the [reviewed revision](../README.md#build) with an isolated test bot, a new Relay and empty D1. Use only synthetic data. Verify one Work task, its scope and a fresh private test with separate evidence of open and reply. Record Web, iOS and Android separately. Mark unavailable steps as blocked or not run.

## Isolated source test

Build locally using the [English](../README.md#build) or [Ukrainian](../README.uk.md#build) guide. Check the archive digest, file manifest and generated Setup digest. Verify Dots Connect 0.2.0-dev.3 (dots-connect), its Connect Telegram entry point, Relay 0.1.33 and schema 4 separately. A published source archive cannot be imported as Setup. Leave existing installations untouched.

1. Use one isolated account, disposable bot and empty D1. Before deployment set TELEGRAM_INBOX_GROUPS=none. This build pauses on a missing or different value. No group participation.
2. Import Dots-Connect-Setup-v0.2.0-dev.3.zip on Web once. Test **Setup** and **Connect Telegram** separately in that original Work. Verify bot and webhook only in the widget. Block on missing controls. Preserve every pending update. Cancel foreign destinations unless separately authorized.
3. Pair privately within 300 seconds. Verify ownerDmOnly and both inventories. Reuse one exact authorized match. Stop on unknown, pending or duplicate. Only if both absent choose **Customize** → paired owner DM only → **Connect Work** → native approval. Check original Work, event telegram.message.received, channel=inbox, enabled task, rules and subscription.
4. Test Web and physical iPhone separately. Record iOS import separately. With permission send one fresh private Reply OK. Require a correlated Scheduled run in the original Work, openMessage and exactly one Telegram-accepted OK quoting that message. Relay evidence alone remains unverified.
5. Use offline fixtures only for exclusions, drift, denial, replacement and redelivery. Never replay a real send.

Record PASS, FAIL or NOT RUN per step with UTC time, device, client version, ZIP digest and redacted evidence. Keep private details out of public reports. Follow the [security policy](../SECURITY.md) for sensitive reports.


## Repeat the offline checks

Use Node 24 and the source build above, then run `npm test` and `npm run coverage`. For the optional browser rehearsal install Python Playwright and set CHROMIUM_PATH to a local Chromium. Point ONBOARDING_EVIDENCE to an empty directory outside the checkout. Run:

```sh
mkdir -p "$ONBOARDING_EVIDENCE"
node --test tests/setup-paths.test.mjs
python3 tests/owner-smoke.py
python3 tests/pilot-widget.py
for width in 320 390 1280; do python3 tests/widget-smoke.py "$width"; done
```

owner-smoke.py exercises the separate general-mode Site fallback, including POST → 303 → GET. pilot-widget.py exercises WF-1 widget approval against the actual local entry with a synthetic host. The browser renders the built Relay and widget using intercepted requests. Frames hide synthetic pairing codes and IDs. Timing runs from action to visible selector, excluding the screenshot. The separate stale tab checks rejection. Its extra click is outside the primary route. The external host, Telegram and Scheduled are simulated. The event subscription, challenge, owner pairing, open and send handlers execute locally. No physical taps or native approvals are measured here.

The graph starts with a verified ZIP on Web, uses the widget and Open Relay to pair, assumes available direct settings and automatic read-back, and counts each control, text entry, explicit return and mandatory Work approval separately. Extra native confirmations, focus taps and menus depend on the client. A graph terminal is an acceptance requirement. Verify it independently with an actual new Scheduled run. Record physical taps, typing and paste, app switches and waits separately. Never record a credential or pairing command.

[Documentation index](README.md) · [Project home](../README.md)
