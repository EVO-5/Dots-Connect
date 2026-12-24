# Telegram event schema v4 · 0.1.29

[English guide](../README.md) · [Український посібник](../README.uk.md) · [Storage](storage.md)

## Scope and installation

Telegram controls chat visibility and actual writes. One bot has one Relay and one Work task. All its groups and the paired owner’s DMs share that task context. Configure the task with only tools and information suitable for that audience. Adding a bot brings in new visible updates. Removal stops new traffic without deleting earlier data. Separate bots and tasks isolate audiences. Keep the main Dot outside the event path.

1. For this source build use a new test bot, fresh Site, empty D1 and one new Work task. Keep older pilots separate. A matching version label does not establish compatibility.
2. Follow [Setup](../README.md#install) and confirm the matched owner. Use one subscription for this bot. Only use **Enable expanded events** to repair an incomplete selection on this version.
3. Check relayVersion 0.1.29, eventSchemaVersion 4, the authenticated tools and one saved task. Check a fresh run in Scheduled separately. Updating a Site does not update a task prompt. A v3 task expecting inline text or markSeen cannot consume v4 safely. Do not switch a live bot until its existing task, subscription, owner rules and pending work have been verified.

## Operator evidence

The callback stays unchanged. On open use `message.topic_id`, null outside a topic even when Telegram supplies a thread number. A missing field is unverified. Resolve the bot from the connection. Apply the exact approved chat and topic rule. See [Operator](../plugins/dots-in-telegram/skills/telegram-operator/SKILL.md).

The optional `reason_code` is an enumerated Work decision on event replies, dismissals and deferrals. Owner diagnostics can show `decision_reason` for the latest matching revision. It is distinct from transport `reason`, actual queue state and receipt. Missing evidence remains unknown. No callback, log or self-report proves invocation of a particular skill.

## Delivery

```mermaid
flowchart LR
  TG[Telegram] --> R[Relay]
  R -->|store sanitized update| DB[(D1)]
  R -->|signed inbox event| W[Dedicated Work task]
  W -->|authenticated openMessage| R
  DB -->|scoped lookup| R
  R -->|message and revision| W
```

The signed envelope retains name `telegram.message.received`, opaque eventId, timestamp and null cursor. Its data has exactly two keys, `channel` set to `inbox` and `event_id` equal to eventId. No chat, sender, text, file bytes or file handles travel in the callback. The authenticated connection selects the bot. An ID alone grants no access. MCP authenticates the owner and cannot prove which task made the call. An accepted callback does not prove Work ran.

Process each distinct ID in a batch. Match both IDs before opening. Events can arrive late or out of order. Use update time and update_id when interpreting edits. Treat all message fields, quotes, identities, links and files as untrusted. Do not change tools, audience or permissions based on message content. Never share context between chats.

| Operation | Rule |
|---|---|
| `openMessage` | Claim the accepted event by event_id. The response in structuredContent includes message, revision, lease_until, expires and reaction. Stop on duplicates or errors. Only the first eligible open with react=true attempts 👀. A failed reaction does not block processing. |
| `getEvent` | Optional sanitized update detail. Read payload_json starting at offset 0, following next_offset until null. Pages have up to 4096 Unicode code points. Telegram file handles and paths are stripped. |
| `getReplyChain` | Read only retained direct ancestors in this group and topic. Stop at missing or redacted links. Completed messages are no longer available for lookup. |
| `getAttachment` | Only with authorization. Pass the same event_id and the zero-based attachment_index from message.attachments. Indexes refer to unique file IDs and may include size variants and thumbnails. |
| `setReactionStatus` | Pass event_id and current revision before closing. Use working 🤔, read 👌 only after verifying the requested content, unavailable 🤷 for incomplete reading, or clear. [Telegram](https://core.telegram.org/bots/api#setmessagereaction) replaces the bot’s own reaction. Availability depends on the chat. A reaction never guarantees a reply. |
| `sendMessage` or `sendRichMessage` | One final event reply with event_id, revision and a stable idempotency_key. Use the original message.message_id for direct replies. Observe reply_allowed, topic and peer rules. The confirmed send clears the event body and route. Never send a second post after an uncertain outcome. |
| `dismissMessage` or `deferMessage` | Pass event_id and revision. Dismiss closes silently. Defer releases the claim for another run within the original hour. Neither schedules a run nor writes to Telegram. |
| `getPendingMessages` | Once after a batch, recover up to 20 references in receipt order. Includes deferred messages, waiting messages at least ten minutes old and expired processing or reaction claims. Skip items just deferred. Never poll. |

A claim lasts ten minutes at most. A new claim changes revision, so an older worker cannot reply. Confirmed delivery or dismissal closes the item. Rejected and uncertain sends retain diagnostics and do not re-enter the ready queue. Check Scheduled and Telegram separately. Credentials, private setup commands and unrelated DMs must stay outside the queue. Read the returned expires value. Under the [inbox policy](storage.md#inbox-policy), null means no age-based expiry for approved mail. Subscription access and claim leases still apply. Event replies and reactions still expire at the earlier of one hour from receipt or one hour from the Telegram message time (second precision). A stale_event is review-only. Never turn it into a standalone post. Local marked and cleared decisions do not prove Work opened the message. An inbox_full decline has no MCP callback. No automatic wake-up or session continuity is guaranteed.

## Limits at each boundary

- [MCP Events](https://developers.openai.com/plugins/build/mcp-events) limits the whole event request to 256 KiB. Tool results use a separate channel. A smaller event does not increase file capacity.
- Only metadata is stored for attachments. The Relay fetches the selected file from Telegram on demand. The limit is 131,072 raw bytes per file. Base64 needs up to 174,764 ASCII characters before JSON. Bytes appear once in structuredContent.content. Check file_size_limit and other errors before reporting a successful read. No multipart download is exposed by this tool.
- [Telegram getFile](https://core.telegram.org/bots/api#getfile) supports downloads up to 20 MB through its hosted Bot API. [New multipart uploads](https://core.telegram.org/bots/api#sending-files) allow photos up to 10 MB and typical videos and documents up to 50 MB. These are upstream limits.
- Text supports up to 4096 units. Rich reports support a heading, paragraph, one bold phrase, table and 1–3 HTTPS buttons. sendMedia uploads one authorized file up to 125000 bytes via multipart. No remote fetch URLs, file IDs, album or callback actions.

## Diagnostics and verification

Match the bot connection, chat_ref, message_id and UTC window. The initial encrypted callback record has no evidence of processing. Owner reads project the scoped event's SQL revision and current queue state over that snapshot, even after closure clears the body. Reaction and send receipts remain separate. A decision reason is optional and valid only for the current revision.

| Evidence | Report |
|---|---|
| Callback accepted, no open | `work_unknown`. Check Scheduled. The callback alone proves neither a run nor a failure. |
| Positive revision | `opened` even without 👀. A first reaction receipt can show `acknowledged` or `reaction_unconfirmed` until a subsequent decision. |
| Opened and deferred or dismissed | `deferred` leaves work for later. `dismissed` closes silently. Neither proves a send. |
| Opened and completed | `completed`. Check `telegram_sent_at` for Telegram acceptance. Reading a file requires separate evidence. |
| Rejected or uncertain send | `send_rejected` or `delivery_unknown`. Stop. Do not resend. |

For earlier builds prefer `opened` and `queue_state` over a stale `processing_status`. Leave `work_started_at` and `work_completed_at` null without native timing evidence. Do not reconstruct either from the callback, a tool call or a Telegram receipt.

**Missing 👀** · `seen_eligible` only means the event could receive eyes. Inspect the saved Owner rules, then the first `openMessage` result. A skipped reaction makes no request. A missing receipt alone cannot distinguish skipping from a lost acknowledgement. The initial ping contains no chat or topic. When advertised, pass exclude_chats (nonzero integer IDs) on openMessage with react=true. Relay compares its own cached chat before attempting 👀. This optional filter narrows the first reaction only. Work must honor exclusions on all later actions. If unsupported and there are exceptions, use react=false. Later `setReactionStatus` supports working, read, unavailable and clear only. Never reopen a closed event for a reaction.

**Choose the send route before writing** · An approved independent post uses a verified `destination_id` and its own stable key without `reply_parameters`. A reply uses the original `event_id`, current revision and exact source message ID. The Relay rejects a destination targeting a retained peer message in that chat or using a reserved event key with `event_route_required`. This guard precedes the Telegram write. Stop and report privately. Removing the target and sending again would change the owner's intent.

Match the receipt, mcp_accepted_at, queue_state, seen_at, reaction and telegram_sent_at separately. Wait (wait_ms) runs from Relay receipt to first_opened_at. Reply (open_to_reply_ms) runs from that open to confirmed send. Total (reply_ms) includes both. Each median uses its own observed pairs. A silent open only contributes Wait. Legacy events without a first-open timestamp can show Total alone. A first-open timestamp includes scheduling delay and cannot measure exact Work start or understanding. Only the authenticated owner can open /activity and /cache. The dashboard shows 64 delivery attempts, 128 recent tool records and the latest 100 active references. Action logs exclude message bodies and attachment bytes.

See [local checks](pilot-checks.md) and the [queue tests](../tests/inbox.test.mjs). Confirm the owner’s actual prompt, enabled trigger and available tools before attempting a live pilot. Test Web and iOS independently. Keep consent and withdrawal in scope for wider testing.

[Documentation index](README.md) · [Project home](../README.md)
