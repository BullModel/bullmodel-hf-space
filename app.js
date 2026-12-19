import {
  PRICE_FEED_URL,
  buildSetupSnippet,
  computeBudgetStats,
  filterAndSort,
  formatCompactTokens,
  formatMoney,
  normalizeCatalog,
} from "./pricing.js";

const state = {
  models: [],
  filtered: [],
  selectedId: "",
  budgetUsd: 1,
  useCache: false,
  query: "",
  provider: "all",
  sortBy: "discount",
  snippetTarget: "claude",
  source: "snapshot",
};

const els = {
  feedBadge: document.getElementById("feed-badge"),
  kpiCount: document.getElementById("kpi-count"),
  kpiDiscount: document.getElementById("kpi-discount"),
  kpiSpeed: document.getElementById("kpi-speed"),
  kpiLowest: document.getElementById("kpi-lowest"),
  searchInput: document.getElementById("search-input"),
  providerSelect: document.getElementById("provider-select"),
  sortSelect: document.getElementById("sort-select"),
  budgetButtons: Array.from(document.querySelectorAll(".pill-btn[data-budget]")),
  cacheToggle: document.getElementById("cache-toggle"),
  colInputRate: document.getElementById("col-input-rate"),
  colBudgetRate: document.getElementById("col-budget-rate"),
  tableBody: document.getElementById("table-body"),
  setupTitle: document.getElementById("setup-title"),
  selectedSummary: document.getElementById("selected-summary"),
  tabButtons: Array.from(document.querySelectorAll(".tab-btn[data-target]")),
  snippetCode: document.getElementById("snippet-code"),
  copySnippetBtn: document.getElementById("copy-snippet-btn"),
  announcer: document.getElementById("live-announcer"),
};

async function fetchCatalog() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch(PRICE_FEED_URL, { cache: "no-store", signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const catalog = normalizeCatalog(await res.json());
      if (catalog.models.length > 0) {
        return { ...catalog, source: "live" };
      }
    } finally {
      clearTimeout(timer);
    }
  } catch {
    // Fallback cleanly to bundled snapshot.json inside HF iframe or offline environments
  }

  const snapRes = await fetch("./snapshot.json");
  const snapCatalog = normalizeCatalog(await snapRes.json());
  return { ...snapCatalog, source: "snapshot" };
}

function updateKpis() {
  els.kpiCount.textContent = String(state.models.length);

  let maxDisc = 0;
  let maxTps = 0;
  let minIn = Number.POSITIVE_INFINITY;
  for (const m of state.models) {
    if (m.discPct > maxDisc) maxDisc = m.discPct;
    if (m.tps !== null && m.tps > maxTps) maxTps = m.tps;
    if (m.inputPerM > 0 && m.inputPerM < minIn) minIn = m.inputPerM;
  }

  els.kpiDiscount.textContent = maxDisc > 0 ? `-${Math.round(maxDisc)}%` : "--";
  els.kpiSpeed.textContent = maxTps > 0 ? `${Math.round(maxTps)} tok/s` : "--";
  els.kpiLowest.textContent = Number.isFinite(minIn) ? `${formatMoney(minIn)} / 1M` : "--";
}

function populateProviders() {
  const counts = new Map();
  for (const m of state.models) {
    counts.set(m.prov, (counts.get(m.prov) || 0) + 1);
  }
  const nodes = [];
  const allOpt = document.createElement("option");
  allOpt.value = "all";
  allOpt.textContent = `All providers (${state.models.length})`;
  nodes.push(allOpt);

  for (const [prov, count] of Array.from(counts.entries()).sort((a, b) => b[1] - a[1])) {
    const opt = document.createElement("option");
    opt.value = prov;
    opt.textContent = `${prov} (${count})`;
    nodes.push(opt);
  }
  els.providerSelect.replaceChildren(...nodes);
}

function renderSnippetPanel() {
  const model = state.models.find((m) => m.id === state.selectedId) || state.models[0];
  if (!model) return;
  state.selectedId = model.id;

  els.setupTitle.textContent = model.id;
  const est = computeBudgetStats(model, state.budgetUsd, { useCache: state.useCache });
  els.selectedSummary.textContent = `${formatCompactTokens(est.blendedTokens)} tok / $${state.budgetUsd}`;
  els.snippetCode.textContent = buildSetupSnippet(model.id, state.snippetTarget);
}

