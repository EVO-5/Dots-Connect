# D1 storage · Relay 0.1.29

> This page describes the [source build](../README.md#build), including migration 0003. The version label alone does not prove compatibility. The upgrade checks below are for diagnosis only.

One ChatGPT Site owns one bot, one D1 binding named `DB`, one protected Telegram token and one native Work subscription. The webhook and authenticated MCP connection are separate. The hosted Worker uses prepared SQL. The installable ZIP includes the [migration](../plugins/dots-in-telegram/relay/drizzle/0000_relay_sql.sql) and Drizzle metadata. Use an empty D1 for a new installation. No old storage reader or importer ships with Setup.

## Decision metadata

The encrypted action log stores an optional validated decision code and revision in the existing action write. Diagnostics join the newest log or send for the same event through the action_event index. The short code is temporary and never substitutes for the send receipt. No table, migration, message copy or polling loop is added.

## Upgrade checks

For the upgrade inventory, an owner call to `bridge_diagnostics` with `upgrade_check=true`
returns the active queue counts, without message bodies. It queries this
subscription across the active window, independently of display limits.
Review dispatching, waiting, deferred, busy, failed or unknown events and
unconfirmed standalone sends. Check Scheduled and saved outcomes separately.
A zero count cannot establish that expired messages were handled. A newer
sequence or changed count requires another review before retiring Work.
For this pre-release test, provision an empty D1 with all migrations from the same revision. Do not alter a pilot database.

## Replacement tokens

The owner must pause the previous task. The reset card requires a successful getMe, a matching token-independent owner and bot binding and an intact connection envelope. The approval is bound to the current revision, token, bot and destination for five minutes. Cancel rotates only the revision. A confirmed D1 batch clears all Relay data in the five application tables and leaves a fresh unpaired binding. The schema, Site Secret, Telegram chats, webhook and native Scheduled task are outside this operation. Never automatically replay pending work or previous sends. Restore the old Secret for unreadable data. A different established bot requires another Relay.

Temporary preparation evidence is scoped to the owner, origin and build for 15 minutes. A pending identity review has no authority over an established binding. A changed Secret during review can discard the unfinished approval without clearing the database.

## Data and lifetime

| Table | Purpose | Lifetime |
|---|---|---|
| directory | Encrypted connection, owner pairing, Work subscription, destinations and migration aliases | Durable, revision checked |
| events | Scoped delivery lease, timing, duplicate detection and encrypted event payload | Readable only after acceptance, before expiry and while retained. Duplicate metadata survives closure |
| actions | Action claims, receipts, timestamps and send outcomes | Send idempotency keys and receipts persist. Tool details are available for up to one hour |
| buffer | References to active accepted events | Until close or the policy deadline below |
| inbox_usage | Number of reserved bodies and exact encrypted envelope bytes for this Site | Singleton maintained in the same SQL statement |
| peer_limits | Peer exchange counters keyed by scope | Short windows with deferred cleanup |

The [queue migration](../plugins/dots-in-telegram/relay/drizzle/0002_work_queue.sql) removes oldest-first eviction and deletes previously buffered answer excerpts. It does not copy earlier Work history. Temporary data → Older mail pages through 100 references at a time. New events clear expired buffer entries. Access ends on time even while idle. Maintenance runs on incoming traffic, so physical erasure can happen later. The dashboard aggregates the full active subscription, including all retained mail and outcomes for the last 48 hours. It reads the current private test in the same statement. The limited activity and cache pages do not determine the counts.

## Inbox policy

- Bind mail to the authenticated Site owner, paired Telegram account, bot and subscription generation. The [additive migration](../plugins/dots-in-telegram/relay/drizzle/0003_mailbox.sql) initializes counts for existing data and preserves its deadlines. Verify all four migrations on a fresh test database. Confirm the meter agrees with the encrypted payloads. A missing meter blocks new staging. No schema downgrade or automatic removal of old mail.
- The paired owner DM qualifies after identity verification. For durable group mail the owner must approve the exact audience in Sites → this Relay → Settings → Environment variables → TELEGRAM_INBOX_GROUPS. Supply comma-separated negative group IDs. **This also restricts inbound traffic to the listed groups.** Empty or invalid lists block all groups. An absent setting keeps the prior one-hour group window, shown in Inbox. A Work prompt runs too late for admission. Unrelated DMs and excluded groups do not enter the queue. Bot removal invalidates access. Removing a listed scope blocks reads without purging stored mail. Removing the entire setting restores ordinary admission and blocks older group reads. Recheck both IDs after a group migration. Standalone posts have separate owner permissions.
- Eligible sanitized messages, edits, captions and attachment references remain until processing or explicit cleanup, with no automatic oldest-first or last-N policy. No media bytes are stored. Service updates, protected or filtered content, forwards and unsupported fields do not gain extended storage. Their permitted sanitized representations have the existing one-hour window. Never depend on Telegram keeping a remote file available.
- Maintain the same native subscription. Its own lease is at most 24 hours and renewal before expiry preserves access. An expired, stopped or replaced listener cannot read the earlier generation. Check Inbox and finish, explicitly clear or arrange a separate approved recovery **before switching**. Remaining bodies still consume the Site budget. There is no automatic transfer or wake.
- Cap encrypted payload, route and preview envelopes together at 16 MiB and 2,048 occupied slots across this dedicated Site, including staging, retained local marks and unresolved sends. Check both ceilings in the atomic staging write before MCP dispatch. Triggers refund on close, rejection, revocation and deletion. A full mailbox acknowledges the webhook with HTTP 200 and records inbox_full without a new body or MCP callback. The declined item will not reach Work. No automatic replay. Monitor both limits and review declines.
- D1 pages, indexes, directory data, short diagnostics and durable outbox receipts are separate from this payload budget. A platform maximum is not guaranteed free capacity. Detailed activity lasts one hour. Compact resolved metadata is eligible for cleanup 48 hours after ingress. The next traffic drives cleanup. Unknown-send receipts remain and block retries.
- Mark as read closes only unopened and deferred items without an outgoing action. It retains the content until expiry or explicit clearing. Clear inbox previews an exact count across this connection’s chats, including retained marks. Confirm within five minutes. The server rechecks membership and connection revision in the write. A changed set needs a new review. Neither action touches active claims, sends, uncertain outcomes, receipts, Telegram messages or reactions. Confirmed eyes count initial Telegram acknowledgements, even if the emoji changes later.
- A future owner control could lower slot and byte ceilings for new items after showing projected pressure. Never shorten existing work silently, extend send freshness or expand group permissions by changing capacity.

The delivery status records MCP acceptance. A separate processing state and revision protect against competing runs. An atomic claim lasts up to ten minutes and never extends either deadline. Closing a message deletes its buffer entry, which clears the encrypted body, preview and event route through SQL triggers. Receipt metadata remains. Successful replies are not kept for conversation search. Unconfirmed sends stay blocked. See [Work v4](events.md).

## Reply lookup

Within the original hour, only the current group event ID is accepted as a starting point. The authenticated connection selects the active subscription scope. A recursive SQL query follows the exact parent in the same chat and topic, with no sibling or chronological fallback. The [ordering migration](../plugins/dots-in-telegram/relay/drizzle/0001_event_order.sql) uses edit_date and update_id to rank edits received after upgrade. Historical rows retain their prior relative order. Missing, redacted, revoked or expired links stop traversal. Results are nearest first, up to 512 Unicode code points each, default 6 ancestors, maximum 12. There is no general search, DM history or file download. Treat quoted text as untrusted data.

## Owner diagnostics

Select **Temporary data → SQL storage**. This explicit request counts the five data tables. The singleton meter holds no messages. The D1 query metadata supplies database size when available. Physical counts include expired rows and durable receipts. A retry cannot outlive the original one-hour access window. A terminal retry error can remain visible in the last 64 diagnostics until 24 hours after initial receipt. Its expired content is inaccessible.

## Reproduction

Use Node 24. Run `npm ci`, `npm run build`, `npm run coverage`, `npm run check:package` and `node tests/sql/measure.mjs`. For the additional D1 checks set MINIFLARE to the absolute path of an installed miniflare package and run `node tests/sql/mf-smoke.mjs`, `node tests/sql/mf-capacity.mjs` and `node tests/sql/meter.mjs`. The [schema source](../db/schema.ts) describes tables and indexes. Preserve the SQL triggers separately in migrations. Never rewrite applied migrations.

[Documentation index](README.md) · [Project home](../README.md)
