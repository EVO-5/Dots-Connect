---
name: upgrade-telegram
description: Prepare a private handoff only, update a bot or replace a group executor or listener. Never from inbox, diagnosis or setup.
---

# Upgrade Telegram

Use [Help](../telegram-help/SKILL.md#owner-guidance), [roles](../telegram-operator/references/roles.md) and [scope](../telegram-help/references/changes.md). Match bot, Site, generated plugin, task and filter. Stop if ambiguous. Choose one mode. For reversal stop and use [Rollback](../rollback-telegram/SKILL.md). Default update means compatible package review only. Keep private card mappings outside summaries and releases. Reverify writer rights after changes. Never enable notes implicitly. Use [Dot GitHub](../dot-github/SKILL.md) for issue evidence only. Return to [Dot Space](../dot-space/SKILL.md) privately on approved handoff review.

## Handoff only

Review matching Work, history, rules and [queue](references/checks.md#queue-evidence) read-only. Never open, dismiss, react, fetch, retire or trigger anything. Separate unknowns, open requests, unconfirmed Space records and uncertain sends. Check existing drafts for freshness and scope. Preserve them until approved. Save a [private summary](references/checks.md#private-summary). If read but no write, give only the missing request at the verified original chat link. Report blocked saves. A draft never authorizes a move. Stop.

## Update package or skill

[Verify](references/checks.md#package-verification) each requested asset. Compare original, installed and incoming Setup, generated skills, Site source, migrations, schema, live tools, task [prompt](references/checks.md#prompt) and rules. Stop on unknown baseline or conflict. Review customizations and shared impact with owner. Require approved diff and reversible path. Pin prior bytes and settings.

For Site updates require [clear queue](references/checks.md#queue-evidence). Run [migration helper](scripts/migrations.mjs) on installed drizzle, incoming drizzle and fresh external output. Preserve applied journal and .openai/hosting.json. Test SQL and compare schema on disposable storage. Different bot, token rotation, Site move, data transfer or incompatible SQL requires separate approval, plan and tested recovery.

Update in place only. Preserve other files, approvals, connection, task, webhook, Secret and audience. **Or do it yourself** — Plugins → existing plugin → ZIP update if offered. Otherwise report blocker. Never uninstall. Read back each version. Verify actual skill and method in Work with a fresh approved example. Mark gaps pending. On regression return to Rollback for approval. Stop.

## Replace one executor

Review one approved tuple and prior version. Prove new access from receiver. Scope its handoff to this audience. Drain assignments. Never transfer live tickets. Revoke old authority and quarantine uncertain sends. On approval change only that row with higher version. If editing cannot preserve listener stop with “Review my group route only. Keep the existing subscription.” Verify other rules, trigger and subscription unchanged. Reject late returns. Check fresh events in changed and unchanged scopes. On failure get approval to restore previous target with a newer version and verify. Preserve old sessions, bot and webhook.

## Replace incoming Work

Require approved saved [handoff](references/checks.md#private-summary), [prompt](references/checks.md#prompt), recoverable task snapshot and verified new environment. Compare tools, bot, schema, filter and skills without subscribing. Only the old listener finishes pending work.

Explain possible missed events even with an empty queue. Obtain explicit approval to retire the exact task. Recheck [queue](references/checks.md#queue-evidence) immediately before switching. Stop on changed counts, newest item, multiple listeners, unknowns or unfinished work. Retire only this subscription and task. Pause is insufficient. **Or do it yourself** — Scheduled → exact task → Delete only if offered and approved. Require absence in Scheduled and subscribed=false. Preserve old chat, D1 and webhook.

Record gap boundaries in UTC. [Connect](../connect-telegram/SKILL.md) one listener on the same Relay with native approval. Verify trigger, channel, prompt, subscription and fresh approved run. Check gaps separately. For an approved rollback prove replacement absent before approved restoration of one original or equivalent listener. Verify fresh event. Never replay.

[Manual steps](../telegram-help/references/manual.md#handoff-and-upgrade). Return evidence or the blocked step to the caller.
