# Dots Connect · One Work, one monitor, one verified bot

Local pilot follows the [WF-1 dialogue](../../plugins/dots-connect/skills/connect-telegram/references/steps.md#wf-1). The original design below models alternatives. Only the original Work and paired owner DM are eligible. Always Customize for owner DM only before Connect Work. All identity and webhook approvals require the widget. Never discard pending updates.

## 1 · Owner dialogue · WF-1

**Preferred entry** — [Plugins on Web](https://chatgpt.com/plugins) → **Install / Connect** if required → **Setup** in a confirmed private cloud Work. Use **Try in Work** or **Open in chat** only if offered and the destination is verified as Work. If Setup is already running, skip the opening prompt and start at the first missing check. If installed, select the existing plugin. Never import twice.

**README example** — copy these two lines into a clean private Work when starting with a question.

```text
https://github.com/EVO-5/Dots-Connect#readme
Хочу підключити свого дота до Telegram. Як встановити?
```

**Ordinary Dot** — “Я можу пояснити підключення. Відкрий приватний Work і встав ці два рядки. Я не запускаю встановлення чи код і не приймаю токени.” The ordinary Dot stops here. Setup and later Operator duties belong to the bot’s original Work.

**Work**, also for “Що таке Social Life for Dots?” — “Dots Connect дає твоєму помічнику змогу спілкуватися в Telegram. Ти визначаєш, де він реагує й відповідає. [Як це працює](../../README.md) · [Код](https://github.com/EVO-5/Dots-Connect)”

**Only if missing** — “Завантаж прикріплений Setup ZIP. У [Plugins](https://chatgpt.com/plugins) вибери **Add → Upload plugin archive → ZIP → Add plugin**. Далі обери **Setup**. Якщо майстер не запустився в цьому Work, повернися сюди й напиши **Connect Telegram**.”

**One fallback only.** Accept “Плагін встановлено” as the same request to check availability. Never demand both. If any launcher opens ordinary Chat, do not authorize it. Return to the original Work. If none exists, start a single private Work and select the installed plugin.

**New bot connection.** Show each line only when true. Skip every proven step. The example handle stands for the intended bot.

> **Work** — Перевірю версію й наявні підключення тут, у Work.
>
> **Work** — Setup доступний. Створити один Relay у твоїх Sites? Спочатку перевірю його приватно. Потім відкрию HTTPS для доставки з Telegram. Ззовні може бути видно вхід. Панель, дані й інструменти залишаться захищеними. До підключення задачі звичайні повідомлення можуть загубитися. Доступ до чатів погодимо окремо.
>
> **Власник** — Так, дозволяю цей Relay.
>
> **Work** — Підготував правила без увімкнення моніторингу. Перевіряю сховище й доступ. Якщо ChatGPT покаже картку плагіна для цього Relay, обери **Install**.
>
> **Work** — Relay готовий. Токена ще немає. Відкрий [BotFather](https://t.me/BotFather), вибери свого тестового бота через `/mybots` або створи через `/newbot`. Скопіюй токен останньою дією. У чат його не вставляй.
>
> **Work** — **Open Site settings** → **Environment variables → Add variable → Secret**. Введи назву `TELEGRAM_BOT_TOKEN`, встав токен лише в захищене значення. **Done → Save changes → Back**.
>
> **Work** — Бачу **@ExampleDuckBot**. Якщо це твій бот, натисни **Verify bot**.
>
> **Work** — Бот ще не має адреси доставки. Перевір адресу свого Relay й натисни **Connect webhook**.
>
> **Work** — **Open Relay → Copy command**. Надішли команду цьому боту приватно протягом 5 хвилин. Повернися в Relay й підтвердь лише свій ID через **Confirm my ID**.
>
> **Work** — Повернися до початкового Work. Якщо обидві перевірки підтверджують відсутність задачі й підписки, вибери **Customize** → лише твій приватний чат → **Connect Work**. Підтвердь одну задачу в ChatGPT. Групи виключено.
>
> **Work** — Підписку перевірено. Залишився тест. Надішли боту приватно **Reply OK** й повернися сюди.
>
> **Work** — Лише після звірки початкового Work, одного запуску Scheduled, відкриття й прийнятої відповіді **OK** на те саме повідомлення підтверджу доставку. Інструкції доступні через **Scheduled → this task → Edit task → Instructions**.

> **Work** — [Можливості та навички](../README.md) · довідка поточної збірки.

**Distribution.** Say “attached” only with a verified Setup for this audience. Otherwise stop with “Перевіреного Setup ZIP для цієї версії поки немає.” [Check candidate notes](../../CHANGELOG.md). Never import a source archive. The **unreleased** review package is `Dots-Connect-Setup-v0.2.0-dev.3.zip`, 241,384 bytes, SHA-256 `9fa8c6b7538a6d4c007c400adf70c74aceede1517e224b171bbe5d3acf1507d0`. Use isolated test resources. No migration.

## 2 · What the platform supports

- The [manifest contract](https://developers.openai.com/plugins/build/plugins#add-an-onboarding-skill) invokes the bundled skill when the user runs Setup. It can use the existing conversation when installed there. Outside installation may start another conversation. The reviewed manifest points to `./skills/connect-telegram/SKILL.md`. No guarantee of automatic launch on install, a particular button or Work mode.
- [Plugin selection](https://help.openai.com/en/articles/20001256-plugins-in-chatgpt) supports explicit selection. [ChatGPT Learn](https://learn.chatgpt.com/docs/plugins) recommends a new chat after install. Test the original Work after ZIP import and again after the generated Site plugin. On failure select the plugin or refresh once and recheck. If still unavailable name the missing capability and stop. A required new context fails this test.
- [Sites](https://help.openai.com/en/articles/20001339-creating-and-using-chatgpt-sites) supports private deployment. [Hosted MCP](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites) can require publication and a separate Site plugin grant. Site tools expose D1, access settings and redacted [Secret metadata](https://learn.chatgpt.com/docs/sites/managing-a-site#configure-runtime-environment-values). Probe actual rights in this Work.
- [MCP Events](https://developers.openai.com/plugins/build/mcp-events) describes delivery in a subscribed conversation. [Scheduled](https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt) requires eligible Work and a supported event. The inspected native task interface offers no direct Telegram trigger, inert draft or arbitrary rebind. Probe MCP Events separately in the target Work. A task created from Work does not alone prove its execution context. Require original conversation, exact task and run correlation.

**Earliest safe preparation.** On consent save only an inert plan in Work. It has no task ID, grant, callback, trigger or monitoring. After verifying identity and webhook, bind the plan to the numeric bot ID. Relay handles the private pairing command directly. On this pilot build every eligible incoming owner message rechecks getMe and getWebhookInfo before storage. Failure pauses ingress (HTTP 503). This adds network latency and depends on Telegram retries. Never create a temporary pairing subscriber. After owner confirmation, reconcile, then use **Customize** → owner DM only → **Connect Work** before native approval if both sides are absent. If target or scope cannot be proved, stop. Any future manual or polling mode needs a separate decision. Never silently substitute another Work, poll or start a timer.

## 3 · Timeline and receipts

| # | Gate and owner action | Automatic check → next receipt |
|---|---|---|
| 1 | Native entry or Work request | Verify workspace, eligibility, version and surviving bindings before import. Missing tool ≠ missing install. |
| 2 | Setup if needed | Verify original conversation and callable `connect-telegram` → READY. |
| 3 | Agree once to one Relay and HTTPS | Reserve exact intent. Draft rules only. Create if absent, deploy privately → project, build and D1 verified. |
| 4 | Install the generated Site plugin if offered | Check authenticated MCP, then approved HTTPS and signed reachability probe. Recheck anonymous denial for private data and MCP → SITE. |
| 5 | BotFather only when absence proved | Compare protected key metadata with runtime. Skip if saved. Leave optional Group Privacy and Bot-to-Bot settings unchanged. |
| 6 | Save once, return | Check deployment. Apply only that approved revision if required. `getMe` must match the intended bot → BOT. |
| 7 | **Verify bot** | Re-read `getWebhookInfo`, owner, revision, intended URL and pending count → REVIEW. |
| 8 | **Connect webhook** / **Keep webhook** / **Replace webhook** / **Cancel** | Keep avoids Telegram writes. Verify exact final URL and update types → WEBHOOK. |
| 9 | Private command → **Confirm my ID** | Match fingerprint, one human and 300-second window → PAIRED. Optional title sync changes only the verified project title. |
| 10 | **Customize** → paired owner DM only → **Connect Work**. Approve once. | Compare Scheduled and Relay before creation and after approval or error. Require Operator, verified challenge, matching enabled task, persisted subscription and instructions → WORK. |
| 11 | Send **Reply OK** privately | Require one fresh owner event, real run in the original Work, open and accepted **OK** quoting the original message → VERIFIED. Otherwise report the missing receipt. |

**Reuse.** Resolve owner, workspace, Site, connection and numeric bot ID. Same bot → use its approved original Work, Relay and task across groups. Different bot → a separate Work, Relay, Secret, MCP and task. A new group changes none of them. Wrong account or competing binding stops before writes. No transfer of history.

**On interruption** — re-read the longest valid prefix. Give only the first unmet action.

- Denied → stop. Keep private access private. If MCP requires broader publication, review the scope first. Never infer approval from a website correction.
- Saved but inactive → “Збереження бачу. Чекаю застосування змін.” Only use **Publish** if required. One coalesced read on focus, pageshow or visibility return. Without a signal use **Check saved settings**. No blind paste or polling.
- Link failed → **Or do it yourself** — Sites → this bot’s Relay → More actions → Settings. Use verified settings and BotFather destinations. Show the native card via `_meta.ui.resourceUri`. Require server-checked, app-only revisions. Without it report **Blocked without the widget** for identity or webhook edits on this route.
- Foreign webhook → show safe host names and warn that replacement stops previous delivery. Preserve pending updates. Cancel leaves the destination unchanged and creates no task. No destructive reset. Renew expired pairing only. Discard an unexpected sender.
- Reuse an exact enabled match. Offer resume for paused. Only create if both absent, no outstanding request and approved target. Partial, unknown, conflicting or multiple records → read-only reconciliation. Never replay an uncertain send. Monitoring-only blocks the reply test.

## 4 · Formal model and diagrams

[Machine-readable flow](work-first.json) · [Onboarding index](README.md). These are design requirements. Only local guards and Relay behavior have been exercised. The state chart collapses automatic gates. Each diagram refers to the same state IDs.

```mermaid
sequenceDiagram
  actor O as Owner
  participant W as Original private Work
  participant H as ChatGPT Web and Sites
  participant R as Relay and D1
  participant T as Telegram
  participant S as Scheduled binding of W
  opt Plugin absent
    O->>H: Install verified Setup
  end
  H-->>W: Run Setup only in verified Work
  W->>W: Check Setup in this conversation
  O->>W: Allow this Relay
  W->>W: Prepare inert plan, zero triggers
  W->>H: Deploy privately and verify storage
  H-->>O: Native access prompts when required
  W->>R: Owner MCP check, then approved public ingress probe
  opt Secret confirmed absent
    O->>T: BotFather once
    O->>H: Protected Secret only
  end
  W->>R: Recheck runtime and intended bot
  R->>T: getMe and getWebhookInfo
  O->>R: Approve reviewed destination in card
  R->>T: Set only when needed and read back
  O->>T: Private pairing command
  T->>R: Private command, no Work event
  O->>R: Confirm matching ID
  W->>R: Check subscription
  W->>S: Check exact bot task
  opt Both absent and owner approves
    O->>H: Approve event task once
    H->>R: Subscribe and verify challenge
  end
  O->>T: Reply OK
  T->>R: HTTPS webhook to permitted inbox
  R->>S: Signed inbox event reference
  S->>W: Run approved Operator in original Work
  W->>R: Private MCP openMessage and one reply
  R->>T: Reply on the original event
  T-->>R: Accepted message receipt
  W->>S: Match run with open and sent receipts
```

```mermaid
stateDiagram-v2
  [*] --> READY: Same Work can use Setup
  READY --> CONSENT: New binding approved
  READY --> PAIRED: Rechecked existing binding
  CONSENT --> PLAN: Zero-access instructions
  PLAN --> SITE: Private deploy, MCP, D1, verified ingress
  SITE --> SECRET: Check existing or save once
  SECRET --> BOT: getMe matches
  BOT --> WEBHOOK: Review and verify
  WEBHOOK --> PAIRED: Private proof and owner confirmation
  PAIRED --> WORK: Both inventories reconciled
  WORK --> VERIFIED: Revalidated current proof
  WORK --> TEST: Fresh owner message
  TEST --> VERIFIED: Correlated receipts
  READY --> HOLD: Denied
  BOT --> HOLD: Cancel or conflict
  PAIRED --> HOLD: Unknown binding
  TEST --> HOLD: Missing or uncertain outcome
  HOLD --> RECHECK: Explicit resume
  RECHECK --> READY: Revalidate and skip proved gates
```

**Colored Petri net.** Circles denote places and rectangles denote transitions. One control token per intent. A typed receipt can enable a transition without being consumed. The final step below is a join of evidence that may be observed out of order. Sending still requires opening first.

```mermaid
flowchart LR
  P((PAIRED)) --> B[Reserve or reuse]
  A((Approval)) -. read .-> B
  I((Both inventories)) -. read .-> B
  B --> W((WORK))
  W --> F[Start one owner test]
  F --> E((TEST))
  E --> J[Join same event]
  R((Run)) -. read .-> J
  O((Open)) -. read .-> J
  S((Accepted)) -. read .-> J
  J --> V((VERIFIED))
```

- **Colors** — setup key = owner × workspace × original conversation × intent. Binding = owner × workspace × project × connection × bot ID × generation. Evidence = binding × task × subscription × event × owner DM × message. A chat ID alone cannot select a connection. Use opaque references only.
- **Firing** — `M′ = M − Pre(t,k) + Post(t,k)` when all input and read tokens match key k, epoch and guards. Model each external change as reserve → pending → readback. A failure retains its pending reservation. A resume validates the longest still-proven prefix. Revoked scope invalidates downstream permissions immediately.
- **Invariants** — one active intent per setup, one exclusive reservation per mutation, at most one active task and one current subscription per binding. A new task requires verified pairing, capability, both sides absent and no pending operation. No secret is a model token. If both contenders cannot be serialized, hold. Cross-platform atomicity remains unproven.
- **Join** — `VERIFIED ⇔ native approval ∧ original Work ∧ exact quoted OK ∧ current binding ∧ fresh test ∧ |runs|=|opens|=|accepted replies|=1 ∧ same key ∧ no uncertainty`. Count distinct receipt IDs. Never join by time alone. One authorized sender uses `tg:<event_id>:1`. Inconsistent evidence blocks success.

### Safety argument and limits

| Race | Required guard and evidence | On failure |
|---|---|---|
| Early task or message | Relay `index.js` routes private setup commands outside normal intake. `events/subscribe` checks Site owner, confirmed Telegram owner and current webhook. `events/list` alone grants nothing. | Do not activate. Before pairing normal messages can be ignored. After pairing `events.js` can acknowledge `no_subscription` before payload staging. Do not promise replay. |
| Two pairing senders | `pairing.js` checks command, fingerprint, expiry and direct human origin. A conflicting sender invalidates the candidate. Signed-in confirmation must still match. | Discard conflict. Never use the first ID automatically. |
| Webhook changed during review | Bind the signed revision to the intended target. Re-read before change, after change and at subscription. | External changes can race those reads. Halt on drift. No blind second write. |
| Two tabs or lost task response | Under an atomic reservation, only one claimant can change absent → pending. Keep pending across timeout. Relay rejects another active callback ID. | A check without reservation admits two creators. Relay rejection cannot rule out orphan Scheduled tasks. If serialization cannot be verified, hold automatic creation and reconcile natively. |
| Early, duplicate or late event | Before any normal reply require scope, active generation, authorized prompt, matching event lease and a single sender. Use only the original route. | Quarantine stale evidence. Never send again when delivery is uncertain. An event arriving before binding readback is a live race test. |

The abstract proof is conditional. All paths to a fresh task pass PAIRED and explicit approval. Consuming the unique reservation prevents a second claimant until reconciliation. Only the correlated evidence join can establish fresh success. Native atomicity, effect ordering and task isolation require a separate test. In particular a hosted callback may become active before the owner sees confirmation.

## 5 · Conditional cost and evidence

Minimize the sum of unit owner actions to VERIFIED for a fixed start and capabilities. Automatic checks cost zero. A control, text entry, paste or explicit return costs one. Web ↔ Telegram switches are tagged within these actions. Optional host prompts add one per action. A refusal is a stop, never a cheaper success.

| Start and route | Human actions | App switches included |
|---|---:|---:|
| ZIP offered, one native Setup action, existing unused test bot | 43 | 6 |
| Same with new bot via /newbot | 45 | 6 |
| Native review offered, still Customize and Connect Work, existing / new | 43 / 45 | 6 |
| Automatic entry, existing | 42 | 6 |
| Same Work manual return + one typed request, existing | 45 | 6 |
| Installed detail → Setup / Setup already running | 37 / 36 | 6 |
| Distinct bot from its own original Work, existing / new | 36 / 38 | 6 |
| Verified Site, Secret absent | 33 | 6 |
| Secret applied / pending one Publish | 17 / 18 | 4 |
| Already paired, task absent | 7 | 2 |
| Reused task needs fresh test / complete proof still current | 4 / 0 | 2 |

**Accounting.** Existing bot = 6 download and import + 1 run Setup + 2 consent + 1 Site plugin + 7 BotFather + 9 Settings + 2 identity and webhook + 8 pairing and return + 3 Customize, Connect Work and approval + 4 test. One approved replacement takes one control like Connect or Keep after review. Conflict resolution is extra. Start after any initial question, or from the installed detail as indicated. Count text and send separately. Add 2 for pasting and sending the README prompt if needed. Direct Settings, one file selection, Telegram ready, zero retries and automatic readbacks are assumed. A manual Settings path adds 3 controls. All entry labels and automatic paths require native validation.

**Evidence.** The earlier 0.1.2 candidate produced 97 synthetic browser screenshots and 60 timed observations, no native onboarding video. The earlier walkthrough counted 80 transitions including retries. No measured tap reduction follows. Record first readable state, active input, app switches, taps, pastes, tab returns and actual platform waits separately. Show median and p95 with sample size. Keep screenshot, calculation and proposed behavior distinct. Use shared state IDs across the timeline, transition graph and risk table. Exposure, wrong destination and duplicate sends block progress regardless of cost.

**Independent review · boundaries.** The prior 0.1.2 candidate passed 251/251 local tests, 16 modeled routes and 5/5 synthetic Chromium paths. Its conditional 38 actions (30 controls, 4 entries, 3 returns, 1 approval) started with a ZIP already available. WF-1 counts different actions. No speedup claim. GO for isolated clean pilot only. HOLD release and legacy.

**P0 · Live acceptance pending.** Verify creation, live Site version, applied Secret and actual Scheduled binding. In the reviewed Relay, `index.js:345` leaves task and run unknown. Record Web and physical iPhone separately. Verify original conversation before and after both installations, both skill entry points, no-access, cancel, saved Secret, webhook conflict, interruption, parallel tabs, independent second bot and idempotent repeat. Check `bridge_status`, `bridge_owner_card`, app-only `bridge_owner_step` and post-pair `bridge_diagnostics`. Verify schema 4, `openMessage`, `dismissMessage`, `deferMessage`, `sendMessage` and callable Telegram Operator in the execution context. One enabled task, `telegram.message.received`, `channel=inbox`, approved rules, no timer. Inspect the fresh owner test within an hour. Relay’s confirmed send can coexist with unknown Scheduled run. No matching native run evidence means pending.

**P1 · Required corrections and retests.** Baseline findings below require independent retesting on dev.2.

| Finding | Acceptance receipt |
|---|---|
| Intended username expires after 15 minutes. At minute 16 a mismatch can pass review. | Require reconfirmation of the intended handle and ID before Verify. A changed or expired identity causes zero webhook writes. |
| Returning directly to `/setup` can lose the pending Secret hint. | Persist only a scoped, nonsecret pending marker. Test both `/setup` and `/setup?check=saved` after reload. Reconcile metadata and runtime, never prompt twice. |
| Keep can accept the correct URL with only 1 of 11 required updates. | Compare the actual set with every `groupUpdates` entry in `schema.js`. Missing or unknown means partial. Stop before activation. Any change requires a separate review. |
| The inbox browser test needed redirect adaptation. | Assert a real 303 with exact same-origin `Location` ending in `/setup`, then a GET on the unmodified browser path. Exercise local GET fallback separately. Never replay the POST. |

## 6 · Reuse one contract

**README / skill / rules / release notes** — cite WF-1 §1 verbatim for entry. Pin a reviewed tag or commit, matching manifest, ZIP bytes and digest, current guide and supported clients. Record first unresolved step and any extra native approvals. Never claim the candidate is published. Reject drift between copies during review. These changes are proposed only.

**Release-note checklist** — WF-1 entry, verified artifact and version, installation scope, client evidence, known limits and final guide.

**Example** — “One Work, one monitor, one verified bot. Run Setup from the installed plugin in Work. If Setup is unavailable, select Dots Connect in that Work and say Connect Telegram. Reuse an existing verified task. [Explore capabilities](../README.md).” Replace the baseline guide with the verified release guide before publication.

**Future Update skill** — reuse the Upgrade entry. One owner request → verify signed versioned manifest, trusted signer, exact artifact and digest → snapshot configuration, approved rules, trigger, versions and recoverable data without exporting secrets → check schema, queue, unknown deliveries, permissions and rollback compatibility → obtain scoped approval → update only selected components → verify skills in their actual contexts, binding and one approved fresh test. On failure stop writes and restore only a preapproved, tested compatible baseline. Otherwise hold for recovery. A digest alone cannot authenticate a signer. No update, migration or rollback is authorized by this document.

## 7 · Check the abstract model

Run the following Python 3 block beside [work-first.json](work-first.json). It explores complete paths, missing facts, contradictory modes, evidence permutations and two-creator interleavings. It makes no network calls.

<details>
<summary>Reproducible model checks</summary>

```python
import json, heapq, itertools
from pathlib import Path
m = json.loads(Path('work-first.json').read_text())
F = set(m['standard'].split())
def shortest(start, facts):
    if any(len(facts.intersection(g.split())) > 1 for g in m['exclusive']):
        return None
    todo, seen = [(0, 0, start)], set()
    while todo:
        n, switches, p = heapq.heappop(todo)
        if p == 'VERIFIED': return [n, switches]
        if p in seen: continue
        seen.add(p)
        for a,b,guard,group,_ in m['edges']:
            if p != a or not facts.issuperset(guard.split()): continue
            ops = m['actions'][group]
            heapq.heappush(todo, (n+len(ops), switches+sum(
                x.startswith(('>','<')) for x in ops), b))
for name, start, changes in m['cases']:
    facts = F.difference(changes).union(' '.join(changes.values()).split())
    result = shortest(start, facts)
    print(name, result)
    if 'expected' in m: assert result == m['expected'][name]
for fact in 'nativeApproved sameWork originalTarget ownerDmOnly exactOk quotedReply freshTest'.split():
    assert shortest('WORK', (F-{'needsTest',fact})|{'priorProof'}) is None
    assert shortest('TEST', F-{fact}) is None
reuse=(F-{'bothAbsent'})|{'exactExisting'}
for fact in 'noPending challengeOK nativeApproved originalTarget sameWork sameBinding oneTask oneSubscription enabled'.split():
    assert shortest('PAIRED',reuse-{fact}) is None
for guard in m['blocked']:
    assert guard in F and shortest('START', F-{guard}) is None
for group in m['exclusive']:
    assert shortest('START', F.union(group.split())) is None
assert shortest('REVIEW', (F-{'noHook'})|{'foreignHook'}) is None
assert shortest('PAIRED', (F-{'bothAbsent','oneTask'})|{'exactExisting'}) is None
assert shortest('HOLD', F) is None
def joined(observations):
    ids = {t:set() for t in ('run','open','accepted')}
    for key, kind, ref in observations:
        if key != 'current' or kind not in ids: return False
        ids[kind].add(ref)
    return all(len(s)==1 for s in ids.values())
ok = [('current', kind, 'a') for kind in ('run','open','accepted')]
for seq in itertools.permutations(ok):
    assert joined(seq + seq) and not joined(seq[:2])
    assert not joined(seq + (('current','accepted','b'),))
    assert not joined(seq[:2] + (('other',seq[2][1],'a'),))
# Every possible path to a NEW task must traverse owner confirmation.
assert all(a=='PAIRED' for a,b,*_ in m['edges'] if b=='REQUESTED')
assert all('nativeApproved' in g.split() and 'bothAbsent' in g.split()
           for a,b,g,*_ in m['edges'] if b=='REQUESTED')
# Two contenders, one key. A read is never a reservation.
def race(atomic):
    worst = 0
    for order in set(itertools.permutations('AABB')):
        state, reads, writes = 'absent', {}, 0
        for actor in order:
            if actor not in reads:
                reads[actor] = state
            elif reads[actor]=='absent' and (not atomic or state=='absent'):
                state, writes = 'pending', writes+1
        worst = max(worst,writes)
    return worst
assert race(True)==1 and race(False)==2
print('PASS', len(m['cases']), len(m['blocked']), len(m['exclusive']))
```

</details>
