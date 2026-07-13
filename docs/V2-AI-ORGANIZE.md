# Capabilities Hub — v2: AI Organize & Router Generator

> **Статус:** shipped v2.0  
> **Последнее обновление:** 2026-07-13  
> **Зависит от:** MVP v0.1 (scanner, overlay, AI translate, tags, workspace)

Связанные документы: [PROJECT.md](./PROJECT.md) (общая архитектура), [README.md](../README.md) (English) · [README.ru.md](../README.ru.md).

---

## 1. Зачем v2

MVP v0.1 решает задачу **для человека**: каталог, RU-описания, теги, prompt templates.

**Не решено:** агент по-прежнему видит десятки global skills и не знает, что релевантно **конкретному репозиторию**.

v2 добавляет два AI-сценария на том же провайдере, что и translate:

| Сценарий | Вопрос | Результат |
|----------|--------|-----------|
| **AI Organize (сводка)** | «Что у меня вообще есть и как это разложить?» | Группы, предложенные теги, приоритеты, кандидаты на cleanup |
| **AI Router Generator** | «Что агенту делать в *этом* проекте?» | Файл `.cursor/skills/<project>-router/SKILL.md` |

Оба сценария **влияют на агента** только через router (реальный SKILL.md в workspace). Organize влияет на человека и подготовку данных (теги, профили).

---

## 2. Два сценария — разделение ответственности

### 2.1 AI Organize (сводка каталога)

**Вход:** сжатый список capabilities (до ~150 items), опционально `workspace` + hint из README/package.json.

**Выход (структурированный JSON):**

- `groups[]` — домены (`video`, `web`, `meta`, …) + список `capabilityIds`
- `tagSuggestions[]` — предложенные теги per capability
- `routerCandidates[]` — top-N для текущего workspace
- `cleanupCandidates[]` — дубли, слабые описания, `markedUnused`
- `summaryRu` / `summaryEn` — краткая сводка для UI

**UI:** вкладка **«Организация»** — группы, сортировка, чекбоксы «применить теги», переход к router.

**Не пишет на диск** без явного подтверждения (кроме batch apply tags).

### 2.2 AI Router Generator

**Вход:** `workspace`, список capabilities (весь каталог, выбранные пользователем, из группы или из `routerCandidates`).

**Выход:**

- `routerName` — slug, напр. `capabilities-hub-router`
- `description` — EN frontmatter для auto-invoke агента
- `includedSkills[]`, `includedMcp[]`, `excludedPatterns[]`
- `bodyMarkdown` — тело SKILL.md

**Запись:** `{workspace}/.cursor/skills/{routerName}/SKILL.md` с backup + diff preview (как EN description).

**Режимы:**

| Режим | Описание |
|-------|----------|
| `ai-full` | AI выбирает из полного списка |
| `ai-selection` | Пользователь отметил кандидатов → AI сжимает |
| `template` | Без AI — шаблон из выбранных (fallback) |

---

## 3. Связь с профилями и аудитом

```text
AI Organize
    ├── tagSuggestions → batch patch overlay.tags
    ├── groups → «Сохранить как профиль» (profiles.json)
    └── routerCandidates → AI Router Generator

AI Router Generator
    └── SKILL.md в workspace → Cursor Agent

Аудит (v2)
    ├── Правила: дубли, collision, нет RU, нет EN, нет whenToUse
    └── Подсказки из последней AI Organize сводки (кэш в hub)
```

**Профиль** — именованный набор `capabilityIds` + опционально `tag` filter. Создаётся вручную или из группы Organize.

Файл: `~/.capabilities-hub/profiles.json` (v2).

---

## 4. Privacy и лимиты токенов

### 4.1 Что уходит в LLM

| Поле | Organize | Router |
|------|----------|--------|
| `name`, `kind` | ✅ | ✅ |
| `description` (truncate 200) | ✅ | ✅ |
| `overlay.whenToUse`, `tags` | ✅ | ✅ |
| `dedup` flags | ✅ | опционально |
| `bodyPreview` (≤500) | ❌ | опционально |
| Полный SKILL.md | ❌ | ❌ |
| MCP env values | ❌ | ❌ |
| API keys | ❌ | ❌ |

### 4.2 Стратегия запросов

| Операция | Запросов | Примечание |
|----------|----------|------------|
| Organize | **1** на весь каталог | Сжатый JSON списка в одном промпте |
| Router | **1** на workspace | После отбора кандидатов |
| Apply tags | 0 | Локальная запись overlay |
| Batch tag apply | 0 AI | Только patch overlay |

Лимит: если capabilities > 150 — предупреждение + фильтр по kind / exclude builtin.

Кэш Organize: `~/.capabilities-hub/organize.cache.json` (результат + `generatedAt`) — не дергать AI повторно без «Обновить».

