"use strict";

const DATA_URL = "data/public-safe-summary.json";
const ACTIONS = ["move", "keep", "review", "hold"];
const ACTION_LABELS = {
  move: "移す",
  keep: "元Macに保管",
  review: "整理候補",
  hold: "保留",
};
const ACTION_COLORS = {
  move: "#3cc391",
  keep: "#55a0ff",
  review: "#f2a64c",
  hold: "#9b8bd8",
};
const WORK_ACTIONS = ["priority", "later", "undecided"];
const WORK_ACTION_LABELS = { priority: "優先", later: "あとで", undecided: "未定" };
const WORK_DEFAULTS = {
  "work-sns-launch": "priority",
  "work-knowledge-records": "priority",
  "work-daily-planning": "undecided",
  "work-audio-video": "undecided",
};
const CATEGORY_COLORS = ["#2868f0", "#36afcf", "#22a875", "#ef8b3f", "#8269d5", "#d85f78", "#65758f"];

const appState = {
  data: null,
  items: [],
  choices: {},
  workChoices: {},
  recommendedBudgetGb: 75,
  targetCapacityGb: 104,
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function finiteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function roundGb(value) {
  const n = finiteNumber(value);
  if (n === 0) return "0";
  if (n < 0.001) return n.toFixed(5);
  if (n < 0.1) return n.toFixed(2);
  if (n < 10) return n.toFixed(1);
  return Math.round(n).toLocaleString("ja-JP");
}

function text(value, fallback = "未取得") {
  if (Array.isArray(value)) return value.filter(Boolean).join("・") || fallback;
  if (value === null || value === undefined || String(value).trim() === "") return fallback;
  return String(value);
}

function normalizeAction(value) {
  const raw = String(value || "").toLowerCase();
  if (["move", "transfer", "移す", "移行", "mac miniへ移す"].some((v) => raw.includes(v))) return "move";
  if (["keep", "retain", "保管", "元mac", "残す"].some((v) => raw.includes(v))) return "keep";
  if (["review", "整理", "削除候補", "再取得"].some((v) => raw.includes(v))) return "review";
  return "hold";
}

function recentLevel(value) {
  const raw = String(value || "").toLowerCase();
  if (["strong", "high", "recent", "active", "強", "利用あり"].some((v) => raw.includes(v))) return "strong";
  if (["medium", "mid", "中", "更新あり"].some((v) => raw.includes(v))) return "mid";
  return "weak";
}

function recentLabel(value) {
  const raw = String(value || "").toLowerCase();
  if (["registered", "process", "loaded", "登録", "プロセス"].some((v) => raw.includes(v))) {
    return "設定・プロセスあり（成功未確認）";
  }
  if (raw.includes("更新だけ") || raw.includes("mtime")) return "更新日時のみ（利用は未確認）";
  const level = recentLevel(value);
  return level === "strong" ? "利用の手がかり：強" : level === "mid" ? "利用の手がかり：中" : "利用の手がかり：弱・未取得";
}

function normalizePriority(value) {
  const raw = String(value || "").toLowerCase();
  if (["ai_core", "core", "基盤", "土台", "記憶", "ルール", "状態db"].some((v) => raw.includes(v))) return "ai_core";
  if (["recent_work", "recent", "直近", "6か月", "半年"].some((v) => raw.includes(v))) return "recent_work";
  if (["heavy_optional", "optional", "heavy", "重い素材", "任意"].some((v) => raw.includes(v))) return "heavy_optional";
  return "unclassified";
}

function priorityLabel(value) {
  return value === "ai_core" ? "優先1・AIの土台" : value === "recent_work" ? "優先2・直近6か月" : value === "heavy_optional" ? "優先3・重い素材" : "優先度を本人確認";
}

function normalizeItem(raw, index) {
  const cautions = Array.isArray(raw.cautions) ? raw.cautions.filter(Boolean).map(String) : raw.cautions ? [String(raw.cautions)] : [];
  const reasons = Array.isArray(raw.reasons) ? raw.reasons.filter(Boolean).map(String) : raw.reasons ? [String(raw.reasons)] : [];
  const protectedItem = raw.is_original_asset === true || raw.can_redownload === false;
  return {
    id: text(raw.id, `item-${String(index + 1).padStart(3, "0")}`),
    label: text(raw.label, "用途を確認中のデータ"),
    sizeGb: finiteNumber(raw.logical_size_gb ?? raw.size_gb ?? raw.physical_size_gb),
    physicalGb: finiteNumber(raw.physical_size_gb ?? raw.size_gb),
    recentSignal: text(raw.recent_signal, "未取得"),
    signalBasis: text(raw.signal_basis, "利用の根拠は取得できていません"),
    confidence: text(raw.confidence, "未評価"),
    recommendation: normalizeAction(raw.recommended_action),
    reasons,
    cautions,
    canRedownload: raw.can_redownload,
    original: raw.is_original_asset === true,
    protected: protectedItem,
    priority: normalizePriority(raw.priority_group),
  };
}

function normalizeData(raw) {
  const items = (Array.isArray(raw.items) ? raw.items : []).map(normalizeItem);
  const categories = (Array.isArray(raw.categories) ? raw.categories : []).map((category, index) => ({
    label: text(category.label ?? category.name, `分類${index + 1}`),
    sizeGb: finiteNumber(category.allocated_size_gb ?? category.size_gb ?? category.physical_size_gb ?? category.value_gb),
  })).filter((category) => category.sizeGb > 0);
  const target = raw.user_reported_target_capacity_gb;
  const targetCapacity = finiteNumber(typeof target === "object" ? target.value : target, 104);
  const initialMoveGb = items.filter((item) => item.recommendation === "move").reduce((sum, item) => sum + item.sizeGb, 0);
  const calculatedBudget = Math.ceil((initialMoveGb * 1.15) / 5) * 5;
  const recommendedBudget = finiteNumber(raw.recommended_budget_gb, Math.min(75, Math.max(20, calculatedBudget || 75)));
  const totalAllocated = finiteNumber(raw.totals?.allocated_size_gb ?? raw.totals?.home_readable_allocated_gb ?? raw.totals?.size_gb ?? raw.total_size_gb);

  return {
    generatedAt: text(raw.generated_at_jst),
    sourceId: text(raw.source_id),
    gbDefinition: text(raw.gb_definition, "1GB = 10⁹ bytes"),
    coverage: text(raw.coverage),
    limitations: text(raw.limitations),
    targetCapacity,
    targetMeasured: typeof target === "object" ? target.measured === true : false,
    totalAllocated,
    currentMacFreeGb: finiteNumber(raw.totals?.current_mac_data_volume_available_gb ?? raw.totals?.current_mac_free_gb),
    diskCapacityGb: finiteNumber(raw.totals?.current_mac_data_volume_capacity_gb),
    diskUsedGb: finiteNumber(raw.totals?.current_mac_data_volume_used_gb),
    diskMeasuredAt: text(raw.totals?.data_volume_measured_at_jst, "時刻未取得"),
    categories,
    items,
    recommendedBudget,
  };
}

function storageKey() {
  return `mac-mini-storage-review:${appState.data?.sourceId || "unknown"}:choices`;
}

function commentKey() {
  return `mac-mini-storage-review:${appState.data?.sourceId || "unknown"}:comment`;
}

function workStorageKey() {
  return `mac-mini-storage-review:${appState.data?.sourceId || "unknown"}:work-choices`;
}

function loadSavedChoices() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) || "{}");
    const validIds = new Set(appState.items.map((item) => item.id));
    return Object.fromEntries(Object.entries(saved).filter(([id, action]) => validIds.has(id) && ACTIONS.includes(action)));
  } catch {
    return {};
  }
}

