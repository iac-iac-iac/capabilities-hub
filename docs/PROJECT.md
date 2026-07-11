# Capabilities Hub — Design Document (v0.1)

> **Статус:** MVP v0.1 shipped  
> **Последнее обновление:** 2026-07-11  
> **Репозиторий:** отдельный, не привязан к рабочим проектам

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
  config.json           # настройки app, пути, активный профиль
  overlay.json          # enabled, tags, custom fields по capability id
  profiles.json         # v2
  backups/              # перед write в SKILL.md
    2026-07-11T03-26-00_firecrawl-scrape_SKILL.md.bak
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
    cli/              # `scan`, `ui`, `translate`, `export-router`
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
| `POST /mcp/:id/refresh-tools` | L1 discovery (опционально) |
| `GET /profiles` | v2 |

Все write-операции поддерживают `?dry-run=true` — diff без записи на диск.

---

## 10. UI — MVP экраны

### 10.1 Dashboard

- Tabs: **All | Skills | MCP | Rules | Built-in**
- Поиск: name, description, **customDescription (RU)**, теги, tool names
- Фильтры: «дубли», «без RU-описания», «marked unused», «name collision»
- Banner после scan: «Обнаружено N skills с дублями в нескольких каталогах»
- i18n: **RU default**, EN переключаемо

### 10.2 Карточка capability

- Header: name, kind badge, duplicate badge («3 копии»)
- **Для человека (RU):** `customDescription` — editable; кнопки **«Перевести AI»**, **«Сбросить»**
- **Для агента (EN):** `description` из SKILL.md — editable (только `~/.cursor/skills`); Save с diff
- **Sources:** все пути; warning при collision; read-only badge для `.claude` / `.agents`
- **When to use** — textarea (RU)
- **Prompt template** — Copy
- **Marked unused** — чекбокс «Можно удалить»
- MCP: env keys masked, tools list (read-only)
- Actions: View diff, Restore backup (для description)

### 10.3 Settings

- Язык UI (RU / EN)
- AI provider + API key (для translate)
- Доп. scan paths, default workspace
- «Не коммить mcp.json» warning banner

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
- [ ] Fixtures + automated tests (`--dry-run` в CLI есть)

### Исключено из v0.1

- MCP enable/disable (делается в Cursor)
- Запись в `.claude` / `.agents` skills
- Профили, router generator, relations (v2)
- Tauri desktop shell
- Интеграция `npx skills` CLI (исследовать позже)
- Telemetry / cloud

---

## 12. Roadmap

### v2

- Профили (Dev / Video / Minimal)
- Генератор `.cursor/skills/<project>-router/SKILL.md`
- Relations graph (skill → recommended MCP)
- Аудит: дубли, skills без WHEN, MCP без description
- Import wizard (`npx skills add`)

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

## 15. Следующие шаги (implementation)

1. **Scaffold** monorepo: `pnpm` workspaces, `packages/scanner`, `packages/cli`, `fixtures/`
2. **Scanner POC**: обход путей, dedupe report, `--report-duplicates`
3. **Overlay schema** + `customDescription` в `~/.capabilities-hub/`
4. **Minimal UI**: список + карточка с двумя блоками описания (RU / EN)
5. **AI translate** endpoint + кнопка в UI
6. **Description editor**: backup + patch SKILL.md + dry-run
7. **MCP parse** + mask (read-only catalog)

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
| 2026-07-11 | **v0.1 MVP** — web dashboard, AI translate, tags, workspace, i18n EN, open in editor |
| 2026-07-11 | v0.2 — приняты решения: CLI+Web, JSON cache, дедуп с оповещением, MCP read-only, AI translate customDescription, i18n RU |
| 2026-07-11 | v0.1 — первичный документ |