---

## 5. JSON-схемы (контракты)

### 5.1 OrganizeRequest

```typescript
interface OrganizeRequest {
  workspace?: string;
  projectHint?: string;       // README excerpt, package name
  capabilityIds?: string[];   // subset; default = all
  locale?: "ru" | "en";       // язык summary*
  force?: boolean;            // ignore cache
}
```

### 5.2 OrganizeResult

```typescript
interface OrganizeResult {
  generatedAt: string;
  workspace?: string;
  summaryRu: string;
  summaryEn: string;
  groups: Array<{
    label: string;
    tag: string;
    capabilityIds: string[];
    description?: string;
  }>;
  tagSuggestions: Array<{
    id: string;
    name: string;
    suggestedTags: string[];
    confidence: "high" | "medium" | "low";
  }>;
  routerCandidates: Array<{
    id: string;
    name: string;
    reason: string;
  }>;
  cleanupCandidates: Array<{
    id: string;
    name: string;
    reason: string;
    action: "review_unused" | "resolve_duplicate" | "fix_description" | "resolve_collision";
  }>;
  dryRun?: boolean;
}
```

### 5.3 RouterGenerateRequest

```typescript
interface RouterGenerateRequest {
  workspace: string;
  capabilityIds?: string[];
  profileId?: string;
  userNotes?: string;
  mode: "ai-full" | "ai-selection" | "template";
  dryRun?: boolean;
}
```

### 5.4 RouterGenerateResult

```typescript
interface RouterGenerateResult {
  routerName: string;
  filePath: string;           // absolute target path
  description: string;
  includedSkills: Array<{ name: string; path: string; reason: string }>;
  includedMcp: Array<{ name: string; reason: string }>;
  excludedPatterns: string[];
  content: string;            // full SKILL.md
  previous?: string;          // for diff if file exists
  dryRun: boolean;
}
```

---

## 6. API (localhost, v2)

| Endpoint | Метод | Назначение |
|----------|-------|------------|
| `/api/ai/organize` | POST | AI сводка; `?dryRun` не пишет cache |
| `/api/ai/organize/cache` | GET | Последняя сводка из `organize.cache.json` (для UI при загрузке) |
| `/api/ai/organize/stream` | POST | SSE: фазы `preparing` → `ai` → `saving` → `done` (UI использует этот endpoint) |
| `/api/ai/organize/apply-tags` | POST | Batch patch `overlay.tags` из suggestions |
| `/api/ai/router/preview` | POST | Сгенерировать router, без записи |
| `/api/ai/router/export` | POST | Записать SKILL.md + backup |
| `/api/profiles` | GET, POST, PATCH | CRUD профилей |
| `/api/audit` | GET | Правила + последняя organize сводка |

Все write — backup + diff preview в UI. Organize в dashboard идёт через **stream** (прогресс по фазам); синхронный `POST /api/ai/organize` остаётся для CLI и прямых вызовов.

### CLI (v2)

```bash
capabilities-hub organize [--workspace PATH] [--dry-run] [--force] [--fixtures] [--parse-fixture]
capabilities-hub export-router --workspace PATH [options]
capabilities-hub audit [--json] [--fixtures] [--workspace PATH]
```

**export-router** (default mode: `template`):

| Флаг | Назначение |
|------|------------|
| `--workspace <path>` | Целевой проект (или `config.json` → `workspace`) |
| `--dry-run` | Preview без записи на диск |
| `--ai` | Режим `ai-full` — AI выбирает из полного каталога |
| `--template` | Режим `template` без AI (default) |
| `--capability-ids <ids>` | Список id через запятую (для template) |
| `--profile <id>` | Профиль из `profiles.json` |
| `--user-notes <text>` | Заметки в тело router |
| `--fixtures` | Скан `./fixtures` вместо реальных путей |

**Template mode** требует `--profile`, `--capability-ids` или `--ai` для full-catalog. Без них CLI завершится с ошибкой.

**pnpm wrappers** (корень репо): `pnpm organize`, `pnpm organize:dry`, `pnpm organize:fixture`, `pnpm export-router`, `pnpm export-router:dry`, `pnpm run audit`, `pnpm audit:json`.

> **Важно:** используйте `pnpm run audit`, не `pnpm audit` — последний запускает встроенный security audit pnpm, а не `capabilities-hub audit`.

---

## 7. UI — новые экраны

### 7.1 Вкладка «Организация»

