export type Locale = "ru" | "en";

export interface Messages {
  title: string;
  subtitle: string;
  search: string;
  rescan: string;
  scanning: string;
  all: string;
  skills: string;
  mcp: string;
  rules: string;
  builtin: string;
  duplicatesOnly: string;
  noRuOnly: string;
  duplicateBanner: (n: number) => string;
  copies: (n: number) => string;
  collision: string;
  forYou: string;
  forAgent: string;
  translateAi: string;
  translateAll: string;
  batchTranslating: (n: number, total: number) => string;
  batchDone: (translated: number, failed: number) => string;
  settings: string;
  settingsSaved: string;
  saveSettings: string;
  saving: string;
  loading: string;
  uiLanguage: string;
  aiProvider: string;
  aiProviderHint: string;
  providerSettings: (name: string) => string;
  model: string;
  docsLink: string;
  translating: string;
  translatingSingle: string;
  batchHint: string;
  batchStarting: string;
  listLoading: string;
  saveRu: string;
  saveEn: string;
  previewEn: string;
  diffTitle: string;
  diffBefore: string;
  diffAfter: string;
  diffNoChanges: string;
  diffConfirm: string;
  diffCancel: string;
  whenToUse: string;
  whenToUseHint: string;
  promptTemplate: string;
  promptTemplateHint: string;
  savePrompt: string;
  promptSaved: string;
  workspace: string;
  workspaceHint: string;
  workspacePlaceholder: string;
  workspaceRescan: string;
  tags: string;
  tagsHint: string;
  tagsPlaceholder: string;
  saveTags: string;
  tagsSaved: string;
  allTags: string;
  filterByTag: string;
  markedUnused: string;
  sources: string;
  readOnly: string;
  promptCopy: string;
  copied: string;
  noDescription: string;
  selectItem: string;
  total: (n: number) => string;
  envKeys: string;
  openInEditor: string;
  openInEditorFailed: string;
  ruPlaceholder: string;
  whenToUsePlaceholder: string;
  scanDone: string;
  ruSaved: string;
  translateDone: string;
  enSaved: (backup?: string) => string;
  errLoad: string;
  errScan: string;
  errSave: string;
  errBatchTranslate: string;
  errTranslate: string;
  errPreview: string;
  errRescan: string;
  apiKeySaved: (masked: string) => string;
  apiKeyMissing: string;
  defaultPromptMcp: (name: string) => string;
  defaultPromptSkill: (name: string) => string;
  kindLabel: Record<string, string>;
}

