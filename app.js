"use strict";

const DATA_URL = "data/public-safe-summary.json?v=mac-mini-settings-v3-20261206";
const CHOICES = ["include", "exclude", "hold"];
const CHOICE_LABELS = { include: "引き継ぐ", exclude: "これは不要", hold: "接続後に確認" };
const STATUS_LABELS = {
  prepared: "引継ぎパックに準備済み",
  reinstall: "新Macで再インストール",
  manual_restore: "新Macで手動復元",
  cloud_restore: "ログイン後にクラウド復元",
  reauthenticate: "再ログインが必要",
  hold: "接続後に確認",
  reference_only: "手順だけ準備",
  excluded: "今回移さない",
};
const ICONS = {
  ai: "AI", knowledge: "文", transcript: "録", journal: "日", sns: "SNS",
  launch: "配", finance: "¥", office: "24h", mouse: "⌁", input: "あ", default: "仕",
};
const DISPLAY_OVERRIDES = {
  "ai-foundation": {
    product: "Codex・Claude Codeの仕事ルールと記憶",
    transfer: "本人ルール、AIの作業手順、本人用の手順集、過去の判断メモを入れます。会話ログや認証情報は入れません。",
    action: "CodexとClaude Codeを入れ直す・再ログイン・外部サービスをつなぎ直す・本人ルールと過去の判断を読めるか確認します。",
  },
  "obsidian-knowledge": {
    product: "Obsidianの本人ボイスと仕事ナレッジ",
    transfer: "本人ボイス、仕事ナレッジ、過去の指摘、事業判断、タスク記録の文章を入れます。写真や動画は入れません。",
    action: "Obsidianを入れ直す・文章フォルダを開く・本人ボイスと過去の仕事を検索できるか確認・必要な添付はクラウド側で確認します。",
  },
  "meeting-transcripts": {
    product: "会議の文字起こしと検索",
    now: "録音や会議から時刻つきの文字起こしを作り、過去の発言を文章で検索しています。",
    transfer: "文字起こしを作るコード、現在の文字起こし、検索と表示に必要な記録を入れます。元の音声・動画は入れません。",
    action: "文字起こしに必要なアプリを入れ直す・文章の保存先を合わせる・元の音声は元Macかクラウドで参照・定時実行せず1件だけ送信なしで試します。",
  },
  "task-journal": {
    product: "AIがした仕事のタスク日記",
    transfer: "タスク日記を記録・同期・検索するコードと、これまでの記録を入れます。",
    action: "会話ログと文章フォルダの場所を合わせる・これまでの日記を開けるか確認・古い記録を変えず、新しい記録を1件だけ試します。",
  },
  "sns-tools": {
    product: "Threads日次生成・Reel Daily・Instagram AI Radar",
    transfer: "3つの仕組みを動かすコード、説明書、確認テスト、安全な設定例、小さな状態データを入れます。写真・動画は入れません。",
    action: "Node.jsを入れ直す・安全な設定例から新Mac用設定を作る・Googleなどへ再ログイン・公開や送信をせず1つずつ動作確認します。",
  },
  "launch-tool": {
    product: "セミナー進行表の仕組み",
    transfer: "Google Apps Scriptのコード、操作画面、確認テスト、使い方を入れます。",
    action: "Googleへ再ログイン・進行表を開けるか確認・進行表と仕組みの接続を確認・本番と手元の違いを確認してから編集します。",
  },
  "reports-invoices": {
    product: "LINE資金日報と請求書づくり",
    transfer: "請求書と資金日報を作るコード、設定例、計算ルール、確認テスト、操作画面を入れます。実際の金額や振込先は入れません。",
    action: "必要なアプリを入れ直す・本人情報と振込先を新Macで設定・LINEや金融サービスへ再ログイン・送信せず計算結果だけ試します。",
  },
  "ai-office-observer": {
    product: "AIオフィスの稼働表示",
    transfer: "AIの稼働状況を画面へ表示するコード、確認テスト、安全な仕事名を入れます。認証情報は入れません。",
    action: "公開先へ再ログイン・外部へ送らない確認モードで表示内容を確認・旧Mac側を止める・新Macで1回だけ表示を確認してから定時実行を判断します。",
  },
  "mx-ergo-s": {
    product: "MX ERGO Sのボタンと速度",
    transfer: "8つのアプリごとのボタン割当、ポインタ62%、スクロール64%、標準方向、水平スクロールONの確認表を入れます。機器IDを含む元設定ファイルは入れません。",
    action: "MX ERGO SをBluetoothで接続・Logi Options+を入れ直す・Logi IDで設定を復元（バックアップがなければ確認表で手動）・デバイス制御（旧アクセシビリティ）、入力監視、Bluetoothを許可・左右移動を確認します。",
  },
  "mac-keyboard-ime": {
    product: "日本語入力・文字置換・デスクトップ移動",
    transfer: "ABCとApple日本語ローマ字、文字置換の件数、左右移動ショートカットの確認表を入れます。文字置換の本文は入れません。",
  },
  "scheduled-jobs": {
    product: "SNS・日報・AIオフィスなどの定時実行",
    transfer: "処理の名前、時刻、今のMacで登録されているかの確認表を入れます。新Macへ自動登録しません。",
    action: "停止済みの処理は戻さない・ログインや外部連携を個別確認・旧Macを止めてから新Macで1回だけ確認・必要なものだけ定時実行します。",
  },
};

