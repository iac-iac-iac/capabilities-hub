import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  createProfile,
  getProfile,
  loadProfiles,
  slugifyProfileId,
  updateProfile,
} from "./profiles.js";

describe("slugifyProfileId", () => {
  it("slugifies label", () => {
    assert.equal(slugifyProfileId("Video Tools"), "video-tools");
  });
});

describe("profiles CRUD", () => {
  it("loadProfiles returns empty when missing", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));
    const file = await loadProfiles(hubDir);
    assert.equal(file.version, 1);
    assert.deepEqual(file.profiles, []);
  });

  it("create and get roundtrip", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));
    const created = await createProfile(
      {
        id: "video",
        label: "Video",
        capabilityIds: ["a", "b"],
        tag: "video",
      },
      hubDir,
    );

    assert.equal(created.id, "video");
    assert.equal(created.label, "Video");
    assert.deepEqual(created.capabilityIds, ["a", "b"]);

    const loaded = await getProfile("video", hubDir);
    assert.ok(loaded);
    assert.equal(loaded.label, "Video");
  });

  it("rejects duplicate id", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));
    await createProfile(
      { id: "video", label: "Video", capabilityIds: ["a"] },
      hubDir,
    );

    await assert.rejects(
      () =>
        createProfile(
          { id: "video", label: "Video 2", capabilityIds: ["b"] },
          hubDir,
        ),
      /id уже существует/,
    );
  });

  it("rejects invalid id", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));
    await assert.rejects(
      () =>
        createProfile(
          { id: "Bad ID!", label: "X", capabilityIds: ["a"] },
          hubDir,
        ),
      /id недопустим/,
    );
  });

  it("rejects empty capabilityIds", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));
    await assert.rejects(
      () => createProfile({ label: "Empty", capabilityIds: [] }, hubDir),
      /capabilityIds не может быть пустым/,
    );
  });

  it("updates profile", async () => {
    const hubDir = await mkdtemp(join(tmpdir(), "hub-profiles-"));
    await createProfile(
      { id: "video", label: "Video", capabilityIds: ["a"] },
      hubDir,
    );

    const updated = await updateProfile(
      "video",
      { label: "Video pack", capabilityIds: ["a", "b"] },
      hubDir,
    );

    assert.equal(updated.label, "Video pack");
    assert.deepEqual(updated.capabilityIds, ["a", "b"]);
  });
});
