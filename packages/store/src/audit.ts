import type {
  AuditFinding,
  AuditResult,
  AuditRuleId,
  AuditSeverity,
  CleanupAction,
  EnrichedCapability,
  OrganizeCacheFile,
} from "./types.js";

const SEVERITY_ORDER: Record<AuditSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2,
};

const RULE_MESSAGES: Record<Exclude<AuditRuleId, "organize_hint">, string> = {
  collision: "Name collision: разное содержимое в нескольких копиях",
  duplicate: "Дубликат skill в нескольких каталогах",
  missing_ru: "Нет RU-описания (customDescription)",
  missing_en: "Нет EN description",
  missing_when_to_use: "Нет заметки whenToUse",
  marked_unused: "Помечено как можно удалить",
};

export interface RunAuditOptions {
  capabilities: EnrichedCapability[];
  organizeCache?: OrganizeCacheFile | null;
}

function capMeta(cap: EnrichedCapability): Pick<
  AuditFinding,
  "capabilityId" | "capabilityName" | "filePath" | "writable"
> {
  return {
    capabilityId: cap.id,
    capabilityName: cap.name,
    filePath: cap.primarySource.path,
    writable: cap.primarySource.writable,
  };
}

function makeFinding(
  ruleId: Exclude<AuditRuleId, "organize_hint">,
  severity: AuditSeverity,
  cap: EnrichedCapability,
): AuditFinding {
  return {
    id: `${ruleId}:${cap.id}`,
    ruleId,
    severity,
    ...capMeta(cap),
    message: RULE_MESSAGES[ruleId],
    source: "rule",
  };
}

function ruleFindingsForCapability(cap: EnrichedCapability): AuditFinding[] {
  const findings: AuditFinding[] = [];

  if (cap.dedup?.collision) {
    findings.push(makeFinding("collision", "error", cap));
  } else if (cap.dedup?.isDuplicate) {
    findings.push(makeFinding("duplicate", "warning", cap));
  }

  if (!cap.overlay.customDescription?.trim()) {
    findings.push(makeFinding("missing_ru", "warning", cap));
  }

  if (
    (cap.kind === "skill" ||
      cap.kind === "rule" ||
      cap.kind === "builtin-skill") &&
    !cap.description?.trim()
  ) {
    findings.push(makeFinding("missing_en", "warning", cap));
  }

  if (
    (cap.kind === "skill" || cap.kind === "mcp-server") &&
    !cap.overlay.whenToUse?.trim()
  ) {
    findings.push(makeFinding("missing_when_to_use", "info", cap));
  }

  if (cap.overlay.markedUnused) {
    findings.push(makeFinding("marked_unused", "info", cap));
  }

  return findings;
}

const ORGANIZE_ACTION_SEVERITY: Record<CleanupAction, AuditSeverity> = {
  resolve_collision: "error",
  resolve_duplicate: "warning",
  fix_description: "warning",
  review_unused: "info",
};

function ruleCoversOrganizeAction(
  findings: AuditFinding[],
  capabilityId: string,
  action: CleanupAction,
): boolean {
  const forCap = findings.filter((f) => f.capabilityId === capabilityId);
  if (action === "resolve_collision") {
    return forCap.some((f) => f.ruleId === "collision");
  }
  if (action === "resolve_duplicate") {
    return forCap.some((f) => f.ruleId === "duplicate");
  }
  if (action === "fix_description") {
    return forCap.some(
      (f) => f.ruleId === "missing_ru" || f.ruleId === "missing_en",
    );
  }
  if (action === "review_unused") {
    return forCap.some((f) => f.ruleId === "marked_unused");
  }
  return false;
}

function organizeFindings(
  capabilities: EnrichedCapability[],
  organizeCache: OrganizeCacheFile | null | undefined,
  existing: AuditFinding[],
): AuditFinding[] {
  if (!organizeCache?.result.cleanupCandidates?.length) return [];

  const byId = new Map(capabilities.map((c) => [c.id, c]));
  const extra: AuditFinding[] = [];

  for (const hint of organizeCache.result.cleanupCandidates) {
    const cap = byId.get(hint.id);
    if (!cap) continue;
    if (ruleCoversOrganizeAction(existing, hint.id, hint.action)) continue;

    extra.push({
      id: `organize_hint:${hint.id}:${hint.action}`,
      ruleId: "organize_hint",
      severity: ORGANIZE_ACTION_SEVERITY[hint.action],
      ...capMeta(cap),
      message: hint.reason,
      source: "organize",
      organizeAction: hint.action,
    });
  }

  return extra;
}

function sortFindings(findings: AuditFinding[]): AuditFinding[] {
  return [...findings].sort((a, b) => {
    const sd = SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity];
    if (sd !== 0) return sd;
    return a.capabilityName.localeCompare(b.capabilityName);
  });
}

function buildCounts(findings: AuditFinding[]): AuditResult["counts"] {
  const counts: AuditResult["counts"] = { error: 0, warning: 0, info: 0 };
  for (const f of findings) counts[f.severity]++;
  return counts;
}

function buildCountsByRule(
  findings: AuditFinding[],
): Partial<Record<AuditRuleId, number>> {
  const countsByRule: Partial<Record<AuditRuleId, number>> = {};
  for (const f of findings) {
    countsByRule[f.ruleId] = (countsByRule[f.ruleId] ?? 0) + 1;
  }
  return countsByRule;
}

export function runAudit(options: RunAuditOptions): AuditResult {
  const ruleFindings = options.capabilities.flatMap(ruleFindingsForCapability);
  const organize = organizeFindings(
    options.capabilities,
    options.organizeCache,
    ruleFindings,
  );
  const findings = sortFindings([...ruleFindings, ...organize]);

  return {
    generatedAt: new Date().toISOString(),
    counts: buildCounts(findings),
    countsByRule: buildCountsByRule(findings),
    findings,
    organizeGeneratedAt: options.organizeCache?.result.generatedAt,
  };
}

export function formatAuditSummary(result: AuditResult): string {
  const lines = [
    `Audit: ${result.counts.error} error, ${result.counts.warning} warning, ${result.counts.info} info`,
  ];
  for (const f of result.findings) {
    lines.push(`[${f.ruleId}] ${f.capabilityName} — ${f.message}`);
  }
  return lines.join("\n");
}