const state = { data: null, cards: [], choices: {} };
const $ = (selector) => document.querySelector(selector);

function asText(value, fallback = "未確認") {
  if (Array.isArray(value)) return value.filter(Boolean).map(String).join("・") || fallback;
  if (value === null || value === undefined || String(value).trim() === "") return fallback;
  return String(value);
}

function asList(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  return value === null || value === undefined || String(value).trim() === "" ? [] : [String(value)];
}

function normalizeChoice(value) {
  return CHOICES.includes(value) ? value : "include";
}

function formatBytes(value) {
  if (value === null || value === undefined || value === "") return "容量は未測定";
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "容量は未測定";
  if (bytes < 1000) return `${Math.round(bytes).toLocaleString("ja-JP")}B`;
  if (bytes < 1e6) return `${(bytes / 1e3).toFixed(bytes < 1e4 ? 1 : 0)}KB`;
  if (bytes < 1e9) return `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)}MB`;
  return `${(bytes / 1e9).toFixed(bytes < 1e10 ? 2 : 1)}GB`;
}

function formatCount(value) {
  const count = Number(value);
  return Number.isFinite(count) && count >= 0 ? `${Math.round(count).toLocaleString("ja-JP")}ファイル` : "ファイル数は未測定";
}

function cardIcon(card) {
  const haystack = `${card.category} ${card.product}`.toLowerCase();
  if (haystack.includes("logi") || haystack.includes("mouse") || haystack.includes("マウス")) return ICONS.mouse;
  if (haystack.includes("日本語") || haystack.includes("input")) return ICONS.input;
  if (haystack.includes("obsidian") || haystack.includes("知識")) return ICONS.knowledge;
  if (haystack.includes("録音") || haystack.includes("会議") || haystack.includes("文字起こし")) return ICONS.transcript;
  if (haystack.includes("日記") || haystack.includes("journal")) return ICONS.journal;
  if (haystack.includes("threads") || haystack.includes("reel") || haystack.includes("instagram") || haystack.includes("sns")) return ICONS.sns;
  if (haystack.includes("請求") || haystack.includes("資金") || haystack.includes("収支")) return ICONS.finance;
  if (haystack.includes("office") || haystack.includes("監視")) return ICONS.office;
  if (haystack.includes("seminar") || haystack.includes("セミナー") || haystack.includes("ローンチ")) return ICONS.launch;
  if (haystack.includes("codex") || haystack.includes("claude") || haystack.includes("ai")) return ICONS.ai;
  return ICONS.default;
}

function normalizeCard(raw, index) {
  const status = asText(raw.status, "hold");
  const statusValue = typeof raw.status === "object" ? asText(raw.status.value, "hold") : status;
  const statusLabel = asText(raw.status_label ?? (typeof raw.status === "object" ? raw.status.label : null), STATUS_LABELS[statusValue] || statusValue);
  const display = DISPLAY_OVERRIDES[raw.id] || {};
  return {
    id: asText(raw.id, `setting-${index + 1}`),
    category: asText(raw.category, "仕事の仕組み"),
    product: display.product || asText(raw.product_or_work, "確認中の設定"),
    now: display.now || asText(raw.now),
    transfer: display.transfer || asText(raw.transfer_contents),
    restores: asText(raw.restores),
    action: display.action || asText(raw.new_mac_actions),
    status: statusValue,
    statusLabel,
    evidence: asText(raw.evidence_level, "実測範囲を確認中"),
    bytes: raw.logical_bytes,
    fileCount: raw.file_count,
    exclusions: asList(raw.exclusions),
    notes: asList(raw.notes),
    defaultChoice: normalizeChoice(raw.default_choice),
  };
}