function applyInitialChoices() {
  const saved = loadSavedChoices();
  appState.choices = {};
  appState.items.forEach((item) => {
    let action = saved[item.id] || item.recommendation;
    if (action === "review" && item.protected) action = item.original ? "keep" : "hold";
    appState.choices[item.id] = action;
  });
  try {
    const savedWork = JSON.parse(localStorage.getItem(workStorageKey()) || "{}");
    appState.workChoices = Object.fromEntries(Object.entries(WORK_DEFAULTS).map(([id, initial]) => [
      id,
      WORK_ACTIONS.includes(savedWork[id]) ? savedWork[id] : initial,
    ]));
  } catch {
    appState.workChoices = { ...WORK_DEFAULTS };
  }
  try {
    $("#free-comment").value = localStorage.getItem(commentKey()) || "";
  } catch {
    // localStorageが使えないブラウザでも、画面内の操作は続ける。
  }
}

function persistWorkChoices() {
  try {
    localStorage.setItem(workStorageKey(), JSON.stringify(appState.workChoices));
  } catch {
    showToast("このブラウザでは仕事の選択を保存できません。JSONをダウンロードしてください。", true);
  }
}

function persistChoices() {
  try {
    localStorage.setItem(storageKey(), JSON.stringify(appState.choices));
  } catch {
    showToast("このブラウザでは選択を保存できません。JSONをダウンロードしてください。", true);
  }
}

