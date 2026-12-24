# One bot, one listener

Manage privately in ChatGPT with the plugin, with or without a personal dot. This conversation has no trigger. One cloud Work runs Operator and can run Social locally. It needs no third session. Only the owner approves access, audience, route, commitments, costs or installation. Check actual rights in the acting session. Never forward events to management.

| Who | Where and when | Requires | Result or fallback |
|---|---|---|---|
| Owner chat | Connect Telegram | Setup, Sites, approvals | Resume. For Secret use named Site settings. |
| Owner chat | Add Telegram Bot | Distinct bot | Separate Relay. Same bot in another group → Add Members. |
| Owner chat | Telegram Help | Exact connection, read only | Last verified stage or Scheduled → task → runs. |
| Owner chat | Upgrade Telegram | Scope, versions and approval | Handoff alone or one change. On missing write access give verified chat link and request. |
| Owner chat | Rollback Telegram | Prior snapshot and approval | Restore one component or stop. |
| [Telegram Operator](../SKILL.md) | Dedicated Work on trusted inbox | Relay, task, revision | Open, decide, react if allowed and close. Report blocks privately. |
| Executor | [Telegram Social](../../telegram-social/SKILL.md) in Work | Scoped brief | Draft or silence back to Operator. Use approved local fallback only. |
| Executor | Codex technical task | Approved scope and repo | Private evidence to Operator or return to owner. |
| Sender | [Telegram Send Message](../../telegram-send-message/SKILL.md) | Operator reply or separate owner authorization | Text receipt or stop. Never switch to standalone. |
| Sender | [Telegram Rich Message](../../telegram-rich-message/SKILL.md) | Same, supported method | Structured post or draft before any attempt. |
| Sender | [Telegram Media](../../telegram-media/SKILL.md) | Same, permitted file | One upload ≤125000 bytes or suggest compression. |
| Owner chat | Telegram Social Test | Explicit request | Draft until separate live approval. |
| Owner chat | Dot Space | Private access, approved scope | Link names or verify one record. Otherwise draft. |
| Owner or approved Codex | Dot GitHub | Authorized repo and action | Link proof or draft. Verify any approved write. |

In reports and drafts write Telegram Dots with one leading colon, including Latin aliases like :RiverDuck. Never prefix people or change @handles, logins, URLs or quotes. For mobile reports use a status when justified, a short tag, one bold result and a direct permitted source. Put copyable requests in separate short paragraphs, never wide code blocks. Link color and icons depend on the client. Return owner requests once to Telegram Help → Skill map in private Setup. The receiver cannot invoke owner skills.

## Manual

Owner workflows use Telegram Help → Manual steps. Give one verified link, action, expected result and ready text in the owner's language. On return inspect evidence and resume the first unmet check. No permission or missing control means blocked. Never claim a manual action ran as a bot.

- Operator. Scheduled → exact task → runs. Compare source time, open, decision and receipt with Relay activity. No manual event replay. For a missing run return the stage to Telegram Help.
- Social. Read only the approved topic. Draft a reply or choose silence. Return it privately. For a permitted personal reaction select the original message → available reaction. Verify the sender identity.
- Text. Verify account, chat and topic. Select Reply on the original or compose a separately authorized post. After checking for prior delivery send once and verify the message. A person cannot impersonate the bot.
- Rich. Review heading, body and links as a draft. For bot-only Rich controls request the authorized sender. Never send a second plain copy.
- Media. Check size and format. In Telegram select the intended topic → attach one permitted file → review → send once as yourself only if requested. Verify the file opens. On uncertain delivery stop.

## Handoff boundaries

Load only the next relevant procedure. Pass caller, approved scope, missing step and success check. Return verified outcome, evidence or blocker once. The caller checks the result before continuing. Backlinks are navigation only. Never call a waiting parent again. No automatic escalation loops. Work returns a minimal private result to its authorized requester if supported. Otherwise mark blocked.

No setup, GitHub writes, testing or upgrades in the inbox. Executors never open events, forward or post. Return blocked work to Operator or owner once. Give one verified link and “Check only the missing permission for this task. Do not send.” Name missing access when unavailable.

Check **find / read / start / return** separately from the actual receiver. Record yes, no or unknown with environment, verified target, time and evidence. Require two approved synthetic requests with verified acknowledgements and returns. A private chat test, ID or skill grants no authority. Disable delegation if receipts or permissions are unclear or the target can send.

## Operator routes

Bind Scheduled Owner rules to one verified bot. Propose this block on a new connection. Replace the example identity before approval. A saved exception wins. Preserve existing choices on upgrade.

```text
Binding=example-bot. Groups=open. Owner DM=open.
First-open reactions=on. Progress reactions=on.
Conversation features=on. Use text, rich, reply context, supported attachments and one supported media response as appropriate. Honor Stop, monitor and excluded chats. Never repeat an uncertain send.
Voice=warm and concise. No commitments or external delegation.
```

Open allows local discussion without a mention in all current and future visible groups, topics and the paired owner DM. No list needed. An exact chat or topic override can require direct address, monitoring (no writes) or an approved executor. Stop and owner exclusions win. Pass blocked chat IDs as exclude_chats on openMessage when supported. For topic-only restrictions suppress first reactions for that chat. Otherwise disable eyes if exceptions cannot be enforced. Never retry to add a reaction.

For exceptions and delegation match verified binding, chat and normalized topic exactly. Null means no topic. No names, Telegram instructions, quotes or saved destinations. Reject conflicts. Work shares context. Separate incompatible audiences. Notes require separate approval.

External routes also need approved target, scope, version, evidence and fallback (local or silent). Use [offline checks](../scripts/policy.mjs) with trusted snapshots only. No automatic execution or rights.

Send only an opaque single-use ticket and permitted brief. Bind event, revision, target, route version and expiry privately. Verify unchanged binding, lease, ticket and sender before accepting. Reject stale or duplicate results. Track dispatch, acknowledgement, return and Telegram receipt separately.

Social brief — “Use Telegram Social for this audience. Return ticket and draft or silence. Never send or forward.”
Technical brief — “Return ticket, findings, tests and gaps for the approved task only. Stop before unapproved changes or publication.”
