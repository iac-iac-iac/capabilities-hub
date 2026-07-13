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
  filters: string;
  clearFilters: string;
  filtersActive: (n: number) => string;
  detailTabDescription: string;
  detailTabPrompt: string;
  emptyFiltered: string;
  emptyFilteredHint: string;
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
  organize: string;
  organizeRun: string;
  organizeRefresh: string;
  organizeRunning: string;
  organizePhasePreparing: string;
  organizePhaseAi: string;
  organizePhaseSaving: string;
  organizePhaseCached: string;
  organizeNoCache: string;
  organizeNoSuggestions: string;
  organizeApplying: string;
  organizeTagsApplied: (n: number) => string;
  organizeSelectAll: string;
  organizeSuggestedTags: string;
  organizeConfidence: string;
  organizeConfidenceHigh: string;
  organizeConfidenceMedium: string;
  organizeConfidenceLow: string;
  organizeApplySelected: string;
  organizeGeneratedAt: (date: string) => string;
  organizeCapability: string;
  errOrganize: string;
  errApplyTags: string;
  backToCatalog: string;
  routerWizard: string;
  routerStepConfig: string;
  routerStepPreview: string;
  routerStepExport: string;
  routerSource: string;
  routerSourceCandidates: string;
  routerSourceGroup: string;
  routerSourceManual: string;
  routerSourceFull: string;
  routerMode: string;
  routerModeTemplate: string;
  routerModeAi: string;
  routerUserNotes: string;
  routerUserNotesPlaceholder: string;
  routerPreview: string;
  routerPreviewing: string;
  routerExport: string;
  routerExporting: string;
  routerExported: (path: string) => string;
  routerNoChanges: string;
  routerCandidates: string;
  routerGroups: string;
  routerGenerate: string;
  routerGenerateForGroup: string;
  routerNew: string;
  routerIncludedSkills: string;
  routerIncludedMcp: string;
  routerSelectGroup: string;
  routerSelectCapabilities: string;
  routerCapabilityCount: (n: number) => string;
  routerFullCatalogTemplateHint: string;
  routerBack: string;
  routerClose: string;
  errRouterPreview: string;
  errRouterExport: string;
  organizeSummary: string;
  profileSave: string;
  profileSaved: (id: string) => string;
  profileId: string;
  profileIdPlaceholder: string;
  profileLabel: string;
  profileSelect: string;
  routerSourceProfile: string;
  errProfileSave: string;
  profileSaveTitle: string;
  audit: string;
  auditTitle: string;
  auditError: string;
  auditWarning: string;
  auditInfo: string;
  auditRuleCollision: string;
  auditRuleDuplicate: string;
  auditRuleMissingRu: string;
  auditRuleMissingEn: string;
  auditRuleMissingWhenToUse: string;
  auditRuleMarkedUnused: string;
  auditRuleOrganizeHint: string;
  auditGoTo: string;
  auditTranslateRu: string;
  auditOrganizeHints: string;
  auditEmpty: string;
  auditLoading: string;
  auditRefresh: string;
  auditMessage: string;
  errAudit: string;
  help: string;
  helpTitle: string;
  helpSubtitle: string;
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
  filters: "Фильтры",
  clearFilters: "Сбросить",
  filtersActive: (n) => `${n}`,
  detailTabDescription: "Описание",
  detailTabPrompt: "Prompt",
  emptyFiltered: "Ничего не найдено",
  emptyFilteredHint: "Измените поиск или сбросьте фильтры",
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
  organize: "Организация",
  organizeRun: "AI: разобрать каталог",
  organizeRefresh: "Обновить",
  organizeRunning: "Анализ…",
  organizePhasePreparing: "Подготовка каталога…",
  organizePhaseAi: "Запрос к AI…",
  organizePhaseSaving: "Сохранение результата…",
  organizePhaseCached: "Загрузка из кэша…",
  organizeNoCache:
    "Нет сохранённого результата Organize. Запустите AI-анализ каталога.",
  organizeNoSuggestions: "AI не предложил тегов для применения.",
  organizeApplying: "Применение…",
  organizeTagsApplied: (n) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    let word = "элементов каталога";
    if (mod10 === 1 && mod100 !== 11) word = "элемент каталога";
    else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14))
      word = "элемента каталога";
    return `Теги применены для ${n} ${word}`;
  },
  organizeSelectAll: "Выбрать все",
  organizeSuggestedTags: "Предложенные теги",
  organizeConfidence: "Уверенность",
  organizeConfidenceHigh: "Высокая",
  organizeConfidenceMedium: "Средняя",
  organizeConfidenceLow: "Низкая",
  organizeApplySelected: "Применить выбранные",
  organizeGeneratedAt: (date) => `Обновлено: ${date}`,
  organizeCapability: "Capability",
  errOrganize: "Ошибка Organize",
  errApplyTags: "Ошибка применения тегов",
  backToCatalog: "Каталог",
  routerWizard: "Генератор router",
  routerStepConfig: "Настройка",
  routerStepPreview: "Предпросмотр",
  routerStepExport: "Экспорт",
  routerSource: "Источник capabilities",
  routerSourceCandidates: "Кандидаты из Organize",
  routerSourceGroup: "Группа из Organize",
  routerSourceManual: "Ручной выбор",
  routerSourceFull: "Весь каталог (AI)",
  routerMode: "Режим генерации",
  routerModeTemplate: "Шаблон (без AI)",
  routerModeAi: "AI",
  routerUserNotes: "Заметки для AI",
  routerUserNotesPlaceholder: "Дополнительный контекст для router…",
  routerPreview: "Предпросмотр",
  routerPreviewing: "Генерация…",
  routerExport: "Экспорт в workspace",
  routerExporting: "Экспорт…",
  routerExported: (path) => `Router сохранён: ${path}`,
  routerNoChanges: "Содержимое не изменилось — файл не перезаписан.",
  routerCandidates: "Для router",
  routerGroups: "Группы",
  routerGenerate: "Сгенерировать router",
  routerGenerateForGroup: "Router",
  routerNew: "Новый router…",
  routerIncludedSkills: "Skills",
  routerIncludedMcp: "MCP servers",
  routerSelectGroup: "Выберите группу",
  routerSelectCapabilities: "Выберите capabilities",
  routerCapabilityCount: (n) => `${n} выбрано`,
  routerFullCatalogTemplateHint:
    "Для полного каталога используйте режим AI.",
  routerBack: "Назад",
  routerClose: "Закрыть",
  errRouterPreview: "Ошибка предпросмотра router",
  errRouterExport: "Ошибка экспорта router",
  organizeSummary: "Сводка",
  profileSave: "Сохранить как профиль",
  profileSaved: (id) => `Профиль «${id}» сохранён`,
  profileId: "ID профиля",
  profileIdPlaceholder: "video",
  profileLabel: "Название",
  profileSelect: "Выберите профиль",
  routerSourceProfile: "Сохранённый профиль",
  errProfileSave: "Ошибка сохранения профиля",
  profileSaveTitle: "Сохранить группу как профиль",
  audit: "Аудит",
  auditTitle: "Аудит каталога",
  auditError: "Критично",
  auditWarning: "Предупреждения",
  auditInfo: "Инфо",
  auditRuleCollision: "Collision",
  auditRuleDuplicate: "Дубликат",
  auditRuleMissingRu: "Нет RU",
  auditRuleMissingEn: "Нет EN",
  auditRuleMissingWhenToUse: "Нет whenToUse",
  auditRuleMarkedUnused: "Можно удалить",
  auditRuleOrganizeHint: "Organize",
  auditGoTo: "Перейти",
  auditTranslateRu: "Перевести RU",
  auditOrganizeHints: "Подсказки Organize",
  auditEmpty: "Проблем не найдено.",
  auditLoading: "Анализ каталога…",
  auditRefresh: "Обновить",
  auditMessage: "Сообщение",
  errAudit: "Ошибка аудита",
  help: "Справка",
  helpTitle: "Справка и обучение",
  helpSubtitle: "Что такое Skills, MCP и Rules, и как пользоваться Hub",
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
  filters: "Filters",
  clearFilters: "Clear",
  filtersActive: (n) => `${n}`,
  detailTabDescription: "Description",
  detailTabPrompt: "Prompt",
  emptyFiltered: "No matches",
  emptyFilteredHint: "Adjust search or clear filters",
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
  organize: "Organize",
  organizeRun: "AI: analyze catalog",
  organizeRefresh: "Refresh",
  organizeRunning: "Analyzing…",
  organizePhasePreparing: "Preparing catalog…",
  organizePhaseAi: "Calling AI…",
  organizePhaseSaving: "Saving result…",
  organizePhaseCached: "Loading from cache…",
  organizeNoCache:
    "No saved Organize result. Run AI catalog analysis first.",
  organizeNoSuggestions: "AI did not suggest any tags to apply.",
  organizeApplying: "Applying…",
  organizeTagsApplied: (n) =>
    `Tags applied for ${n} ${n === 1 ? "capability" : "capabilities"}`,
  organizeSelectAll: "Select all",
  organizeSuggestedTags: "Suggested tags",
  organizeConfidence: "Confidence",
  organizeConfidenceHigh: "High",
  organizeConfidenceMedium: "Medium",
  organizeConfidenceLow: "Low",
  organizeApplySelected: "Apply selected",
  organizeGeneratedAt: (date) => `Updated: ${date}`,
  organizeCapability: "Capability",
  errOrganize: "Organize failed",
  errApplyTags: "Failed to apply tags",
  backToCatalog: "Catalog",
  routerWizard: "Router generator",
  routerStepConfig: "Setup",
  routerStepPreview: "Preview",
  routerStepExport: "Export",
  routerSource: "Capability source",
  routerSourceCandidates: "Organize candidates",
  routerSourceGroup: "Organize group",
  routerSourceManual: "Manual selection",
  routerSourceFull: "Full catalog (AI)",
  routerMode: "Generation mode",
  routerModeTemplate: "Template (no AI)",
  routerModeAi: "AI",
  routerUserNotes: "Notes for AI",
  routerUserNotesPlaceholder: "Extra context for the router…",
  routerPreview: "Preview",
  routerPreviewing: "Generating…",
  routerExport: "Export to workspace",
  routerExporting: "Exporting…",
  routerExported: (path) => `Router saved: ${path}`,
  routerNoChanges: "Content unchanged — file was not overwritten.",
  routerCandidates: "For router",
  routerGroups: "Groups",
  routerGenerate: "Generate router",
  routerGenerateForGroup: "Router",
  routerNew: "New router…",
  routerIncludedSkills: "Skills",
  routerIncludedMcp: "MCP servers",
  routerSelectGroup: "Select a group",
  routerSelectCapabilities: "Select capabilities",
  routerCapabilityCount: (n) => `${n} selected`,
  routerFullCatalogTemplateHint: "Use AI mode for the full catalog.",
  routerBack: "Back",
  routerClose: "Close",
  errRouterPreview: "Router preview failed",
  errRouterExport: "Router export failed",
  organizeSummary: "Summary",
  profileSave: "Save as profile",
  profileSaved: (id) => `Profile «${id}» saved`,
  profileId: "Profile ID",
  profileIdPlaceholder: "video",
  profileLabel: "Label",
  profileSelect: "Select a profile",
  routerSourceProfile: "Saved profile",
  errProfileSave: "Failed to save profile",
  profileSaveTitle: "Save group as profile",
  audit: "Audit",
  auditTitle: "Catalog audit",
  auditError: "Critical",
  auditWarning: "Warnings",
  auditInfo: "Info",
  auditRuleCollision: "Collision",
  auditRuleDuplicate: "Duplicate",
  auditRuleMissingRu: "Missing RU",
  auditRuleMissingEn: "Missing EN",
  auditRuleMissingWhenToUse: "Missing whenToUse",
  auditRuleMarkedUnused: "Marked unused",
  auditRuleOrganizeHint: "Organize",
  auditGoTo: "Go to",
  auditTranslateRu: "Translate RU",
  auditOrganizeHints: "Organize hints",
  auditEmpty: "No issues found.",
  auditLoading: "Analyzing catalog…",
  auditRefresh: "Refresh",
  auditMessage: "Message",
  errAudit: "Audit failed",
  help: "Help",
  helpTitle: "Help & guide",
  helpSubtitle: "What Skills, MCP, and Rules are, and how to use Hub",
};

export const messages: Record<Locale, Messages> = { ru, en };

/** @deprecated use useT() from LocaleContext */
export const t = ru;