- Кнопка **«AI: разобрать каталог»** — SSE stream с фазами (`preparing`, `ai`, `saving`, `cached`)
- Блок сводки (`summaryRu` / по locale)
- Таблица **группы** — label, tag, счётчик capabilities, действия «Router для группы» / «Сохранить как профиль»
- Таблица **предложенные теги** — чекбоксы + «Применить выбранные»
- Секция **для router** — top candidates + «Сгенерировать router»
- **cleanup candidates** — не отображаются здесь; см. вкладку **«Аудит»** (`organize_hint` из кэша Organize)

### 7.2 Wizard «Router»

1. Workspace (из config, editable)
2. Источник: candidates / группа / профиль / ручной выбор / **full catalog** (`fullCatalog` → режим `ai-full`, AI выбирает из всего каталога)
3. Поле «Заметки для AI» (optional)
4. **Preview** → `ContentDiffView` (side-by-side diff) если файл уже существует
5. **Экспорт** → запись + сообщение с путём + «Открыть в редакторе»

### 7.3 Вкладка «Аудит»

- Findings: collision, duplicate, missing_ru / missing_en / missing_whenToUse, marked_unused, `organize_hint`
- Счётчики по правилам (красный / оранжевый / жёлтый)
- Строки из `cleanupCandidates` Organize (если cache свежий)
- Actions: go to capability, translate RU, open in editor

### 7.4 Вкладка «Справка» (Help)

- In-app guide (RU/EN): concepts Skills/MCP/Rules, agent impact table, Catalog → Organize → Router → Audit workflow
- Not part of Organize pipeline; lives in `web` (`HelpPanel` + `helpContent`)

---

## 8. Формат router SKILL.md (шаблон)

```markdown
---
name: {routerName}
description: >
  {AI-generated EN description — 1-3 sentences for agent auto-invoke}
---

# Project router: {projectName}

Generated by Capabilities Hub. Edit freely; re-export may overwrite sections below.

## When to use this skill

{AI: when agent should read this router}

## Skills for this project

| Skill | When |
|-------|------|
| `{name}` | {reason} |

## MCP servers

| Server | When |
|--------|------|
| `{name}` | {reason} — call GetMcpTools first |

## Do not auto-invoke here

{excludedPatterns or explicit list}

## User notes

{userNotes if any}
```

`description` в frontmatter — **критично** для auto-invoke. Тело — для явного чтения skill.

---

## 9. Store — новые модули

```text
packages/store/src/
  organize-catalog.ts    # prompt + parse OrganizeResult JSON
  generate-router.ts     # prompt + render SKILL.md template
  export-router.ts       # preview + write SKILL.md with backup
  apply-tag-suggestions.ts
  profiles.ts            # profiles.json CRUD
  audit.ts               # rule-based checks + merge organize hints
  organize-cache.ts      # read/write organize.cache.json
```

Переиспользовать: `chat.ts`, `normalizeAiConfig`, `patchOverlay`, `updateSkillDescription` (паттерн backup).

---

## 10. План реализации по сессиям

Каждая сессия — законченный инкремент с проверкой (`pnpm build` + ручной сценарий).

| Сессия | Тема | Статус |
|--------|------|--------|
| S1 | Organize: store + промпт | [x] |
| S2 | Organize: API + CLI | [x] |
| S3 | Organize: UI вкладка | [x] |
| S4 | Apply tags | [x] |
| S5 | Router: store + template | [x] |
| S6 | Router: API + export | [x] |
| S7 | Router: UI wizard | [x] |
| S8 | Профили | [x] |
| S9 | Аудит | [x] |
| S10 | Polish + тесты | [x] |

### Сессия 1 — Organize: store + промпт [x]

**Цель:** один AI-запрос → `OrganizeResult` JSON.

| Задача | Пакет |
|--------|-------|
| Типы `OrganizeRequest` / `OrganizeResult` | `store/types.ts` |
| `organize-catalog.ts` — compact list builder + system prompt | `store` |
| `organize-cache.ts` — save/load | `store` |
| Unit: parse JSON response на fixtures (mock) | `store` или fixtures |

**Verify:** `capabilities-hub organize --dry-run` (CLI stub) печатает JSON.

---

### Сессия 2 — Organize: API + CLI [x]

**Цель:** вызов organize с машины пользователя.

| Задача | Пакет |
|--------|-------|
| `POST /api/ai/organize` | `server` |
| `capabilities-hub organize [--workspace] [--force]` | `cli` |
| Ошибки: нет API key, пустой каталог | `server` |

**Verify:** CLI organize на реальном каталоге → JSON на диск или stdout.

---

### Сессия 3 — Organize: UI вкладка [x]

**Цель:** человек видит группы и сводку.

| Задача | Пакет |
|--------|-------|
| Вкладка «Организация» в dashboard | `web` |
| Кнопка + spinner + отображение groups/summary | `web` |
| i18n RU/EN строки | `web/i18n.ts` |
| Показ cache + «Обновить» | `web` |

