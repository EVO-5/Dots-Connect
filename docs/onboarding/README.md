# First connection

[English steps](../../plugins/dots-in-telegram/skills/telegram-help/references/quick-start.md) · [Українські кроки](../../plugins/dots-in-telegram/skills/telegram-help/references/quick-start.uk.md)

Start in a private chat with **Setup** or **Connect Telegram**. Use an isolated bot and an empty Relay database. Resume the same test after an interruption. Stop if the bot, Site or listener belongs to another setup.

```mermaid
flowchart TD
  A["Check Plugins, Sites and Work access"] --> B["Approve HTTPS webhook access and connect MCP"]
  B --> C{"Secret available on this Relay?"}
  C -->|No| D["Save TELEGRAM_BOT_TOKEN in Site settings"]
  D --> C
  C -->|Yes| E["Verify the Telegram handle"]
  E --> F{"Webhook destination"}
  F -->|Different| G["Stop and keep the existing destination"]
  F -->|Missing| H["Connect webhook"]
  F -->|Same Relay| I["Keep webhook"]
  H --> J["Pair privately and confirm owner"]
  I --> J
  J --> K["Approve one Work task in ChatGPT"]
```

**Expected evidence.** In Scheduled, verify one task for this Relay. Send a synthetic private message from the paired owner. Match a new run, an opened event and one Telegram-accepted reply. Record [Web and iOS independently](../pilot-checks.md).

**Що перевірити.** У Scheduled має бути одне завдання для цього Relay. Після приватного тесту від власника окремо звірте запуск Work, відкриття події та прийняття відповіді Telegram. Запишіть результати Web та iOS окремо. Зберігайте токен лише як Secret у налаштуваннях Site.

[Documentation index](../README.md) · [Project home](../../README.md)
