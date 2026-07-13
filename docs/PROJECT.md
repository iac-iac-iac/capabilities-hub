# Capabilities Hub — Design Document (v0.1)

> **Статус:** MVP v0.1 + v2.0 shipped  
> **Последнее обновление:** 2026-07-13  
> **Репозиторий:** отдельный, не привязан к рабочим проектам
> **README:** [English](../README.md) · [Русский](../README.ru.md)

---

## 1. Проблема

Power users Cursor (и совместимых агентов) накапливают десятки **Skills**, **MCP-серверов** и **Rules**, но:

| Симптом | Причина |
|---------|---------|
| Агент не использует skill | Выбор по `description` в frontmatter; многие skills с `disable-model-invocation: true` |
| Неочевидно, что установлено | Нет единого каталога; источники разбросаны по 4+ путям |
| MCP tools неизвестны без runtime | Нужен discovery; в UI Cursor tools видны только в чате |
| Rules оторваны от skills | Разные форматы, разные каталоги |
| Дубли и «мёртвый вес» | Один skill в `~/.cursor`, `~/.claude`, `~/.agents` |

**Цель:** local-first приложение — каталог, настройка, prompt templates — без привязки к конкретному workspace.

---

## 2. Что мы **не** решаем в MVP

Важное ограничение: **Capabilities Hub сам по себе не меняет поведение Cursor**, пока пользователь явно не применит изменения к upstream-файлам или не сгенерирует router.

| Действие в Hub | Влияет на агента? |
|----------------|-------------------|
| Просмотр, поиск, теги, `customDescription` (RU) | Нет (только UX для пользователя) |
| Prompt template (Copy) | Нет (пока не вставлен в чат) |
| Overlay `markedUnused` / теги | Нет (учёт в Hub) |
| Редакт `description` в SKILL.md | **Да** — меняет auto-invocation агента |
| Enable/disable MCP | **Вне scope** — делается в настройках Cursor |
| Экспорт project router skill (v2) | **Да** — для конкретного репо |

Hub = **каталог + документация для человека** + точечное редактирование `description` в skills.  
MCP в Hub — **read-only каталог** (просмотр, tools discovery, prompt templates).

---

## 3. Источники данных (сканер)

### 3.1 Глобальные пути (user-level)

| Тип | Путь (Windows пример) | Режим |
|-----|----------------------|-------|
| MCP | `%USERPROFILE%\.cursor\mcp.json` | **read-only** (enable/disable — в Cursor) |
| User skills | `%USERPROFILE%\.cursor\skills/**/SKILL.md` | read/write (`description`) |
| Agents skills | `%USERPROFILE%\.agents\skills/**/SKILL.md` | **read-only** (v0.1) |
| Claude skills | `%USERPROFILE%\.claude\skills/**/SKILL.md` | **read-only** (v0.1) |
| Built-in skills | `%USERPROFILE%\.cursor\skills-cursor/**/SKILL.md` | **read-only** |
| User rules | `%USERPROFILE%\.cursor\rules/*.mdc` | read/write |

Альтернативные имена MCP-конфига: `mcp-config.json` — проверять при скане.

### 3.2 Опционально (project-level)

Если в настройках указан workspace:

| Тип | Путь |
|-----|------|
| Project skills | `<repo>/.cursor/skills/**/SKILL.md` |
| Project rules | `<repo>/.cursor/rules/*.mdc` |

### 3.3 Наблюдения с реальной машины (2026-07-11)

Примерный масштаб одного power user:

- `~/.cursor/skills`: ~34 skills (design, content, hyperframes subset)
- `~/.claude/skills`: ~51 skills (полный hyperframes + firecrawl suite)
- `~/.agents/skills`: ~55 skills (+ find-skills, image-to-code, redesign)
- `~/.cursor/rules`: 11 rules (karpathy, python/ts stacks)
- `~/.cursor/mcp.json`: 14 MCP servers
- `~/.cursor/skills-cursor`: built-in (create-skill, shell, review, …)

**Критично для дизайна:** много **дублей по имени** (`firecrawl-scrape` в 3 каталогах). UI показывает **одну карточку** (canonical) и **явно оповещает** о дублях: badge, expand «N копий», пути всех sources.

---

## 4. Модель данных

### 4.1 Capability (единая сущность)