function el(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function renderHeroStack() {
  const container = $("#hero-storage-stack");
  container.replaceChildren();
  const categories = appState.data.categories.slice(0, 5);
  const fallbackItems = appState.items.slice(0, 5).map((item) => ({ label: item.label, sizeGb: item.physicalGb || item.sizeGb }));
  (categories.length ? categories : fallbackItems).forEach((category, index) => {
    const bar = el("i");
    bar.style.setProperty("--stack", CATEGORY_COLORS[index % CATEGORY_COLORS.length]);
    const label = el("span", "", category.label.length > 13 ? `${category.label.slice(0, 12)}…` : category.label);
    const size = el("b", "", `${roundGb(category.sizeGb)}GB`);
    bar.append(label, size);
    container.append(bar);
  });
}

function renderCapacity() {
  const { categories, totalAllocated, coverage } = appState.data;
  $("#total-gb").textContent = totalAllocated > 0 ? roundGb(totalAllocated) : "未取得";
  $("#tree-total").textContent = totalAllocated > 0 ? `${roundGb(totalAllocated)} GB` : "未取得";
  $("#scope-note").textContent = `${coverage}。全体の数字はallocated（実際に確保された容量）です。親子の分類は重ねて足していません。`;
  $("#data-state").textContent = "実測要約";
  $("#data-state").classList.add("ready");
  $("#disk-capacity").textContent = roundGb(appState.data.diskCapacityGb);
  $("#disk-used").textContent = roundGb(appState.data.diskUsedGb);
  $("#disk-free").textContent = roundGb(appState.data.currentMacFreeGb);
  $("#disk-measured").textContent = appState.data.diskMeasuredAt;

  const totalForCategories = categories.reduce((sum, item) => sum + item.sizeGb, 0) || 1;
  const bar = $("#category-bar");
  const legend = $("#category-legend");
  const tree = $("#storage-tree");
  bar.replaceChildren();
  legend.replaceChildren();
  tree.replaceChildren();
  categories.slice(0, 7).forEach((category, index) => {
    const color = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
    const segment = el("span");
    segment.style.flex = String(category.sizeGb / totalForCategories);
    segment.style.setProperty("--segment", color);
    segment.title = `${category.label} ${roundGb(category.sizeGb)}GB`;
    bar.append(segment);

    const legendItem = el("div");
    const dot = el("i");
    dot.style.setProperty("--segment", color);
    legendItem.append(dot, el("span", "", category.label), el("b", "", `${roundGb(category.sizeGb)}GB`));
    legend.append(legendItem);

    const treeItem = el("li");
    treeItem.append(el("span", "", category.label), el("b", "", `${roundGb(category.sizeGb)}GB`));
    tree.append(treeItem);
  });
  renderHeroStack();
}

function renderMetadata() {
  const data = appState.data;
  $("#meta-source").textContent = data.sourceId;
  $("#feedback-source-id").textContent = data.sourceId;
  $("#meta-measured").textContent = data.generatedAt;
  $("#meta-gb").textContent = data.gbDefinition;
  $("#meta-population").textContent = data.coverage;
  $("#meta-limitations").textContent = data.limitations;
  const free = data.currentMacFreeGb > 0 ? roundGb(data.currentMacFreeGb) : "未取得";
  $("#meta-current-free").textContent = free;
  $("#current-free-inline").textContent = free;
}

function renderBudgetLabels() {
  const budget = appState.recommendedBudgetGb;
  const target = appState.targetCapacityGb;
  const reserve = Math.max(0, target - budget);
  const budgetPercent = Math.min(100, (budget / target) * 100);
  $("#hero-budget").textContent = roundGb(budget);
  $("#hero-reserve").textContent = roundGb(reserve);
  $("#hero-budget-marker").style.left = `${budgetPercent}%`;
  $("#gauge-budget-line").style.left = `${budgetPercent}%`;
  $("#gauge-safe").style.width = `${budgetPercent}%`;
  $("#gauge-budget-label").textContent = `目安 ${roundGb(budget)}GB`;
  $("#budget-gauge").setAttribute("aria-valuemax", String(target));
}

function itemCard(item) {
  const card = el("article", "item-card");
  card.dataset.itemId = item.id;
  const main = el("div");
  const top = el("div", "item-top");
  const size = el("div", "item-size");
  size.append(document.createTextNode(roundGb(item.sizeGb)), el("small", "", "GB・logical"));

  const body = el("div");
  const nameRow = el("div", "item-name-row");
  nameRow.append(el("h3", "", item.label));
  const badges = el("div", "badges");
  badges.append(el("span", "badge", priorityLabel(item.priority)));
  const level = recentLevel(item.recentSignal);
  badges.append(el("span", `badge ${level}`, recentLabel(item.recentSignal)));
  badges.append(el("span", "badge", `確度：${item.confidence}`));
  if (item.original) badges.append(el("span", "badge lock", "元素材・整理不可"));
  else if (item.canRedownload === false) badges.append(el("span", "badge lock", "再取得不可・整理不可"));
  const idDetails = el("details", "item-id-details");
  idDetails.append(el("summary", "", "識別ID"), el("code", "item-id", item.id));
  nameRow.append(badges, idDetails);

  const evidence = el("div", "item-evidence");
  const basis = el("div", "evidence-box");
  basis.append(el("span", "", "最近使った手がかり"), el("p", "", item.signalBasis));
  const reason = el("div", "evidence-box");
  reason.append(el("span", "", "初期提案の理由"), el("p", "", item.reasons[0] || "本人の判断を待つため保留"));
  evidence.append(basis, reason);

  const notes = el("div", "item-notes");
  item.cautions.slice(0, 2).forEach((note) => notes.append(el("span", "", note)));
  if (item.canRedownload === true) notes.append(el("span", "", "再取得できる可能性あり"));
  if (item.canRedownload === false) notes.append(el("span", "", "再取得できない"));
  body.append(nameRow, evidence, notes);
  top.append(size, body);
  main.append(top);

  const picker = el("div", "action-picker");
  ACTIONS.forEach((action) => {
    const button = el("button", appState.choices[item.id] === action ? "active" : "", ACTION_LABELS[action]);
    button.type = "button";
    button.dataset.action = action;
    button.dataset.itemId = item.id;
    if (action === "review" && item.protected) {
      button.disabled = true;
      button.title = item.original ? "元素材なので整理候補にできません。元Macに保管または保留で判断してください。" : "再取得できないため整理候補にできません。元Macに保管または保留で判断してください。";
      button.setAttribute("aria-label", `${ACTION_LABELS[action]}（${button.title}）`);
    }
    picker.append(button);
  });
  card.append(main, picker);
  return card;
}

function filteredItems() {
  const query = $("#search").value.trim().toLowerCase();
  const filter = $("#filter-action").value;
  const sort = $("#sort-order").value;
  let items = appState.items.filter((item) => {
    const actionMatch = filter === "all" || appState.choices[item.id] === filter;
    const haystack = [item.label, item.signalBasis, ...item.reasons, ...item.cautions].join(" ").toLowerCase();
    return actionMatch && (!query || haystack.includes(query));
  });
  if (sort === "recent") {
    const score = { strong: 3, mid: 2, weak: 1 };
    items.sort((a, b) => score[recentLevel(b.recentSignal)] - score[recentLevel(a.recentSignal)] || b.sizeGb - a.sizeGb);
  } else if (sort === "recommended") {
    const score = { move: 4, keep: 3, hold: 2, review: 1 };
    items.sort((a, b) => score[b.recommendation] - score[a.recommendation] || b.sizeGb - a.sizeGb);
  } else {
    items.sort((a, b) => b.sizeGb - a.sizeGb);
  }
  return items;
}

function renderItems() {
  const items = filteredItems();
  const list = $("#item-list");
  list.replaceChildren(...items.map(itemCard));
  $("#empty-state").hidden = items.length > 0;
}

function summary() {
  const counts = Object.fromEntries(ACTIONS.map((action) => [action, 0]));
  const gb = Object.fromEntries(ACTIONS.map((action) => [action, 0]));
  appState.items.forEach((item) => {
    const action = appState.choices[item.id] || "hold";
    counts[action] += 1;
    gb[action] += item.sizeGb;
  });
  return { counts, gb };
}

function renderSummary() {
  const { counts, gb } = summary();
  const selected = gb.move;
  const target = appState.targetCapacityGb;
  const budget = appState.recommendedBudgetGb;
  const selectedPercent = Math.min(100, (selected / target) * 100);
  $("#selected-gb").textContent = roundGb(selected);
  $("#hero-selected").textContent = roundGb(selected);
  $("#hero-target-remaining").textContent = roundGb(Math.max(0, target - selected));
  $("#preview-gb").textContent = roundGb(selected);
  $("#budget-gauge").setAttribute("aria-valuenow", String(selected.toFixed(2)));
  $("#gauge-fill").style.width = `${selectedPercent}%`;
  $("#hero-budget-fill").style.width = `${selectedPercent}%`;
  $("#gauge-fill").className = `gauge-fill${selected > target ? " danger" : selected > budget ? " warn" : ""}`;
  $("#budget-status").textContent = selected > target
    ? `104GBを${roundGb(selected - target)}GB超えています`
    : selected > budget
      ? `目安を${roundGb(selected - budget)}GB超えています`
      : `目安まで${roundGb(budget - selected)}GB`;
  ACTIONS.forEach((action) => {
    $(`#count-${action}`).textContent = String(counts[action]);
  });

  const bars = $("#preview-bars");
  const countList = $("#preview-counts");
  bars.replaceChildren();
  countList.replaceChildren();
  const totalGb = Object.values(gb).reduce((sum, value) => sum + value, 0) || 1;
  ACTIONS.forEach((action) => {
    const bar = el("i");
    bar.style.flex = String(gb[action] / totalGb);
    bar.style.setProperty("--bar", ACTION_COLORS[action]);
    bars.append(bar);
    const row = el("li");
    const label = el("span");
    const dot = el("span", `choice-dot ${action}`);
    label.append(dot, document.createTextNode(` ${ACTION_LABELS[action]}`));
    row.append(label, el("b", "", `${counts[action]}件・${roundGb(gb[action])}GB`));
    countList.append(row);
  });
}

function renderWorkChoices() {
  $$("[data-work-id]").forEach((lane) => {
    const choice = appState.workChoices[lane.dataset.workId] || "undecided";
    lane.querySelectorAll("button[data-work-action]").forEach((button) => {
      const active = button.dataset.workAction === choice;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  });
}

function setWorkChoice(workId, action) {
  if (!(workId in WORK_DEFAULTS) || !WORK_ACTIONS.includes(action)) return;
  appState.workChoices[workId] = action;
  persistWorkChoices();
  renderWorkChoices();
}

function setChoice(itemId, action) {
  const item = appState.items.find((entry) => entry.id === itemId);
  if (!item || !ACTIONS.includes(action)) return;
  if (action === "review" && item.protected) {
    showToast(item.original ? "元素材は整理候補にできません。元Macに保管または保留を選んでください。" : "再取得できないため整理候補にできません。元Macに保管または保留を選んでください。", true);
    return;
  }
  appState.choices[itemId] = action;
  persistChoices();
  renderItems();
  renderSummary();
}

function resetRecommended() {
  appState.items.forEach((item) => {
    appState.choices[item.id] = item.recommendation === "review" && item.protected ? (item.original ? "keep" : "hold") : item.recommendation;
  });
  appState.workChoices = { ...WORK_DEFAULTS };
  persistChoices();
  persistWorkChoices();
  renderItems();
  renderWorkChoices();
  renderSummary();
  showToast("AI常設向けの初期提案へ戻しました。");
}

function feedbackPayload() {
  const { gb } = summary();
  return {
    schema_version: "1.0",
    source_id: appState.data.sourceId,
    created_at_jst: new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).format(new Date()).replace(" ", "T") + "+09:00",
    target_capacity_gb: appState.targetCapacityGb,
    target_capacity_measured: appState.data.targetMeasured,
    recommended_budget_gb: appState.recommendedBudgetGb,
    selected_move_gb: Number(gb.move.toFixed(3)),
    work_choices: Object.keys(WORK_DEFAULTS).map((id) => ({ id, choice: appState.workChoices[id] || "undecided" })),
    choices: appState.items.map((item) => ({ id: item.id, choice: appState.choices[item.id] || "hold" })),
    comment: $("#free-comment").value.trim(),
  };
}

function feedbackText(payload) {
  const lines = [
    "Mac miniへ移すデータの判断結果です。",
    `出典ID: ${payload.source_id}`,
    `移す合計: ${roundGb(payload.selected_move_gb)}GB / 目安${roundGb(payload.recommended_budget_gb)}GB / 本人申告104GB`,
    "",
    "選択:",
    ...payload.choices.map((choice) => `- ${choice.id}: ${ACTION_LABELS[choice.choice]}`),
    "",
    "Mac miniへ残すAIの仕事:",
    ...payload.work_choices.map((choice) => `- ${choice.id}: ${WORK_ACTION_LABELS[choice.choice]}`),
  ];
  if (payload.comment) lines.push("", "コメント:", payload.comment);
  lines.push("", "※この選択時点では、削除・転送は実行していません。");
  return lines.join("\n");
}

async function copyFeedback() {
  const output = feedbackText(feedbackPayload());
  try {
    await navigator.clipboard.writeText(output);
  } catch {
    const helper = document.createElement("textarea");
    helper.value = output;
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.append(helper);
    helper.select();
    const copied = document.execCommand("copy");
    helper.remove();
    if (!copied) throw new Error("copy failed");
  }
  showToast("この会話へ返す文をコピーしました。");
}

function downloadFeedback() {
  const payload = feedbackPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `mac-mini-storage-choices-${payload.source_id}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("判断結果のJSONをダウンロードしました。");
}

function showToast(message, warning = false) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.style.color = warning ? "#ffb0a8" : "#73d7b5";
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => { toast.textContent = ""; }, 5000);
}

function bindEvents() {
  $("#item-list").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (button) setChoice(button.dataset.itemId, button.dataset.action);
  });
  $(".work-lanes").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-work-action]");
    const lane = button?.closest("[data-work-id]");
    if (button && lane) setWorkChoice(lane.dataset.workId, button.dataset.workAction);
  });
  ["#search", "#filter-action", "#sort-order"].forEach((selector) => {
    $(selector).addEventListener(selector === "#search" ? "input" : "change", renderItems);
  });
  $("#reset-recommended").addEventListener("click", resetRecommended);
  $("#copy-feedback").addEventListener("click", copyFeedback);
  $("#download-feedback").addEventListener("click", downloadFeedback);
  $("#free-comment").addEventListener("input", (event) => {
    try { localStorage.setItem(commentKey(), event.target.value); } catch { /* 保存不可でも記入内容は維持 */ }
  });
}

function renderAll() {
  renderCapacity();
  renderMetadata();
  renderBudgetLabels();
  renderWorkChoices();
  renderItems();
  renderSummary();
}

function renderLoadError(error) {
  console.error(error);
  $("#data-state").textContent = "データ未取得";
  $("#scope-note").textContent = "公開用の要約データを取得できませんでした。ページを再読み込みしてください。";
  $("#item-list").replaceChildren();
  $("#empty-state").hidden = false;
  $("#empty-state").textContent = "容量データを読み込めませんでした。選択はまだできません。";
}

async function init() {
  bindEvents();
  try {
    const response = await fetch(DATA_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`data fetch failed: ${response.status}`);
    const raw = await response.json();
    appState.data = normalizeData(raw);
    appState.items = appState.data.items;
    appState.targetCapacityGb = appState.data.targetCapacity;
    appState.recommendedBudgetGb = appState.data.recommendedBudget;
    applyInitialChoices();
    renderAll();
  } catch (error) {
    renderLoadError(error);
  }
}

init();
