[Connect](../SKILL.md) owns every resume. Stop at the first missing check.

## WF-1

Show one line per unmet check, in the original private Work. Prefer native Setup. A missing tool or unknown binding stops the flow. No draft task, timer or external installer. For a trusted snapshot use workFirst in the Operator policy as an offline checklist. Unknown evidence cannot authorize a write.

- “Allow one private Relay with public HTTPS delivery for Telegram? Only you can use its data, controls and MCP.” Include the scope below in this single request.
- “Your Relay is ready. Save the token in this Site’s Secret.” Skip if saved. Pending → “I’ll check this Relay again when you return. Don’t paste twice.”
- “Check @handle → Verify bot.” If intent expired, ask for the public handle again before resubmitting intended_username. Partial webhook coverage blocks Keep and subscription. Do not overwrite to repair it.
- “Review the webhook.” Then “Send the one-time command privately and confirm your ID.”
- “Customize → paired owner DM only. Approve one trigger here.” Verify ownerDmOnly=true on bridge_status first. Require matching original Work, task and Relay after approval.
- “Send Reply OK privately.” Report the saved trigger separately from delivery.

## 1/6 Relay → Token

First match the account, installed dots-connect 0.2.0-dev.3, Site, MCP and Scheduled by exact binding. If an operation is pending or its result unknown, reconcile before any write. One missing tool never justifies another install. If the old plugin is confirmed deleted, reopen the verified new plugin in private Work and match surviving resources. Stop on ambiguity.

For a new connection ask once, before creation: “Allow Telegram connection? I’ll create one Relay in your Sites, deploy privately, connect authenticated MCP and storage, then enable public HTTPS for Telegram. Anyone may see sign-in. Only you can manage the panel, tools and data. Work access comes later.” Decline stops here. Reuse matching approval. Honor native prompts separately. If the host requests a correction or shows different website permissions, check project, origin and exact scope before applying. Never grant public data, edit access or a custom domain.

1. Use Sites with source root [relay](../../../relay/), returned project_id in .openai/hosting.json, MCP, d1 DB, r2 null and all Drizzle migrations. Node 24, npm ci, npm run build. Check dist/server/index.js and dist/.openai/drizzle. For this new isolated pilot set TELEGRAM_INBOX_GROUPS=none before deployment (missing or different values pause WF-1). Check ownerDmOnly after identity and before webhook approval. Use verified owner for OWNER_EMAIL, exact assigned HTTPS origin for SITE_ORIGIN and only verified project settings for SECRET_SETTINGS_URL. Deploy reviewed Relay 0.1.33 privately. Wait for deployment success, verify project and live version. No guessing URLs or overwriting another version.
2. **Connect this Relay** via its generated Site plugin. **Or do it yourself** — Plugins → that plugin → Install or Connect if offered. Check authenticated bridge_status, build, origin and D1. Verify unauthenticated requests cannot read owner data or use MCP. A private reachability failure is expected. If tools are stale refresh this exact plugin in the original private Work and resume.
3. Only under the approved scope, enable public HTTPS for that project alone. Denial leaves it private. Read back get_site access and current live URL. For first setup require matching setup_url, authenticated bridge_status, storageReady and publicReachable. On resume with an active token verify D1, the bound identity and signed probe separately. Recheck owner isolation. Nonce proves reachability only. On failure name the unresolved check and preserve progress. No Secret yet.

Verify all eight output files including references/social.md before attaching. Stage one Work entry from verified Setup with Node 24, `node skills/connect-telegram/scripts/work.mjs <empty-directory>`. Where supported attach that telegram-operator folder with all references, metadata and policy via Plugin Creator. Verify in Work. Preserve binding, permissions and existing skills. Keep management, Dot Space and Dot GitHub in private Setup. Never ask users to enable four subskills.

## 2/6 Token → Bot

Check this Site’s protected Secret metadata and runtime before BotFather. Never read a value. Active → compare getMe. Saved but pending → apply only that change on the same approved build when required. Check deployment status and bridge_status. Use native **Publish** only when required. No Share, source update or access change. Unknown → verify hosting status. For saved or uncertain status request bridge_owner_card with view=onboarding and check_deployment=true only. This hides paste instructions without claiming that settings are live. Once active pass intended_username instead. Use check_deployment=false to clear a pending hint only after explicit confirmation of absence in Settings. A missing runtime value alone cannot prove absence. On slow or failed apply show the last verified step and the next check. Never ask for a second paste on timeout.