```ts
type CapabilityKind = 'skill' | 'mcp-server' | 'mcp-tool' | 'rule' | 'builtin-skill';

interface Capability {
  id: string;                    // stable hash: kind + canonicalKey
  kind: CapabilityKind;
  name: string;
  canonicalKey: string;          // skill name / mcp server id / rule stem

  // Provenance
  sources: SourceRef[];          // все физические копии
  primarySource: SourceRef;      // откуда читать/писать по умолчанию

  // Parsed upstream
  description?: string;          // из frontmatter / mcp description
  bodyPreview?: string;        // первые N символов тела
  frontmatter: Record<string, unknown>;

  // Dedup metadata
  dedup?: {
    isDuplicate: boolean;        // есть >1 source
    duplicateCount: number;
    collision: boolean;          // same name, different contentHash
  };

  // User overlay (~/.capabilities-hub/)
  overlay: {
    customDescription?: string;    // RU: для человека; не влияет на агента
    customDescriptionSource?: 'manual' | 'ai' | 'ai-edited';
    customDescriptionGeneratedAt?: string;
    whenToUse?: string;
    promptTemplate?: string;
    tags: string[];
    profileIds: string[];
    notes?: string;
    markedUnused?: boolean;      // «можно удалить» — решение пользователя
  };

  // MCP-specific
  mcp?: {
    transport: 'stdio' | 'sse' | 'http';
    command?: string;
    args?: string[];
    url?: string;
    envKeys: string[];         // только имена; значения маскируются
    tools?: McpToolSummary[];
    serverStatus?: 'ok' | 'needsAuth' | 'error' | 'unknown';
  };

  // Rule-specific
  rule?: {
    alwaysApply?: boolean;
    globs?: string[];
  };

  // Relations (v2)
  relatedIds?: string[];
}

interface SourceRef {
  path: string;                  // absolute
  root: 'cursor' | 'agents' | 'claude' | 'skills-cursor' | 'project';
  writable: boolean;
  lastModified: string;          // ISO
  contentHash: string;           // для детекта drift
}
```

### 4.2 Overlay storage

```
~/.capabilities-hub/
  config.json           # настройки app, locale, workspace, AI providers
  overlay.json          # customDescription, tags, whenToUse, markedUnused
  profiles.json         # v2 — именованные наборы capabilities
  organize.cache.json   # v2 — последняя AI Organize сводка
  backups/              # перед write в SKILL.md / router
  index.cache.json      # последний scan (ускорение старта UI)
```

**Принцип:** overlay никогда не перезаписывает upstream при `npx skills add` / `skills update`. При конфликте (upstream изменился) — флаг `driftDetected` в UI.

### 4.3 Дедупликация skills

Алгоритм canonical:

1. Группировка по `frontmatter.name` (fallback: имя папки).
2. Приоритет primary source: `cursor` > `project` > `agents` > `claude`.
3. Если contentHash совпадает → одна карточка, badge **«3 копии»**, expand со списком путей.
4. Если hash разный → **«name collision»** — warning banner + diff по копиям.

**UX дедупа (принято):**
- Dashboard: фильтр «Только дубли», счётчик «N skills с дублями».
- Карточка: секция **Sources** всегда видна при `duplicateCount > 1`.
- Scan report: сводка дублей в CLI (`capabilities-hub scan --report-duplicates`).

---

## 5. Парсинг

### 5.1 SKILL.md

Frontmatter (YAML):

```yaml
---
name: firecrawl-scrape
description: |
  Extract clean markdown from any URL...
allowed-tools:
  - Bash(firecrawl *)
disable-model-invocation: true   # только в skills-cursor / slash commands
---
```

Извлекать: `name`, `description`, `disable-model-invocation`, `allowed-tools`, `metadata` (если есть).

### 5.2 Rules (.mdc)

```yaml
---
description: Behavioral guidelines...
alwaysApply: true
globs: ["**/*.ts"]
---
```

### 5.3 mcp.json

```json
{
  "mcpServers": {
    "firecrawl-mcp": {
      "command": "cmd",
      "args": ["/c", "npx", "-y", "firecrawl-mcp"],
      "env": { "FIRECRAWL_API_KEY": "fc-***" },
      "description": "..."
    }
  }
}
```

**Безопасность:** в UI и логах — только маскированные значения (`fc-***`, `sk-***`). Полные значения никогда не писать в `index.cache.json`.

---

## 6. customDescription — AI-перевод EN → RU

**Назначение:** помочь **человеку** понять skill/MCP/rule на русском — зачем он, что можно сделать, стоит ли оставить или удалить.  
**Не путать с `description` в SKILL.md** — последний читает агент (обычно EN, оптимизирован под auto-invoke).

### 6.1 Два слоя описания

