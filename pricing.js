export const PRICE_FEED_URL = "https://www.bullmodel.com/assets/price-compare.json";

/**
 * Normalize either live price-compare.json payload or snapshot.json array/object.
 */
export function normalizeCatalog(raw) {
  const updatedAt = raw && !Array.isArray(raw) ? raw.updatedAt || null : null;
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.models) ? raw.models : [];

  const models = [];
  for (const item of list) {
    if (!item || typeof item.id !== "string" || !item.id) continue;
    if (item.inStock === false) continue;
    if (/uncensored|abliterat/i.test(item.id) || item.prov === "uncensored") continue;

    const inputPerM = toFinite(item.ourIn ?? item.in);
    const outputPerM = toFinite(item.ourOut ?? item.out);
    if (inputPerM === null || outputPerM === null) continue;

    models.push({
      id: item.id,
      prov: normalizeProvider(item.prov, item.id),
      inputPerM,
      outputPerM,
      cacheInPerM: toFinite(item.cacheIn ?? item.cache),
      discPct: toFinite(item.disc) ?? 0,
      tps: toFinite(item.tps),
      ttft: toFinite(item.ttft),
    });
  }
  return { updatedAt, models };
}

function toFinite(val) {
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function normalizeProvider(prov, id) {
  if (typeof prov === "string" && prov.trim()) return prov.trim().toLowerCase();
  const lower = id.toLowerCase();
  if (lower.startsWith("claude")) return "anthropic";
  if (lower.startsWith("gpt") || /^o\d/.test(lower)) return "openai";
  if (lower.startsWith("gemini")) return "google";
  if (lower.startsWith("deepseek")) return "deepseek";
  if (lower.startsWith("qwen")) return "qwen";
  return "other";
}

export function filterAndSort(models, { query = "", provider = "all", sortBy = "discount" } = {}) {
  const q = query.trim().toLowerCase();
  const p = provider.trim().toLowerCase();

  const filtered = models.filter((m) => {
    if (p && p !== "all" && m.prov !== p) return false;
    if (!q) return true;
    return m.id.toLowerCase().includes(q) || m.prov.includes(q);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sortBy === "price-in") return a.inputPerM - b.inputPerM || b.discPct - a.discPct;
    if (sortBy === "price-out") return a.outputPerM - b.outputPerM || a.inputPerM - b.inputPerM;
    if (sortBy === "speed") return (b.tps ?? -1) - (a.tps ?? -1) || a.inputPerM - b.inputPerM;
    if (sortBy === "ttft") {
      return (a.ttft ?? Number.POSITIVE_INFINITY) - (b.ttft ?? Number.POSITIVE_INFINITY);
    }
    return b.discPct - a.discPct || (b.tps ?? 0) - (a.tps ?? 0) || a.id.localeCompare(b.id);
  });
  return sorted;
}

export function computeBudgetStats(model, budgetUsd = 1, { useCache = false } = {}) {
  if (!model || !Number.isFinite(budgetUsd) || budgetUsd <= 0) {
    return { effectiveInPerM: 0, blendedTokens: 0, inputTokens: 0, outputTokens: 0 };
  }
  const effectiveInPerM =
    useCache && model.cacheInPerM !== null && model.cacheInPerM >= 0
      ? model.cacheInPerM
      : model.inputPerM;

  const inputTokens = effectiveInPerM > 0 ? Math.floor((budgetUsd / effectiveInPerM) * 1_000_000) : 0;
  const outputTokens = model.outputPerM > 0 ? Math.floor((budgetUsd / model.outputPerM) * 1_000_000) : 0;
  const blendedRate = effectiveInPerM * 0.8 + model.outputPerM * 0.2;
  const blendedTokens = blendedRate > 0 ? Math.floor((budgetUsd / blendedRate) * 1_000_000) : 0;

  return { effectiveInPerM, blendedTokens, inputTokens, outputTokens };
}

export function formatMoney(val) {
  if (val === null || !Number.isFinite(val)) return "--";
  if (val === 0) return "$0";
  if (val < 0.01) return `$${val.toFixed(4)}`;
  if (val < 1) return `$${val.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}`;
  return `$${val.toFixed(2)}`;
}

export function formatCompactTokens(n) {
  if (!Number.isFinite(n) || n <= 0) return "--";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

export function buildSetupSnippet(modelId, target) {
  const id = modelId || "claude-sonnet-4.6";
  switch (target) {
    case "claude":
      return [
        "export ANTHROPIC_BASE_URL=https://api.bullmodel.com",
        'export ANTHROPIC_API_KEY="sk-your-bullmodel-key"',
        `export ANTHROPIC_MODEL="${id}"`,
        "claude",
      ].join("\n");
    case "codex":
      return [
        "export OPENAI_BASE_URL=https://api.bullmodel.com/v1",
        'export OPENAI_API_KEY="sk-your-bullmodel-key"',
        `codex -m ${id}`,
      ].join("\n");
    case "curl":
      return [
        "curl https://api.bullmodel.com/v1/chat/completions \\",
        '  -H "Authorization: Bearer sk-your-bullmodel-key" \\',
        '  -H "Content-Type: application/json" \\',
        `  -d '{"model":"${id}","messages":[{"role":"user","content":"Hello"}]}'`,
      ].join("\n");
    case "python":
    default:
      return [
        "from openai import OpenAI",
        "",
        "client = OpenAI(",
        '    base_url="https://api.bullmodel.com/v1",',
        '    api_key="sk-your-bullmodel-key",',
        ")",
        "res = client.chat.completions.create(",
        `    model="${id}",`,
        '    messages=[{"role": "user", "content": "Hello"}],',
        ")",
      ].join("\n");
  }
}
