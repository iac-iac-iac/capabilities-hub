import type { Locale } from "./i18n";

export interface HelpSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  table?: {
    headers: [string, string];
    rows: Array<[string, string]>;
  };
}

const helpRu: HelpSection[] = [
  {
    id: "overview",
    title: "Что это такое",
    paragraphs: [
      "Capabilities Hub — local-first каталог Skills, MCP-серверов и Rules для Cursor и совместимых AI-агентов.",
      "Цель: понять, что установлено, зачем это нужно, как это вызывать, и подготовить проектный router без хаоса в глобальных skills.",
    ],
  },
  {
    id: "concepts",
    title: "Основные понятия",
    paragraphs: [
      "В каталоге четыре вида capabilities. Они живут в разных папках и по-разному влияют на агента.",
    ],
    bullets: [
      "Skill — инструкция в SKILL.md. Агент может подхватить её по EN description (auto-invoke) или по явному вызову.",
      "Built-in skill — системные skills Cursor (skills-cursor). Обычно только чтение.",
      "MCP server — внешние tools из mcp.json. В Hub — каталог и prompt templates; включение/выключение делается в Cursor.",
      "Rule — правила редактора (.mdc). Задают поведение агента/репозитория, не являются skills.",
    ],
  },
  {
    id: "relations",
    title: "Как это связано",
    paragraphs: [
      "Skills и MCP — это «способности». Rules — «ограничения и стиль». Overlay Hub — заметки для человека (RU, теги, whenToUse), которые сами по себе агента не меняют.",
      "На агента влияют только изменения upstream-файлов (например EN description в SKILL.md) и экспорт router skill в workspace.",
    ],
    table: {
      headers: ["Действие в Hub", "Влияет на агента?"],
      rows: [
        ["Просмотр, поиск, теги, RU-описание", "Нет"],
        ["Prompt template (копирование в чат)", "Нет, пока не вставили"],
        ["Редакт EN description в SKILL.md", "Да"],
        ["Экспорт project router", "Да (в этом репо)"],
        ["Enable/disable MCP", "Вне Hub — в Cursor"],
      ],
    },
  },
  {
    id: "catalog",
    title: "Каталог",
    paragraphs: [
      "Главный экран: список слева, детали справа. Поиск ищет по имени, описанию и тегам.",
      "Вкладки вида показывают счётчики из полного скана. Доп. фильтры (дубли, без RU, тег) — в кнопке «Фильтры».",
      "В карточке: Описание (RU для вас / EN для агента), Prompt, Теги, Источники. RU сохраняется в overlay; EN — в SKILL.md с preview и backup.",
    ],
  },
  {
    id: "organize",
    title: "Организация",
    paragraphs: [
      "AI Organize анализирует каталог и предлагает группы, теги, кандидатов для router и cleanup.",
      "Сводка кэшируется в ~/.capabilities-hub/organize.cache.json. Применение тегов пишет в overlay.json и переживает перезапуск.",
      "Из групп и кандидатов можно открыть Router wizard или сохранить профиль для повторного экспорта.",
    ],
  },
  {
    id: "router",
    title: "Router skill",
    paragraphs: [
      "Router — project skill, который объясняет агенту, какие global skills/MCP уместны в этом репозитории.",
      "Экспорт пишет файл в {workspace}/.cursor/skills/<name>-router/SKILL.md. Нужен путь workspace в Настройках.",
      "Режимы: template (быстро, по выбранным id) или AI (полная/выборка). Перед записью есть preview/diff.",
    ],
  },
  {
    id: "audit",
    title: "Аудит",
    paragraphs: [
      "Аудит собирает проблемы: collision (разное содержимое дублей), duplicates, missing RU/EN, missing whenToUse, marked unused, подсказки Organize.",
      "Из строки аудита можно перейти в каталог, перевести RU или открыть файл в редакторе.",
    ],
  },
  {
    id: "settings",
    title: "Настройки и данные",
    paragraphs: [
      "Язык UI — пилюля RU/EN в шапке. Workspace, AI-провайдер и ключи — в Настройках.",
      "Пользовательские данные лежат в ~/.capabilities-hub/: config.json, overlay.json, index.cache.json, organize.cache.json, profiles.json, backups/.",
      "Перескан обновляет список с диска. Overlay (теги, RU) мержится при каждом старте — не теряется при перезапуске UI.",
    ],
  },
  {
    id: "tips",
    title: "Практические советы",
    paragraphs: ["Типичный рабочий цикл:"],
    bullets: [
      "Сначала Каталог: найдите нужное, добавьте RU и whenToUse.",
      "Затем Организация: примените теги, отметьте router candidates.",
      "Для проекта: задайте workspace → Router wizard → export.",
      "Периодически Аудит: разберите collision и дубли.",
      "Не путайте RU (для вас) и EN description (для auto-invoke агента).",
    ],
  },
];