| Поле | Язык | Кто читает | Где хранится |
|------|------|------------|--------------|
| `description` | EN (upstream) | Cursor Agent | `SKILL.md` frontmatter |
| `customDescription` | RU (понятный) | Пользователь | `~/.capabilities-hub/overlay.json` |

### 6.2 AI-генерация (local-first с опциональным API)

```text
upstream description (EN) + name + bodyPreview
        ↓
  [Перевести на RU]  ← кнопка в карточке / batch при scan
        ↓
  customDescription (RU) — редактируемое, можно удалить
```

**Промпт для LLM (черновик):**
- Перевести на понятный русский для разработчика.
- Объяснить: *что делает*, *когда применять*, *пример задачи*.
- Не дословный перевод — смысловой, 2–4 предложения.
- Без маркетингового тона.

**Режимы (v0.1 → v0.2):**

| Режим | Описание |
|-------|----------|
| **Manual** | Пользователь пишет RU сам |
| **AI (API)** | OpenAI/Anthropic/local через ключ в `config.json` |
| **AI-edited** | Сгенерировано, потом отредактировано вручную |

**Privacy:** в LLM уходит только `name`, `description`, `bodyPreview` (первые ~500 символов) — **не** полный SKILL.md, **не** env из mcp.json.

**Batch:** `capabilities-hub translate --all-missing` — для skills без `customDescription`.

### 6.3 Редактирование `description` в SKILL.md

Отдельная секция в карточке skill (только writable sources, т.е. `~/.cursor/skills`):

- Показать upstream `description` (EN) — editable textarea.
- Кнопки: **Save** (с backup + diff preview), **Revert**.
- Подсказка: «Это поле видит агент при выборе skill».

---

## 7. MCP tool discovery (сложная часть)

Три уровня реализации:

| Уровень | Подход | Плюсы | Минусы |
|---------|--------|-------|--------|
| **L0 (MVP)** | Только статика из mcp.json + README ссылка | Быстро, безопасно | Нет списка tools |
| **L1** | Spawn MCP stdio, `tools/list` по MCP protocol | Полный список | Медленно, env/auth, zombie processes |
| **L2** | Кэш tools в `index.cache.json` + refresh по кнопке | Баланс | Нужен process manager |

**Рекомендация MVP:** L0 + ручной refresh (L1) для выбранного сервера. OAuth-серверы (Figma, Sentry, Exa) — статус `needsAuth` без spawn.

```text
[Refresh tools] → spawn server (timeout 15s) → tools/list → kill → cache
```

Windows-нюанс: многие MCP через `cmd /c npx ...` — парсер должен нормализовать command line.

---

## 8. Enable / Disable — scope

### 8.1 MCP

**Вне scope v0.1.** Включение/отключение MCP — в настройках Cursor.  
Hub только **каталогизирует**: id, description, env keys (masked), tools, prompt template.

### 8.2 Skills

Удаление «ненужных» — решение пользователя вне Hub (удалить папку / `npx skills`).  
Hub помогает принять решение через `customDescription` (RU) + `markedUnused`.

Опционально v2: overlay «скрыть из каталога» без удаления файла.

### 8.3 Built-in skills (`skills-cursor`)

Только read-only отображение.

---

## 9. Архитектура приложения

### 9.1 Стек (принято: CLI + Web)

**Фаза 1 — CLI + Local Web UI:**

```text
capabilities-hub/
  packages/
    scanner/          # Node: FS walk, parse, dedupe
    cli/              # `scan`, `ui`, `translate`, `organize`, `export-router`, `audit` (v2)
    server/           # Express/Fastify localhost API
    web/              # Vite + React + i18n (RU default)
  fixtures/           # тестовые skills/mcp для dry-run
  docs/
```

Запуск: `npx capabilities-hub ui` → `http://localhost:47200`

**Кэш:** JSON (`index.cache.json`) в v0.1; миграция на SQLite при >200 capabilities.

**Фаза 2 — Tauri 2** (опционально): обёртка над тем же web.

### 9.2 Слои

```mermaid
flowchart TB
  subgraph upstream [Upstream - Cursor reads]
    MCP[mcp.json]
    SK1[~/.cursor/skills]
    SK2[~/.claude/skills]
    SK3[~/.agents/skills]
    RU[rules/*.mdc]
    BI[skills-cursor read-only]
  end

  subgraph hub [Capabilities Hub]
    SC[Scanner]
    OV[Overlay Store]
    API[Local API]
    UI[Web Dashboard]
  end

  MCP --> SC
  SK1 --> SC
  SK2 --> SC
  SK3 --> SC
  RU --> SC
  BI --> SC
  SC --> OV
  OV --> API
  API --> UI
  UI -->|Edit description + backup| SK1
  UI -->|AI translate| OV
```

