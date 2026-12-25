# Clean pilot setup

Check Plugins, Sites, authenticated MCP and event-triggered Work in the owner’s workspace before import. Telegram participants need no ChatGPT account.

1. Use an isolated test account, a new or unused test bot, a fresh Relay with empty D1 and one Work task. Check Dots-Connect-Setup-v0.2.0-dev.3.zip against the SHA-256 in the v0.2.0-dev.3 README. For a local build verify SHA256SUMS and run npm run check:package with Node 24. Stop on a mismatch. Never import the source archive.
2. [ChatGPT web](https://chatgpt.com/) → Plugins → Add → Upload plugin archive (or Add ZIP file) → intact ZIP → Add plugin. Before Connect verify account and Dots Connect 0.2.0-dev.3 (dots-connect). Stop on duplicate or replacement prompts. Check the same account’s plugin list on iOS separately.
3. Connect → Setup. If offered Maybe later, resume in same private Work → Dots Connect → “Connect Telegram”. No Dot required. Approve one Relay with public HTTPS delivery. Owner panel, data and MCP remain owner-only. Honor required platform approvals.
4. After Site, D1, MCP and HTTPS checks, check Secret metadata. Skip paste if saved. Otherwise [BotFather](https://t.me/BotFather) → New Bot or /mybots → API Token. Copy the token. Sites → this Relay → More actions → Settings → Environment variables → Add variable → Secret. Type TELEGRAM_BOT_TOKEN. Paste only into Secret → Done → Save changes → Back. Publish only if required for this build. Return to Setup.
5. Match the handle → Verify bot → Connect webhook or Keep webhook. Foreign destination → Cancel. Replace webhook stops prior delivery and needs separate approval. Widget only. Always preserve pending updates. Send the one-time command privately to the bot within five minutes → match your ID → Confirm my ID. Return to the same Setup → Customize → Connect Work. Approve one task only if both task and subscription are absent. Check Scheduled. Send “Reply OK” privately. Match one fresh run, open and one accepted reply.


**WF-1** · Use one private Work for Setup and Telegram Operator. An ordinary Dot only explains. Set TELEGRAM_INBOX_GROUPS=none before deployment. After pairing select Customize → paired owner DM only. Stop if the original Work cannot be verified. Groups are outside this pilot. [WF-1](../../connect-telegram/references/steps.md#wf-1)

For an installed bot ask “Telegram Help. Which component is missing?” or “Prepare a private handoff only.” A handoff does not replace a task. “Update :Finch” starts with a component check. [Responsibilities](../../telegram-operator/references/roles.md) · [Checklist](acceptance.md) · [Українська](quick-start.uk.md)

Private commands include “Set up Dot Space”, “Audit Dot Space” and “Dot GitHub, draft one issue”.

“Rollback Telegram” reviews one restore point. [Manual steps](manual.md).