**Verify:** UI → Organize → группы отображаются без apply.

---

### Сессия 4 — Apply tags из Organize [x]

**Цель:** batch применение предложенных тегов.

| Задача | Пакет |
|--------|-------|
| `apply-tag-suggestions.ts` — merge tags, dedupe | `store` |
| `POST /api/ai/organize/apply-tags` | `server` |
| UI: чекбоксы + «Применить выбранные» | `web` |

**Verify:** apply 5 tags → overlay.json обновлён → фильтр по тегу в dashboard.

---

### Сессия 5 — Router: store + template [x]

**Цель:** генерация содержимого SKILL.md (без записи).

| Задача | Пакет |
|--------|-------|
| `generate-router.ts` — AI prompt + template render | `store` |
| `RouterGenerateRequest/Result` типы | `store` |
| Режим `template` без AI | `store` |

**Verify:** unit test — template mode → валидный SKILL.md с frontmatter.

---

### Сессия 6 — Router: API + preview + export [x]

**Цель:** запись router в workspace с backup.

| Задача | Пакет |
|--------|-------|
| `POST /api/ai/router/preview` | `server` |
| `POST /api/ai/router/export` — backup в `~/.capabilities-hub/backups/` | `server` |
| `capabilities-hub export-router --dry-run` | `cli` |

**Verify:** dry-run → diff; export → файл в `.cursor/skills/`, backup создан.

---

### Сессия 7 — Router: UI wizard [x]

**Цель:** полный UX от Organize к router.

| Задача | Пакет |
|--------|-------|
| Wizard/modal: источник, notes, preview, export | `web` |
| Diff modal (reuse `DescriptionDiffModal` pattern) | `web` |
| Кнопка из Organize «Сгенерировать router» | `web` |
| «Открыть в редакторе» после export | `web` |

**Verify:** Organize → router candidates → preview → export → открыть в Cursor.

---

### Сессия 8 — Профили [x]

**Цель:** сохранить группу как профиль для повторного router.

| Задача | Пакет |
|--------|-------|
| `profiles.json` schema + CRUD | `store` |
| `GET/POST/PATCH /api/profiles` | `server` |
| UI: «Сохранить группу как профиль», выбор в wizard | `web` |

**Verify:** профиль Video → export-router --profile video.

---

### Сессия 9 — Аудит [x]

**Цель:** единая панель проблем каталога.

| Задача | Пакет |
|--------|-------|
| `audit.ts` — rule engine (дубли, нет RU, collision, …) | `store` |
| `GET /api/audit` — rules + organize cleanup merge | `server` |
| Вкладка «Аудит» | `web` |
| `capabilities-hub audit` | `cli` |

**Verify:** audit показывает дубли/collision из скана + organize hints из кэша.

---

### Сессия 10 — Polish + тесты [x]

**Цель:** закрыть v2.0 для daily use.

| Задача | Пакет |
|--------|-------|
| Автотесты scanner + organize parse + router template | `fixtures` |
| Обновить PROJECT.md checklist v2 | `docs` |
| README: organize + export-router | `docs` |
| SSE progress для long organize | `server` + `web` |

**Verify:** `pnpm build && pnpm test` + полный сценарий на Capabilities_Hub repo.

---

## 11. Порядок и зависимости сессий

```text
S1 Organize store
 └── S2 Organize API/CLI
      └── S3 Organize UI
           └── S4 Apply tags
S5 Router store
 └── S6 Router API/export
      └── S7 Router UI  ←── (желательно после S3)
S8 Profiles  ←── после S4
S9 Audit     ←── после S3, параллельно S5–S7
S10 Polish   ←── финал
```

**Минимальный vertical slice (3 сессии):** S1 + S2 + S3 — уже полезная AI сводка.  
**Влияние на агента:** S5 + S6 + S7 — router в репо.

---

## 12. Принятые решения (v2.0)

| # | Вопрос | Решение |
|---|--------|---------|
| 1 | Organize: один или много запросов? | **Один** запрос на каталог (compact list) |
| 2 | Router: кто выбирает skills? | **AI full** или **user selection + AI** |
| 3 | Запись router | Только `{workspace}/.cursor/skills/` (writable project) |
| 4 | Теги из Organize | **Opt-in** batch apply, не автоматически |
| 5 | Кэш Organize | `organize.cache.json`, invalidate по `--force` или rescan |
| 6 | AI provider | Тот же `config.ai` что и translate |
| 7 | Профили | Отдельный `profiles.json`, создаются из групп |

---

## 13. Changelog

| Дата | Изменение |
|------|-----------|
| 2026-07-11 | v2.0 shipped — все сессии S1–S10 завершены |
| 2026-07-11 | v2.0 design — AI Organize, AI Router Generator, сессии 1–10 |
