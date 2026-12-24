---
name: telegram-media
description: Send an explicitly authorized photo, document, audio track, voice note or video through this bot's sendMedia tool. Use for an actual file upload. Skip drafts and unrequested attachments.
---

# Telegram Media

See the [role table](../telegram-operator/references/roles.md). Only the designated sender may act. For inbox replies [Operator](../telegram-operator/SKILL.md) owns the revision, stable key, reason_code and receipt. A draft executor never sends.

Follow [Telegram Send Message](../telegram-send-message/SKILL.md) for owner
authorization, audience and routing. Verify sendMedia on the selected Relay.
Use a saved destination_id for a standalone post or the already opened event_id,
revision and exact reply_parameters.message_id. A confirmed reply closes the
event. Send one file per call. Never bypass a closed reply with a standalone
post. For multiple approved standalone uploads preserve order and use a distinct
stable idempotency_key for each item. Stop on an uncertain result.

Use only the exact authorized bytes, never guesses or a filename alone.
Check the real format before sending. No remote URL, Telegram file ID or
automatic transfer from another conversation. Require explicit consent for
the contents and destination. Never send credentials or setup data.
Do not download attachments or transcribe audio just because an event arrived.

| kind | Filename extension |
|---|---|
| photo | jpg, jpeg, png |
| document | pdf, txt, csv, md, zip, json |
| audio | mp3, m4a |
| voice | ogg with Opus |
| video | mp4 |

Check raw size before encoding. Send at most 125000 bytes (125 kB) per file.
Receiving up to 131072 bytes does not authorize resending at that size. Use a short filename without
a path and canonical padded base64 with no whitespace or data URI. Use a
trusted encoder and verify the bytes round-trip. If bytes or encoding tools
are unavailable, explain the blocker. Do not print base64 in chat. For a
larger file offer an optimized copy or independently readable parts with
approval. Never truncate bytes. A caption can contain 1–1024 UTF-16 units.
Optional caption_bold is one unique substring up to 160 units. No albums.

Check sent and message_id. A duplicate returns the original receipt. A timeout
means unknown. Never resend with a new key. Report uploads, actual receipt
by a peer and successful reading as three distinct outcomes.

[Manual limits](../telegram-operator/references/roles.md#manual). Return evidence or a blocker once.
