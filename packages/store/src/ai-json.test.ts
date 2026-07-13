import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractJsonString, parseJsonObject } from "./ai-json.js";

describe("extractJsonString", () => {
  it("extracts JSON from fenced code block", () => {
    const raw = 'Here is the result:\n```json\n{"a": 1}\n```\nDone.';
    assert.equal(extractJsonString(raw), '{"a": 1}');
  });

  it("extracts JSON from plain braces", () => {
    const raw = 'Some text before {"summaryRu": "ok"} trailing text';
    assert.equal(extractJsonString(raw), '{"summaryRu": "ok"}');
  });

  it("extracts JSON from unclosed fence", () => {
    const raw = '```json\n{"summaryRu": "ok"';
    assert.equal(extractJsonString(raw), '{"summaryRu": "ok"');
  });

  it("returns trimmed input when no braces", () => {
    assert.equal(extractJsonString("  plain  "), "plain");
  });
});

describe("parseJsonObject", () => {
  it("parses valid JSON", () => {
    const obj = parseJsonObject('{"summaryRu": "ok"}');
    assert.equal(obj.summaryRu, "ok");
  });

  it("repairs truncated JSON", () => {
    const obj = parseJsonObject(
      '{"summaryRu": "ok", "groups": [{"label": "A", "tag": "a", "capabilityIds": ["1"',
    );
    assert.equal(obj.summaryRu, "ok");
    assert.equal(Array.isArray(obj.groups), true);
  });

  it("repairs trailing commas", () => {
    const obj = parseJsonObject('{"summaryRu": "ok", "groups": [],}');
    assert.equal(obj.summaryRu, "ok");
  });
});