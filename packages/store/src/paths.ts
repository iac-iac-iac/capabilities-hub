import { homedir } from "node:os";
import { join } from "node:path";

export const HUB_DIR_NAME = ".capabilities-hub";

export function getHubDir(): string {
  return join(homedir(), HUB_DIR_NAME);
}

export function getOverlayPath(hubDir = getHubDir()): string {
  return join(hubDir, "overlay.json");
}

export function getConfigPath(hubDir = getHubDir()): string {
  return join(hubDir, "config.json");
}

export function getCachePath(hubDir = getHubDir()): string {
  return join(hubDir, "index.cache.json");
}

export function getBackupsDir(hubDir = getHubDir()): string {
  return join(hubDir, "backups");
}

export function getOrganizeCachePath(hubDir = getHubDir()): string {
  return join(hubDir, "organize.cache.json");
}

export function getProfilesPath(hubDir = getHubDir()): string {
  return join(hubDir, "profiles.json");
}

export function backupTimestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, "-");
}