### 9.3 API (localhost)

| Endpoint | Назначение |
|----------|------------|
| `GET /capabilities` | список + фильтры |
| `GET /capabilities/:id` | карточка |
| `PATCH /capabilities/:id/overlay` | customDescription, теги, markedUnused |
| `POST /capabilities/:id/translate` | AI: EN description → RU customDescription |
| `POST /translate/batch` | все без customDescription |
| `PATCH /capabilities/:id/description` | write `description` в SKILL.md (backup) |
| `POST /scan` | полный rescan |
| `POST /mcp/:id/refresh-tools` | L1 discovery — **не реализовано** (future) |
| `GET /api/ai/organize/cache` | v2 — последняя Organize сводка из кэша |
| `POST /api/ai/organize` | v2 — AI сводка каталога (синхронно; CLI) |
| `POST /api/ai/organize/stream` | v2 — Organize с SSE-фазами (UI) |
| `POST /api/ai/organize/apply-tags` | v2 — batch теги из Organize |
| `POST /api/ai/router/preview` | v2 — preview router SKILL.md |
| `POST /api/ai/router/export` | v2 — запись router + backup |
| `GET /api/profiles` | v2 — список профилей |
| `POST /api/profiles` | v2 — создать профиль |
| `PATCH /api/profiles/:id` | v2 — обновить профиль |
| `GET /api/audit` | v2 — аудит + organize hints |

Все write-операции поддерживают `?dry-run=true` — diff без записи на диск.

---

## 10. UI — MVP экраны

### 10.1 Dashboard

- View nav: **Catalog | Organize | Audit | Help**
- Kind tabs: **All | Skills | MCP | Rules | Built-in** (with scan counts)
- Поиск: name, description, **customDescription (RU)**, теги
- Фильтры (popover): «дубли», «без RU-описания», тег
- Detail tabs: Описание / Prompt / Теги / Источники
- Banner после scan: «Обнаружено N skills с дублями…»
- i18n: пилюля **RU | EN** в header (persist в `config.json`)

### 10.2 Карточка capability

- Header: name, kind badge, duplicate badge («3 копии»)
- **Для человека (RU):** `customDescription` — editable; кнопки **«Перевести AI»**, сохранить
- **Для агента (EN):** `description` из SKILL.md — editable (только writable skills); Save с diff
- **Sources:** все пути; warning при collision; read-only badge
- **When to use** / **Prompt template** — вкладка Prompt
- **Marked unused** — чекбокс «Можно удалить»
- MCP: env keys masked (вкладка Sources)
- Actions: View diff, open in editor

### 10.3 Settings

- Workspace path
- AI provider + API key (для translate / organize / router)
- Язык UI — в header (не в Settings)

### 10.4 Help

- Вкладка **Справка** — встроенный гайд (понятия Skills/MCP/Rules, влияние на агента, сценарии Catalog → Organize → Router → Audit)

---

## 11. MVP scope (v0.1)

### Включено

- [x] Scanner: все глобальные пути
- [x] Дедупликация: одна карточка + оповещения о дублях / collision
- [x] Dashboard + поиск + фильтры (i18n RU default, **EN переключаемо**)
- [x] `customDescription` (RU): manual + **AI translate** + batch
- [x] Редактирование `description` в `~/.cursor/skills` (backup + diff + dry-run)
- [x] `.claude` / `.agents` skills: **read-only**
- [x] MCP: parse mcp.json, mask secrets, каталог (без enable/disable)
- [x] Rules: list + preview + AI translate для RU
- [x] Built-in skills: read-only
- [x] `index.cache.json` (JSON; SQLite — при >200 items)
- [x] Overlay: `whenToUse`, `promptTemplate`, **теги**
- [x] Settings: workspace path, AI providers (6), UI locale
- [x] **Открыть в редакторе** (Cursor / `CAPABILITIES_HUB_EDITOR`)
- [x] Fixtures + automated tests (`pnpm test`, `pnpm scan:fixtures`)

### Исключено из v0.1

- MCP enable/disable (делается в Cursor)
- Запись в `.claude` / `.agents` skills
- Tauri desktop shell
- Интеграция `npx skills` CLI (исследовать позже)
- Telemetry / cloud

---