function normalizeData(raw) {
  if (String(raw.schema_version || "") !== "3.0") throw new Error("公開データの版が3.0ではありません");
  if (!Array.isArray(raw.cards) || raw.cards.length === 0) throw new Error("引継ぎカードがありません");
  return {
    schemaVersion: "3.0",
    sourceId: asText(raw.source_id),
    generatedAt: asText(raw.generated_at_jst),
    gbDefinition: "1GB = 10⁹ bytes",
    coverage: asText(raw.purpose),
    limitations: raw.summary?.migration_status?.mac_mini_connected === false
      ? "Mac miniへの接続・コピー・再ログイン・定期実行は未実施"
      : "新Macでの動作確認が必要",
    summary: raw.summary && typeof raw.summary === "object" ? raw.summary : {},
    migration: raw.summary?.migration_status || raw.migration_status || {},
    cards: raw.cards.map(normalizeCard),
  };
}

function storagePrefix() {
  return `mac-mini-settings-handoff:v3:${state.data.sourceId}`;
}

function choicesKey() { return `${storagePrefix()}:choices`; }
function commentKey() { return `${storagePrefix()}:comment`; }

function loadState() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(choicesKey()) || "{}"); } catch { saved = {}; }
  const ids = new Set(state.cards.map((card) => card.id));
  state.choices = Object.fromEntries(state.cards.map((card) => {
    const value = ids.has(card.id) && CHOICES.includes(saved[card.id]) ? saved[card.id] : card.defaultChoice;
    return [card.id, value];
  }));
  try { $("#free-comment").value = localStorage.getItem(commentKey()) || ""; } catch { /* 保存不可でも操作を続ける */ }
}

function saveChoices() {
  try { localStorage.setItem(choicesKey(), JSON.stringify(state.choices)); }
  catch { showStatus("このブラウザでは保存できません。JSONをダウンロードしてください。", true); }
}

function statusClass(value) {
  if (["hold", "reference_only"].includes(value)) return "hold";
  if (["reauthenticate", "cloud_restore", "manual_restore", "reinstall"].includes(value)) return "reauth";
  return "";
}

function searchableText(card) {
  return [card.category, card.product, card.now, card.transfer, card.restores, card.action, ...card.notes].join(" ").toLowerCase();
}

function renderCard(card) {
  const fragment = $("#card-template").content.cloneNode(true);
  const article = fragment.querySelector(".handoff-card");
  article.dataset.cardId = card.id;
  fragment.querySelector(".app-icon").textContent = cardIcon(card);
  fragment.querySelector(".card-category").textContent = card.category;
  fragment.querySelector(".card-title").textContent = card.product;
  const status = fragment.querySelector(".card-status");
  status.textContent = card.statusLabel;
  const extraStatusClass = statusClass(card.status);
  if (extraStatusClass) status.classList.add(extraStatusClass);
  fragment.querySelector(".card-size").textContent = formatBytes(card.bytes);
  fragment.querySelector(".card-now").textContent = card.now;
  fragment.querySelector(".card-transfer").textContent = card.transfer;
  fragment.querySelector(".card-action").textContent = card.action;
  fragment.querySelector(".card-restores").textContent = card.restores;
  fragment.querySelector(".card-evidence").textContent = `確認根拠：${card.evidence}${card.fileCount === null || card.fileCount === undefined ? "" : `／${formatCount(card.fileCount)}`}`;

  const notes = fragment.querySelector(".card-notes");
  const noteItems = [...card.exclusions.map((item) => `入れないもの：${item}`), ...card.notes];
  if (noteItems.length === 0) fragment.querySelector(".card-details").hidden = true;
  noteItems.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    notes.append(li);
  });

  fragment.querySelectorAll("[data-choice]").forEach((button) => {
    const choice = button.dataset.choice;
    button.setAttribute("aria-pressed", String(state.choices[card.id] === choice));
    button.classList.toggle("active", state.choices[card.id] === choice);
    button.addEventListener("click", () => {
      state.choices[card.id] = choice;
      saveChoices();
      refreshCards();
    });
  });
  return { fragment, article };
}

