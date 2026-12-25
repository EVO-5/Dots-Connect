# Чисте встановлення для пілота

Перед імпортом перевірте Plugins, Sites, авторизацію MCP і Work за подією у просторі власника. Учасникам у Telegram обліковий запис ChatGPT не потрібен.

1. Виберіть окремий тестовий обліковий запис, нового або вільного тестового бота, новий Relay із порожньою D1 та одне завдання Work. Звірте SHA-256 файла Dots-Connect-Setup-v0.2.0-dev.3.zip з README для v0.2.0-dev.3. Для локальної збірки перевірте SHA256SUMS і виконайте npm run check:package на Node 24. За розбіжності зупиніться. Не імпортуйте архів вихідного коду.
2. [ChatGPT у браузері](https://chatgpt.com/) → Plugins → Add → Upload plugin archive (або Add ZIP file) → цілий ZIP → Add plugin. До Connect звірте акаунт і Dots Connect 0.2.0-dev.3 (dots-connect). Зупиніться при дублі чи запиті на заміну. На iOS звірте список плагінів окремо.
3. Connect → Setup. Якщо пропонують Maybe later, можна продовжити в тому самому приватному Work → Dots Connect → «Підключи Telegram» (Connect Telegram). Dot необов’язковий. Погодьте один Relay із публічним HTTPS для Telegram. Панель, дані та MCP доступні лише власнику. Підтвердьте обов’язкові запити платформи.
4. Після перевірки Site, D1, MCP та доступності HTTPS перевірте Secret. Якщо він є, повторно нічого не вставляйте. Інакше [BotFather](https://t.me/BotFather) → New Bot або /mybots → API Token. Скопіюйте токен. Sites → цей Relay → More actions → Settings → Environment variables → Add variable → Secret. Введіть ключ TELEGRAM_BOT_TOKEN. Вставте значення лише в Secret → Done → Save changes → Back. Publish лише на вимогу для цієї збірки. Поверніться в Setup.
5. Звірте @ім’я → Verify bot → Connect webhook або Keep webhook. Чужа адреса → Cancel. Replace webhook зупинить попередню доставку й потребує окремої згоди. Лише віджет. Черга завжди зберігається. Надішліть одноразову команду боту приватно за п’ять хвилин → звірте свій ID → Confirm my ID. Поверніться в той самий Setup → Customize → Connect Work. Лише за відсутності завдання та підписки погодьте одну задачу. Перевірте Scheduled. Приватно надішліть «Reply OK». Звірте один новий запуск, відкриття й одну прийняту відповідь.


**WF-1** · Один приватний Work для Setup і Telegram Operator. Звичайний Dot лише пояснює. Для цього тесту встановіть TELEGRAM_INBOX_GROUPS=none до розгортання. Після прив’язки виберіть Customize → лише приватний чат власника. Без підтвердження початкового Work зупиніться. Групи поза пілотом. [WF-1](../../connect-telegram/references/steps.md#wf-1)

«Чому вона не відповіла?» запускає Telegram Help. «Підготуй хендоф» означає тільки приватний підсумок. «Онови :Finch» починається зі звірки компонентів. [Ролі](../../telegram-operator/references/roles.md) · [Перевірки](acceptance.md) · [English](quick-start.md)

«Налаштуй Dot Space» шукає наявну картотеку. «Перевір Dot Space без змін» звіряє зв’язки й джерела. «Dot GitHub, підготуй задачу» дає чернетку.

«Перевір відкат» відкриває Rollback Telegram без змін. [Ручні кроки](manual.md).
