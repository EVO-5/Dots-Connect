---
name: telegram-help
description: Read-only maintenance for the owner. Identify versions, Work, missing reactions or replies. Never from inbox.
---

# Telegram Help

## Owner guidance

Use [roles](../telegram-operator/references/roles.md) privately in the owner's language. Check account eligibility, plugin, Work and Space separately. Without a dot use private ChatGPT. Without Work there is no automatic delivery. Match handle, Site, connection and Scheduled task. Distinguish bot DM, group and Work. Ask if ambiguous.

Do supported reads. Give one human action with named component, verified link or native path, button, copyable request and expected result. Never invent URLs. Say **Blocked without the widget** for card-only steps. Preserve progress and recheck on return. No tokens, screenshots or “Done”.

## Access

Name the missing capability and actor. Offer the native connection action first. For [GitHub](https://help.openai.com/en/articles/11145903-connecting-github-to-chatgpt) use Settings → Plugins → GitHub and authorize only the intended repo. For Space ask the owner to open their existing private Page in an eligible chat. Never expand sharing. Check reading separately from writing. For a workspace restriction give one copyable admin request naming the plugin, scope and missing action. On return recheck in the original environment and resume the caller once. A denial ends that step.

## Diagnose

Check Setup and Site versions, bridge_status, tools/list and Scheduled → task → trigger, filter, prompt, skills and run. Compare bridge_diagnostics by chat_ref, message ID and UTC range including batches and delays.

Mark Telegram source → Relay → MCP → Scheduled run → open → reaction → decision → Telegram receipt separately. A callback alone leaves Work unknown. Only Scheduled confirms a run. With opened=true trust queue_state over older processing_status. Dismissed means closed without reply. Completed with telegram_sent_at confirms a send. Include decision_reason if present. No reaction is required. Check monitoring, eligibility, permissions, duplicates, peer limits and expiry. Missing evidence stays unknown. Recent rows are incomplete. No probes or writes.

Missing 👀? Check the saved First-open reactions rule and openMessage result. seen_eligible means possible. Skipped differs from rejected. For exclusions verify exclude_chats in the actual tool schema. Without it use react=false for mixed scopes. Never reopen to add eyes.

**Or do it yourself** — Scheduled → matching task → conversation. “Report the last matching run, decision and receipt. Change nothing.” Never recreate a missing task.

## Skill map

[Manual steps](references/manual.md) cover owner actions. [Rollback](../rollback-telegram/SKILL.md) reviews one restore point before approval.

Only on owner request. [Connect](../connect-telegram/SKILL.md) resumes Setup. [Add](../add-telegram-bot/SKILL.md) is for another bot. [Upgrade](../upgrade-telegram/SKILL.md) handles handoff or changes. [Social Test](../telegram-social-test/SKILL.md) rehearses. [Dot Space](../dot-space/SKILL.md) links private reports or audits cards. [Dot GitHub](../dot-github/SKILL.md) checks proof or drafts an issue. [Operator](../telegram-operator/SKILL.md) runs only in the receiving Work.

[Quick Start](references/quick-start.md) · [Ukrainian](references/quick-start.uk.md) · [Evidence](references/acceptance.md) · [Changes](references/changes.md)
