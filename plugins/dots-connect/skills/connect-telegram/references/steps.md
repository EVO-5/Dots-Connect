[Connect](../SKILL.md) owns every resume. Stop at the first missing check.

## 1/6 Relay → Token

Offer one private Relay with storage and MCP. Require native approvals. Ask once before public access. Telegram needs public HTTPS. Anyone with the link sees sign-in. Only owner accesses tools, dashboard and data. On decline keep private and offer **Resume setup**.

Use Sites, source root [relay](../../../relay/), returned project_id in .openai/hosting.json, MCP, d1 DB, r2 null and all Drizzle migrations. Node 24, npm ci, npm run build. Check dist/server/index.js and dist/.openai/drizzle. Set SITE_ORIGIN to exact HTTPS origin, OWNER_EMAIL to verified owner and SECRET_SETTINGS_URL only to verified project settings. Deploy the reviewed Relay 0.1.29 from Dots Connect Setup 0.1.1 privately first. Never overwrite another version or binding.

**Connect this Relay** via generated Site plugin. **Or do it yourself** — Plugins → that plugin → Install or Connect if offered. Verify authenticated bridge_status, origin, setup_url and build. After consent set and read back audience. Require storageReady and publicReachable before token entry. A nonce tests reachability only. For active Secret check signed probe. Identify failed check, deployment or migration. Preserve progress.

Verify Setup selection, widget, handshake and control separately. If the generated plugin is installed but its tools are missing, open a new private chat with that plugin and resume the same Relay. If access just changed and the probe still fails, recheck on resume before asking for the Secret.

Verify all eight output files including references/social.md before attaching. Stage one Work entry from verified Setup with Node 24, `node skills/connect-telegram/scripts/work.mjs <empty-directory>`. Where supported attach that telegram-operator folder with all references, metadata and policy via Plugin Creator. Verify in Work. Preserve binding, permissions and existing skills. Keep management, Dot Space and Dot GitHub in private Setup. Never ask users to enable four subskills.

## 2/6 Token → Bot

**Allow Telegram connection** uses the signed-in ChatGPT handoff. Telegram needs a verified, reachable HTTPS webhook. Sign-in may be public. The owner panel and MCP require owner authentication. Check the exact Site, D1, access and MCP before token entry. The owner can resume on /setup without the widget.

Check protected Secret metadata only. Skip if saved. A runtime without a token cannot tell whether settings are saved. If hosting confirms saved but pending, offer **Apply saved settings** only on this approved build. Hand off to native **Publish** only when required. Otherwise show pending. On return **Check saved settings** and advance only on this Relay’s verified getMe handle. Preserve audience and webhook. Recheck deployment and bridge_status. Share changes access. Never request another paste. Distinguish explicit rejection from network error. On rejection check intended BotFather bot.

If absent offer **Open Site settings** and [BotFather](https://t.me/BotFather) together. Use /mybots → bot → API Token or /newbot. **Choose Secret before pasting. Never paste into chat.** Card copies key name only.
**Or do it yourself** — Sites → this bot’s Relay → More actions → Settings → Environment variables → Add variable → Secret → TELEGRAM_BOT_TOKEN → Save changes. Recheck on return.

## 3/6 Bot → Webhook

Supply known intended_username without @ on bridge_owner_card. Compare getMe name and handle before **Verify bot**. **Choose another bot** clears unfinished review only. Recheck same Site. A changed bound Secret requires separate approved recovery and tested restore via Upgrade. Never reset during Setup.
**Or do it yourself** — when bridge_status returns siteApproval=true, link this Relay’s verified setup_url in plain chat. The owner signs in, checks the name and handle and selects **Verify bot**. This opens a separate webhook review. Never submit the form for the owner. Re-read status. **Blocked without the widget** for older builds without siteApproval, discard or recovery.

## 4/6 Webhook → Delivery

Verify signed endpoint, audience, reachability and getWebhookInfo. **Connect webhook** if absent or **Keep webhook** for this Relay. Warn that **Replace webhook** stops prior delivery. Require separate owner approval. Cancel preserves old destination. Refresh expired identity and verify final destination before pairing.
**Or do it yourself** — when siteApproval=true, link the same verified setup_url. The owner compares destinations and confirms the exact action or selects **Cancel**. Never submit the form for the owner. Re-read status. Otherwise **Blocked without the widget**.

## 5/6 Delivery → Work

Open Relay. **Or do it yourself** — Sites → this Relay → Get pairing command. Send privately to verified bot within five minutes. Recheck or **Check delivery**. On owner page **Confirm my ID** for matching sender or discard. No group setup.

After pairing use Sites update_site_metadata with exact project_id and verified first_name with one leading colon for the title only. Preserve slug, URL, webhook and binding. **Or do it yourself** — Sites → this bot’s Relay → More actions → Settings. Continue even if title sync fails.

## 6/6 Work

The Site can only copy the request. After subscription show **Subscription created · awaiting test**. Ask the paired owner to send “Reply OK” privately. Correlate this fresh test’s open, accepted reply and Scheduled run. Report missing evidence separately. Do not infer Work execution from HTTP success.

For daily triage confirm the mailbox migration and exact audience first. Owner DMs qualify after pairing. Group mail lasts one hour unless the owner sets TELEGRAM_INBOX_GROUPS in Site environment variables to approved negative group IDs separated by commas. This blocks other groups. Verify on Inbox. Never infer consent from a message. Explain retention until close and review unresolved mail before switching Work.

Before creation, after approval and on errors compare Scheduled and bridge_status for this connection, enabled task, telegram.message.received and channel=inbox. Reuse match with existing prompt. Offer resume if paused. On mismatch or doubt only **Check Work status**. **Or do it yourself** — Scheduled → exact task. **Retry connection** only if both absent.

If absent offer **Connect Work**, **Customize** or **Not now**. Show one preview for visible groups and paired owner DMs, sender IDs, attachment metadata, 👀 by default, progress reactions, reply context, text, rich messages and supported media and open conversation without mentions for all current and future groups, topics and the paired owner DM. Name any exclusions. Monitoring forbids writes. Decline preserves pairing. Require native approval.

Require schema 4, openMessage with normalized topic_id, dismissMessage, deferMessage, reason_code, requested methods and one callable Telegram Operator with local Social, Send, Rich and Media references. No second task. Verify actual access or stop at the missing capability. Use the [new Owner rules](../../telegram-operator/references/roles.md#operator-routes). Keep explicit overrides. Verify exclude_chats before relying on scoped reactions. A missing filter with exceptions means first reactions off. Never extend existing approval.

Use [Operator's base](../../telegram-operator/SKILL.md#default-work-prompt) plus approved [Owner rules](../../upgrade-telegram/references/checks.md#prompt). Preserve exclusions. Silence outside scope. No timer or main Dot. **Or do it yourself** — verified Work link and one block “Create one task on this Relay for telegram.message.received with channel=inbox only if absent on both sides” plus composed prompt. Require native approval.

Recheck trigger, enabled state, prompt and subscription. Separate callback, challenge, persistence and read-back errors. With approval verify fresh mention and in-scope owner DM via [Help](../../telegram-help/SKILL.md#diagnose). Verify actual Scheduled run and skill use. No replay. Return the last verified stage to Connect.

## Group visibility

Use bridge_group_visibility for exact group. Group Privacy changes affect all groups and require participant consent. Check Bot-to-Bot Communication separately in BotFather.
