# Capabilities Hub

Local-first каталог **Skills**, **MCP** и **Rules** для Cursor и совместимых AI-агентов.

> Статус: **MVP v0.1** — см. [docs/PROJECT.md](docs/PROJECT.md)

## Зачем

- Единый UI: что установлено, зачем, когда использовать
- Prompt templates для явного вызова skills и MCP
- Overlay: `customDescription` (RU) с AI-переводом EN-описаний для пользователя
- Редактирование `description` в SKILL.md (для агента) с diff preview и backup
- MCP — read-only каталог (enable/disable в Cursor)
- Теги, workspace path, i18n (RU / EN)

## Документация

- [Design document (v0.2)](docs/PROJECT.md) — архитектура, AI translate, MVP scope

## Быстрый старт

```bash
pnpm install
pnpm build

# Скан
pnpm scan:duplicates

# Web UI (API + dashboard на http://127.0.0.1:47200)
pnpm ui

# Dev: hot-reload UI (прокси на API — запустите pnpm ui в другом терминале)
pnpm dev:ui

# Batch translate — dry-run (без AI)
pnpm translate:dry

# Batch translate все без RU-описания
pnpm translate
```

### AI-перевод

Откройте **Настройки** в UI или отредактируйте `%USERPROFILE%\.capabilities-hub\config.json`:

```json
{
  "version": 1,
  "locale": "ru",
  "workspace": "C:\\Users\\you\\projects\\my-app",
  "ai": {
    "provider": "openrouter",
    "providers": {
      "openrouter": {
        "apiKey": "sk-or-...",
        "model": "openai/gpt-4o-mini"
      }
    }
  }
}
```

Провайдеры: **OpenAI**, **OpenRouter**, **Kie.ai**, **Cursor SDK**, **Anthropic**, **Ollama** (локально, без ключа).

### UI

| Функция | Где |
|---------|-----|
| Язык RU / EN | Настройки → Язык интерфейса |
| Workspace (project skills) | Настройки → Workspace |
| Теги | Карточка capability |
| Открыть файл | Источники → **Открыть** (Cursor по умолчанию) |
| EN description + diff | Карточка → Предпросмотр изменений |

Редактор для «Открыть» задаётся переменной окружения `CAPABILITIES_HUB_EDITOR` (по умолчанию `cursor`).

### Troubleshooting

**Порт 47200 занят**

```bash
# Windows: найти процесс
netstat -ano | findstr :47200

# Или запустить на другом порту
capabilities-hub ui --port 47201
```

**Пересборка после изменений**

```bash
pnpm build && pnpm ui
```

Старый процесс на порту 47200 нужно остановить, иначе UI отдаёт предыдущую сборку.

### Структура

```text
packages/
  scanner/   # обход FS, parse, dedupe, mask secrets
  store/     # overlay, cache, description editor, translate
  server/    # localhost API
  web/       # Vite React dashboard
  cli/       # capabilities-hub scan | ui | translate
fixtures/
docs/
```

Данные пользователя: `~/.capabilities-hub/` (`config.json`, `overlay.json`, `index.cache.json`, `backups/`).

## Лицензия

MIT