function refreshCards() {
  const search = $("#search").value.trim().toLowerCase();
  const filter = $("#filter-choice").value;
  const visible = state.cards.filter((card) => {
    const matchesSearch = !search || searchableText(card).includes(search);
    const matchesChoice = filter === "all" || state.choices[card.id] === filter;
    return matchesSearch && matchesChoice;
  });
  const container = $("#handoff-cards");
  container.replaceChildren();
  visible.forEach((card) => container.append(renderCard(card).fragment));
  $("#empty-state").hidden = visible.length > 0;
  renderCounts();
}

function renderCounts() {
  const counts = Object.fromEntries(CHOICES.map((choice) => [choice, Object.values(state.choices).filter((value) => value === choice).length]));
  $("#included-count").textContent = counts.include;
  $("#feedback-included").textContent = counts.include;
  $("#feedback-excluded").textContent = counts.exclude;
  $("#feedback-held").textContent = counts.hold;
}

function renderSummary() {
  const summary = state.data.summary;
  const packSize = formatBytes(summary.pack_logical_bytes);
  $("#hero-pack-size").textContent = packSize;
  $("#pack-size").textContent = packSize;
  $("#pack-files").textContent = formatCount(summary.pack_file_count);
  const prepared = state.data.migration.pack_prepared === true;
  $("#pack-status").textContent = prepared ? "持ち出し用パックを準備済み" : "軽量パックを準備中";
  $("#pack-status-card").classList.toggle("pack-ready", prepared);
  $("#meta-generated").textContent = state.data.generatedAt;
  $("#meta-source").textContent = state.data.sourceId;
  $("#meta-gb").textContent = state.data.gbDefinition;
  $("#meta-coverage").textContent = state.data.coverage;
  $("#meta-limitations").textContent = state.data.limitations;
}

function feedbackPayload() {
  return {
    schema_version: "3.0",
    source_id: state.data.sourceId,
    choices: Object.fromEntries(state.cards.map((card) => [card.id, state.choices[card.id]])),
    free_comment: $("#free-comment").value.trim(),
    note: "削除・転送・設定変更・定期処理の開始は実行していません",
  };
}

function feedbackText(payload) {
  const lines = [
    "Mac miniへの引継ぎ内容を確認しました。",
    `出典ID: ${payload.source_id}`,
    "",
    ...Object.entries(payload.choices).map(([id, choice]) => `- ${id}: ${CHOICE_LABELS[choice]}`),
    "",
    `追加したいもの・コメント: ${payload.free_comment || "なし"}`,
    "",
    "削除・転送・設定変更・定期処理の開始は実行していません。",
  ];
  return lines.join("\n");
}

function showStatus(message, error = false) {
  const node = $("#status-message");
  node.textContent = message;
  node.style.color = error ? "#b04458" : "#15815e";
}

async function copyFeedback() {
  try {
    await navigator.clipboard.writeText(feedbackText(feedbackPayload()));
    showStatus("この会話へ貼り付ける文をコピーしました。");
  } catch {
    showStatus("コピーできませんでした。JSONダウンロードを使ってください。", true);
  }
}

function downloadFeedback() {
  const blob = new Blob([`${JSON.stringify(feedbackPayload(), null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `mac-mini-handoff-feedback-${state.data.sourceId}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
  showStatus("判断結果のJSONをダウンロードしました。");
}

function bindControls() {
  $("#search").addEventListener("input", refreshCards);
  $("#filter-choice").addEventListener("change", refreshCards);
  $("#reset-recommended").addEventListener("click", () => {
    state.choices = Object.fromEntries(state.cards.map((card) => [card.id, card.defaultChoice]));
    saveChoices();
    refreshCards();
    showStatus("最初の推奨状態に戻しました。");
  });
  $("#free-comment").addEventListener("input", (event) => {
    try { localStorage.setItem(commentKey(), event.target.value); } catch { /* 保存不可でも入力は残る */ }
  });
  $("#copy-feedback").addEventListener("click", copyFeedback);
  $("#download-feedback").addEventListener("click", downloadFeedback);
}

async function start() {
  try {
    const response = await fetch(DATA_URL, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = normalizeData(await response.json());
    state.cards = state.data.cards.filter((card) => card.status !== "excluded");
    loadState();
    renderSummary();
    bindControls();
    refreshCards();
  } catch (error) {
    $("#handoff-cards").innerHTML = `<div class="empty-state">引継ぎデータを読み込めませんでした。<br><small>${asText(error.message)}</small></div>`;
    $("#empty-state").hidden = true;
    showStatus("データを読み込めませんでした。再読み込みしてください。", true);
  }
}

start();
