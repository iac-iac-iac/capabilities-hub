# Capabilities Hub

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-9-orange)](https://pnpm.io/)

> **English (primary):** [README.md](README.md)

Local-first каталог **Skills**, **MCP-серверов** и **Rules** для [Cursor](https://cursor.com/) и совместимых AI-агентов.

Один экран: что установлено, зачем, когда вызывать, и экспорт **project router skill**, чтобы агент не выбирал наугад среди десятков global capabilities.

---

## Зачем

| Боль | Что делает Hub |
|------|----------------|
| Skills разбросаны по `~/.cursor`, `~/.claude`, `~/.agents` | Единый каталог с дедупом и путями |
| Агент игнорирует полезные skills | Правка EN `description`, project router |
| Нет русских заметок для человека | Overlay RU + AI-перевод |
| Сложно вести большой каталог | AI Organize, теги, профили, аудит |

**Важно:** сам Hub **не меняет** Cursor. На агента влияют только запись в `SKILL.md` (EN description / экспорт router). Включение MCP — в настройках Cursor.

---

## Возможности

- **Каталог** — поиск, фильтры по виду, теги, дубли и collision
- **Overlay** — RU-описание, `whenToUse`, prompt templates (для человека)
- **AI-перевод** — EN → RU (OpenAI, OpenRouter, Kie.ai, Anthropic, Cursor SDK, Ollama)
- **Организация** — AI-группы, предложения тегов, кандидаты router/cleanup (SSE)
- **Router wizard** — экспорт `{workspace}/.cursor/skills/<name>-router/SKILL.md`
- **Профили** — сохранить выбор Organize для повторного экспорта
- **Аудит** — collision, missing RU/EN, unused, подсказки Organize
- **Справка** — встроенный гайд (RU/EN) по понятиям и сценариям
- **CLI** — scan, organize, export-router, audit, translate

---

## Быстрый старт

```bash
pnpm install
pnpm build
pnpm test

# Web UI — http://127.0.0.1:47200
pnpm ui

# Dev UI (Vite :47201; API — отдельно через `pnpm ui`)
pnpm dev:ui
```

### Полезные команды

```bash
pnpm scan:duplicates
pnpm scan:fixtures
pnpm translate:dry
pnpm translate

pnpm organize:dry
pnpm organize
pnpm export-router:dry
pnpm export-router

# Не `pnpm audit` (это security pnpm) — используйте:
pnpm run audit
pnpm audit:json
```

---

## Конфигурация

**Настройки** в UI или файл `%USERPROFILE%\.capabilities-hub\config.json` (`~/.capabilities-hub/config.json`):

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

Данные пользователя:

```text
~/.capabilities-hub/
  config.json
  overlay.json
  index.cache.json
  organize.cache.json
  profiles.json
  backups/
```

---

## Карта UI

| Раздел | Назначение |
|--------|------------|
| **Каталог** | Просмотр и правка capabilities |
| **Организация** | AI-сводка, теги, кандидаты router |
| **Аудит** | Здоровье каталога |
| **Справка** | Понятия и как пользоваться |
| Пилюля **RU \| EN** | Язык интерфейса |
| **Настройки** | Workspace + AI-провайдер |

Редактор для «Открыть»: `CAPABILITIES_HUB_EDITOR` (по умолчанию `cursor`).

---

## Структура монорепо

```text
packages/
  scanner/   # скан FS, parse, dedupe, маскирование секретов
  store/     # overlay, cache, translate, organize, router, profiles, audit
  server/    # localhost Fastify API
  web/       # Vite + React dashboard
  cli/       # capabilities-hub CLI
fixtures/
docs/
```

---

## Документация

| Документ | Содержание |
|----------|------------|
| [docs/PROJECT.md](docs/PROJECT.md) | Архитектура, MVP, решения |
| [docs/V2-AI-ORGANIZE.md](docs/V2-AI-ORGANIZE.md) | Organize и Router (v2.0) |
| [fixtures/README.md](fixtures/README.md) | Fixtures для тестов |
| [README.md](README.md) | English README (primary) |

---

## Troubleshooting

**Порт 47200 занят**

```bash
# Windows
netstat -ano | findstr :47200

# Или другой порт
capabilities-hub ui --port 47201
```

**UI отдаёт старую сборку**

```bash
pnpm build && pnpm ui
```

Сначала остановите прежний процесс на `:47200`.

**Теги пропали после рестарта**

Теги хранятся в `overlay.json`. При старте Hub мержит overlay в кэш скана. Если сборка была до фикса — примените теги ещё раз.

---

## Лицензия

[MIT](LICENSE)