const helpEn: HelpSection[] = [
  {
    id: "overview",
    title: "What this is",
    paragraphs: [
      "Capabilities Hub is a local-first catalog of Skills, MCP servers, and Rules for Cursor and compatible AI agents.",
      "Goal: see what is installed, why it exists, how to invoke it, and prepare a project router without drowning in global skills.",
    ],
  },
  {
    id: "concepts",
    title: "Core concepts",
    paragraphs: [
      "The catalog has four capability kinds. They live in different folders and affect the agent differently.",
    ],
    bullets: [
      "Skill — SKILL.md instructions. The agent may auto-invoke via EN description or be called explicitly.",
      "Built-in skill — Cursor system skills (skills-cursor). Usually read-only.",
      "MCP server — external tools from mcp.json. Hub is a catalog + prompt templates; enable/disable happens in Cursor.",
      "Rule — editor rules (.mdc). They shape behavior; they are not skills.",
    ],
  },
  {
    id: "relations",
    title: "How pieces relate",
    paragraphs: [
      "Skills and MCP are capabilities. Rules are constraints/style. Hub overlay notes (RU, tags, whenToUse) help humans and do not change the agent by themselves.",
      "Only upstream edits (e.g. EN description in SKILL.md) and exporting a router skill into the workspace affect the agent.",
    ],
    table: {
      headers: ["Action in Hub", "Affects the agent?"],
      rows: [
        ["Browse, search, tags, RU description", "No"],
        ["Prompt template (copy into chat)", "No, until pasted"],
        ["Edit EN description in SKILL.md", "Yes"],
        ["Export project router", "Yes (in that repo)"],
        ["Enable/disable MCP", "Outside Hub — in Cursor"],
      ],
    },
  },
  {
    id: "catalog",
    title: "Catalog",
    paragraphs: [
      "Main screen: list on the left, detail on the right. Search matches name, description, and tags.",
      "Kind tabs show counts from the full scan. Extra filters (duplicates, missing RU, tag) live under Filters.",
      "Detail tabs: Description (RU for you / EN for the agent), Prompt, Tags, Sources. RU is stored in overlay; EN writes to SKILL.md with preview and backup.",
    ],
  },
  {
    id: "organize",
    title: "Organize",
    paragraphs: [
      "AI Organize analyzes the catalog and suggests groups, tags, router candidates, and cleanup items.",
      "Results are cached in ~/.capabilities-hub/organize.cache.json. Applying tags writes overlay.json and survives restarts.",
      "From groups/candidates you can open the Router wizard or save a profile for reuse.",
    ],
  },
  {
    id: "router",
    title: "Router skill",
    paragraphs: [
      "A router is a project skill that tells the agent which global skills/MCP matter for this repository.",
      "Export writes {workspace}/.cursor/skills/<name>-router/SKILL.md. Workspace path is required in Settings.",
      "Modes: template (fast, selected ids) or AI (full/selection). Preview/diff runs before write.",
    ],
  },
  {
    id: "audit",
    title: "Audit",
    paragraphs: [
      "Audit surfaces collisions (duplicate name, different content), duplicates, missing RU/EN, missing whenToUse, marked unused, and Organize hints.",
      "From a finding you can jump to the catalog, translate RU, or open the file in your editor.",
    ],
  },
  {
    id: "settings",
    title: "Settings and data",
    paragraphs: [
      "UI language is the RU/EN pill in the header. Workspace, AI provider, and keys live in Settings.",
      "User data is under ~/.capabilities-hub/: config.json, overlay.json, index.cache.json, organize.cache.json, profiles.json, backups/.",
      "Rescan refreshes from disk. Overlay (tags, RU) is re-merged on every startup so it is not lost when the UI restarts.",
    ],
  },
  {
    id: "tips",
    title: "Practical tips",
    paragraphs: ["A typical workflow:"],
    bullets: [
      "Start in Catalog: find items, add RU and whenToUse.",
      "Then Organize: apply tags, review router candidates.",
      "For a project: set workspace → Router wizard → export.",
      "Run Audit periodically for collisions and duplicates.",
      "Do not confuse RU (for you) with EN description (for agent auto-invoke).",
    ],
  },
];

export function getHelpSections(locale: Locale): HelpSection[] {
  return locale === "en" ? helpEn : helpRu;
}