const ru: Messages = {
  title: "Capabilities Hub",
  subtitle: "Каталог Skills, MCP и Rules",
  search: "Поиск по имени, описанию, тегам…",
  rescan: "Пересканировать",
  scanning: "Сканирование…",
  all: "Все",
  skills: "Skills",
  mcp: "MCP",
  rules: "Rules",
  builtin: "Built-in",
  duplicatesOnly: "Только дубли",
  noRuOnly: "Без RU-описания",
  duplicateBanner: (n) =>
    `Обнаружено ${n} skills с дублями в нескольких каталогах`,
  copies: (n) => `${n} копии`,
  collision: "РАЗНОЕ СОДЕРЖИМОЕ",
  forYou: "Для вас (RU)",
  forAgent: "Для агента (EN)",
  translateAi: "Перевести AI",
  translateAll: "Перевести все без RU",
  batchTranslating: (n, total) => `Перевод ${n}/${total}…`,
  batchDone: (translated, failed) =>
    `Готово: ${translated} переведено${failed > 0 ? `, ${failed} ошибок` : ""}`,
  settings: "Настройки",
  settingsSaved: "Настройки сохранены",
  saveSettings: "Сохранить",
  saving: "Сохранение…",
  loading: "Загрузка…",
  uiLanguage: "Язык интерфейса",
  aiProvider: "Провайдер AI для перевода",
  aiProviderHint:
    "Выберите провайдера и укажите API key. Ключи хранятся локально в ~/.capabilities-hub/config.json",
  providerSettings: (name) => `Настройки: ${name}`,
  model: "Модель",
  docsLink: "Документация провайдера →",
  translating: "Перевод…",
  translatingSingle: "Переводим описание на русский…",
  batchHint: "Не закрывайте вкладку — перевод может занять несколько минут",
  batchStarting: "Подготовка…",
  listLoading: "Загрузка каталога…",
  saveRu: "Сохранить RU",
  saveEn: "Сохранить EN",
  previewEn: "Предпросмотр изменений",
  diffTitle: "Изменения description (EN)",
  diffBefore: "Было",
  diffAfter: "Станет",
  diffNoChanges: "Текст не изменился — сохранение не требуется.",
  diffConfirm: "Подтвердить сохранение",
  diffCancel: "Отмена",
  whenToUse: "Когда использовать",
  whenToUseHint: "Заметка для себя: в каких задачах подключать этот capability",
  promptTemplate: "Шаблон prompt",
  promptTemplateHint:
    "Текст для копирования в чат агента (пусто — шаблон по умолчанию)",
  savePrompt: "Сохранить шаблон",
  promptSaved: "Шаблон и заметка сохранены",
  workspace: "Workspace (проект)",
  workspaceHint:
    "Путь к репозиторию — добавит .cursor/skills и rules из проекта в каталог. После сохранения выполнится перескан.",
  workspacePlaceholder: "C:\\Users\\you\\projects\\my-app",
  workspaceRescan: "Workspace обновлён, каталог пересканирован",
  tags: "Теги",
  tagsHint: "Через запятую — для фильтрации и группировки",
  tagsPlaceholder: "video, firecrawl, seo",
  saveTags: "Сохранить теги",
  tagsSaved: "Теги сохранены",
  allTags: "Все теги",
  filterByTag: "Тег",
  markedUnused: "Можно удалить",
  sources: "Источники",
  readOnly: "только чтение",
  promptCopy: "Скопировать prompt",
  copied: "Скопировано",
  noDescription: "Нет описания",
  selectItem: "Выберите capability слева",
  total: (n) => `Всего: ${n}`,
  envKeys: "Env keys",
  openInEditor: "Открыть",
  openInEditorFailed: "Не удалось открыть файл в редакторе",
  ruPlaceholder: "Понятное описание на русском…",
  whenToUsePlaceholder: "Например: при работе с Firecrawl, SEO-аудитах…",
  scanDone: "Скан завершён",
  ruSaved: "RU описание сохранено",
  translateDone: "Перевод выполнен",
  enSaved: (backup) =>
    `EN description сохранён в SKILL.md${backup ? ` (backup: ${backup})` : ""}`,
  errLoad: "Ошибка загрузки",
  errScan: "Ошибка скана",
  errSave: "Ошибка сохранения",
  errBatchTranslate: "Ошибка batch translate",
  errTranslate: "Ошибка перевода",
  errPreview: "Ошибка предпросмотра",
  errRescan: "Ошибка перескана",
  apiKeySaved: (masked) => `Сохранён: ${masked}`,
  apiKeyMissing: "Ключ не задан",
  defaultPromptMcp: (name) =>
    `Используй MCP-сервер \`${name}\` (сначала GetMcpTools для схемы). Задача: `,
  defaultPromptSkill: (name) =>
    `Прочитай и следуй skill \`${name}\`. Задача: `,
  kindLabel: {
    skill: "Skill",
    "mcp-server": "MCP",
    rule: "Rule",
    "builtin-skill": "Built-in",
  },
};

