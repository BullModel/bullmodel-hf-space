import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildSetupSnippet, computeBudgetStats, filterAndSort, normalizeCatalog } from "../pricing.js";

const ROOT = path.resolve(import.meta.dirname, "..");

test("bundled snapshot parses with 200+ in-stock models and omits uncensored entries", () => {
  const raw = JSON.parse(readFileSync(path.join(ROOT, "snapshot.json"), "utf8"));
  const { models } = normalizeCatalog(raw);
  assert.ok(models.length >= 200);
  assert.ok(models.every((m) => !/uncensored|abliterat/i.test(m.id)));
});

test("filterAndSort and computeBudgetStats work across providers", () => {
  const { models } = normalizeCatalog(JSON.parse(readFileSync(path.join(ROOT, "snapshot.json"), "utf8")));
  const fastest = filterAndSort(models, { sortBy: "speed" });
  assert.ok((fastest[0].tps ?? 0) >= (fastest[1].tps ?? 0));

  const sample = { id: "claude-sonnet-4.6", inputPerM: 1.5, outputPerM: 7.5, cacheInPerM: 0.15 };
  const std = computeBudgetStats(sample, 5, { useCache: false });
  const cache = computeBudgetStats(sample, 5, { useCache: true });
  assert.ok(cache.blendedTokens > std.blendedTokens);
});

test("HF Space YAML frontmatter and HTML landmarks pass structural checks", () => {
  const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
  assert.match(readme, /^---\r?\n[\s\S]*sdk:\s*static[\s\S]*\r?\n---/);

  const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert.match(html, /<meta name="color-scheme" content="light dark">/i);
  assert.doesNotMatch(html, /<script(?![^>]*src=)[^>]*>/i);

  const snippet = buildSetupSnippet("gpt-5.4", "curl");
  assert.match(snippet, /https:\/\/api\.bullmodel\.com\/v1\/chat\/completions/);
});
