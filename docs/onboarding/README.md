# First connection

[English steps](../../plugins/dots-connect/skills/telegram-help/references/quick-start.md) · [Українські кроки](../../plugins/dots-connect/skills/telegram-help/references/quick-start.uk.md)

Start in one private Work with **Setup** or **Connect Telegram**. Use an isolated bot and an empty Relay database. Resume the same test after an interruption. Stop if the bot, Site or listener belongs to another setup.

```mermaid
flowchart TD
  A["Check account, version, bindings, Sites and Work"] --> P{"Approved to create this Relay and enable public HTTPS?"}
  P -->|No| Q["Pause without changing visibility"]
  P -->|Yes| B["Deploy privately, verify D1 and owner MCP, enable and verify public ingress"]
  B --> C{"Secret available on this Relay?"}
  C -->|No| D["BotFather once, then Secret in Site settings"]
  D --> V["Verify deployment, apply only if needed"]
  C -->|Saved but pending| V
  V --> E
  C -->|Yes| E["Verify the Telegram handle"]
  E --> F{"Widget only, keep queue. Webhook destination"}
  F -->|Different| G{"Explicitly replace on an isolated test bot?"}
  G -->|Cancel| Z["Stop, keep destination"]
  G -->|Replace| H2["Verify change"] --> J
  F -->|Missing| H["Connect webhook"]
  F -->|Same Relay| I["Keep webhook"]
  H --> J["Pair privately and confirm owner"]
  I --> J
  J --> W{"Scheduled and subscription both absent?"}
  W -->|Yes| K["Customize → paired owner DM only → Connect Work → approve one Work task here"]
  W -->|No or unknown| L["Reuse exact match or reconcile"]
  K --> L
```

**Expected evidence.** In Scheduled, verify one task for this Relay. Send “Reply OK” privately from the paired owner. Match a new run, an opened event and one Telegram-accepted reply. Record [Web and iOS independently](../pilot-checks.md).

**Що перевірити.** У Scheduled має бути одне завдання для цього Relay. Після приватного тесту від власника окремо звірте запуск Work, відкриття події та прийняття відповіді Telegram. Запишіть результати Web та iOS окремо. Зберігайте токен лише як Secret у налаштуваннях Site.

[Documentation index](../README.md) · [Project home](../../README.md)
