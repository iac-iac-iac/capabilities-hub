import { readFile } from "node:fs/promises";
import { detectSecretPrefix } from "./paths.js";
import type { McpInfo, SourceRef, SourceRoot } from "./types.js";
import { hashContent } from "./paths.js";

interface McpServerConfig {
  command?: string;
  args?: string[];
  url?: string;
  env?: Record<string, string>;
  description?: string;
}

interface McpJson {
  mcpServers?: Record<string, McpServerConfig>;
}

export interface ParsedMcpServer {
  id: string;
  name: string;
  description?: string;
  mcp: McpInfo;
  source: SourceRef;
}

export async function scanMcpJson(
  filePath: string,
  root: SourceRoot = "cursor",
): Promise<ParsedMcpServer[]> {
  let content: string;
  let fileStat;
  try {
    const [raw, statResult] = await Promise.all([
      readFile(filePath, "utf-8"),
      import("node:fs/promises").then((fs) => fs.stat(filePath)),
    ]);
    content = raw;
    fileStat = statResult;
  } catch {
    return [];
  }

  let parsed: McpJson;
  try {
    parsed = JSON.parse(content) as McpJson;
  } catch {
    return [];
  }

  const servers = parsed.mcpServers ?? {};
  const results: ParsedMcpServer[] = [];

  for (const [id, config] of Object.entries(servers)) {
    const env = config.env ?? {};
    const envKeys = Object.keys(env);
    const envMasked: Record<string, string> = {};
    for (const [key, value] of Object.entries(env)) {
      envMasked[key] = detectSecretPrefix(value);
    }

    const transport: McpInfo["transport"] = config.url
      ? config.url.startsWith("https://") || config.url.startsWith("http://")
        ? "http"
        : "sse"
      : "stdio";

    results.push({
      id,
      name: id,
      description: config.description,
      mcp: {
        transport,
        command: config.command,
        args: config.args,
        url: config.url,
        envKeys,
        envMasked,
        description: config.description,
      },
      source: {
        path: filePath,
        root,
        writable: false,
        lastModified: fileStat.mtime.toISOString(),
        contentHash: hashContent(JSON.stringify(config)),
      },
    });
  }

  return results;
}
