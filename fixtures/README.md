# Fixtures — test contract

Minimal capability set for `pnpm scan:fixtures`, `pnpm test`, and dry-run CLI without touching real `~/.cursor` paths.

## Stable capability IDs

| Fixture name | ID | Notes |
|--------------|-----|-------|
| `fixture-skill-alpha` | `0425db22ad56` | 3 copies (`cursor`, `agents`, `claude`) — duplicate group with **collision** |
| `fixture-server` | `13f04ae92074` | MCP server from `fixtures/mcp.json` |
| `fixture-rule` | `a1c41ab97cde` | Rule `fixtures/cursor/rules/fixture-rule.mdc` |
| `fixture-builtin` | `e10b37b83604` | Under `fixtures/skills-cursor/` |

IDs are stable hashes (`kind` + `canonicalKey`) and must stay aligned with sample AI responses used in store tests.

## Scan mode (`--fixtures`)

When `scan({ fixtures: true })` runs, all skill directory roots are normalized to `root: "fixture"` (including `skills-cursor`). Therefore **`fixture-builtin` is counted as `skill`, not `builtin-skill`** — expect `byKind["builtin-skill"]: 0` and total **4** deduplicated capabilities.

Real scans use `root: "skills-cursor"` for built-ins; only fixture mode flattens this.

## Sample AI responses

| Path | Used by |
|------|---------|
| [organize/sample-ai-response.txt](./organize/sample-ai-response.txt) | `pnpm organize:fixture`, `organize-catalog` parse tests |
| [router/sample-ai-response.txt](./router/sample-ai-response.txt) | `generate-router` parse tests |

Both files embed JSON (often inside a markdown fence) with capability IDs from the table above.

## Layout

```text
fixtures/
  mcp.json
  cursor/skills/fixture-skill-alpha/SKILL.md
  agents/skills/fixture-skill-alpha/SKILL.md
  claude/skills/fixture-skill-alpha/SKILL.md
  skills-cursor/fixture-builtin/SKILL.md
  cursor/rules/fixture-rule.mdc
  organize/sample-ai-response.txt
  router/sample-ai-response.txt
```