## 11b. v2.0 — реализовано (2026-07-11)

| Компонент | Статус |
|-----------|--------|
| S1–S2 AI Organize (store, API, CLI) | done |
| S3 Organize UI | done |
| S4 Apply tags | done |
| S5–S6 Router generator (store, API, export) | done |
| S7 Router UI wizard | done |
| S8 Profiles (`profiles.json`) | done |
| S9 Audit (rules + Organize hints) | done |
| S10 Polish (tests, docs, SSE organize) | done |

**CLI:** `organize`, `export-router`, `audit`  
**UI:** вкладки Organize и Audit, router wizard, профили  
**Тесты:** `pnpm test` (store + scanner на fixtures)

### Исключено из v2.0 (future)

- Relations graph (skill → recommended MCP)
- Import wizard (`npx skills add`)

---

## 12. Roadmap

### v2 — AI Organize & Router (shipped)

> Детальный design и план по сессиям: **[docs/V2-AI-ORGANIZE.md](./V2-AI-ORGANIZE.md)**

| Компонент | Статус |
|-----------|--------|
| **AI Organize** | shipped |
| **Apply tags** | shipped |
| **AI Router Generator** | shipped |
| **Профили** | shipped |
| **Аудит** | shipped |
| Relations graph | future |
| Import wizard | future |

### v3

- Dotfiles sync (private git)
- Cross-platform path abstraction (Windows/macOS/Linux)
- Cursor deep link / extension stub
- Usage analytics (manual mark → future: log parse)

---

## 13. Принятые решения (2026-07-11)

| # | Вопрос | Решение |
|---|--------|---------|
| 1 | Стек MVP | **CLI + Web** |
| 2 | Кэш | **JSON** v0.1; **SQLite** при >200 items |
| 3 | Дедуп в UI | Одна карточка + **явное оповещение** о дублях |
| 4 | MCP enable/disable | **Вне scope** — в Cursor |
| 5 | `.claude` / `.agents` | **read-only** в v0.1 |
| 6 | Язык UI | **i18n, RU default** |
| 7 | Тестирование | **fixtures + dry-run** |
| 8 | `npx skills` CLI | Исследовать позже |
| 9 | customDescription | **AI-перевод EN→RU** для пользователя; `description` в SKILL.md редактируется отдельно |

---

## 14. Риски

| Риск | Митигация |
|------|-----------|
| AI translate уходит в облако | опциональный ключ; только name+description+preview |
| Утечка API keys в cache/logs | mask at parse; mcp read-only |
| Запись description ломает skill | backup + diff + dry-run |
| Дубли с разным содержимым | collision warning + diff viewer |
| Пользователь путает RU customDescription и EN description | два блока в UI с подписями «для вас» / «для агента» |

---

## 15. Реализация (завершено)

MVP v0.1 и v2.0 реализованы. Дальнейшие инициативы — в **§12 Roadmap → v3** (dotfiles sync, cross-platform paths, Cursor deep link, usage analytics).

Детали v2: **[V2-AI-ORGANIZE.md](./V2-AI-ORGANIZE.md)**. Быстрый старт и CLI: **[README.md](../README.md)**.

---

## 16. Пример prompt templates (defaults)

### Skill (auto-invoke friendly)

```
Задача: {task}

Перед началом прочитай skill `{skillName}` по пути `{primaryPath}` и следуй ему полностью.
```

### Skill (explicit / disable-model-invocation)

```
Используй skill `{skillName}` — прочитай SKILL.md и выполни workflow для: {task}
```

### MCP

```
Для этой задачи используй MCP-сервер `{serverId}` (сначала GetMcpTools для схемы), затем: {task}
```

---

## Changelog

| Дата | Изменение |
|------|-----------|
| 2026-07-13 | Help tab (in-app guide), dual README (EN primary + RU), overlay re-merge on cache load, locale pill in header |
| 2026-07-11 | **v2.0 shipped** — Organize, Router, Profiles, Audit, `pnpm test`, docs |
| 2026-07-11 | **v2.0 design** — AI Organize, AI Router Generator; [V2-AI-ORGANIZE.md](./V2-AI-ORGANIZE.md) |
| 2026-07-11 | **v0.1 MVP** — web dashboard, AI translate, tags, workspace, i18n EN, open in editor |
| 2026-07-11 | v0.2 — приняты решения: CLI+Web, JSON cache, дедуп с оповещением, MCP read-only, AI translate customDescription, i18n RU |
| 2026-07-11 | v0.1 — первичный документ |