function renderTable() {
  els.colInputRate.textContent = state.useCache ? "Cache / 1M" : "In / 1M";
  els.colBudgetRate.textContent = `Tokens / $${state.budgetUsd}`;

  state.filtered = filterAndSort(state.models, {
    query: state.query,
    provider: state.provider,
    sortBy: state.sortBy,
  });

  if (state.filtered.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 8;
    td.textContent = "No matching models found.";
    tr.appendChild(td);
    els.tableBody.replaceChildren(tr);
    return;
  }

  const rows = state.filtered.map((m) => {
    const tr = document.createElement("tr");
    tr.tabIndex = 0;
    tr.dataset.modelId = m.id;
    tr.setAttribute("aria-selected", String(m.id === state.selectedId));

    const est = computeBudgetStats(m, state.budgetUsd, { useCache: state.useCache });

    const tdId = document.createElement("td");
    tdId.className = "model-cell";
    tdId.title = m.id;
    tdId.textContent = m.id;

    const tdProv = document.createElement("td");
    const spanProv = document.createElement("span");
    spanProv.className = "badge-prov";
    spanProv.textContent = m.prov;
    tdProv.appendChild(spanProv);

    const tdDisc = document.createElement("td");
    if (m.discPct > 0) {
      const spanDisc = document.createElement("span");
      spanDisc.className = "badge-disc";
      spanDisc.textContent = `-${Math.round(m.discPct)}%`;
      tdDisc.appendChild(spanDisc);
    } else {
      tdDisc.textContent = "--";
    }

    const tdIn = document.createElement("td");
    tdIn.textContent =
      state.useCache && m.cacheInPerM !== null
        ? formatMoney(m.cacheInPerM)
        : formatMoney(m.inputPerM);

    const tdOut = document.createElement("td");
    tdOut.textContent = formatMoney(m.outputPerM);

    const tdSpeed = document.createElement("td");
    tdSpeed.textContent = m.tps !== null ? `${Math.round(m.tps)} tok/s` : "--";

    const tdTtft = document.createElement("td");
    tdTtft.textContent = m.ttft !== null ? `${m.ttft.toFixed(2)}s` : "--";

    const tdBudget = document.createElement("td");
    tdBudget.className = "budget-cell";
    tdBudget.textContent = `${formatCompactTokens(est.blendedTokens)} / $${state.budgetUsd}`;

    tr.append(tdId, tdProv, tdDisc, tdIn, tdOut, tdSpeed, tdTtft, tdBudget);
    return tr;
  });

  els.tableBody.replaceChildren(...rows);
  renderSnippetPanel();
}

function selectRow(modelId) {
  state.selectedId = modelId;
  renderTable();
  els.announcer.textContent = `Selected ${modelId}`;
}

function bindEvents() {
  els.searchInput.addEventListener("input", () => {
    state.query = els.searchInput.value;
    renderTable();
  });

  els.providerSelect.addEventListener("change", () => {
    state.provider = els.providerSelect.value;
    renderTable();
  });

  els.sortSelect.addEventListener("change", () => {
    state.sortBy = els.sortSelect.value;
    renderTable();
  });

  for (const btn of els.budgetButtons) {
    btn.addEventListener("click", () => {
      state.budgetUsd = Number(btn.dataset.budget) || 1;
      for (const peer of els.budgetButtons) {
        peer.setAttribute("aria-pressed", String(peer === btn));
      }
      renderTable();
    });
  }

  els.cacheToggle.addEventListener("change", () => {
    state.useCache = els.cacheToggle.checked;
    renderTable();
  });

  els.tableBody.addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-model-id]");
    if (tr) selectRow(tr.dataset.modelId);
  });

  els.tableBody.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      const tr = e.target.closest("tr[data-model-id]");
      if (tr) {
        e.preventDefault();
        selectRow(tr.dataset.modelId);
      }
    }
  });

  for (const tab of els.tabButtons) {
    tab.addEventListener("click", () => {
      state.snippetTarget = tab.dataset.target;
      for (const peer of els.tabButtons) {
        peer.setAttribute("aria-selected", String(peer === tab));
      }
      renderSnippetPanel();
    });
  }

  els.copySnippetBtn.addEventListener("click", async () => {
    const snippet = buildSetupSnippet(state.selectedId, state.snippetTarget);
    try {
      await navigator.clipboard.writeText(snippet);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = snippet;
      ta.className = "visually-hidden";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const orig = els.copySnippetBtn.textContent;
    els.copySnippetBtn.textContent = "Copied!";
    els.announcer.textContent = `Copied ${state.snippetTarget} setup command`;
    setTimeout(() => {
      els.copySnippetBtn.textContent = orig;
    }, 1400);
  });
}

async function init() {
  bindEvents();
  const catalog = await fetchCatalog();
  state.models = catalog.models;
  state.source = catalog.source;
  const preferred = state.models.find((m) => m.id === "claude-sonnet-4.6") || state.models[0];
  state.selectedId = preferred ? preferred.id : "";

  els.feedBadge.textContent =
    state.source === "live"
      ? `Live API prices · ${state.models.length} active models`
      : `Bundled snapshot · ${state.models.length} active models`;

  updateKpis();
  populateProviders();
  renderTable();
}

void init();
