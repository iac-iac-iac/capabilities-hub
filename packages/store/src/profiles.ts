import { readFile, writeFile } from "node:fs/promises";
import { ensureHubDir } from "./overlay.js";
import { getProfilesPath } from "./paths.js";
import type {
  CapabilityProfile,
  CreateProfileInput,
  ProfilesFile,
  UpdateProfileInput,
} from "./types.js";

const PROFILE_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugifyProfileId(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "profile";
}

export function isValidProfileId(id: string): boolean {
  return PROFILE_ID_RE.test(id);
}

export async function loadProfiles(hubDir?: string): Promise<ProfilesFile> {
  try {
    const raw = await readFile(getProfilesPath(hubDir), "utf-8");
    const parsed = JSON.parse(raw) as ProfilesFile;
    if (parsed.version !== 1 || !Array.isArray(parsed.profiles)) {
      return { version: 1, profiles: [] };
    }
    return parsed;
  } catch {
    return { version: 1, profiles: [] };
  }
}

export async function saveProfiles(
  file: ProfilesFile,
  hubDir?: string,
): Promise<void> {
  const dir = hubDir ?? (await import("./paths.js")).getHubDir();
  await ensureHubDir(dir);
  await writeFile(getProfilesPath(dir), JSON.stringify(file, null, 2), "utf-8");
}

export async function listProfiles(
  hubDir?: string,
): Promise<CapabilityProfile[]> {
  const file = await loadProfiles(hubDir);
  return file.profiles;
}

export async function getProfile(
  id: string,
  hubDir?: string,
): Promise<CapabilityProfile | null> {
  const file = await loadProfiles(hubDir);
  return file.profiles.find((p) => p.id === id) ?? null;
}

function validateCreateInput(input: CreateProfileInput): string {
  if (!input.label?.trim()) {
    throw new Error("Profiles: label обязателен");
  }
  if (!input.capabilityIds?.length) {
    throw new Error("Profiles: capabilityIds не может быть пустым");
  }
  const id = input.id?.trim() || slugifyProfileId(input.label);
  if (!isValidProfileId(id)) {
    throw new Error("Profiles: id недопустим");
  }
  return id;
}

export async function createProfile(
  input: CreateProfileInput,
  hubDir?: string,
): Promise<CapabilityProfile> {
  const id = validateCreateInput(input);
  const file = await loadProfiles(hubDir);

  if (file.profiles.some((p) => p.id === id)) {
    throw new Error("Profiles: id уже существует");
  }

  const now = new Date().toISOString();
  const profile: CapabilityProfile = {
    id,
    label: input.label.trim(),
    capabilityIds: [...input.capabilityIds],
    ...(input.tag?.trim() ? { tag: input.tag.trim() } : {}),
    ...(input.description?.trim()
      ? { description: input.description.trim() }
      : {}),
    createdAt: now,
    updatedAt: now,
  };

  file.profiles.push(profile);
  await saveProfiles(file, hubDir);
  return profile;
}

export async function updateProfile(
  id: string,
  patch: UpdateProfileInput,
  hubDir?: string,
): Promise<CapabilityProfile> {
  const file = await loadProfiles(hubDir);
  const index = file.profiles.findIndex((p) => p.id === id);
  if (index < 0) {
    throw new Error(`Profiles: профиль «${id}» не найден`);
  }

  const current = file.profiles[index];
  if (patch.capabilityIds !== undefined && patch.capabilityIds.length === 0) {
    throw new Error("Profiles: capabilityIds не может быть пустым");
  }

  const updated: CapabilityProfile = {
    ...current,
    ...(patch.label !== undefined ? { label: patch.label.trim() } : {}),
    ...(patch.capabilityIds !== undefined
      ? { capabilityIds: [...patch.capabilityIds] }
      : {}),
    ...(patch.tag !== undefined
      ? { tag: patch.tag.trim() || undefined }
      : {}),
    ...(patch.description !== undefined
      ? { description: patch.description.trim() || undefined }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  file.profiles[index] = updated;
  await saveProfiles(file, hubDir);
  return updated;
}