const en: Messages = {
  title: "Capabilities Hub",
  subtitle: "Catalog of Skills, MCP, and Rules",
  search: "Search by name, description, tags…",
  rescan: "Rescan",
  scanning: "Scanning…",
  all: "All",
  skills: "Skills",
  mcp: "MCP",
  rules: "Rules",
  builtin: "Built-in",
  duplicatesOnly: "Duplicates only",
  noRuOnly: "Missing RU description",
  duplicateBanner: (n) =>
    `Found ${n} skills with copies in multiple directories`,
  copies: (n) => `${n} copies`,
  collision: "CONTENT MISMATCH",
  forYou: "For you (RU)",
  forAgent: "For agent (EN)",
  translateAi: "Translate with AI",
  translateAll: "Translate all missing RU",
  batchTranslating: (n, total) => `Translating ${n}/${total}…`,
  batchDone: (translated, failed) =>
    `Done: ${translated} translated${failed > 0 ? `, ${failed} failed` : ""}`,
  settings: "Settings",
  settingsSaved: "Settings saved",
  saveSettings: "Save",
  saving: "Saving…",
  loading: "Loading…",
  uiLanguage: "UI language",
  aiProvider: "AI provider for translation",
  aiProviderHint:
    "Choose a provider and set an API key. Keys are stored locally in ~/.capabilities-hub/config.json",
  providerSettings: (name) => `Settings: ${name}`,
  model: "Model",
  docsLink: "Provider docs →",
  translating: "Translating…",
  translatingSingle: "Translating description to Russian…",
  batchHint: "Keep this tab open — translation may take several minutes",
  batchStarting: "Preparing…",
  listLoading: "Loading catalog…",
  saveRu: "Save RU",
  saveEn: "Save EN",
  previewEn: "Preview changes",
  diffTitle: "Description changes (EN)",
  diffBefore: "Before",
  diffAfter: "After",
  diffNoChanges: "No changes — nothing to save.",
  diffConfirm: "Confirm save",
  diffCancel: "Cancel",
  whenToUse: "When to use",
  whenToUseHint: "Personal note: which tasks this capability is for",
  promptTemplate: "Prompt template",
  promptTemplateHint:
    "Text to copy into the agent chat (empty = default template)",
  savePrompt: "Save template",
  promptSaved: "Template and note saved",
  workspace: "Workspace (project)",
  workspaceHint:
    "Repository path — adds project .cursor/skills and rules to the catalog. Saving triggers a rescan.",
  workspacePlaceholder: "C:\\Users\\you\\projects\\my-app",
  workspaceRescan: "Workspace updated, catalog rescanned",
  tags: "Tags",
  tagsHint: "Comma-separated — for filtering and grouping",
  tagsPlaceholder: "video, firecrawl, seo",
  saveTags: "Save tags",
  tagsSaved: "Tags saved",
  allTags: "All tags",
  filterByTag: "Tag",
  markedUnused: "Can remove",
  sources: "Sources",
  readOnly: "read-only",
  promptCopy: "Copy prompt",
  copied: "Copied",
  noDescription: "No description",
  selectItem: "Select a capability on the left",
  total: (n) => `Total: ${n}`,
  envKeys: "Env keys",
  openInEditor: "Open",
  openInEditorFailed: "Failed to open file in editor",
  ruPlaceholder: "Clear description in Russian…",
  whenToUsePlaceholder: "e.g. Firecrawl tasks, SEO audits…",
  scanDone: "Scan complete",
  ruSaved: "RU description saved",
  translateDone: "Translation complete",
  enSaved: (backup) =>
    `EN description saved to SKILL.md${backup ? ` (backup: ${backup})` : ""}`,
  errLoad: "Load failed",
  errScan: "Scan failed",
  errSave: "Save failed",
  errBatchTranslate: "Batch translate failed",
  errTranslate: "Translation failed",
  errPreview: "Preview failed",
  errRescan: "Rescan failed",
  apiKeySaved: (masked) => `Saved: ${masked}`,
  apiKeyMissing: "No key set",
  defaultPromptMcp: (name) =>
    `Use MCP server \`${name}\` (call GetMcpTools first for schema). Task: `,
  defaultPromptSkill: (name) =>
    `Read and follow skill \`${name}\`. Task: `,
  kindLabel: {
    skill: "Skill",
    "mcp-server": "MCP",
    rule: "Rule",
    "builtin-skill": "Built-in",
  },
};

export const messages: Record<Locale, Messages> = { ru, en };

/** @deprecated use useT() from LocaleContext */
export const t = ru;