If absent, use [BotFather](https://t.me/BotFather) once. Existing test bot → /mybots → exact bot → API Token. New bot → New Bot → name and unique username → Create, or /newbot. Leave Group Privacy and Bot-to-Bot unchanged unless requested (see below). Copy token last.
**Open Site settings**. **Or do it yourself** — Sites → this bot’s Relay → More actions → Settings → Environment variables → Add variable → Secret. Type TELEGRAM_BOT_TOKEN to preserve the clipboard. Paste only in the protected value → Done → Save changes → Back. On return re-read once. Fallback **Check saved settings**. No token in chat. If rejected check intended bot. Retry only the failed check.

## 3/6 Bot → Webhook

Supply known intended_username without @ on bridge_owner_card. Compare getMe name and handle before **Verify bot**. **Choose another bot** clears unfinished review only. Recheck same Site. A changed bound Secret requires separate approved recovery and tested restore via Upgrade. Never reset during Setup.
**Blocked without the widget** — Verify bot requires the original Work’s inline card. Preserve progress. The signed-in Site cannot approve the bot.

## 4/6 Webhook → Delivery

Use the widget only. Verify signed endpoint, audience, reachability and getWebhookInfo. **Connect webhook** if absent or **Keep webhook** for this Relay with complete updates. **Replace webhook** stops previous delivery and requires separate explicit approval. **Cancel** preserves it. Always preserve all pending updates. Re-read exact destination and required types before pairing. On drift stop and reconcile.
**Blocked without the widget** — do not approve via Site, call Telegram directly or retry a pending write.

## 5/6 Delivery → Work

Open Relay. **Or do it yourself** — Sites → this Relay → Copy command. Send privately to verified bot within five minutes. On return re-read. Use **Check delivery** only if needed. On the owner page **Confirm my ID** for matching sender or **Discard**. Return directly to the same private Setup. Re-read pairing there. Copy Work request only when handoff is unavailable.

After pairing use Sites update_site_metadata with exact project_id and verified first_name with one leading colon for the title only. Preserve slug, URL, webhook and binding. **Or do it yourself** — Sites → this bot’s Relay → More actions → Settings. Continue even if title sync fails.

## 6/6 Work

Stay in private Setup. The Site cannot create tasks. Before any creation resolve both inventories, including pending requests. One absent side is insufficient. Never re-ask for a pending approval.

Outside this pilot only, for daily triage confirm the mailbox migration and exact audience first. Owner DMs qualify after pairing. Group mail lasts one hour unless the owner sets TELEGRAM_INBOX_GROUPS in Site environment variables to approved negative group IDs separated by commas. This blocks other groups. Verify on Inbox. Never infer consent from a message. Explain retention until close and review unresolved mail before switching Work.

Before creation, after approval and on errors compare Scheduled and bridge_status for this connection, enabled task, telegram.message.received and channel=inbox. Require a fresh snapshot for the original Work, no pending change and consistent absence or one active approved match with a confirmed challenge. Missing evidence stops creation and reuse. Reuse match with existing prompt. Offer resume if paused. On mismatch or doubt only **Check Work status**. **Or do it yourself** — Scheduled → exact task. **Retry connection** only if both absent.

If absent select **Customize** before **Connect Work** or defer with **Not now**. Preview paired owner DM only, sender ID, attachment metadata, 👀 by default and replies. Exclude every group. Required Owner rules override the general template: “Groups=excluded. Owner DM=open. Reactions only in the paired owner DM. Stop if ownerDmOnly is no longer true.” Name any exclusions. Monitoring forbids writes. Decline preserves pairing. Require native approval.

Require schema 4, openMessage with normalized topic_id, dismissMessage, deferMessage, reason_code, requested methods and one callable Telegram Operator with local Social, Send, Rich and Media references. No second task. Verify actual access or stop at the missing capability. Use the [new Owner rules](../../telegram-operator/references/roles.md#operator-routes). Keep explicit overrides. Verify exclude_chats before relying on scoped reactions. A missing filter with exceptions means first reactions off. Never extend existing approval.

Use [Operator's base](../../telegram-operator/SKILL.md#default-work-prompt) plus approved [Owner rules](../../upgrade-telegram/references/checks.md#prompt). Preserve exclusions. Silence outside scope. No timer or main Dot. **Or do it yourself** — verified Work link and one block “Create one task on this Relay for telegram.message.received with channel=inbox only if absent on both sides” plus composed prompt. Require native approval.

Recheck trigger, enabled state, prompt and subscription. Separate callback, challenge, persistence and read-back errors. Show **Subscription created · awaiting test**. For reply-enabled tests ask the paired owner to send “Reply OK” privately once. Via [Help](../../telegram-help/SKILL.md#diagnose) require the same fresh event, one real Scheduled run, openMessage and one Telegram-accepted exact OK quoted to that message. Verify the task and initial Work binding independently. reply_accepted alone leaves delivery unverified. For reply_mismatch stop and report the different reply. Never resend it. HTTP success alone is insufficient. Never replay. For monitoring report reply test unavailable. To edit use **Scheduled → this task → Edit task → Instructions**. Return the last verified stage to Connect.

## Group visibility outside WF-1

Use bridge_group_visibility for exact group. Group Privacy changes affect all groups and require participant consent. Check Bot-to-Bot Communication separately in BotFather.
