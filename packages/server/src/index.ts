import { access } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import { scan } from "@capabilities-hub/scanner";
import {
  AI_PROVIDER_CATALOG,
  batchTranslate,
  findCapability,
  getHubDir,
  getOrScan,
  getPublicConfig,
  loadConfig,
  mergeProviderPatch,
  normalizeAiConfig,
  organizeCatalog,
  patchOverlay,
  planBatchTranslate,
  saveConfig,
  translateToRussian,
  updateSkillDescription,
  applyTagSuggestions,
  loadOrganizeCache,
  refreshOrganizeTagSuggestions,
  syncCacheOverlays,
  previewRouter,
  exportRouter,
  listProfiles,
  createProfile,
  updateProfile,
  runAudit,
  type AiProviderId,
  type ApplyTagSuggestionsRequest,
  type CapabilityOverlay,
  type CreateProfileInput,
  type EnrichedCapability,
  type OrganizeRequest,
  type RouterGenerateRequest,
  type UpdateProfileInput,
} from "@capabilities-hub/store";

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_DIST = join(__dirname, "..", "..", "web", "dist");
const PORT = Number(process.env.PORT ?? 47200);

function sendSse(
  raw: NodeJS.WritableStream,
  event: string,
  data: Record<string, unknown>,
) {
  raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function clientErrorStatus(msg: string): number {
  return msg.includes("пустой каталог") ||
    msg.includes("слишком много") ||
    msg.includes("API key") ||
    msg.includes("AI не настроен") ||
    msg.includes("Router:") ||
    msg.includes("Profiles:") ||
    msg.includes("workspace") ||
    msg.includes("пустой") ||
    msg.includes("capabilityIds")
    ? 400
    : 500;
}

export interface ServerOptions {
  fixtures?: boolean;
  workspace?: string;
  hubDir?: string;
}

export async function createServer(options: ServerOptions = {}) {
  const hubDir = options.hubDir ?? getHubDir();
  const app = Fastify({ logger: false });

  let scanOptions = {
    fixtures: options.fixtures ?? false,
    workspace: options.workspace,
  };

  async function runScan(force = false) {
    const config = await loadConfig(hubDir);
    scanOptions = {
      fixtures: options.fixtures ?? false,
      workspace: options.workspace ?? config.workspace,
    };
    return getOrScan(() => scan(scanOptions), hubDir, force, {
      fixtures: scanOptions.fixtures ?? false,
    });
  }

  let cache = await runScan(false);

  app.get("/api/health", async () => ({ ok: true }));

  app.get("/api/ai/providers", async () => AI_PROVIDER_CATALOG);

  app.get("/api/config", async () => {
    const config = await loadConfig(hubDir);
    return getPublicConfig(config);
  });

  app.patch<{
    Body: Partial<{
      locale: "ru" | "en";
      workspace: string;
      ai: {
        provider?: AiProviderId;
        providers?: Partial<
          Record<
            AiProviderId,
            { apiKey?: string; model?: string; baseUrl?: string }
          >
        >;
      };
    }>;
  }>("/api/config", async (req) => {
    const current = await loadConfig(hubDir);
    const body = req.body ?? {};
    const currentAi = normalizeAiConfig(current.ai) ?? {
      provider: "openai" as AiProviderId,
      providers: {},
    };

    const nextAi = body.ai
      ? mergeProviderPatch(currentAi, body.ai)
      : currentAi;

    const next: import("@capabilities-hub/store").HubConfig = {
      ...current,
      ...body,
      ai: nextAi,
    };
    if ("workspace" in body) {
      const trimmed = body.workspace?.trim();
      next.workspace = trimmed || undefined;
    }
    await saveConfig(next, hubDir);
    return getPublicConfig(next);
  });

  app.get("/api/tags", async () => {
    const tags = new Set<string>();
    for (const cap of cache.capabilities) {
      for (const tag of cap.overlay.tags) {
        if (tag.trim()) tags.add(tag);
      }
    }
    return { tags: [...tags].sort((a, b) => a.localeCompare(b, "ru")) };
  });

  app.post<{
    Body: Partial<OrganizeRequest> & { dryRun?: boolean };
    Querystring: { dryRun?: string };
  }>("/api/ai/organize", async (req, reply) => {
    const config = await loadConfig(hubDir);
    const body = req.body ?? {};
    const dryRun = req.query.dryRun === "true" || body.dryRun === true;

    const request: OrganizeRequest = {
      workspace: body.workspace ?? config.workspace,
      projectHint: body.projectHint,
      capabilityIds: body.capabilityIds,
      locale: body.locale ?? config.locale,
      force: body.force === true,
    };

    try {
      const result = await organizeCatalog({
        capabilities: cache.capabilities,
        config,
        request,
        hubDir,
        dryRun,
      });
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Organize failed";
      return reply.status(clientErrorStatus(msg)).send({ error: msg });
    }
  });

  app.post<{
    Body: Partial<OrganizeRequest> & { dryRun?: boolean };
    Querystring: { dryRun?: string };
  }>("/api/ai/organize/stream", async (req, reply) => {
    const config = await loadConfig(hubDir);
    const body = req.body ?? {};
    const dryRun = req.query.dryRun === "true" || body.dryRun === true;

    const request: OrganizeRequest = {
      workspace: body.workspace ?? config.workspace,
      projectHint: body.projectHint,
      capabilityIds: body.capabilityIds,
      locale: body.locale ?? config.locale,
      force: body.force === true,
    };

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    sendSse(reply.raw, "start", { capabilityCount: cache.capabilities.length });

    try {
      const result = await organizeCatalog({
        capabilities: cache.capabilities,
        config,
        request,
        hubDir,
        dryRun,
        onPhase: (phase) => {
          sendSse(reply.raw, "progress", { phase });
        },
      });

      sendSse(reply.raw, "done", { result });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Organize failed";
      sendSse(reply.raw, "error", { error: msg, status: clientErrorStatus(msg) });
    }

    reply.raw.end();
  });

  app.get("/api/ai/organize/cache", async () => {
    const organizeCache = await loadOrganizeCache(hubDir);
    if (!organizeCache) return { cache: null };
    const result = refreshOrganizeTagSuggestions(
      organizeCache.result,
      cache.capabilities,
    );
    return {
      cache: {
        ...organizeCache,
        result,
      },
    };
  });

  app.post<{ Body: ApplyTagSuggestionsRequest }>(
    "/api/ai/organize/apply-tags",
    async (req, reply) => {
      const body = req.body ?? { items: [] };
      const items = body.items;

      if (!Array.isArray(items) || items.length === 0) {
        return reply.status(400).send({ error: "items must be a non-empty array" });
      }

      for (const item of items) {
        if (!item?.id?.trim()) {
          return reply.status(400).send({ error: "each item must have a valid id" });
        }
        if (!Array.isArray(item.tags)) {
          return reply.status(400).send({ error: "each item must have a tags array" });
        }
      }

      try {
        const result = await applyTagSuggestions(items, hubDir);

        for (const applied of result.items) {
          const idx = cache.capabilities.findIndex((c) => c.id === applied.id);
          if (idx >= 0) {
            cache.capabilities[idx] = {
              ...cache.capabilities[idx],
              overlay: {
                ...cache.capabilities[idx].overlay,
                tags: applied.tags,
              },
            };
          }
        }

        await syncCacheOverlays(hubDir);
        return result;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Apply tags failed";
        return reply.status(500).send({ error: msg });
      }
    },
  );

  async function handleRouterRequest(
    body: Partial<RouterGenerateRequest>,
    exportMode: boolean,
  ) {
    const config = await loadConfig(hubDir);
    const workspace = body.workspace?.trim() ?? config.workspace?.trim();
    if (!workspace) {
      throw new Error("Router: workspace обязателен");
    }

    const request: RouterGenerateRequest = {
      workspace,
      capabilityIds: body.capabilityIds,
      profileId: body.profileId,
      userNotes: body.userNotes,
      mode: body.mode ?? "template",
      dryRun: body.dryRun,
    };

    if (exportMode) {
      return exportRouter({
        capabilities: cache.capabilities,
        config,
        request,
        hubDir,
      });
    }

    return previewRouter({
      capabilities: cache.capabilities,
      config,
      request,
      hubDir,
    });
  }

  app.get("/api/profiles", async () => {
    const profiles = await listProfiles(hubDir);
    return { profiles };
  });

  app.post<{ Body: CreateProfileInput }>("/api/profiles", async (req, reply) => {
    try {
      return await createProfile(req.body, hubDir);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Create profile failed";
      return reply.status(clientErrorStatus(msg)).send({ error: msg });
    }
  });

  app.patch<{
    Params: { id: string };
    Body: UpdateProfileInput;
  }>("/api/profiles/:id", async (req, reply) => {
    try {
      return await updateProfile(req.params.id, req.body ?? {}, hubDir);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Update profile failed";
      return reply.status(clientErrorStatus(msg)).send({ error: msg });
    }
  });

  app.get("/api/audit", async () => {
    const organizeCache = await loadOrganizeCache(hubDir);
    return runAudit({
      capabilities: cache.capabilities,
      organizeCache,
    });
  });

  app.post<{ Body: Partial<RouterGenerateRequest> }>(
    "/api/ai/router/preview",
    async (req, reply) => {
      try {
        return await handleRouterRequest(req.body ?? {}, false);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Router preview failed";
        return reply.status(clientErrorStatus(msg)).send({ error: msg });
      }
    },
  );

  app.post<{ Body: Partial<RouterGenerateRequest> }>(
    "/api/ai/router/export",
    async (req, reply) => {
      try {
        return await handleRouterRequest(req.body ?? {}, true);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Router export failed";
        return reply.status(clientErrorStatus(msg)).send({ error: msg });
      }
    },
  );

  app.get<{
    Querystring: {
      kind?: string;
      q?: string;
      duplicates?: string;
      noRu?: string;
      tag?: string;
    };
  }>("/api/capabilities", async (req) => {
    let items = cache.capabilities;
    const { kind, q, duplicates, noRu, tag } = req.query;

    if (kind && kind !== "all") {
      items = items.filter((c) => c.kind === kind);
    }
    if (duplicates === "true") {
      items = items.filter((c) => c.dedup?.isDuplicate);
    }
    if (noRu === "true") {
      items = items.filter((c) => !c.overlay.customDescription?.trim());
    }
    if (tag?.trim()) {
      const tagQuery = tag.trim().toLowerCase();
      items = items.filter((c) =>
        c.overlay.tags.some((t) => t.toLowerCase() === tagQuery),
      );
    }
    if (q?.trim()) {
      const query = q.trim().toLowerCase();
      items = items.filter(
        (c) =>
          c.name.toLowerCase().includes(query) ||
          c.description?.toLowerCase().includes(query) ||
          c.overlay.customDescription?.toLowerCase().includes(query) ||
          c.overlay.tags.some((t) => t.toLowerCase().includes(query)),
      );
    }

    return {
      summary: cache.summary,
      duplicates: cache.duplicates,
      capabilities: items,
    };
  });

  app.get<{ Params: { id: string } }>("/api/capabilities/:id", async (req, reply) => {
    const cap = findCapability(cache, req.params.id);
    if (!cap) {
      return reply.status(404).send({ error: "Capability not found" });
    }
    return cap;
  });

  app.patch<{
    Params: { id: string };
    Body: Partial<CapabilityOverlay>;
  }>("/api/capabilities/:id/overlay", async (req, reply) => {
    const cap = findCapability(cache, req.params.id);
    if (!cap) {
      return reply.status(404).send({ error: "Capability not found" });
    }
    const overlay = await patchOverlay(req.params.id, req.body ?? {}, hubDir);
    const idx = cache.capabilities.findIndex((c) => c.id === req.params.id);
    if (idx >= 0) {
      cache.capabilities[idx] = { ...cap, overlay };
    }
    await syncCacheOverlays(hubDir);
    return { ...cap, overlay };
  });

  app.post<{ Params: { id: string } }>(
    "/api/capabilities/:id/translate",
    async (req, reply) => {
      const cap = findCapability(cache, req.params.id);
      if (!cap) {
        return reply.status(404).send({ error: "Capability not found" });
      }
      if (!cap.description?.trim()) {
        return reply.status(400).send({ error: "Нет EN description для перевода" });
      }

      const config = await loadConfig(hubDir);
      const customDescription = await translateToRussian({
        name: cap.name,
        description: cap.description,
        bodyPreview: cap.bodyPreview,
        config,
      });

      const overlay = await patchOverlay(
        req.params.id,
        {
          customDescription,
          customDescriptionSource: "ai",
          customDescriptionGeneratedAt: new Date().toISOString(),
        },
        hubDir,
      );

      const updated = { ...cap, overlay };
      const idx = cache.capabilities.findIndex((c) => c.id === req.params.id);
      if (idx >= 0) cache.capabilities[idx] = updated;
      await syncCacheOverlays(hubDir);
      return updated;
    },
  );

  app.patch<{
    Params: { id: string };
    Body: { description: string };
    Querystring: { dryRun?: string };
  }>("/api/capabilities/:id/description", async (req, reply) => {
    const cap = findCapability(cache, req.params.id);
    if (!cap) {
      return reply.status(404).send({ error: "Capability not found" });
    }

    if (cap.kind !== "skill" && cap.kind !== "builtin-skill") {
      return reply.status(400).send({ error: "Только skills поддерживают description" });
    }

    if (!cap.primarySource.writable) {
      return reply.status(400).send({
        error: "Read-only source — редактирование только для ~/.cursor/skills",
      });
    }

    const dryRun = req.query.dryRun === "true";
    const result = await updateSkillDescription({
      filePath: cap.primarySource.path,
      description: req.body.description,
      hubDir,
      dryRun,
    });

    if (!dryRun) {
      cache = await runScan(true);
      const updated = findCapability(cache, req.params.id);
      return { result, capability: updated };
    }

    return { result, capability: cap };
  });

  function applyBatchToCache(
    items: Array<{ id: string; customDescription: string }>,
  ) {
    for (const item of items) {
      const idx = cache.capabilities.findIndex((c) => c.id === item.id);
      if (idx >= 0) {
        cache.capabilities[idx] = {
          ...cache.capabilities[idx],
          overlay: {
            ...cache.capabilities[idx].overlay,
            customDescription: item.customDescription,
            customDescriptionSource: "ai",
            customDescriptionGeneratedAt: new Date().toISOString(),
          },
        };
      }
    }
  }

  app.post<{
    Body: {
      force?: boolean;
      kind?: EnrichedCapability["kind"];
    };
  }>("/api/translate/batch/stream", async (req, reply) => {
    const body = req.body ?? {};
    const config = await loadConfig(hubDir);

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });

    let translated = 0;
    let failed = 0;

    const { eligible } = planBatchTranslate(cache.capabilities, {
      force: body.force,
      kind: body.kind,
    });
    sendSse(reply.raw, "start", { total: eligible.length });

    try {
      const result = await batchTranslate({
        capabilities: cache.capabilities,
        config,
        hubDir,
        force: body.force,
        kind: body.kind,
        dryRun: false,
        onProgress: ({ current, total, name, status }) => {
          const cap = cache.capabilities.find((c) => c.name === name);
          if (status === "done") translated++;
          if (status === "failed") failed++;

          sendSse(reply.raw, "progress", {
            current,
            total,
            name,
            id: cap?.id,
            status,
            translated,
            failed,
          });
        },
      });

      applyBatchToCache(result.translatedItems);
      sendSse(reply.raw, "done", { result });
    } catch (e) {
      sendSse(reply.raw, "error", {
        error: e instanceof Error ? e.message : "Batch translate failed",
      });
    }

    reply.raw.end();
  });

  app.post<{
    Body: {
      force?: boolean;
      kind?: EnrichedCapability["kind"];
      dryRun?: boolean;
    };
  }>("/api/translate/batch", async (req, reply) => {
    const body = req.body ?? {};
    const config = await loadConfig(hubDir);
    const dryRun = body.dryRun === true;

    try {
      const result = await batchTranslate({
        capabilities: cache.capabilities,
        config,
        hubDir,
        force: body.force,
        kind: body.kind,
        dryRun,
      });

      if (!dryRun) {
        applyBatchToCache(result.translatedItems);
      }

      return result;
    } catch (e) {
      return reply.status(400).send({
        error: e instanceof Error ? e.message : "Batch translate failed",
      });
    }
  });

  app.post("/api/scan", async () => {
    cache = await runScan(true);
    return {
      summary: cache.summary,
      duplicates: cache.duplicates,
      scannedAt: cache.scannedAt,
    };
  });

  app.post<{ Body: { path?: string } }>("/api/open-file", async (req, reply) => {
    const filePath = req.body?.path?.trim();
    if (!filePath) {
      return reply.status(400).send({ error: "Path required" });
    }

    try {
      await access(filePath);
      const editor =
        process.env.CAPABILITIES_HUB_EDITOR?.trim() || "cursor";
      const child = spawn(editor, [filePath], {
        detached: true,
        stdio: "ignore",
        shell: true,
      });
      child.unref();
      return { ok: true };
    } catch (e) {
      return reply.status(400).send({
        error:
          e instanceof Error
            ? e.message
            : "Failed to open file in editor",
      });
    }
  });

  let hasWebDist = false;
  try {
    await access(join(WEB_DIST, "index.html"));
    hasWebDist = true;
  } catch {
    hasWebDist = false;
  }

  if (hasWebDist) {
    await app.register(fastifyStatic, {
      root: WEB_DIST,
      prefix: "/",
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) {
        return reply.status(404).send({ error: "Not found" });
      }
      return reply.sendFile("index.html");
    });
  } else {
    app.get("/", async () => ({
      message: "Web UI not built. Run: pnpm --filter @capabilities-hub/web build",
      api: "/api/capabilities",
    }));
  }

  return { app, port: PORT, getCache: () => cache };
}

export async function startServer(options: ServerOptions = {}) {
  const { app, port } = await createServer(options);
  const host = "127.0.0.1";

  try {
    await app.listen({ port, host });
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    if (err.code === "EADDRINUSE") {
      throw new Error(
        `Порт ${port} уже занят. Остановите предыдущий экземпляр или запустите:\n` +
          `  capabilities-hub ui --port ${port + 1}`,
      );
    }
    throw e;
  }

  return { app, port };
}
