# Clean pilot setup

Check Plugins, Sites, authenticated MCP and event-triggered Work in the owner’s workspace before import. Telegram participants need no ChatGPT account.

1. Use an isolated test account, a new bot, a fresh Relay with empty D1 and one Work task. Check Dots-Connect-Setup-v0.1.1.zip against the SHA-256 in the v0.1.1 README. For a local build verify SHA256SUMS and run npm run check:package with Node 24. Stop on a mismatch. Never import the source archive.
2. [ChatGPT web](https://chatgpt.com/) → Plugins → Add ZIP file, if offered. Select the intact file. On iOS check the same account's plugin list. If missing, use the web path. Verify the displayed plugin and version in a private ChatGPT conversation with the plugin. A Dot and Space are optional. Use one eligible cloud Work task per bot. Expect Dots Connect 0.1.1 (dots-connect). Stop on a duplicate or replacement prompt. Keep the previous installation intact.
3. Choose **Setup** or say “Connect Telegram”. Resume only this same test. Check the exact bot and Site. Reuse them for another group. For a different bot say “Add Telegram Bot”.
4. After MCP, storage and consent to public HTTPS, use [BotFather](https://t.me/BotFather) and Sites → the named Relay → More actions → Settings → Environment variables → Add variable → Secret → TELEGRAM_BOT_TOKEN → Save changes. Skip an existing Secret. Never paste it in chat. Return and verify the handle before continuing.
5. Verify the handle → Verify bot. Connect webhook if absent or Keep webhook for this Relay. Stop on another destination. Send the one-time pairing command privately to your bot → Confirm my ID. Check Owner rules, audience and reactions. Approve Connect Work in ChatGPT. Verify one task in Scheduled. Send “Reply OK” privately to the test bot. Match a fresh run, open and Telegram-accepted reply.

Use synthetic content. All visible groups and the paired owner DM share one Work context. Open conversation and reactions are proposed by default. Leave earlier pilots unchanged.

For an installed bot ask “Telegram Help. Which component is missing?” or “Prepare a private handoff only.” A handoff does not replace a task. “Update :Finch” starts with a component check. [Responsibilities](../../telegram-operator/references/roles.md) · [Checklist](acceptance.md) · [Українська](quick-start.uk.md)

Private commands include “Set up Dot Space”, “Audit Dot Space” and “Dot GitHub, draft one issue”.

“Rollback Telegram” reviews one restore point. [Manual steps](manual.md).
