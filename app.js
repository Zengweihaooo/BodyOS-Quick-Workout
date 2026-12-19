import { WgerLibrary, searchWgerCatalog } from "./wger-library.js?v=2";
import { exerciseHistorySessionCounts, historySourceLabel, createCustomExercise, validExercisePhoto, exerciseSearchMatches, EXERCISE_CATALOG_VERSION, exerciseGuide, exerciseCategory, bodyLibraryExercise, formatTrainingDate, canRefreshTrainingScreen, recommendationFreshness, shouldUploadFinishedSession, createSerialTaskQueue, EXERCISE_REFERENCES, FALLBACK_EXERCISES, LOAD_LABELS, PICKER_ALPHABET, adjustRest, applyRecordingMode, buildBodyCandidate, canonicalExerciseId, changeWeightUnit, compareWorkoutHistory, createExport, createRunningRest, createSession, decisiveWatchCandidate, draftFromExerciseDefault, groupPickerCatalogByLetter, lookupExerciseDefault, mergeExerciseCatalog, mergeOwnerExerciseCatalog, nextSetDraft, normalizeSet, pickerLetterTarget, rankPickerExercises, recordingModeForSet, resolveCatalogExerciseId, restRemainingSeconds, sessionSummary, timerElapsedMs, toMarkdown, withoutExercise, aggregateLiftPoints, displayLiftKg, liftChartMarkup, liftPointDetailMarkup, lookbackLiftDeltas, progressSeriesForExercise, gripVariantFor, snapshotWithCoreFinishers, withCoreFinisher, autoFinishPlan, PULLEY_PRESETS, activeGym, defaultGymProfile, effectiveLoad, machineSetting, nearestGym, normalizeGymProfile, normalizePulleyRatio, pulleyAIPrompt, pulleyLabel, supportsPulley, withMachineSetting, applyFinalWeights } from "./core.js?v=36";
import { GUIDANCE_SOURCES, RECOVERY, SPLIT_LABELS, exerciseAlternatives, recoveryPlan, suggestWeight } from "./guidance.js?v=7";
import { saveAIChoice, fetchTrainingSnapshot, migrateSupabaseConfig, normalizeSupabaseConfig, refreshSession, sessionIsFresh, signInWithPassword, uploadWorkout } from "./supabase.js?v=13";

const $ = (selector, root = document) => root.querySelector(selector);
const app = $("#app"), bottomBar = $("#bottomBar"), backButton = $("#backButton"), title = $("#screenTitle"), status = $("#networkStatus"), quickFinish = $("#quickFinish");
const DEFAULT_SUPABASE_CONFIG = Object.freeze(normalizeSupabaseConfig({
  url: "https://lafxmiiovrayqlwvchbh.supabase.co",
  anonKey: "sb_publishable_h7mR4wVYp1kYF4moZnzwVQ_rcaODVIS",
}));
const RECORDING_MODE_LABELS = Object.freeze({
  total: "总重量（双侧）", per_side: "每边配重（双侧同时）", per_limb_both: "每手重量（双侧同时）",
  per_limb_right: "右侧单组", per_limb_left: "左侧单组", per_limb_alternating: "左右交替（合并一组）", assistance: "辅助重量",
});
const DEFAULT_REST_SECONDS = 120;
const safeExternalUrl = (value, kind) => { try { const url = new URL(String(value || "")); if (url.protocol !== "https:" || (url.port && url.port !== "443") || url.username || url.password) return ""; if (kind === "dataset") return url.hostname === "raw.githubusercontent.com" && url.pathname.startsWith("/hasaneyldrm/exercises-dataset/") ? url.href : ""; if (kind === "wger") return url.hostname === "wger.de" && (/^\/en\/exercise\/\d+\/?$/.test(url.pathname) || url.pathname.startsWith("/media/exercise-video/")) ? url.href : ""; } catch {} return ""; };
const enrichExercise = (item) => ({ ...item, reference: EXERCISE_REFERENCES[canonicalExerciseId(item.id)] || item.reference || null, catalogVersion: EXERCISE_CATALOG_VERSION });
const BASE_EXERCISES = FALLBACK_EXERCISES.map(enrichExercise).filter((item, index, items) => items.findIndex((other) => other.id === item.id) === index);
// Current Body.OS chest / back / legs split. Used when no synced snapshot is available;
// a synced snapshot's dayPlans always win.
const DEFAULT_DAY_PLANS = [
  { rotationKey: "chest", title: "胸日 · 胸＋中束＋三头", exercises: [{ exerciseId: "machine_chest_press", name: "器械推胸", sets: 2, minReps: 8, maxReps: 12 }, { exerciseId: "pec_deck", name: "蝴蝶机夹胸", sets: 2, minReps: 10, maxReps: 15 }, { exerciseId: "machine_lateral_raise", name: "侧平举器械", sets: 2, minReps: 12, maxReps: 20 }, { exerciseId: "triceps_pushdown", name: "绳索下压", sets: 2, minReps: 10, maxReps: 15 }] },
  { rotationKey: "back", title: "背日 · 背＋后束＋二头", exercises: [{ exerciseId: "neutral_grip_lat_pulldown", name: "对握高位下拉", sets: 2, minReps: 8, maxReps: 12 }, { exerciseId: "machine_row", name: "坐姿器械划船", sets: 2, minReps: 8, maxReps: 12 }, { exerciseId: "machine_reverse_fly", name: "反向飞鸟（器械）", sets: 2, minReps: 12, maxReps: 20 }, { exerciseId: "dumbbell_biceps_curl", name: "哑铃弯举", sets: 2, minReps: 10, maxReps: 15 }] },
  { rotationKey: "legs", title: "腿日 · 下肢＋核心", exercises: [{ exerciseId: "leg_press", name: "腿举", sets: 2, minReps: 8, maxReps: 12 }, { exerciseId: "leg_curl", name: "腿弯举", sets: 2, minReps: 10, maxReps: 15 }, { exerciseId: "leg_extension", name: "腿屈伸", sets: 2, minReps: 10, maxReps: 15 }, { exerciseId: "dead_bug", name: "死虫", sets: 2, minReps: 8, maxReps: 12 }] },
].map((day) => withCoreFinisher(day));
let state = { session: null, exercises: BASE_EXERCISES, screen: "home", draft: null, editingSetIndex: -1, editReturn: null, recordingModes: {}, gym: defaultGymProfile(), gymBusy: false, selectedWatch: "", watchCandidates: [], importing: false, resetArmed: false, locale: "zh", pickerPresetKey: "", historyWorkoutId: "", historyMode: "workouts", historyExerciseId: "", liftUnit: "kg", liftGrain: "session", liftScrubIndex: -1, liftSheetOpen: false, training: { snapshot: null, busy: false, error: "" }, cloud: { config: null, session: null, busy: false } };
const fullWgerLibrary = new WgerLibrary();
let wgerPickerMode = "common", pickerPaint = 0;
const pickerSearchState = {query:"", filter:"", offset:0};
let customPhotoDraft = [], customEditingId = "";
let tickTimer = null, toastTimer = null, resetArmTimer = null, trainingSnapshotTask = null, automaticUploadTask = null;
const serializePendingQueueWrite = createSerialTaskQueue();
const SNAPSHOT_SCREENS = ["home", "cloud", "history", "recommendation", "recovery", "entry", "picker", "summary"];
const canDirectBodyOs = location.pathname.startsWith("/quick-workout/") && !location.hostname.endsWith("github.io") && location.protocol !== "file:";

const DB = {
  open: () => new Promise((resolve, reject) => { const request = indexedDB.open("body-os-quick-workout", 1); request.onupgradeneeded = () => request.result.createObjectStore("state"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }),
  async get(key) { try { const db = await this.open(); return await new Promise((resolve, reject) => { const req = db.transaction("state").objectStore("state").get(key); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); }); } catch { return JSON.parse(localStorage.getItem(key) || "null"); } },
  async set(key, value) { try { const db = await this.open(); await new Promise((resolve, reject) => { const tx = db.transaction("state", "readwrite"); tx.objectStore("state").put(value, key); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); } catch { localStorage.setItem(key, JSON.stringify(value)); } },
};

function escapeHTML(value = "") { const node = document.createElement("span"); node.textContent = String(value); return node.innerHTML; }
function localeText(zh, en) { return state.locale === "en" ? en : zh; }
function exerciseLabel(exercise, compact = false) {
  const zh = exercise.name || exercise.exerciseName || "自定义动作", en = exercise.canonicalNameEn || exercise.exerciseName || zh;
  const primary = state.locale === "en" ? en : zh, secondary = state.locale === "en" ? zh : en;
  return compact ? `${escapeHTML(primary)}<small class="translation">${escapeHTML(secondary)}</small>` : `<span class="exercise-name"><strong>${escapeHTML(primary)}</strong><small class="translation">${escapeHTML(secondary)}</small></span>`;
}
function setPreviewMarkup(count, last) {
  if (!count) return "";
  const visible = Math.min(count, 8);
  return `<div class="set-preview" aria-label="本动作共 ${count} 组"><span>${localeText("已完成", "Done")}</span><div class="set-thumbnails">${Array.from({ length: visible }, (_, index) => `<i class="${index === visible - 1 ? "latest" : ""}">${index + 1}</i>`).join("")}${count > visible ? `<b>+${count - visible}</b>` : ""}</div><strong>${count} ${localeText("组", "sets")}</strong>${last ? `<small>${last.weightValue}${last.weightUnit} × ${last.reps}</small>` : ""}</div>`;
}
function formatClock(seconds) { const safe = Math.max(0, Math.floor(seconds)); return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`; }
function elapsed() { return timerElapsedMs(state.session) / 1000; }
function showToast(message, actionLabel = "", onAction = null) { const node = $("#toast"); node.replaceChildren(); const text = document.createElement("span"); text.textContent = message; node.append(text); if (actionLabel && onAction) { const button = document.createElement("button"); button.type = "button"; button.textContent = actionLabel; button.onclick = async () => { clearTimeout(toastTimer); node.classList.remove("show"); await onAction(); }; node.append(button); } node.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove("show"), actionLabel ? 30000 : 2600); }
async function persist() { state.session.updatedAt = new Date().toISOString(); await DB.set("active-session", state.session); status.textContent = navigator.onLine ? "本机已保存" : "离线记录中"; status.style.color = navigator.onLine ? "var(--mint)" : "var(--orange)"; }
function navigate(screen, data = {}, push = true) { state.screen = screen; Object.assign(state, data); if (push) history.pushState({ screen }, "", `#${screen}`); render(); }
function navigateBack() {
  const parent = ({ entry: "picker", custom: "picker", watch: "summary" })[state.screen] || "home";
  navigate(parent, {}, false);
  history.replaceState({ screen: parent }, "", `#${parent}`);
}
function setScreenHeading(text, canBack = true) { title.textContent = text; backButton.classList.toggle("hidden", !canBack); $("#homeButton").classList.toggle("hidden", state.screen === "home"); $("#bodyHomeLink").classList.toggle("hidden", !canDirectBodyOs || state.screen !== "home"); requestAnimationFrame(() => title.focus({ preventScroll: true })); }
async function toggleLocale() { state.locale = state.locale === "zh" ? "en" : "zh"; await DB.set("display-locale", state.locale); render(); }
function exerciseIcon(exercise) { const customPhoto = exercise.photos?.find(validExercisePhoto); if (customPhoto) return `<img class="exercise-photo" src="${escapeHTML(customPhoto)}" alt="器材参考照片" loading="lazy" decoding="async">`; const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches; const gif = safeExternalUrl(reduced ? exercise.reference?.thumbnailUrl : exercise.reference?.gifUrl, "dataset"); if (gif) return `<img class="exercise-gif" src="${escapeHTML(gif)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`; const map = { horizontal_push: "↗", vertical_push: "↑", horizontal_pull: "↙", vertical_pull: "↓", squat: "◇", hinge: "⌁", shoulder_abduction: "↔", shoulder_flexion: "⌃", anti_extension: "□", anti_rotation: "↻", anti_lateral_flexion: "◩", trunk_flexion: "⌒", rotation: "⟳", locomotion: "♥" }; return map[exercise.movementPattern] || "✦"; }

function supportsGrip(exercise) {
  return /引体|下拉|划船|pull.?up|pulldown|row/i.test(`${exercise.name || ""} ${exercise.canonicalNameEn || ""}`);
}

function inferredGrip(exercise) {
  const name = `${exercise.name || ""} ${exercise.canonicalNameEn || ""}`.toLowerCase();
  return {
    gripWidth: /宽|wide/.test(name) ? "wide" : /窄|close|narrow/.test(name) ? "close" : "medium",
    gripOrientation: /反握|underhand|supinated|chin.?up/.test(name) ? "supinated" : /对握|neutral/.test(name) ? "neutral" : "pronated",
  };
}

function gripMarkup(draft) {
  if (!supportsGrip(draft)) return "";
  return `<section class="section grip-panel"><div class="section-head"><h2>握法</h2><span class="label">选握距/握向自动匹配动作</span></div><div class="grip-row"><span>握距</span><div class="chip-row">${[["wide","宽距"],["medium","中距"],["close","窄距"]].map(([value,label]) => `<button class="chip ${draft.gripWidth === value ? "active" : ""}" data-grip-width="${value}">${label}</button>`).join("")}</div></div><div class="grip-row"><span>握向</span><div class="chip-row">${[["pronated","正握"],["supinated","反握"],["neutral","对握"]].map(([value,label]) => `<button class="chip ${draft.gripOrientation === value ? "active" : ""}" data-grip-orientation="${value}">${label}</button>`).join("")}</div></div></section>`;
}

function ensureSessionTimerStarted() {
  const timer = state.session.timer;
  if (timer.running || timer.elapsedMs) return false;
  const now = Date.now();
  if (!state.session.sets.length) state.session.startedAt = new Date(now).toISOString();
  timer.running = true; timer.startedAtMs = now;
  return true;
}

async function toggleSessionTimer() {
  const now = Date.now(), timer = state.session.timer;
  if (timer.running) {
    timer.elapsedMs = timerElapsedMs(state.session, now); timer.running = false; timer.startedAtMs = null;
  } else {
    if (!timer.elapsedMs && !state.session.sets.length) state.session.startedAt = new Date(now).toISOString();
    timer.running = true; timer.startedAtMs = now;
  }
  await persist(); render();
}

async function deleteSessionExercise(exerciseId) {
  const removed = state.session.sets.filter((set) => set.exerciseId === exerciseId);
  if (!removed.length) return;
  const exerciseName = removed[0].exerciseName, previousSession = state.session, previousDraft = state.draft;
  state.session = withoutExercise(state.session, exerciseId);
  if (state.draft?.exerciseId === exerciseId) state.draft = null;
  await persist();
  if (!state.session.sets.length || (state.screen === "entry" && !state.draft)) { state.screen = "home"; history.replaceState({ screen: "home" }, "", "#home"); }
  render();
  showToast(`已删除 ${exerciseName} 的 ${removed.length} 组`, "撤销", async () => { state.session = previousSession; state.draft = previousDraft; await persist(); render(); showToast("已恢复动作"); });
}

async function requestSessionReset() {
  if (!state.resetArmed) {
    state.resetArmed = true; render(); showToast("将清空本次训练，再点一次确认");
    clearTimeout(resetArmTimer); resetArmTimer = setTimeout(() => { state.resetArmed = false; if (["home", "summary"].includes(state.screen)) render(); }, 15000);
    return;
  }
  clearTimeout(resetArmTimer); state.session = createSession(); state.draft = null; state.selectedWatch = ""; state.watchCandidates = []; state.importing = false; state.resetArmed = false; state.screen = "home";
  history.replaceState({ screen: "home" }, "", "#home"); await persist(); render(); showToast("本次训练已重置，动作库和离线能力已保留");
}

function bindSessionManagement() {
  document.querySelectorAll("[data-delete-exercise]").forEach((button) => button.onclick = () => deleteSessionExercise(button.dataset.deleteExercise));
  $("#resetSession")?.addEventListener("click", requestSessionReset);
}

function sessionOverviewMarkup(activeId) {
  const groups = groupSets();
  if (!groups.size) return "";
  return `<section class="section session-overview"><div class="section-head"><h2>${localeText("本次训练", "This workout")}</h2><span class="label">${groups.size} ${localeText("个动作", "exercises")} · ${state.session.sets.length} ${localeText("组", "sets")}</span></div><div class="session-exercise-list">${[...groups.entries()].map(([id, sets]) => { const last = sets.at(-1); return `<article class="session-exercise ${id === activeId ? "active" : ""}"><button class="session-exercise-open" data-session-exercise="${escapeHTML(id)}"><span>${exerciseIcon(last)}</span><span>${exerciseLabel(last, true)}<small>${sets.length} ${localeText("组", "sets")} · ${last.weightValue}${last.weightUnit} × ${last.reps}</small></span></button><button class="session-exercise-delete" data-delete-exercise="${escapeHTML(id)}" aria-label="删除 ${escapeHTML(last.exerciseName)}">×</button></article>`; }).join("")}</div></section>`;
}

function render() {
  clearInterval(tickTimer); app.innerHTML = ""; bottomBar.innerHTML = "";
  if (state.screen === "picker") renderPicker(); else if (state.screen === "custom") renderCustomExercise(); else if (state.screen === "entry") renderEntry(); else if (state.screen === "summary") renderSummary(); else if (state.screen === "watch") renderWatch(); else if (state.screen === "cloud") renderCloud(); else if (state.screen === "history") renderHistory(); else if (state.screen === "recovery") renderRecovery(); else if (state.screen === "gym") renderGym(); else if (state.screen === "recommendation") renderRecommendation(); else renderHome();
  const activeTrainingScreen = ["home", "picker", "custom", "entry"].includes(state.screen);
  quickFinish.classList.toggle("hidden", !activeTrainingScreen || !state.session.sets.length);
  document.documentElement.style.setProperty("--topbar-h", `${document.querySelector(".topbar")?.offsetHeight || 76}px`);
  tickTimer = setInterval(updateClocks, 1000); updateClocks();
}


function recommendationMetaMarkup() {
  const snapshot = state.training.snapshot, stamp = snapshot?.recommendationGeneratedAt || snapshot?.generatedAt;
  const notice = recommendationFreshness(snapshot, navigator.onLine);
  return `<div class="recommendation-meta"><small>${stamp ? `生成于 ${formatTrainingDate(stamp, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}` : "等待 Mac 发布动态推荐"}</small>${notice ? `<p class="recommendation-warning">${escapeHTML(notice)}</p>` : ""}${state.training.error ? `<p class="recommendation-warning">${escapeHTML(state.training.error)}</p>` : ""}</div>`;
}

function recommendationListMarkup(values) {
  const items = Array.isArray(values) ? values : values ? [values] : [];
  return items.length ? `<ul>${items.map((item) => `<li>${escapeHTML(typeof item === "string" ? ({ wearable_metrics_are_context_not_training_clearance: "睡眠、心率和 HRV 只作参考，不能单独决定训练强度。", nutrition_not_used_without_logged_intake: "尚未记录的饮食不会按零摄入处理。", current_pain_and_fatigue_require_self_report: "训练前仍需根据当前疼痛和疲劳调整。" })[item] || item : item.message || item.reason || item.label || "")}</li>`).join("")}</ul>` : "";
}

function aiChoiceMarkup(snapshot) {
  const review = snapshot.aiReview || {}, request = snapshot.aiChoiceRequest;
  const pending = request?.pending || (request?.requestId && request.requestId !== review.appliedRequestId);
  const selected = pending ? request.choice : review.choice || "follow_hub";
  const rejected = request && review.choiceError?.requestId === request.requestId ? review.choiceError.message : "";
  const choices = Array.isArray(review.choices) ? review.choices : [];
  return choices.length ? `<form id="aiChoiceForm" class="custom-form"><div class="field"><label for="aiModelChoice">本次及后续训练复盘使用</label><select id="aiModelChoice">${choices.map(c=>`<option value="${escapeHTML(c.id)}" ${selected===c.id?"selected":""} ${c.available?"":"disabled"}>${escapeHTML(c.label)}${c.available?"":"（Mac 尚未登录）"}</option>`).join("")}</select></div><button class="secondary" type="submit" ${state.aiChoiceSaving?"disabled":""}>${state.aiChoiceSaving?"正在保存…":"保存模型选择"}</button><small>${rejected?escapeHTML(rejected):pending?"选择已保存，等待 Mac 接收后重新生成复盘。":"API 按调用计费；订阅选项使用已登录 ChatGPT 账号的 Codex 额度。"}</small></form>` : "";
}

async function submitAIChoice(event) {
  event.preventDefault();
  const choice = $("#aiModelChoice").value;
  if (!navigator.onLine) return showToast("请联网后保存模型选择；训练记录仍保存在本机。");
  if (!state.cloud.session) return navigate("cloud");
  state.aiChoiceSaving = true;
  try {
    const session = await ensureCloudSession();
    const request = await saveAIChoice(state.cloud.config, session, choice);
    if (state.training.snapshot) state.training.snapshot.aiChoiceRequest = {...request,pending:true};
    showToast("模型选择已保存，Mac 在线时会自动接收并生成复盘");
    await loadTrainingSnapshot({quiet:true});
  } catch (error) { showToast(error.message || "模型选择保存失败"); }
  finally { state.aiChoiceSaving=false; if (state.screen === "recommendation") render(); }
}

function renderRecommendation() {
  setScreenHeading("渐进训练建议");
  const snapshot = state.training.snapshot || {}, today = snapshot.today || {}, recommendation = snapshot.recommendation || {};
  const exercises = Array.isArray(today.exercises) ? today.exercises : [];
  app.innerHTML = `<section class="today-plan"><div class="section-head"><div><span class="label">${escapeHTML(today.readinessLabel || "基于已同步训练")}</span><h2>${escapeHTML(today.title || "等待下次训练建议")}</h2></div><button id="refreshRecommendation" ${state.training.busy ? "disabled" : ""}>${state.training.busy ? "更新中…" : "刷新"}</button></div>${recommendationMetaMarkup()}${recommendation.stage ? `<p>当前阶段：${escapeHTML(({ return_week_1: "第一周适应", return_week_2: "第二周适应", building: "逐步建立训练量", awaiting_configuration: "等待训练配置" })[recommendation.stage] || (typeof recommendation.stage === "string" ? recommendation.stage : recommendation.stage.label || ""))}</p>` : ""}${snapshot.recommendationNotice ? `<p>${escapeHTML(snapshot.recommendationNotice)}</p>` : ""}${recommendationListMarkup(today.reasoning)}${recommendationListMarkup(recommendation.reasons)}${recommendation.completedSessions != null ? `<small>已完成 ${escapeHTML(recommendation.completedSessions)} 次本阶段训练 · 计划每周 ${escapeHTML(recommendation.sessionsPerWeek || 3)} 次</small>` : ""}${recommendation.due?.nextAt ? `<p>下一次安排参考：${formatTrainingDate(recommendation.due.nextAt, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>` : ""}</section>
    ${exercises.map((item) => {
      const previous = lookupExerciseDefault(snapshot.exerciseDefaults, item.exerciseId);
      const last = item.lastParameters?.sets?.at(-1);
      const previousText = last ? `上次 ${formatTrainingDate(item.lastParameters.usedAt, { month: "numeric", day: "numeric" })} · ${last.weight_value}${last.weight_unit || "kg"} × ${last.reps} 次（最后一组）` : previous ? `上次 ${formatTrainingDate(previous.usedAt, { month: "numeric", day: "numeric" })} · ${previous.weightValue}${previous.weightUnit || "kg"} × ${previous.reps} 次（最近最大组，仅作参考）` : "尚无该动作记录，从轻重量熟悉动作开始。";
      const weight = item.targetWeightKg ?? item.targetWeight;
      const weightText = weight != null ? typeof weight === "object" ? `${weight.value ?? weight.weightValue ?? ""}${weight.unit || weight.weightUnit || "kg"}` : `${weight}${item.targetWeightUnit || item.weightUnit || "kg"}` : "先选能稳定完成的重量";
      return `<section class="section recommendation-exercise"><h2>${escapeHTML(item.name || item.exerciseId)}</h2><strong>${escapeHTML(item.sets ?? "—")} 组 · ${escapeHTML(item.minReps ?? "—")}–${escapeHTML(item.maxReps ?? "—")} 次${item.targetRir != null ? ` · 保留 ${escapeHTML(Array.isArray(item.targetRir) ? item.targetRir.join("–") : item.targetRir)} 次余力` : ""}</strong><p>建议重量：${escapeHTML(weightText)}${item.targetLoadMode ? ` · ${escapeHTML(LOAD_LABELS[item.targetLoadMode] || item.targetLoadMode)}` : ""}${item.targetExecutionMode === "unilateral" ? " · 单侧" : ""}</p><small>${escapeHTML(previousText)}</small>${item.restSeconds ? `<small>组间休息 ${escapeHTML(item.restSeconds)} 秒</small>` : ""}${item.progressionRule || item.progression ? `<p>${escapeHTML(item.progressionRule || item.progression)}</p>` : ""}${recommendationListMarkup(item.reason || item.reasons || item.reasoning)}</section>`;
    }).join("")}
    ${snapshot.aiReview ? `<section class="section"><div class="section-head"><h2>AI 训练复盘</h2><span class="label">${snapshot.aiReview.billing === "subscription" ? "ChatGPT 订阅" : "API 模型"}</span></div>${aiChoiceMarkup(snapshot)}<small>当前生效：${escapeHTML(snapshot.aiReview.selectedProvider || "")} / ${escapeHTML(snapshot.aiReview.selectedModel || "")}</small><p>${snapshot.aiReview.status === "updating" ? "正在生成新的复盘，稍后自动更新。" : snapshot.aiReview.status === "retry_pending" ? "AI 暂时不可用，稍后重试；日常训练建议仍按规则更新。" : snapshot.aiReview.status === "rules_only" ? "API Hub 当前选择规则模式，AI 复盘已停用。" : snapshot.aiReview.status === "unconfigured" ? "请先在 Mac 的 API Hub 配置可用模型。" : "新增训练后及每周自动复盘。"}</p>${snapshot.aiReview.text ? `<small>复盘模型：${escapeHTML(snapshot.aiReview.model)} · ${formatTrainingDate(snapshot.aiReview.generatedAt, {month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"})}${snapshot.aiReview.stale ? " · 已有变化，等待更新" : ""}</small><div class="ai-review-text">${escapeHTML(snapshot.aiReview.text)}</div>` : ""}<p class="muted">AI 建议供你判断；重大计划调整须由你确认。可以在这里选择已配置的 API 模型或 ChatGPT 订阅；Mac 在线时自动生效。</p></section>` : ""}
    <section class="section"><h2>如何渐进</h2><p>所有工作组达到次数上限、动作稳定且仍保留目标余力，连续两次后才增加最小可用重量。不要同时加重量和加组；若恢复或表现变差，保持或减少本次剂量。</p>${recommendationListMarkup(recommendation.progressionRules)}${(recommendation.recoveryInputGaps || recommendation.inputGaps)?.length ? `<h3>仍待补充的数据</h3>${recommendationListMarkup(recommendation.recoveryInputGaps || recommendation.inputGaps)}` : ""}</section>`;
  bottomBar.innerHTML = `<button class="secondary" id="recommendationHome">返回训练</button><button class="primary" id="useRecommendation" ${exercises.length ? "" : "disabled"}>选择推荐动作</button>`;
  $("#recommendationHome").onclick = () => navigate("home");
  $("#useRecommendation").onclick = () => navigate("picker", { pickerPresetKey: "bodyos_today" });
  $("#refreshRecommendation").onclick = () => loadTrainingSnapshot();
  $("#aiChoiceForm")?.addEventListener("submit", submitAIChoice);
}

const RECOVERY_STATUS = {
  recovering: ["恢复中（<48 小时）", "Recovering (<48 h)", "warn"], ready: ["已满 48 小时，可训练", "48 h passed, ready", "good"],
  detrain: ["超过 4 周 · 进入停训区", "4+ weeks · detraining zone", "bad"], never: ["暂无记录", "No data", "muted"],
};
function renderRecovery() {
  setScreenHeading(localeText("恢复规划", "Recovery plan"));
  const plan = recoveryPlan(state.training.snapshot, { now: Date.now() });
  const fmt = (ms, opts) => formatTrainingDate(new Date(ms).toISOString(), opts || { month: "numeric", day: "numeric", weekday: "short" }, state.locale === "en" ? "en-US" : "zh-CN");
  const stamp = { month: "numeric", day: "numeric", weekday: "short", hour: "numeric", minute: "2-digit" };
  const label = (key) => SPLIT_LABELS[key][state.locale === "en" ? "en" : "zh"];
  const short = (key) => label(key).split(/[（(]/)[0];
  const hasData = plan.sessions28 > 0 || plan.groups.some((g) => g.lastMs);
  const cards = plan.groups.map((g) => {
    const [zh, en, tone] = RECOVERY_STATUS[g.status];
    const when = g.status === "recovering" ? localeText(`${fmt(g.startMs, stamp)} 起可再练（满 48 小时）`, `Ready from ${fmt(g.startMs, stamp)} (48 h)`)
      : g.lastMs ? localeText(`上次 ${fmt(g.lastMs)}（${g.daysSince} 天前，${g.lastSets} 组）`, `Last ${fmt(g.lastMs)} (${g.daysSince} d ago, ${g.lastSets} sets)`) : localeText("还没有该日的训练记录", "No sessions for this day yet");
    const volume = localeText(`近 7 天 ${g.weekSets} 组 / ACSM 目标约 ${RECOVERY.weeklySetsTarget}${g.weekSetsGap ? `，还差 ${g.weekSetsGap}` : " ✓"}`, `7-day sets ${g.weekSets} / ACSM target ~${RECOVERY.weeklySetsTarget}${g.weekSetsGap ? `, ${g.weekSetsGap} short` : " ✓"}`);
    return `<section class="recovery-card ${tone}"><div class="row"><h3>${label(g.key)}</h3><span class="recovery-pill ${tone}">${localeText(zh, en)}</span></div><p>${when}</p><small>${localeText(`近 7 天练了 ${g.weekSessions} 次 / ACSM 建议每肌群每周 ≥${RECOVERY.weeklyFrequencyTarget}`, `${g.weekSessions} session(s) in 7 days / ACSM: ≥${RECOVERY.weeklyFrequencyTarget} per week`)} · ${volume} · ${localeText(`4 周均 ${g.avgWeekSets} 组/周`, `4-wk avg ${g.avgWeekSets} sets/wk`)}</small></section>`;
  }).join("");
  const next = plan.next;
  const lazy = next.idleDays >= 4;
  const nextText = !hasData ? localeText("先记录几次训练，这里会按你的实际训练量计算。", "Log a few sessions and this page will use your real volume.")
    : next.readyNow ? localeText(`轮到${short(next.key)}，距上次已过 48 小时，可以练。${lazy ? `已经 ${next.idleDays} 天没练了，别再拖——每多拖一天，每个肌群的每周频率就更低。` : ""}`, `${short(next.key)} is next and the 48 h gap has passed — go.${lazy ? ` ${next.idleDays} days since your last session; every extra day lowers each muscle's weekly frequency.` : ""}`)
    : localeText(`轮到${short(next.key)}，最早 ${fmt(next.earliestMs, stamp)}（距上次满 48 小时）。`, `${short(next.key)} is next, earliest ${fmt(next.earliestMs, stamp)} (48 h after the last session).`);
  const forecast = plan.forecast.map((f) => `<div class="forecast-day ${f.group ? "on" : ""}"><small>${fmt(f.dayMs, { weekday: "short" })}</small><strong>${f.group ? short(f.group) : "·"}</strong><small>${fmt(f.dayMs, { month: "numeric", day: "numeric" })}</small></div>`).join("");
  const freq = plan.perGroupFrequency;
  const freqText = localeText(`你的计划每周 ${plan.minPace}–${plan.maxPace} 次、胸→背→腿轮换；按近 4 周节奏取 ${plan.pace} 次/周，每个肌群约 ${freq} 次/周。ACSM 2026 建议每个主要肌群每周至少 2 次；但 2019 年 25 项研究的 meta 分析发现，周组数相同时每周 1 次与多次的增肌没有显著差别，所以对你更要紧的是每周组数能不能到约 10 组。`, `Your plan is ${plan.minPace}–${plan.maxPace} sessions/week in a chest→back→legs rotation; at ${plan.pace}/week each muscle gets ~${freq}×/week. ACSM 2026 recommends at least 2× per major muscle per week, but a 2019 meta-analysis of 25 studies found no significant difference between frequencies when weekly sets are equal — so what matters more is reaching ~10 sets per muscle per week.`);
  const sources = plan.sources.map((item) => `<li>${item.url ? `<a class="link" href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${escapeHTML(item.label)}</a>` : escapeHTML(item.label)}<small> — ${escapeHTML(item.use)}</small></li>`).join("");
  app.innerHTML = `<section class="hero"><div class="label">${localeText("胸 / 背 / 腿 · 恢复与超量恢复", "Chest / Back / Legs · recovery")}</div><h2 class="recovery-next">${nextText}</h2><p class="muted">${freqText}</p>${plan.fromBodyOs ? `<p class="muted">${localeText("窗口由 Body.OS 按正式三分化计划计算并发布。", "Windows computed and published by Body.OS from the formal three-split plan.")}</p>` : ""}${plan.usedDayPlans ? "" : `<p class="muted">${localeText("尚未收到 Body.OS 发布的三分化计划，动作暂按名称归入胸/背/腿日。", "No published three-split plan yet; exercises are assigned by name.")}</p>`}</section>
  <section class="section"><div class="section-head"><h2>${localeText("各训练日状态", "Day status")}</h2></div><div class="card-list">${cards}</div></section>
  <section class="section"><div class="section-head"><h2>${localeText("未来 7 天排布", "Next 7 days")}</h2></div><div class="forecast-row">${forecast}</div><p class="muted">${localeText(`严格按胸→背→腿轮换，隔日一练（满足 48 小时），每周最多 ${plan.pace} 次；偷懒后重新打开本页会自动顺延。`, `Strict chest→back→legs rotation, every other day (≥48 h), at most ${plan.pace}/week; skipped days roll forward.`)}</p></section>
  <details class="detail-panel"><summary>${localeText("规则与出处", "Rules & sources")}</summary><div class="detail-body"><p>${localeText(`这里只用有出处的阈值：训练后满 48 小时可再练（你自己三分化计划里的间隔）；每个肌群每周至少 2 次（ACSM 2026 的建议；Schoenfeld 2019 发现周组数相同时频率没有显著影响）、每周约 10 组（ACSM 2026；Schoenfeld 2017：组数越多增肌越多）；超过 4 周进入停训区（Mujika & Padilla 2000：4 周内力量大体保留；Izquierdo 2007：完全停训 4 周最大力量下降 6–9%）。文献没有给出个人化的“超量恢复峰值”，所以页面不再标注“最佳窗口”，只告诉你已满 48 小时，以及每周频率、组数离 ACSM 目标还差多少。`, `Only sourced thresholds are used: ready 48 h after a session (the gap in your own three-split plan); each muscle at least twice a week (an ACSM 2026 recommendation; Schoenfeld 2019 finds no significant frequency effect at equal weekly sets) and ~10 sets a week (ACSM 2026; Schoenfeld 2017: more sets, more growth); beyond 4 weeks is the detraining zone (Mujika & Padilla 2000: strength largely retained within 4 weeks; Izquierdo 2007: −6…−9% max strength after 4 weeks of complete cessation). No source gives an individual supercompensation peak, so no "ideal window" is shown — only that 48 h have passed and how far weekly frequency and sets are from the ACSM targets.`)}</p><ul>${sources}</ul></div></details>`;
  bottomBar.innerHTML = `<button class="secondary" id="recoveryBack">${localeText("返回训练", "Back")}</button><button class="primary" id="recoveryStart">${localeText("开始训练", "Start training")}</button>`;
  $("#recoveryBack").onclick = () => navigate("home"); $("#recoveryStart").onclick = () => navigate("picker", { pickerPresetKey: "bodyos_today" });
}
function renderHome() {
  setScreenHeading("训练中", false); const summary = sessionSummary(state.session); const recentIds = [...new Set(state.session.sets.map((s) => s.exerciseId))].reverse(); const hasSessionData = summary.setCount > 0 || timerElapsedMs(state.session) > 0; const today = state.training.snapshot?.today; const historyCount = state.training.snapshot?.workoutHistory?.length || 0;
  app.innerHTML = `<section class="hero"><div class="hero-row"><div><div class="label">训练计时 · ${state.session.timer.running ? "进行中" : "已暂停"}</div><div class="timer" data-elapsed>${formatClock(elapsed())}</div></div><button class="timer-toggle ${state.session.timer.running ? "running" : ""}" id="sessionTimerToggle">${state.session.timer.running ? "Ⅱ 暂停" : "▶ 开始"}</button></div><div class="metrics"><div class="metric"><span class="label">动作</span><strong>${summary.exerciseCount}</strong></div><div class="metric"><span class="label">组数</span><strong>${summary.setCount}</strong></div><div class="metric"><span class="label">训练量</span><strong>${summary.volume}</strong><small>kg</small></div></div></section>
  ${today?.exercises?.length ? `<section class="today-plan"><div class="section-head"><div><span class="label">BODY.OS 下次训练 · ${escapeHTML(today.readinessLabel || "已同步")}</span><h2>${escapeHTML(today.title || "下次训练建议")}</h2></div><button id="openTodayPlan">查看建议</button></div><div class="today-plan-list">${today.exercises.map((item) => `<span><strong>${escapeHTML(item.name || item.exerciseId)}</strong><small>${item.sets || "—"} 组${item.minReps || item.maxReps ? ` · ${item.minReps || "?"}–${item.maxReps || "?"} 次` : ""}</small></span>`).join("")}</div>${recommendationMetaMarkup()}${today.reasoning?.[0] ? `<p>${escapeHTML(today.reasoning[0])}</p>` : ""}</section>` : `<section class="sync-nudge"><strong>${state.training.busy ? "正在同步训练数据…" : historyCount ? "训练数据已连接" : "连接 Body.OS 训练数据"}</strong><span>${state.training.error ? escapeHTML(state.training.error) : historyCount ? `已同步 ${historyCount} 次历史训练；选择动作时会带入最近参数。` : "登录后可同步训练历史和最近参数。"}</span><button id="openCloud">${historyCount ? "同步" : "连接"}</button></section>`}
  <button type="button" class="recovery-entry" id="openGym"><strong>${localeText("健身房与器械", "Gym & machines")} · ${escapeHTML(activeGym(state.gym).name)}</strong><span>${localeText(`${Object.keys(state.gym.machines?.[activeGym(state.gym).id] || {}).length} 台器械已设滑轮传动比${activeGym(state.gym).location ? " · 已定位" : " · 未定位"}`, "Pulley ratios & location")}</span><i>›</i></button>
  <button type="button" class="recovery-entry" id="openRecovery"><strong>${localeText("恢复规划", "Recovery plan")}</strong><span>${localeText("推/拉/腿 超量恢复窗口 · 今天该练什么", "Supercompensation windows · what to train today")}</span><i>›</i></button>
  <section class="section"><div class="section-head"><h2>${recentIds.length ? "继续记录" : "准备开始"}</h2><div class="section-actions"><button id="browseAll">动作库</button>${hasSessionData ? `<button class="danger-link ${state.resetArmed ? "armed" : ""}" id="resetSession">${state.resetArmed ? "确认重置" : "重置"}</button>` : ""}</div></div><div class="card-list">${recentIds.length ? recentIds.slice(0, 4).map((id) => exerciseCard(state.exercises.find((x) => x.id === id) || fromSet(id))).join("") : `<div class="empty">选择第一个标准动作。之后每组可一键复用上一组数据。</div>`}</div></section>`;
  bottomBar.innerHTML = `<button class="secondary" id="history">${historyCount ? `历史 ${historyCount}` : "训练历史"}</button><button class="secondary" id="finish" ${summary.setCount ? "" : "disabled"}>结束训练</button><button class="primary" id="choose">＋ 选择动作</button>`;
  $("#sessionTimerToggle").onclick = toggleSessionTimer; $("#choose").onclick = $("#browseAll").onclick = () => navigate("picker", { pickerPresetKey: "" }); $("#finish").onclick = finishSession; $("#history").onclick = () => state.training.snapshot ? navigate("history") : navigate("cloud"); $("#openTodayPlan")?.addEventListener("click", () => navigate("recommendation")); $("#openCloud")?.addEventListener("click", () => navigate("cloud")); $("#openRecovery").onclick = () => navigate("recovery"); $("#openGym").onclick = () => navigate("gym"); bindExerciseCards(); bindSessionManagement();
}

function fromSet(id) { const set = state.session.sets.find((x) => x.exerciseId === id); return { ...set, id, name: set.exerciseName }; }
function alternativesMarkup(exercise, { inline = false } = {}) {
  const counts = exerciseHistorySessionCounts(state.training.snapshot);
  const items = exerciseAlternatives(exercise, state.exercises, { historyCounts: counts, targets: state.muscleTargets || {} });
  if (!items.length) return "";
  const body = items.map((item) => `<button type="button" class="alt-item" data-exercise="${escapeHTML(item.id)}"><strong>${escapeHTML(state.locale === "en" ? (item.canonicalNameEn || item.name) : item.name)}</strong><small>${escapeHTML(item.equipment || "")} · ${escapeHTML(item.reason)}</small></button>`).join("");
  return `<details class="alt-panel ${inline ? "inline" : ""}"><summary>${localeText(`替代动作（器械不全时）· ${items.length}`, `Alternatives (if gear is missing) · ${items.length}`)}</summary><div class="alt-list">${body}</div></details>`;
}
function suggestionMarkup(suggestion) {
  if (!suggestion || suggestion.kind === "history") return "";
  const kg = suggestion.kg, src = GUIDANCE_SOURCES.filter((item) => item.url && suggestion.sourceIds?.includes(item.id)).map((item) => `<a class="link" href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${escapeHTML(item.label)}</a>`).join(" · ");
  let title, detail;
  if (suggestion.kind === "stale") { title = localeText(`建议起始重量 ${kg} kg × ${suggestion.reps}`, `Suggested start ${kg} kg × ${suggestion.reps}`); detail = localeText(`距上次 ${suggestion.days} 天；上次估算 1RM ${suggestion.e1rmKg} kg。超过 4 周没训练，不按百分比扣重量，改为目标 ${suggestion.reps} 次并留 ${suggestion.rir} 次余力起手（你计划里复训期的标准，Epley 反推）。`, `${suggestion.days} days since last time; last est. 1RM ${suggestion.e1rmKg} kg. Over 4 weeks off: no percentage cut, instead solved for ${suggestion.reps} reps with ${suggestion.rir} in reserve (your plan's return-stage standard, Epley).`); }
  else if (suggestion.kind === "cross") {
    const trendText = { up: ["持续上升", "rising"], flat: ["持平", "flat"], down: ["回落", "dipping"], unknown: ["记录不足", "few sessions"] };
    const list = suggestion.sources.map((item) => `${state.locale === "en" ? (item.canonicalNameEn || item.name) : item.name}（${localeText(`${item.days} 天前 · ${trendText[item.trend][0]}`, `${item.days} d ago · ${trendText[item.trend][1]}`)}）`).join("、");
    const how = suggestion.basis === "personal" ? localeText(`器械与自由重量之间按你自己的 ${suggestion.personalPairs} 组配对数据换算`, `free-weight↔machine converted from your own ${suggestion.personalPairs} paired lifts`) : localeText(`杠铃/哑铃按同样总重量对等（Heinecke 2021，预测总误差约 ${suggestion.errorPct}%）`, `barbell/dumbbell treated as equal at the same total load (Heinecke 2021, ~${suggestion.errorPct}% error)`);
    title = localeText(`推荐起点 ${kg} kg × ${suggestion.reps}（非实测）`, `Suggested start ${kg} kg × ${suggestion.reps} (not measured)`);
    detail = localeText(`你还没练过这个动作。依据你练过的：${list}。统一按总重量比较（哑铃每手重量×2），估算 1RM 约 ${suggestion.e1rmTotalKg} kg，${how}。按 ${suggestion.reps} 次、留 ${suggestion.rir} 次余力反推${suggestion.belowBar ? "，低于空杆，已取空杆 20 kg" : ""}。这只是起点，做完请记下真实重量。`, `You haven't done this lift. Based on: ${list}. Compared on total load (dumbbells ×2), est. 1RM ≈ ${suggestion.e1rmTotalKg} kg; ${how}. Solved for ${suggestion.reps} reps with ${suggestion.rir} in reserve${suggestion.belowBar ? "; below an empty bar, so 20 kg bar" : ""}. A starting point only — log what you actually lift.`);
  }
  else { title = localeText("无历史可参考", "No history to base a weight on"); detail = localeText(`先选一个能做 8–12 次、仍余 ${suggestion.rir} 次的重量（ACSM 新手区间），记录后下次会自动给出建议。`, `Pick a load you can lift 8–12 times with ${suggestion.rir} reps in reserve (ACSM novice range); the next visit will suggest from your log.`); }
  return `<div class="suggest-card"><em class="basis-pill">${localeText("推荐值 · 非实测", "Suggested · not measured")}</em><strong>${title}</strong><span>${detail}</span>${kg ? `<button type="button" id="applySuggestion">${localeText("采用建议重量", "Use suggested weight")}</button>` : ""}<small>${src}</small></div>`;
}
function exerciseCard(exercise, prescribedSets = 0) { if (!exercise) return ""; const count = state.session.sets.filter((s) => canonicalExerciseId(s.exerciseId) === exercise.id).length; const reference = exercise.reference || {}; const wgerUrl = safeExternalUrl(reference.wger?.videoUrl || reference.wger?.pageUrl, "wger"); const prescription = prescribedSets ? ` · ${localeText(`计划 ${prescribedSets} 组`, `${prescribedSets} planned sets`)}` : ""; const historyNote = exercise.pickerPass === "history" && exercise.historyCount ? ` · ${localeText(`${exercise.historyCount} 次记录`, `${exercise.historyCount} sessions`)}` : ""; const card = `<button class="exercise-card ${reference.gifUrl ? "has-media" : ""}" data-exercise="${escapeHTML(exercise.id)}"><span class="exercise-icon">${exerciseIcon(exercise)}</span><span>${exerciseLabel(exercise)}<small>${escapeHTML(exercise.equipment || localeText("标准动作", "Standard"))} · ${exercise.isWger || /^wger_[0-9a-f]{32}$/.test(exercise.id) ? localeText("重量口径按组确认", "Confirm load mode per set") : (LOAD_LABELS[exercise.loadMode] || localeText("重量", "Load"))}${prescription}${historyNote}${count ? ` · ${count} ${localeText("已完成组", "completed sets")}` : ""}</small>${reference.datasetId ? `<em class="reference-match">dataset ${escapeHTML(reference.datasetId)}${reference.wger ? ` · wger ${reference.wger.matchType === "exact" ? localeText("已匹配", "matched") : localeText("通用参考", "reference")}` : ""}</em>` : ""}</span><span class="chevron">›</span></button>`; const external = wgerUrl ? `<a class="exercise-reference-link" href="${escapeHTML(wgerUrl)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" aria-label="${escapeHTML(localeText(`在 wger 查看 ${exercise.name}`, `View ${exercise.canonicalNameEn || exercise.name} on wger`))}">↗</a>` : ""; return `<div class="exercise-block"><div class="exercise-card-wrap">${card}${external}${count ? `<button class="exercise-delete" data-delete-exercise="${escapeHTML(exercise.id)}" aria-label="删除 ${escapeHTML(exercise.name)}">×</button>` : ""}</div>${alternativesMarkup(exercise, { inline: true })}</div>`; }
function bindExerciseCards() { document.querySelectorAll("[data-exercise]").forEach((button) => button.onclick = () => openExercise(button.dataset.exercise)); }
function bindPickerAlphabet(az, hud, available) {
  if (!az) return;
  const jump = (letter) => {
    const target = pickerLetterTarget(letter, available);
    const node = document.querySelector(`[data-picker-letter="${target}"]`);
    if (!node) return;
    const offset = (document.querySelector(".topbar")?.getBoundingClientRect().height || 72) + 6;
    window.scrollTo({ top: Math.max(0, node.getBoundingClientRect().top + window.scrollY - offset), behavior: "auto" });
    az.querySelectorAll("[data-az]").forEach((button) => button.classList.toggle("active", button.dataset.az === target));
    if (hud) {
      hud.textContent = target;
      hud.classList.remove("hidden");
    }
  };
  const letterAt = (clientY) => {
    const buttons = [...az.querySelectorAll("[data-az]")];
    const rect = az.getBoundingClientRect();
    const index = Math.max(0, Math.min(buttons.length - 1, Math.floor(((clientY - rect.top) / Math.max(rect.height, 1)) * buttons.length)));
    return buttons[index]?.dataset.az || "";
  };
  const hideHud = () => hud?.classList.add("hidden");
  az.onpointerdown = (event) => {
    event.preventDefault();
    az.setPointerCapture?.(event.pointerId);
    jump(event.target.closest("[data-az]")?.dataset.az || letterAt(event.clientY));
  };
  az.onpointermove = (event) => {
    if (!az.hasPointerCapture?.(event.pointerId)) return;
    jump(letterAt(event.clientY));
  };
  az.onpointerup = hideHud;
  az.onpointercancel = hideHud;
}

function renderPicker() {
  setScreenHeading(localeText("选择动作", "Choose exercise"));
  app.innerHTML = `<section class="preset-guide" id="presetGuide"></section><div class="picker-actions"><input class="search" id="search" type="search" placeholder="${localeText("搜索动作、器械或英文名", "Search exercise, equipment or Chinese name")}" autocomplete="off" aria-label="搜索动作"><button class="custom-action" id="addCustom">＋ ${localeText("自定义", "Custom")}</button></div><div class="chip-row library-tiers" aria-label="动作库范围"><button class="chip" id="tierCommon">常用优先</button><button class="chip" id="tierWger">wger 全库</button></div><section class="category-guide"><div class="section-head"><h2>${localeText("按部位或完整组合选择", "Browse by body part or preset")}</h2><span class="label">${localeText("休息日自由安排", "Flexible rest days")}</span></div><div class="chip-row"><button class="chip active" data-filter="">${localeText("全部", "All")}</button><button class="chip" data-filter="chest">${localeText("胸", "Chest")}</button><button class="chip" data-filter="back">${localeText("背", "Back")}</button><button class="chip" data-filter="shoulders">${localeText("肩", "Shoulders")}</button><button class="chip" data-filter="core">${localeText("核心", "Core")}</button><button class="chip" data-filter="cardio">${localeText("有氧", "Cardio")}</button><button class="chip" data-filter="arms">${localeText("手臂", "Arms")}</button><button class="chip" data-filter="legs">${localeText("腿", "Legs")}</button></div></section><div class="picker-list-shell"><div class="card-list" id="exerciseList"></div><nav class="picker-az hidden" id="pickerAz" aria-label="${localeText("字母索引", "A to Z index")}"></nav><div class="picker-az-hud hidden" id="pickerAzHud" aria-hidden="true"></div></div><section id="wgerResults" class="section wger-results" aria-label="wger 全库搜索结果"></section><aside class="source-policy"><strong>${localeText("来源与隐私", "Sources & privacy")}</strong><span>${localeText("动图仅远程引用 exercise dataset；动作详情按来源显示。自定义器材照片保存在此设备；训练记录在登录后按云端同步设置上传。", "Animations are remote exercise-dataset references; guides come only from wger. Workout data stays in this browser's IndexedDB unless you export it.")}</span></aside>`;
    const list = $("#exerciseList"), search = $("#search"), guide = $("#presetGuide"), az = $("#pickerAz"), hud = $("#pickerAzHud");
  const wgerRoot = $("#wgerResults");
  search.value = pickerSearchState.query;
  let wgerOffset = pickerSearchState.offset, wgerDebounce = null, selectingWger = false, preferredExpanded = false;
  const paintWger = async (offset = pickerSearchState.offset) => {
    const paint = ++pickerPaint, term = search.value.trim();
    $("#tierCommon").classList.toggle("active", wgerPickerMode === "common");
    $("#tierWger").classList.toggle("active", wgerPickerMode === "all");
    if (!term && wgerPickerMode !== "all") {
      wgerRoot.innerHTML = `<div class="section-head"><h2>wger 完整动作库</h2><button type="button" id="browseWgerAll">浏览全库</button></div><p class="muted">输入中文或英文即可搜索完整目录；常用和自定义动作优先显示。说明与媒体按需读取。</p>`;
      $("#browseWgerAll").onclick = () => { wgerPickerMode = "all"; update(); };
      return;
    }
    wgerRoot.innerHTML = '<p role="status">正在读取动作名称索引…</p>';
    try {
      const catalog = await fullWgerLibrary.load();
      if (paint !== pickerPaint || !wgerRoot.isConnected) return;
      const page = searchWgerCatalog(catalog.items, term, {category: term ? "" : filter, offset});
      wgerOffset = offset; pickerSearchState.offset = offset;
      wgerRoot.innerHTML = `<div class="section-head"><h2>wger 全库 · ${catalog.count} 项</h2><span class="label">${page.total} 项匹配 · ${page.items.length ? offset + 1 : 0}–${offset + page.items.length}</span></div>
      <p class="muted">保留英文原名；中文检索名包含 wger 中文和辅助译名。每次最多显示 24 项，点选后再加载说明。目录快照：${escapeHTML(catalog.generatedAt?.slice(0,10) || "")}。</p>
      <div class="card-list">${page.items.map(item => `<button type="button" class="exercise-card" data-wger-exercise="${item.id}"><span class="exercise-icon">↗</span><span>${exerciseLabel({name:item.zh,canonicalNameEn:item.en})}<small>${escapeHTML(item.equipment || "wger 动作")} · ${item.zhSource === "wger" ? "官方中文" : "中文检索译名"}</small></span><span class="chevron">›</span></button>`).join("") || '<p class="muted">没有找到匹配动作。可换成英文关键词，或使用“＋自定义”保留器材照片。</p>'}</div>
      <div class="wger-pagination"><button type="button" id="wgerPrevious" ${offset ? "" : "disabled"}>上一页</button><button type="button" id="wgerNext" ${page.nextOffset == null ? "disabled" : ""}>下一页</button></div>`;
      $("#wgerPrevious").onclick = () => paintWger(Math.max(0, wgerOffset - 24)).then(() => wgerRoot.scrollIntoView({block:"start"}));
      $("#wgerNext").onclick = () => paintWger(page.nextOffset ?? wgerOffset).then(() => wgerRoot.scrollIntoView({block:"start"}));
      wgerRoot.querySelectorAll("[data-wger-exercise]").forEach(button => button.onclick = async () => {
        if (selectingWger) return;
        selectingWger = true; button.disabled = true;
        const original = button.innerHTML; button.innerHTML = "正在读取动作详情…";
        try {
          const item = await fullWgerLibrary.select(button.dataset.wgerExercise);
          if (!wgerRoot.isConnected || paint !== pickerPaint) return;
          const next = [...state.exercises.filter(x => x.id !== item.id), enrichExercise(item)];
          await DB.set("exercise-library", next);
          state.exercises = next; openExercise(item.id);
        } catch (error) { if (wgerRoot.isConnected) { button.innerHTML = original; button.disabled = false; showToast(error.message || "动作读取失败，可重试"); } }
        finally { selectingWger = false; }
      });
    } catch (error) {
      if (paint !== pickerPaint || !wgerRoot.isConnected) return;
      wgerRoot.innerHTML = `<p role="status">${escapeHTML(error.message || "完整目录暂时不可用")}</p><button id="wgerRetry" type="button">重新读取全库</button>`;
      $("#wgerRetry").onclick = () => paintWger(offset);
    }
  };
  const today = state.training.snapshot?.today;
  const remotePreset = today?.exercises?.length ? { key: "bodyos_today", group: "", title: today.title || "Body.OS 下次训练", titleEn: today.title || "Body.OS next workout", note: `${today.exercises.reduce((sum, item) => sum + Number(item.sets || 0), 0)} 组 · ${today.readinessLabel || "已同步"}`, ids: today.exercises.map((item) => canonicalExerciseId(item.exerciseId)), sets: Object.fromEntries(today.exercises.map((item) => [canonicalExerciseId(item.exerciseId), Number(item.sets || 0)])) } : null;
  const dayPresets = (state.training.snapshot?.dayPlans?.length ? state.training.snapshot.dayPlans : DEFAULT_DAY_PLANS).map((day) => ({
    key: `bodyos_day_${day.rotationKey}`, group: "", title: ({ chest: "胸日", back: "背日", legs: "腿日" })[day.rotationKey] || day.title,
    note: `${day.exercises.length} 个动作 · ${day.exercises.reduce((sum, item) => sum + Number(item.sets || 0), 0)} 组${day.rotationKey === today?.rotationKey ? " · 当前推荐" : ""}`,
    ids: day.exercises.map((item) => canonicalExerciseId(item.exerciseId)),
    sets: Object.fromEntries(day.exercises.map((item) => [canonicalExerciseId(item.exerciseId), Number(item.sets || 0)])), day,
  }));
  const presets = [...dayPresets, ...(remotePreset && !dayPresets.some((preset) => preset.day.rotationKey === today?.rotationKey) ? [remotePreset] : [])];
  let filter = pickerSearchState.filter, activePresetKey = state.pickerPresetKey || "";
  const update = () => {
    document.querySelectorAll("[data-filter]").forEach(chip => chip.classList.toggle("active", chip.dataset.filter === filter));
    const relevant = presets.filter((preset) => preset.key === "bodyos_today" || !filter || preset.group === filter);
    const dayCards = dayPresets.map((preset) => `<button type="button" class="preset-card ${activePresetKey === preset.key || activePresetKey === "bodyos_today" && preset.day.rotationKey === today?.rotationKey ? "active" : ""}" data-preset="${preset.key}"><strong>${escapeHTML(preset.title)}</strong><small>${escapeHTML(preset.note)}</small></button>`).join("");
    const generic = relevant.filter((preset) => !preset.day);
    guide.innerHTML = (dayCards ? `<div class="split-day-row" aria-label="正式胸背腿计划">${dayCards}</div>` : "") + (generic.length ? `<div class="section-head"><h2>${localeText("动态推荐与通用模板", "Recommendations & templates")}</h2><span class="label">${localeText("点击后只看该组合动作", "Tap to filter the preset")}</span></div><div class="preset-row">${generic.map((preset) => `<button class="preset-card ${activePresetKey === preset.key ? "active" : ""}" data-preset="${preset.key}"><strong>${localeText(preset.title, preset.titleEn || preset.title)}</strong><small>${localeText(preset.note, preset.noteEn || preset.note)}</small><em>${preset.ids.length} ${localeText("个动作", "exercises")}</em></button>`).join("")}</div>` : "");
    guide.querySelectorAll("[data-preset]").forEach((button) => button.onclick = () => { const preset = presets.find((item) => item.key === button.dataset.preset); activePresetKey = activePresetKey === preset?.key ? "" : (preset?.key || ""); state.pickerPresetKey = activePresetKey; if (preset?.group) { filter = preset.group; pickerSearchState.filter = filter; pickerSearchState.offset = 0; document.querySelectorAll("[data-filter]").forEach((chip) => chip.classList.toggle("active", chip.dataset.filter === filter)); } update(); });
    const preset = presets.find((item) => item.key === activePresetKey) || (activePresetKey === "bodyos_today" ? dayPresets.find((item) => item.day.rotationKey === today?.rotationKey) : null), allowedIds = preset ? new Set(preset.ids) : null;
    const term = search.value.trim().toLowerCase(), words = term.split(/\s+/).filter(Boolean);
    const matches = state.exercises.filter((x) => (term || (allowedIds ? allowedIds.has(x.id) : (!filter || exerciseCategory(x) === filter))) && (x.isWger || /^wger_[0-9a-f]{32}$/.test(x.id) ? searchWgerCatalog([x], term).total > 0 : exerciseSearchMatches(x, term)));
    guide.hidden = Boolean(term) || wgerPickerMode === "all";
    if (wgerPickerMode === "all") {
      list.innerHTML = ""; az?.classList.add("hidden");
    } else if (!matches.length) {
      list.innerHTML = `<div class="empty">常用库暂无匹配，下面继续搜索 wger 完整动作库。</div>`;
      az?.classList.add("hidden");
    } else if (term) {
      const preferred = rankPickerExercises(matches, state.training.snapshot, {repeatCatalog:false});
      const visible = preferredExpanded ? preferred : preferred.slice(0,5);
      list.innerHTML = `<div class="picker-section-label">常用与自选匹配 · ${preferred.length} 项</div>${visible.map(exercise => exerciseCard(exercise,0)).join("")}${visible.length < preferred.length ? `<button type="button" class="secondary" id="expandPreferred">展开其余 ${preferred.length-visible.length} 项常用匹配</button>` : ""}`;
      $("#expandPreferred")?.addEventListener("click", () => {preferredExpanded=true;update();});
      az?.classList.add("hidden");
    } else if (preset && !term) {
      matches.sort((left, right) => preset.ids.indexOf(left.id) - preset.ids.indexOf(right.id));
      list.innerHTML = matches.map((exercise) => exerciseCard(exercise, preset?.sets?.[exercise.id] || 0)).join("");
      az?.classList.add("hidden");
    } else {
      const ranked = rankPickerExercises(matches, state.training.snapshot);
      const history = ranked.filter((item) => item.pickerPass === "history");
      const groups = groupPickerCatalogByLetter(ranked.filter((item) => item.pickerPass === "catalog"));
      const available = new Set(groups.map((group) => group.letter));
      list.innerHTML = `${history.length ? `<div class="picker-section-label">${localeText("常练动作 · 按记录次数", "Logged · most sessions first")}</div>${history.map((exercise) => exerciseCard(exercise, 0)).join("")}` : ""}<div class="picker-section-label">${localeText("常用与自选动作 · A–Z", "Preferred & selected · A–Z")}</div>${groups.map((group) => `<div class="picker-letter-head" id="picker-letter-${group.letter === "#" ? "other" : group.letter}" data-picker-letter="${group.letter}">${group.letter}</div>${group.exercises.map((exercise) => exerciseCard(exercise, 0)).join("")}`).join("")}`;
      az.classList.remove("hidden");
      az.innerHTML = PICKER_ALPHABET.map((letter) => `<button type="button" data-az="${letter}" class="${available.has(letter) ? "" : "empty"}" aria-label="${letter}">${letter}</button>`).join("");
      bindPickerAlphabet(az, hud, available);
    }
    bindExerciseCards(); bindSessionManagement();
    clearTimeout(wgerDebounce);
    ++pickerPaint;
    if (term) wgerDebounce = setTimeout(() => paintWger(), 180);
    else paintWger();
  };
  bottomBar.innerHTML = `<button class="secondary" id="pickerBack">${localeText("返回训练", "Back to workout")}</button><button class="secondary" id="pickerCloud">${localeText("云端同步", "Cloud sync")}</button>`;
  $("#pickerBack").onclick = navigateBack;
  $("#pickerCloud").onclick = () => navigate("cloud");
  $("#tierCommon").onclick = () => { wgerPickerMode = "common"; update(); };
  $("#tierWger").onclick = () => { wgerPickerMode = "all"; update(); };
  search.oninput = () => { pickerSearchState.query = search.value; pickerSearchState.offset = 0; preferredExpanded = false; update(); }; document.querySelectorAll("[data-filter]").forEach((chip) => chip.onclick = () => { document.querySelectorAll("[data-filter]").forEach((x) => x.classList.remove("active")); chip.classList.add("active"); filter = chip.dataset.filter; pickerSearchState.filter = filter; pickerSearchState.offset = 0; activePresetKey = ""; state.pickerPresetKey = ""; update(); }); $("#addCustom").onclick = () => { customEditingId = ""; customPhotoDraft = []; navigate("custom"); }; list.onclick = (event) => { const button = event.target.closest("[data-exercise]"); if (button) openExercise(button.dataset.exercise); }; update();
}


async function compactExercisePhoto(file) {
  if (!file.type.startsWith("image/") || file.size > 25 * 1024 * 1024) throw new Error("请选择不超过 25 MB 的图片");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const scale = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.8);
    if (!validExercisePhoto(data)) throw new Error("图片过大，请换一张图片");
    return data;
  } finally { URL.revokeObjectURL(url); }
}
function renderCustomExercise() {
  const existing = state.exercises.find(x => x.id === customEditingId && x.isCustom);
  setScreenHeading(localeText(existing ? "编辑自定义动作" : "自定义动作", existing ? "Edit custom exercise" : "Custom exercise"));
  app.innerHTML = `<section class="hero"><div class="label">下次按照片找到这台器材</div><p class="muted">名称、照片都可留空。照片保存在这台设备，下次选择动作时仍可对照查看。</p></section>
  <form id="customExerciseForm" class="section custom-form">
  <div class="field"><label for="customZh">动作名称（可选）</label><input id="customZh" maxlength="80" value="${escapeHTML(existing?.unnamed ? "" : existing?.name || "")}" placeholder="不知道名称也可以直接保存"></div>
  <div class="field"><label for="customEn">英文名称（可选）</label><input id="customEn" maxlength="120" value="${escapeHTML(existing?.canonicalNameEn || "")}" placeholder="例如：Supine Press"></div>
  <div class="field"><label for="customEquipment">器材备注（可选）</label><input id="customEquipment" maxlength="80" value="${escapeHTML(existing?.equipment || "")}" placeholder="例如：健身房靠窗第一台"></div>
  <div class="field"><label>器材照片（可选，最多 4 张）</label><div class="custom-photo-actions"><label class="photo-pick" for="customCamera" role="button" tabindex="0">📷 拍器材</label><label class="photo-pick" for="customPhotos" role="button" tabindex="0">＋ 选图片</label></div>
  <input id="customCamera" type="file" accept="image/*" capture="environment" class="hidden"><input id="customPhotos" type="file" accept="image/*" multiple class="hidden"><div id="customPhotoPreview" class="custom-photo-grid"></div><p id="customPhotoStatus" class="muted" role="status" aria-live="polite"></p></div>
  <div class="field"><label for="customLoad">默认重量口径</label><select id="customLoad"><option value="total">总重量</option><option value="per_side">每侧配重（双侧同时）</option><option value="per_limb">单侧／每只哑铃</option><option value="assistance">辅助重量</option></select></div>
  <div class="field"><label for="customPattern">动作分类（可选）</label><select id="customPattern">${[["other","未分类"],["horizontal_push","胸／水平推"],["horizontal_pull","背／水平拉"],["vertical_push","肩／垂直推"],["vertical_pull","背／垂直拉"],["elbow_extension","手臂／臂屈伸"],["elbow_flexion","手臂／弯举"],["squat","腿／深蹲"],["hinge","腿／髋铰链"]].map(([v,n]) => `<option value="${v}">${n}</option>`).join("")}</select></div></form>`;
  $("#customLoad").value = existing?.loadMode || "total"; $("#customPattern").value = existing?.movementPattern || "other";
  bottomBar.innerHTML = `<button class="secondary" id="cancelCustom">取消</button><button class="primary" id="saveCustom">${existing ? "保存修改" : "保存并选择"}</button>`;
  const preview = () => {
    $("#customPhotoPreview").innerHTML = customPhotoDraft.map((photo, i) => `<div><img src="${escapeHTML(photo)}" alt="器材照片 ${i+1}"><button type="button" data-remove-photo="${i}" aria-label="移除照片 ${i+1}">×</button></div>`).join("");
    $("#customPhotoPreview").querySelectorAll("[data-remove-photo]").forEach(button => button.onclick = () => { customPhotoDraft.splice(Number(button.dataset.removePhoto), 1); preview(); });
  };
  document.querySelectorAll(".photo-pick").forEach(label => label.onkeydown = event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); document.getElementById(label.htmlFor).click(); } });
  const customForm = $("#customExerciseForm");
  let readingPhotos = false;
  const readPhotos = async event => {
    if (readingPhotos) return;
    readingPhotos = true; $("#saveCustom").disabled = true; $("#customCamera").disabled = true; $("#customPhotos").disabled = true;
    $("#customPhotoStatus").textContent = "正在保存照片…";
    try {
      const files = [...event.target.files];
      const available = 4 - customPhotoDraft.length;
      const photos = await Promise.all(files.slice(0, available).map(compactExercisePhoto));
      if ($("#customExerciseForm") !== customForm) return;
      customPhotoDraft.push(...photos); preview();
      $("#customPhotoStatus").textContent = files.length > available ? "最多保留 4 张照片" : "照片已准备好，点击保存即可保留";
    } catch (error) { if ($("#customExerciseForm") === customForm) $("#customPhotoStatus").textContent = error.message || "这张图片无法预览，请选择其他图片"; }
    finally { readingPhotos = false; if ($("#customExerciseForm") === customForm) { $("#saveCustom").disabled = false; $("#customCamera").disabled = false; $("#customPhotos").disabled = false; } event.target.value = ""; }
  };
  $("#customCamera").onchange = readPhotos; $("#customPhotos").onchange = readPhotos; preview();
  $("#customExerciseForm").onsubmit = event => { event.preventDefault(); $("#saveCustom").click(); };
  $("#cancelCustom").onclick = () => navigate("picker");
  $("#saveCustom").onclick = async () => {
    if (readingPhotos) return;
    $("#saveCustom").disabled = true;
    const exercise = createCustomExercise({ ...existing, name: $("#customZh").value, canonicalNameEn: $("#customEn").value,
      equipment: $("#customEquipment").value, movementPattern: $("#customPattern").value, loadMode: $("#customLoad").value, photos: customPhotoDraft }, { id: existing?.id });
    const next = [...state.exercises.filter(x => x.id !== exercise.id), exercise];
    try {
      await DB.set("exercise-library", next);
      state.exercises = next; customEditingId = ""; customPhotoDraft = [];
      showToast("已保存，下次可按照片选择"); openExercise(exercise.id);
    } catch { $("#saveCustom").disabled = false; showToast("保存失败，请检查设备剩余空间后重试"); }
  };
}

function openExercise(id) {
  if (/^wger_[0-9a-f]{32}$/.test(id) && !state.exercises.find(x => x.id === id)?.reference) {
    const initialScreen = state.screen;
    fullWgerLibrary.select(id).then(async item => {
      const next = [...state.exercises.filter(x => x.id !== id), enrichExercise(item)];
      await DB.set("exercise-library", next); state.exercises = next;
      if (state.screen === initialScreen) openExercise(id);
    }).catch(error => showToast(error.message || "动作详情读取失败，可重新选择"));
    return;
  }
  const chosenDay = (state.training.snapshot?.dayPlans?.length ? state.training.snapshot.dayPlans : DEFAULT_DAY_PLANS).find((day) => state.pickerPresetKey === `bodyos_day_${day.rotationKey}`);
  if (chosenDay) { state.session.recommendationKey = chosenDay.key; persist(); }
  if (state.pickerPresetKey === "bodyos_today" && (state.training.snapshot?.recommendation?.rotationKey || state.training.snapshot?.recommendation?.key)) {
    state.session.recommendationKey = state.training.snapshot.today?.key || state.training.snapshot.recommendation.key || state.training.snapshot.recommendation.rotationKey;
    persist();
  }
  const exercise = state.exercises.find((x) => x.id === id) || fromSet(id); const previous = [...state.session.sets].reverse().find((x) => x.exerciseId === id);
  const grip = inferredGrip(exercise);
  const cached = lookupExerciseDefault(state.training.snapshot?.exerciseDefaults, id);
  state.editingSetIndex = -1; state.session.currentExerciseId = id; state.draft = previous
    ? nextSetDraft({ ...previous, photos: exercise.photos, reference: exercise.reference, restSeconds: defaultRest(previous) })
    : normalizeSet({ ...draftFromExerciseDefault(exercise, cached), photos: exercise.photos, reference: exercise.reference, ...(!cached ? grip : {}) });
  const rememberedMode = !previous ? state.recordingModes[canonicalExerciseId(id)] : "";
  if (rememberedMode && RECORDING_MODE_LABELS[rememberedMode]) state.draft = applyRecordingMode(state.draft, rememberedMode);
  state.draft.needsLoadModeConfirmation = /^wger_[0-9a-f]{32}$/.test(id) && !previous && !cached && !rememberedMode;
  state.suggestion = null;
  if (!previous) {
    state.suggestion = { exerciseId: id, ...suggestWeight({ exercise, snapshot: state.training.snapshot, catalog: state.exercises, targets: state.muscleTargets || {} }) };
    if (["stale", "cross"].includes(state.suggestion.kind) && !state.draft.needsLoadModeConfirmation) { state.draft.weightUnit = "kg"; state.draft.weightValue = state.suggestion.kg; }
  }
  const setting = machineSetting(state.gym, currentGymId(), id);
  if (setting) state.draft.pulleyRatio = setting.ratio;
  if (!previous && cached && normalizePulleyRatio(state.draft.pulleyRatio)) state.draft.weightValue = cached.stackWeightValue != null && cached.pulleyRatio === state.draft.pulleyRatio ? cached.stackWeightValue : stackForFinal(cached.weightValue);
  if (state.suggestion && ["stale", "cross"].includes(state.suggestion.kind) && !state.draft.needsLoadModeConfirmation && normalizePulleyRatio(state.draft.pulleyRatio)) state.draft.weightValue = stackForFinal(state.suggestion.kg);
  const autoStarted = ensureSessionTimerStarted();
  if (autoStarted) persist();
  navigate("entry");
  if (autoStarted) showToast(localeText("已自动开始训练计时", "Workout timer started"));
  refreshTrainingSnapshotForExercise();
}
function defaultRest() { return DEFAULT_REST_SECONDS; }

function editSessionSet(index) {
  const set = state.session.sets[index];
  if (!set) return;
  const exercise = state.exercises.find((item) => item.id === set.exerciseId) || fromSet(set.exerciseId);
  state.editReturn = { screen: state.screen === "entry" ? "entry" : "summary", draft: state.screen === "entry" && state.editingSetIndex < 0 ? state.draft : state.editReturn?.draft || null };
  state.editingSetIndex = index;
  state.draft = normalizeSet({ ...set, reference: exercise.reference });
  navigate("entry");
}

function leaveSetEditor() {
  const target = state.editReturn;
  state.editingSetIndex = -1; state.editReturn = null;
  if (target?.screen === "entry" && target.draft) { state.draft = target.draft; navigate("entry"); return; }
  state.draft = null; navigate(target?.screen || "summary");
}

async function deleteSessionSet(index) {
  const set = state.session.sets[index];
  if (!set) return;
  const previousSets = [...state.session.sets];
  state.session.sets.splice(index, 1);
  state.session.sync = { ...state.session.sync, supabaseDirty: Boolean(state.session.sync?.supabaseId) };
  await persist(); leaveSetEditor();
  showToast(`已删除 ${set.exerciseName} 的一组`, "撤销", async () => { state.session.sets = previousSets; await persist(); render(); showToast("已恢复这一组"); });
}

function applyGripVariant() {
  const targetId = gripVariantFor(state.draft.exerciseId, state.draft);
  const exercise = targetId && state.exercises.find((item) => item.id === targetId);
  if (exercise) {
    const unilateral = exercise.loadMode === "per_limb" && exercise.executionMode === "unilateral";
    state.draft = normalizeSet({ ...state.draft, exerciseId: exercise.id, exerciseName: exercise.name, canonicalNameEn: exercise.canonicalNameEn, equipment: exercise.equipment, movementPattern: exercise.movementPattern, loadMode: exercise.loadMode, executionMode: exercise.executionMode, sideCount: exercise.sideCount, side: unilateral ? "right" : "both", reference: exercise.reference, photos: exercise.photos });
    if (state.editingSetIndex < 0) state.session.currentExerciseId = exercise.id;
    state.suggestion = null;
    showToast(localeText(`已按握法匹配：${exercise.name}`, `Matched grip: ${exercise.canonicalNameEn || exercise.name}`));
  }
  renderEntry();
}

function currentGymId() { return state.session?.gymId || activeGym(state.gym).id; }
function gymById(id) { return state.gym.gyms.find((gym) => gym.id === id) || activeGym(state.gym); }
async function saveGymProfile() { state.gym = normalizeGymProfile(state.gym); await DB.set("gym-profile", state.gym); deriveTrainingSnapshot(); }
function deriveTrainingSnapshot() { if (state.training.raw === undefined) return; state.training.snapshot = applyFinalWeights(snapshotWithCoreFinishers(state.training.raw), state.gym); }
function stackForFinal(finalValue, ratio = state.draft?.pulleyRatio) { const r = normalizePulleyRatio(ratio); return r ? Math.round((Number(finalValue) / r) * 100) / 100 : Number(finalValue); }

function effectiveSuffix(set, prefix = "") {
  const ratio = normalizePulleyRatio(set?.pulleyRatio);
  if (ratio == null || ratio === 1) return "";
  return `${prefix}${localeText("最终", "final")} ${effectiveLoad(set.weightValue, ratio)}${set.weightUnit || "kg"}`;
}

function effectiveWeightMarkup(d, unit) {
  const ratio = normalizePulleyRatio(d.pulleyRatio);
  if (ratio == null) return supportsPulley(d) ? `<div class="effective-weight unset">⚠ ${localeText("未设置滑轮传动比，最终重量未知", "Pulley ratio not set")}</div>` : "";
  return `<div class="effective-weight">${localeText("最终重量", "Final")} <strong>${effectiveLoad(d.weightValue, ratio)} ${unit}</strong> · ${escapeHTML(pulleyLabel(ratio, state.locale))}</div>`;
}

function pulleyDiagram(kind) {
  const rope = kind === "movable"
    ? '<path d="M40 8V70A12 12 0 0 0 64 70V28A16 16 0 0 1 96 28V116" class="pd-rope"/><circle cx="52" cy="70" r="12" class="pd-pulley"/><line x1="52" y1="82" x2="52" y2="96" class="pd-link"/><circle cx="80" cy="28" r="16" class="pd-pulley"/><line x1="80" y1="8" x2="80" y2="12" class="pd-link"/><rect x="32" y="96" width="40" height="36" rx="4" class="pd-stack"/><line x1="86" y1="118" x2="106" y2="118" class="pd-handle"/><text x="14" y="112" class="pd-text">↑1</text><text x="104" y="104" class="pd-text pd-strong">↓2</text>'
    : '<path d="M54 96V28A16 16 0 0 1 86 28V114" class="pd-rope"/><circle cx="70" cy="28" r="16" class="pd-pulley"/><line x1="70" y1="8" x2="70" y2="12" class="pd-link"/><rect x="34" y="96" width="40" height="36" rx="4" class="pd-stack"/><line x1="76" y1="116" x2="96" y2="116" class="pd-handle"/><text x="14" y="112" class="pd-text">↑1</text><text x="96" y="104" class="pd-text pd-strong">↓1</text>';
  return `<svg class="pulley-diagram" viewBox="0 0 130 140" role="img" aria-label="${kind === "movable" ? "1:2 动滑轮示意图：手柄拉 2，配重升 1" : "1:1 定滑轮示意图：手柄拉 1，配重升 1"}"><line x1="6" y1="8" x2="124" y2="8" class="pd-ceiling"/>${rope}</svg>`;
}

function pulleyPanelMarkup(d, editing) {
  if (!supportsPulley(d) && normalizePulleyRatio(d.pulleyRatio) == null) return "";
  const ratio = normalizePulleyRatio(d.pulleyRatio), gym = gymById(currentGymId());
  const custom = ratio != null && !PULLEY_PRESETS.some((item) => item.ratio === ratio);
  return `<details class="section pulley-panel" ${ratio == null ? "open" : ""}><summary><span><strong>${localeText("滑轮传动比", "Pulley ratio")}</strong><small>${escapeHTML(gym.name)} · ${editing ? localeText("只改这一组", "this set only") : localeText("保存为这台器械的默认", "saved as this machine's default")}</small></span><em class="${ratio == null ? "unset" : ""}">${escapeHTML(pulleyLabel(ratio, state.locale))}</em></summary>
  <div class="pulley-options">${PULLEY_PRESETS.map((item) => `<button type="button" class="pulley-option ${ratio === item.ratio ? "active" : ""}" data-pulley-ratio="${item.ratio}">${pulleyDiagram(item.kind)}<strong>${localeText(item.label, item.labelEn)}</strong><small>${item.kind === "movable" ? localeText("手柄拉 2，配重升 1 · 最终 = 配重 × ½", "Handle 2, stack 1 · ×½") : localeText("手柄拉 1，配重升 1 · 最终 = 配重", "Handle 1, stack 1 · ×1")}</small></button>`).join("")}</div>
  <p class="pulley-tip">${localeText("快速判断：把手柄拉 20 cm，看配重升高多少——也升 20 cm 是 1:1；只升 10 cm 是 1:2。", "Quick test: pull the handle 20 cm. Stack rises 20 cm → 1:1; 10 cm → 1:2.")}</p>
  <div class="pulley-custom"><label for="pulleyCustom">${localeText("AI 分析后自己填（系数 = 手柄感受 ÷ 配重）", "Custom coefficient (handle ÷ stack)")}</label><div><input id="pulleyCustom" type="number" inputmode="decimal" min="0.05" max="4" step="0.05" placeholder="0.5" value="${custom ? ratio : ""}"><button type="button" id="pulleyCustomApply">${localeText("应用", "Apply")}</button></div></div>
  <div class="pulley-actions"><button type="button" id="copyPulleyPrompt">${localeText("复制给 AI 的问题", "Copy AI prompt")}</button>${ratio != null ? `<button type="button" id="pulleyClear" class="danger-link">${localeText("清除", "Clear")}</button>` : ""}</div></details>`;
}

async function setDraftPulley(value) {
  const ratio = normalizePulleyRatio(value);
  if (value !== null && ratio == null) return showToast(localeText("请输入 0.05–4 之间的系数", "Enter 0.05–4"));
  state.draft.pulleyRatio = ratio;
  if (state.editingSetIndex < 0) {
    state.gym = withMachineSetting(state.gym, currentGymId(), state.draft.exerciseId, { ratio, exerciseName: state.draft.exerciseName });
    await saveGymProfile();
  }
  renderEntry();
  showToast(ratio == null ? localeText("已清除传动比", "Ratio cleared") : `${pulleyLabel(ratio)} · ${localeText("最终", "final")} ${effectiveLoad(state.draft.weightValue, ratio)}${state.draft.weightUnit}`);
}

async function copyText(value, okMessage) {
  try { await navigator.clipboard.writeText(value); showToast(okMessage); }
  catch { if (legacyCopy(value)) showToast(okMessage); else showCopyFallback(value); }
}

function bindPulleyPanel() {
  document.querySelectorAll("[data-pulley-ratio]").forEach((button) => button.onclick = () => setDraftPulley(Number(button.dataset.pulleyRatio)));
  $("#pulleyCustomApply")?.addEventListener("click", () => setDraftPulley(Number($("#pulleyCustom").value)));
  $("#pulleyClear")?.addEventListener("click", () => setDraftPulley(null));
  $("#copyPulleyPrompt")?.addEventListener("click", () => copyText(pulleyAIPrompt({ gymName: gymById(currentGymId()).name, exerciseName: state.draft.exerciseName }), localeText("已复制，附上器械照片发给 AI", "Copied")));
}

function requestPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("此浏览器不支持定位"));
    navigator.geolocation.getCurrentPosition((pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy), at: new Date().toISOString() }),
      (error) => reject(new Error(error.code === 1 ? "定位权限被拒绝，可在浏览器设置中允许" : "定位失败，请到室外或稍后再试")), { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}

async function gymLocate(action) {
  if (state.gymBusy) return;
  state.gymBusy = true; render();
  try {
    const position = await requestPosition();
    if (action === "pin") {
      const id = activeGym(state.gym).id;
      state.gym.gyms = state.gym.gyms.map((gym) => gym.id === id ? { ...gym, location: position } : gym);
      showToast(`已保存 ${activeGym(state.gym).name} 的位置（精度约 ${position.accuracy} m）`);
    } else if (action === "match") {
      const hit = nearestGym(state.gym, position);
      if (hit) { state.gym.activeGymId = hit.gym.id; showToast(`已切换到 ${hit.gym.name}（约 ${hit.meters} m）`); }
      else showToast("附近 400 m 内没有已保存的健身房，可在下方新建");
    } else if (action === "create") {
      const name = ($("#newGymName")?.value || "").trim();
      if (!name) throw new Error("请先填写健身房名称");
      const id = `gym_${Date.now().toString(36)}`;
      state.gym.gyms = [...state.gym.gyms, { id, name, since: new Date().toISOString().slice(0, 10), location: position }];
      state.gym.activeGymId = id;
      showToast(`已新建并切换到 ${name}`);
    }
    await saveGymProfile();
  } catch (error) { showToast(error.message || "定位失败"); }
  state.gymBusy = false; render();
}

function renderGym() {
  setScreenHeading(localeText("健身房与器械", "Gym & machines"));
  const gym = activeGym(state.gym), machines = Object.entries(state.gym.machines?.[gym.id] || {});
  const loc = gym.location;
  app.innerHTML = `<section class="hero gym-hero"><div class="label">${localeText("当前健身房", "Current gym")}</div><h2>${escapeHTML(gym.name)}</h2><p class="muted">${gym.since ? `${localeText("自", "Since")} ${escapeHTML(gym.since)}` : ""}${gym.note ? ` · ${escapeHTML(gym.note)}` : ""}</p><p>${loc ? `📍 ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)} · ±${loc.accuracy} m · ${formatTrainingDate(loc.at, { month: "numeric", day: "numeric" })}` : localeText("📍 尚未定位", "📍 No location yet")}</p>
  <div class="gym-actions"><button type="button" id="gymPin" ${state.gymBusy ? "disabled" : ""}>${state.gymBusy ? "定位中…" : loc ? "重新获取位置" : "获取一次位置"}</button><button type="button" id="gymMatch" ${state.gymBusy ? "disabled" : ""}>按定位切换健身房</button></div></section>
  <section class="section"><div class="section-head"><h2>${localeText("滑轮传动比", "Pulley ratios")}</h2><span class="label">${machines.length} ${localeText("台已设置", "set")}</span></div>
  <div class="pulley-options compact">${PULLEY_PRESETS.map((item) => `<div class="pulley-option">${pulleyDiagram(item.kind)}<strong>${item.label}</strong><small>${item.kind === "movable" ? "手柄拉 2，配重升 1 · 最终 = 配重 × ½" : "手柄拉 1，配重升 1 · 最终 = 配重"}</small></div>`).join("")}</div>
  <div class="gym-machine-list">${machines.length ? machines.map(([key, item]) => `<article><span><strong>${escapeHTML(({ lat_pulldown: "高位下拉（各种握法）", seated_cable_row: "坐姿绳索划船（各种握法）", barbell_row: "杠铃划船", pull_up: "引体向上" })[key] || item.exerciseName || key)}</strong><small>${Array.isArray(item.history) && item.history.length ? item.history.map((step) => `${escapeHTML(String(step.from).slice(5).replace("-", "/"))} 起 ${escapeHTML(pulleyLabel(step.ratio))}`).join(" → ") : `${formatTrainingDate(item.updatedAt, { month: "numeric", day: "numeric" })} ${localeText("更新", "updated")}`}</small></span><div class="chip-row">${PULLEY_PRESETS.map((preset) => `<button class="chip ${item.ratio === preset.ratio ? "active" : ""}" data-machine="${escapeHTML(key)}" data-machine-ratio="${preset.ratio}">${preset.ratio === 1 ? "1:1" : "1:2"}</button>`).join("")}${PULLEY_PRESETS.some((preset) => preset.ratio === item.ratio) ? "" : `<span class="chip active">${escapeHTML(pulleyLabel(item.ratio))}</span>`}<button class="chip" data-machine="${escapeHTML(key)}" data-machine-ratio="">×</button></div></article>`).join("") : `<p class="muted">${localeText("在训练绳索/器械动作时设置传动比，会自动保存到这里。", "Set a ratio while logging a cable exercise.")}</p>`}</div></section>
  <section class="section"><div class="section-head"><h2>${localeText("全部健身房", "All gyms")}</h2></div><div class="gym-list">${state.gym.gyms.map((item) => `<button type="button" class="gym-row ${item.id === gym.id ? "active" : ""}" data-gym="${escapeHTML(item.id)}"><strong>${escapeHTML(item.name)}</strong><small>${item.location ? "已定位" : "未定位"}${item.since ? ` · 自 ${escapeHTML(item.since)}` : ""}</small></button>`).join("")}</div>
  <div class="field gym-new"><label for="newGymName">${localeText("在当前位置新建健身房", "New gym at current location")}</label><div><input id="newGymName" maxlength="40" placeholder="健身房名称"><button type="button" id="gymCreate" ${state.gymBusy ? "disabled" : ""}>定位并新建</button></div></div></section>`;
  bottomBar.innerHTML = `<button class="primary" id="gymBack">${localeText("返回训练", "Back to workout")}</button>`;
  $("#gymBack").onclick = () => navigate("home");
  $("#gymPin").onclick = () => gymLocate("pin"); $("#gymMatch").onclick = () => gymLocate("match"); $("#gymCreate").onclick = () => gymLocate("create");
  document.querySelectorAll("[data-gym]").forEach((button) => button.onclick = async () => { state.gym.activeGymId = button.dataset.gym; await saveGymProfile(); render(); });
  document.querySelectorAll("[data-machine-ratio]").forEach((button) => button.onclick = async () => {
    const key = button.dataset.machine, item = state.gym.machines?.[gym.id]?.[key] || {};
    state.gym = withMachineSetting(state.gym, gym.id, key, { ...item, ratio: button.dataset.machineRatio === "" ? null : Number(button.dataset.machineRatio), updatedAt: "" });
    await saveGymProfile(); render();
  });
}

function renderEntry() {
  const d = state.draft, count = state.session.sets.filter((s) => s.exerciseId === d.exerciseId).length, last = [...state.session.sets].reverse().find((s) => s.exerciseId === d.exerciseId);
  const cached = !last ? lookupExerciseDefault(state.training.snapshot?.exerciseDefaults, d.exerciseId) : null;
  const prescription = state.training.snapshot?.today?.exercises?.find((item) => canonicalExerciseId(item.exerciseId) === canonicalExerciseId(d.exerciseId));
  const editing = Number.isInteger(state.editingSetIndex) && state.editingSetIndex >= 0;
  const unit = d.weightUnit === "lb" ? "lb" : "kg", step = unit === "lb" ? 5 : 2.5;
  const reference = d.reference || {}, { description, source: guideSource } = exerciseGuide(reference, state.locale), wgerUrl = safeExternalUrl(guideSource?.videoUrl || guideSource?.pageUrl || reference.wger?.pageUrl, "wger"), license = guideSource?.translationLicenseZh?.short_name || guideSource?.translationLicenseEn?.short_name || guideSource?.license?.short_name || "";
  const referencePanel = (reference.datasetId || reference.wger || reference.referenceNote) ? `<details class="exercise-reference-panel"><summary>${localeText("动作资料与来源", "Exercise guide & sources")}</summary><div>${description ? `<p>${escapeHTML(description)}</p>` : `<p class="muted">${reference.wger ? localeText("wger 尚未提供文字说明，可打开来源页核对。", "No description is available; open the source page.") : localeText("动作说明待核对；不显示已发现错配的资料。", "Guide verification is pending; mismatched references are not displayed.")}</p>`}<small>${reference.datasetId ? `exercise dataset ${escapeHTML(reference.datasetId)} · ` : ""}${localeText("详情", "Guide")}：${guideSource ? `wger ${guideSource.matchType === "exact" ? localeText("已匹配", "matched") : localeText("通用参考", "reference")}` : localeText("待核对", "pending verification")}${license ? ` · ${escapeHTML(license)}` : ""}${guideSource?.author ? ` · ${escapeHTML(guideSource.author)}` : ""}</small>${wgerUrl ? `<a href="${escapeHTML(wgerUrl)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${localeText("在 wger 查看", "View on wger")} ↗</a>` : ""}</div></details>` : "";
  const recordingMode = d.needsLoadModeConfirmation ? "" : recordingModeForSet(d);
  setScreenHeading(editing ? localeText("编辑历史组", "Edit saved set") : (state.locale === "en" ? (d.canonicalNameEn || d.exerciseName) : d.exerciseName)); app.innerHTML = `${editing ? `<section class="section edit-exercise-field"><div class="field"><label for="editExercise">${localeText("修改动作", "Change exercise")}</label><select id="editExercise">${state.exercises.map((exercise) => `<option value="${escapeHTML(exercise.id)}" ${exercise.id === d.exerciseId ? "selected" : ""}>${escapeHTML(state.locale === "en" ? (exercise.canonicalNameEn || exercise.name) : exercise.name)}</option>`).join("")}</select></div></section>` : ""}<section class="hero"><div class="entry-title"><span class="exercise-icon">${exerciseIcon(d)}</span><div><div class="label">${editing ? localeText("正在修改已保存记录", "Editing saved record") : localeText(`第 ${count + 1} 组`, `Set ${count + 1}`)}</div>${exerciseLabel(d)}<div class="muted">${escapeHTML(d.equipment || localeText("标准动作", "Standard"))}</div></div></div><div class="semantic"><span>${localeText("本组记录方式", "Set recording mode")}</span><select id="recordingMode" aria-label="本组记录方式">${d.needsLoadModeConfirmation ? '<option value="" selected disabled>请确认总重量或单侧重量</option>' : ""}${Object.entries(RECORDING_MODE_LABELS).map(([value,label]) => `<option value="${value}" ${recordingMode === value ? "selected" : ""}>${label}</option>`).join("")}</select></div></section>
  ${restMarkup()}
  <div class="step-grid"><div class="stepper"><div class="row"><div class="label">${RECORDING_MODE_LABELS[recordingMode] || "请先确认重量口径"}</div><div class="unit-switch" aria-label="重量单位"><button class="${unit === "kg" ? "active" : ""}" data-unit="kg">kg</button><button class="${unit === "lb" ? "active" : ""}" data-unit="lb">lb <small>磅</small></button></div></div><div class="stepper-controls"><button data-step="weight" data-delta="-${step}" aria-label="减少重量">−</button><input id="weight" class="number-input" type="number" inputmode="decimal" min="0" step="${step}" value="${d.weightValue}" aria-label="重量，点击数字可直接输入"><button data-step="weight" data-delta="${step}" aria-label="增加重量">＋</button></div>${effectiveWeightMarkup(d, unit)}<div class="direct-input-hint">点击数字可直接输入 · ${unit === "lb" ? "当前单位：磅" : "可切换 lb（磅）"}${d.sideCount === 2 && ["per_limb","per_side"].includes(d.loadMode) ? ` · 总负荷 ${d.weightValue * 2} ${unit}` : ""}</div></div><div class="stepper"><div class="label">次数</div><div class="stepper-controls"><button data-step="reps" data-delta="-1" aria-label="减少次数">−</button><input id="reps" class="number-input" type="number" inputmode="numeric" min="0" step="1" value="${d.reps}" aria-label="次数，点击数字可直接输入"><button data-step="reps" data-delta="1" aria-label="增加次数">＋</button></div><div class="direct-input-hint">点击数字可直接输入</div></div></div>
  ${last && !editing ? `<button type="button" class="last-set last-set-edit" data-edit-set="${state.session.sets.lastIndexOf(last)}"><span>${localeText("上一组", "Previous set")}：${last.weightValue}${last.weightUnit} × ${last.reps} ${localeText("次", "reps")}${effectiveSuffix(last, " · ")}${last.rir != null ? ` · RIR ${last.rir}` : ""}</span><em>✎ ${localeText("修改", "Edit")}</em></button>` : last ? "" : cached ? `<div class="last-set cached-default"><strong>已带入最近训练参数</strong><span>${formatTrainingDate(cached.usedAt, {month:"numeric",day:"numeric"})} · ${cached.setCount} 组 · 最近最大 ${cached.weightValue}${cached.weightUnit} × ${cached.reps}</span></div>` : ""}${prescription ? `<div class="prescription-note">下次建议：${prescription.sets || "—"} 组${prescription.minReps || prescription.maxReps ? ` · ${prescription.minReps || "?"}–${prescription.maxReps || "?"} 次` : ""}${prescription.targetRir != null ? ` · 保留 ${escapeHTML(Array.isArray(prescription.targetRir) ? prescription.targetRir.join("–") : prescription.targetRir)} 次余力` : prescription.targetRpe ? ` · RPE ${prescription.targetRpe}` : ""}</div>` : ""}${!last && state.suggestion?.exerciseId === d.exerciseId ? suggestionMarkup(state.suggestion) : ""}
  <section class="section"><div class="section-head"><h2>RIR</h2><span class="label">还能完成几次</span></div><div class="rir-grid">${[null,0,1,2,3,4,5].map((v) => `<button class="chip ${d.rir === v ? "active" : ""}" data-rir="${v == null ? "" : v}">${v == null ? "未记" : v}</button>`).join("")}</div></section>
  ${gripMarkup(d)}
  ${pulleyPanelMarkup(d, editing)}
  <div class="session-timer-strip"><span><small>训练计时</small><strong data-elapsed>${formatClock(elapsed())}</strong></span><button id="entryTimerToggle">${state.session.timer.running ? "暂停" : "开始"}</button></div>
  ${setPreviewMarkup(count, last)}<details class="exercise-history" ${count && count <= 6 ? "open" : ""}><summary>${localeText(`本动作已完成 ${count} 组 · 点击可修改`, `${count} sets · tap to edit`)}</summary><div class="exercise-history-body">${count ? state.session.sets.map((set, globalIndex) => ({ set, globalIndex })).filter(({ set }) => set.exerciseId === d.exerciseId).map(({ set, globalIndex }, index) => `<button type="button" class="${globalIndex === state.editingSetIndex ? "editing" : ""}" data-edit-set="${globalIndex}"><span>${index + 1}</span><strong>${set.weightValue}${set.weightUnit} × ${set.reps}</strong><small>${effectiveSuffix(set)}${set.rir != null ? `RIR ${set.rir} · ` : ""}✎</small></button>`).join("") : `<small>${localeText("保存第一组后会显示在这里。", "Save the first set to see it here.")}</small>`}</div></details>
  ${liftProgressPanel(d.exerciseId)}${referencePanel}${(d.photos || []).filter(validExercisePhoto).length ? `<section class="section"><h2>器材参考照片</h2><div class="custom-photo-grid">${d.photos.filter(validExercisePhoto).map(photo => `<img src="${escapeHTML(photo)}" alt="器材参考照片">`).join("")}</div></section>` : ""}${state.exercises.find(x => x.id === d.exerciseId)?.isCustom ? `<button class="secondary edit-custom" id="editCustomDetails">编辑动作名称与照片</button>` : ""}
  ${alternativesMarkup(state.exercises.find((x) => x.id === d.exerciseId) || { id: d.exerciseId, name: d.exerciseName, canonicalNameEn: d.canonicalNameEn, equipment: d.equipment, movementPattern: d.movementPattern, loadMode: d.loadMode })}
  <details class="detail-panel"><summary>扩展数据与备注</summary><div class="detail-body"><div class="field"><label for="rest">目标休息（秒，保存后自动开始）</label><input id="rest" type="number" inputmode="numeric" min="0" max="7200" value="${d.restSeconds ?? DEFAULT_REST_SECONDS}"></div><div class="field"><label for="rpe">RPE（1–10）</label><input id="rpe" type="number" inputmode="decimal" min="1" max="10" step="0.5" value="${d.rpe ?? ""}"></div><div class="field"><label for="rer">RER（0.5–2）</label><input id="rer" type="number" inputmode="decimal" min="0.5" max="2" step="0.1" value="${d.rer ?? ""}"></div><div class="field"><label for="notes">备注 / 疼痛反馈</label><textarea id="notes" maxlength="1000" placeholder="例如：左肩刺痛，动作控制良好">${escapeHTML(d.notes)}</textarea></div></div></details>
  ${editing ? `<button type="button" class="danger-link delete-set" id="deleteEditingSet">${localeText("删除这一组", "Delete this set")}</button>` : ""}`;
  bottomBar.innerHTML = `<button class="secondary" id="switchExercise">${editing ? localeText("取消", "Cancel") : localeText("切换动作", "Switch exercise")}</button><button class="primary" id="save" ${d.needsLoadModeConfirmation ? "disabled" : ""}>${editing ? localeText("保存修改", "Save changes") : last ? `复用并保存第 ${count + 1} 组` : "保存第 1 组"}</button>`;
  bindEntry();
  const panel = document.querySelector(".lift-progress");
  if (panel) bindLiftProgressControls(panel, d.exerciseId);
  syncLiftSheet(d.exerciseId);
}

function restMarkup() { const rest = state.session.rest; if (!rest) return ""; return `<section class="rest-card" aria-label="休息倒计时"><div class="rest-head"><div class="label">休息 · ${rest.running ? "倒计时" : "已暂停"}</div><div class="rest-time" data-rest>${formatClock(restRemainingSeconds(rest))}</div></div><div class="rest-actions"><button id="restSubtract" aria-label="减少 30 秒">−30</button><button id="restAdd" aria-label="增加 30 秒">+30</button><button id="restToggle" aria-label="${rest.running ? "暂停休息" : "继续休息"}">${rest.running ? "Ⅱ" : "▶"}</button><button id="restSkip">跳过</button></div></section>`; }
function bindEntry() {
  $("#entryTimerToggle")?.addEventListener("click", toggleSessionTimer);
  $("#recordingMode").onchange = async (e) => { state.draft = applyRecordingMode(state.draft, e.target.value); state.draft.needsLoadModeConfirmation = false; if (state.editingSetIndex < 0) { state.recordingModes = { ...state.recordingModes, [canonicalExerciseId(state.draft.exerciseId)]: e.target.value }; await DB.set("recording-modes", state.recordingModes); showToast(`已记住：${RECORDING_MODE_LABELS[e.target.value]}`); } renderEntry(); };
  $("#editCustomDetails")?.addEventListener("click", () => { const item = state.exercises.find(x => x.id === state.draft?.exerciseId); customEditingId = item.id; customPhotoDraft = [...(item.photos || [])]; navigate("custom"); });
  $("#editExercise")?.addEventListener("change", (event) => { const exercise = state.exercises.find((item) => item.id === event.target.value); if (!exercise) return; const unilateral = exercise.loadMode === "per_limb" && exercise.executionMode === "unilateral"; state.draft = normalizeSet({ ...state.draft, exerciseId: exercise.id, exerciseName: exercise.name, canonicalNameEn: exercise.canonicalNameEn, equipment: exercise.equipment, movementPattern: exercise.movementPattern, loadMode: exercise.loadMode, executionMode: exercise.executionMode, sideCount: exercise.sideCount, side: unilateral ? "right" : "both", reference: exercise.reference, ...inferredGrip(exercise) }); renderEntry(); });
  document.querySelectorAll("[data-step]").forEach((button) => button.onclick = () => { const input = button.dataset.step === "weight" ? $("#weight") : $("#reps"); input.value = Math.max(0, Number(input.value || 0) + Number(button.dataset.delta)); input.dispatchEvent(new Event("input")); });
  $("#applySuggestion")?.addEventListener("click", () => { const sug = state.suggestion; if (!sug?.kg) return; state.draft.weightUnit = "kg"; state.draft.weightValue = stackForFinal(sug.kg); renderEntry(); showToast(localeText(`已带入 ${sug.kg} kg`, `Applied ${sug.kg} kg`)); });
  document.querySelectorAll(".alt-item[data-exercise]").forEach((button) => button.onclick = () => openExercise(button.dataset.exercise));
  $("#weight").onfocus = $("#reps").onfocus = (event) => event.target.select();
  $("#weight").oninput = (e) => { state.draft.weightValue = Math.max(0, Number(e.target.value || 0)); const node = $(".effective-weight strong"), ratio = normalizePulleyRatio(state.draft.pulleyRatio); if (node && ratio != null) node.textContent = `${effectiveLoad(state.draft.weightValue, ratio)} ${state.draft.weightUnit}`; }; $("#reps").oninput = (e) => state.draft.reps = Math.max(0, Math.round(Number(e.target.value || 0)));
  document.querySelectorAll("[data-unit]").forEach((button) => button.onclick = () => {
    state.draft = changeWeightUnit(state.draft, button.dataset.unit);
    renderEntry();
  });
  document.querySelectorAll("[data-rir]").forEach((button) => button.onclick = () => { state.draft.rir = button.dataset.rir === "" ? null : Number(button.dataset.rir); renderEntry(); });
  document.querySelectorAll("[data-grip-width]").forEach((button) => button.onclick = () => { state.draft.gripWidth = button.dataset.gripWidth; applyGripVariant(); });
  document.querySelectorAll("[data-grip-orientation]").forEach((button) => button.onclick = () => { state.draft.gripOrientation = button.dataset.gripOrientation; applyGripVariant(); });
  $("#save")?.addEventListener("click", saveSet);
  bindPulleyPanel();
  document.querySelectorAll("[data-edit-set]").forEach((button) => button.onclick = () => editSessionSet(Number(button.dataset.editSet)));
  $("#deleteEditingSet")?.addEventListener("click", () => deleteSessionSet(state.editingSetIndex));
  $("#switchExercise")?.addEventListener("click", async () => { if (state.editingSetIndex >= 0) { leaveSetEditor(); return; } await persist(); navigate("picker"); });
  document.querySelectorAll("[data-session-exercise]").forEach((button) => button.onclick = () => openExercise(button.dataset.sessionExercise));
  $("#restSkip")?.addEventListener("click", () => { state.session.rest = null; persist(); renderEntry(); });
  $("#restSubtract")?.addEventListener("click", async () => { state.session.rest = adjustRest(state.session.rest, -30); await persist(); renderEntry(); });
  $("#restAdd")?.addEventListener("click", async () => { state.session.rest = adjustRest(state.session.rest, 30); await persist(); renderEntry(); });
  $("#restToggle")?.addEventListener("click", async () => { const rest = state.session.rest, remaining = restRemainingSeconds(rest); if (rest.running) { rest.remainingSeconds = remaining; rest.running = false; rest.endsAt = null; } else if (remaining > 0) { rest.running = true; rest.endsAt = Date.now() + remaining * 1000; } await persist(); renderEntry(); });
  bindSessionManagement();
}

async function saveSet() {
  if (state.draft?.needsLoadModeConfirmation) { $("#recordingMode")?.focus(); return showToast("先确认本组记录的是总重量还是单侧重量"); }
  const extras = { restSeconds: Number($("#rest")?.value ?? state.draft.restSeconds ?? DEFAULT_REST_SECONDS), rpe: $("#rpe")?.value ?? state.draft.rpe, rer: $("#rer")?.value ?? state.draft.rer, notes: $("#notes")?.value ?? state.draft.notes };
  const original = state.session.sets[state.editingSetIndex];
  const set = normalizeSet({ ...state.draft, ...extras, id: original?.id || `qset_${Date.now().toString(36)}`, completedAt: original?.completedAt || new Date().toISOString() });
  set.gymId = original?.gymId || currentGymId(); state.session.gymId = state.session.gymId || set.gymId;
  set.pulleyRatio = normalizePulleyRatio(set.pulleyRatio);
  set.effectiveWeightValue = effectiveLoad(set.weightValue, set.pulleyRatio);
  if (set.pulleyRatio == null) { delete set.pulleyRatio; delete set.effectiveWeightValue; }
  const sug = state.suggestion;
  if (!original && sug?.exerciseId === set.exerciseId && sug.kg && set.weightUnit === "kg" && Number(set.weightValue) === Number(sug.kg) && !state.session.sets.some((x) => x.exerciseId === set.exerciseId)) set.weightBasis = "suggested";
  if (set.reps < 1) return showToast("次数至少为 1");
  if (original) {
    state.session.sets[state.editingSetIndex] = set;
    state.session.sync = { ...state.session.sync, supabaseDirty: Boolean(state.session.sync?.supabaseId) };
    await persist(); navigator.vibrate?.(35); leaveSetEditor(); showToast(state.session.sync?.supabaseId ? "已修改；可重新上传以更新 Supabase" : "这一组已修改"); return;
  }
  ensureSessionTimerStarted();
  state.session.sets.push(set); state.session.rest = createRunningRest(set.restSeconds || DEFAULT_REST_SECONDS); state.draft = nextSetDraft(set);
  await persist(); navigator.vibrate?.(35); showToast(`第 ${state.session.sets.filter((s) => s.exerciseId === set.exerciseId).length} 组已保存 · 已自动开始 ${formatClock(set.restSeconds || DEFAULT_REST_SECONDS)} 休息`); renderEntry();
}

let autoFinishing = false;
async function autoFinishIfIdle() {
  if (autoFinishing || !state.session || state.editingSetIndex >= 0) return;
  const plan = autoFinishPlan(state.session);
  if (!plan) return;
  autoFinishing = true;
  try {
    await finishSession({ endedAt: plan.endedAt, elapsedMs: plan.elapsedMs });
    showToast(`最后一组后 1 小时未结束，已自动结束于 ${formatTrainingDate(plan.endedAt, { hour: "2-digit", minute: "2-digit", hour12: false })}${state.cloud.session ? "，正在上传云端" : "，登录云端后自动上传"}`);
  } finally { autoFinishing = false; }
}

function updateClocks() {
  autoFinishIfIdle();
  document.querySelectorAll("[data-elapsed]").forEach((node) => node.textContent = formatClock(elapsed()));
  document.querySelectorAll("[data-rest]").forEach((node) => { const seconds = restRemainingSeconds(state.session.rest); node.textContent = formatClock(seconds); if (!seconds && state.session.rest?.running) { state.session.rest = null; navigator.vibrate?.([120,80,120]); persist(); showToast("休息结束，可以开始下一组"); render(); } });
}

async function finishSession({ endedAt = "", elapsedMs = null } = {}) { if (state.session.timer.running || elapsedMs != null) { state.session.timer.elapsedMs = elapsedMs ?? timerElapsedMs(state.session); state.session.timer.running = false; state.session.timer.startedAtMs = null; } state.session.endedAt = endedAt || new Date().toISOString(); state.session.rest = null; await persist(); await queueFinishedSession(); await loadWatchCandidates(); navigate("summary"); if (!state.cloud.session && state.session.sets.length) showToast("训练已保存，登录云端后可自动上传");
  uploadFinishedSessionAutomatically(); }
async function loadWatchCandidates() { try { const params = new URLSearchParams({ started_at: state.session.startedAt, ended_at: state.session.endedAt || new Date().toISOString() }); const response = await fetch(`/api/workout-capture/match-candidates?${params}`); if (!response.ok) throw new Error(); const data = await response.json(); state.watchCandidates = data.candidates || []; const selected = decisiveWatchCandidate(state.watchCandidates); state.selectedWatch = selected?.workoutId || ""; } catch { state.watchCandidates = []; state.selectedWatch = ""; } }

function cloudAccountLabel() {
  return state.cloud.session?.user?.email || state.cloud.session?.user?.id || "尚未登录";
}

async function ensureCloudSession() {
  if (!state.cloud.config) throw new Error("请先配置 Supabase");
  if (sessionIsFresh(state.cloud.session)) return state.cloud.session;
  state.cloud.session = await refreshSession(state.cloud.config, state.cloud.session?.refresh_token);
  await DB.set("supabase-session", state.cloud.session);
  return state.cloud.session;
}

async function loadTrainingSnapshot({ quiet = false } = {}) {
  if (!navigator.onLine) return state.training.snapshot;
  if (trainingSnapshotTask) return trainingSnapshotTask;
  trainingSnapshotTask = (async () => {
    state.training.busy = true; state.training.error = "";
    if (!quiet && SNAPSHOT_SCREENS.includes(state.screen)) render();
    try {
      let snapshot = null;
      if (canDirectBodyOs) {
        const response = await fetch("/api/training/pages-snapshot");
        if (!response.ok) throw new Error("Body.OS 训练快照读取失败");
        snapshot = await response.json();
      } else {
        if (!state.cloud.config || !state.cloud.session) throw new Error("登录 Supabase 后即可同步训练数据");
        const session = await ensureCloudSession();
        snapshot = await fetchTrainingSnapshot(state.cloud.config, session);
      }
      state.training.raw = snapshot; deriveTrainingSnapshot();
      await DB.set("training-snapshot", snapshot);
      state.training.error = "";
    } catch (error) {
      state.training.error = error.message || "训练数据同步失败";
    }
    state.training.busy = false;
    if (canRefreshTrainingScreen(state.screen, Boolean(document.activeElement?.matches("input,textarea,select")))) render();
    return state.training.snapshot;
  })();
  try { return await trainingSnapshotTask; }
  finally { trainingSnapshotTask = null; }
}

function refreshTrainingSnapshotForExercise() {
  if (!navigator.onLine) return;
  if (!(canDirectBodyOs || (state.cloud.config && state.cloud.session))) return;
  loadTrainingSnapshot({ quiet: true });
}

async function syncCurrentWorkoutToCloud() {
  if (automaticUploadTask) return automaticUploadTask;
  if (state.cloud.busy) return;
  if (!navigator.onLine) return showToast("当前离线，训练仍安全保存在本机");
  if (!state.cloud.config || !state.cloud.session) return navigate("cloud");
  const workout = structuredClone(state.session);
  state.cloud.busy = true; if (state.screen === "summary") renderSummary();
  try {
    const session = await ensureCloudSession();
    const rows = await uploadWorkout(state.cloud.config, session, createExport(workout));
    const remote = Array.isArray(rows) ? rows[0] : rows;
    let changedDuringUpload = false;
    if (state.session.id === workout.id) {
      changedDuringUpload = JSON.stringify(state.session.sets) !== JSON.stringify(workout.sets);
      state.session.sync = { ...state.session.sync, supabaseId: remote?.id || workout.sync?.supabaseId || "uploaded", supabaseUploadedAt: new Date().toISOString(), supabaseDirty: changedDuringUpload };
      await persist();
    }
    if (changedDuringUpload) await queueFinishedSession();
    else await removePendingWorkout(workout.id);
    showToast(changedDuringUpload ? "已上传之前的训练版本，新修改仍待同步" : "已安全上传到 Supabase，Body.OS 将自动读取");
    await loadTrainingSnapshot({ quiet: true });
  } catch (error) { showToast(error.message || "Supabase 上传失败"); }
  state.cloud.busy = false; if (state.screen === "summary") renderSummary();
}

function renderCloud() {
  setScreenHeading("Supabase 云端同步");
  const configured = Boolean(state.cloud.config), signedIn = Boolean(state.cloud.session?.refresh_token);
  app.innerHTML = `<section class="hero cloud-hero"><div class="label">受保护的云端通道</div><h2>${signedIn ? "已连接" : configured ? "项目已配置" : "连接 Supabase"}</h2><p class="muted">公开网页只保存公开的 anon key。写入必须通过你的 Supabase Auth 登录，并同时通过数据库用户 allowlist 与 owner_id = auth.uid() 两层 RLS 检查。</p></section>
  <section class="section"><div class="section-head"><h2>项目配置</h2><span class="label">保存在此浏览器</span></div><form id="cloudConfigForm" class="cloud-form"><label>Project URL<input id="cloudUrl" type="url" required autocomplete="url" placeholder="https://xxxx.supabase.co" value="${escapeHTML(state.cloud.config?.url || "")}"></label><label>Publishable / anon key<input id="cloudAnonKey" type="password" required autocomplete="off" placeholder="sb_publishable_… 或 anon JWT" value="${escapeHTML(state.cloud.config?.anonKey || "")}"></label><button class="secondary" type="submit">保存项目配置</button></form></section>
  <section class="section"><div class="section-head"><h2>身份验证</h2><span class="label">${escapeHTML(cloudAccountLabel())}</span></div>${signedIn ? `<div class="cloud-signed-in"><p>登录会话保存在此浏览器；原始密码从不保存。</p><div class="cloud-snapshot-state"><strong>${state.training.snapshot ? `已读取 ${state.training.snapshot.workoutHistory?.length || 0} 次历史训练` : "尚未读取 Body.OS 训练快照"}</strong><small>${state.training.error ? escapeHTML(state.training.error) : state.training.snapshot?.generatedAt ? `更新于 ${formatTrainingDate(state.training.snapshot.generatedAt, {month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false})}` : "本地 Body.OS 启动后会自动发布"}</small><button class="secondary" id="cloudRefresh" type="button">${state.training.busy ? "同步中…" : "立即同步"}</button></div><button class="danger-link" id="cloudSignOut" type="button">退出登录并清除会话</button></div>` : `<form id="cloudLoginForm" class="cloud-form"><label>邮箱<input id="cloudEmail" type="email" required autocomplete="username"></label><label>密码<input id="cloudPassword" type="password" required autocomplete="current-password"></label><button class="primary" type="submit" ${configured ? "" : "disabled"}>登录 Supabase</button></form>`}</section>
  <section class="source-policy"><strong>训练数据受保护</strong><span>仅已授权的登录账号可以读取和上传自己的训练。</span></section>`;
  bottomBar.innerHTML = `<button class="secondary" id="cloudBack">返回训练</button>${signedIn ? `<button class="primary" id="cloudUpload" ${state.cloud.busy ? "disabled" : ""}>${state.cloud.busy ? "上传中…" : "上传本次训练"}</button>` : ""}`;
  $("#cloudBack").onclick = navigateBack;
  $("#cloudConfigForm").onsubmit = async (event) => { event.preventDefault(); try { state.cloud.config = normalizeSupabaseConfig({ url: $("#cloudUrl").value, anonKey: $("#cloudAnonKey").value }); state.cloud.session = null; await DB.set("supabase-config", state.cloud.config); await DB.set("supabase-session", null); showToast("Supabase 项目配置已保存"); renderCloud(); } catch (error) { showToast(error.message); } };
  if ($("#cloudLoginForm")) $("#cloudLoginForm").onsubmit = async (event) => { event.preventDefault(); state.cloud.busy = true; try { state.cloud.session = await signInWithPassword(state.cloud.config, $("#cloudEmail").value, $("#cloudPassword").value); await DB.set("supabase-session", state.cloud.session); state.cloud.busy = false; showToast("Supabase 登录成功"); await loadTrainingSnapshot(); uploadFinishedSessionAutomatically(); } catch (error) { state.cloud.busy = false; showToast(error.message || "登录失败"); } };
  $("#cloudRefresh")?.addEventListener("click", () => loadTrainingSnapshot());
  $("#cloudSignOut")?.addEventListener("click", async () => { state.cloud.session = null; state.training.snapshot = null; state.training.raw = null; await DB.set("supabase-session", null); await DB.set("training-snapshot", null); showToast("本机登录会话与训练快照已清除"); renderCloud(); });
  $("#cloudUpload")?.addEventListener("click", syncCurrentWorkoutToCloud);
}

function signedDelta(value, suffix = "") {
  const number = Number(value || 0);
  return `${number > 0 ? "+" : ""}${Math.round(number * 10) / 10}${suffix}`;
}

function previousComparableWorkout(history, index) {
  const currentIds = new Set((history[index]?.exercises || []).map((item) => item.exerciseId));
  return history.slice(index + 1).find((item) => (item.exercises || []).some((exercise) => currentIds.has(exercise.exerciseId))) || history[index + 1] || null;
}

function exerciseHistoryGroups(history) {
  const groups = new Map();
  history.forEach((workout) => (workout.exercises || []).forEach((exercise) => {
    const id = resolveCatalogExerciseId(exercise);
    if (!id || !(exercise.sets || []).length) return;
    const group = groups.get(id) || { id, name: exercise.name || id, records: [], sets: 0, reps: 0, volume: 0 };
    const sets = exercise.sets || [];
    const record = {
      workoutId: workout.id, startedAt: workout.startedAt, activityType: workout.activityType,
      sets, setCount: sets.length,
      reps: sets.reduce((sum, set) => sum + Number(set.reps || 0), 0),
      volume: sets.reduce((sum, set) => sum + Number(set.calculated_volume || 0), 0),
    };
    group.records.push(record); group.sets += record.setCount; group.reps += record.reps; group.volume += record.volume;
    groups.set(id, group);
  }));
  return [...groups.values()].sort((a, b) => new Date(b.records[0].startedAt) - new Date(a.records[0].startedAt));
}


function liftDisplayedPoints(exerciseId) {
  const series = progressSeriesForExercise(state.training.snapshot, canonicalExerciseId(exerciseId));
  return { series, points: aggregateLiftPoints(series.points, state.liftGrain || "session") };
}

function positionLiftTooltip(root, svg, xViewBox) {
  const tooltip = root.querySelector(".lift-tooltip");
  const plot = root.querySelector(".lift-plot") || root;
  if (!tooltip || !svg) return;
  tooltip.hidden = false;
  const box = svg.getBoundingClientRect();
  const plotBox = plot.getBoundingClientRect();
  const width = Number(svg.viewBox.baseVal.width || 640);
  const x = (xViewBox / width) * box.width + (box.left - plotBox.left);
  const tipW = Math.min(tooltip.offsetWidth || 240, plotBox.width - 16);
  const placeRight = x + 16 + tipW <= plotBox.width - 8;
  tooltip.style.left = `${placeRight ? Math.min(x + 14, plotBox.width - tipW - 8) : Math.max(8, x - tipW - 14)}px`;
  tooltip.style.top = "10px";
}

function bindLiftChart(root, points) {
  const svg = root.querySelector("[data-lift-svg]");
  if (!svg || !points.length) return;
  const grain = state.liftGrain || "session";
  const unit = state.liftUnit || "kg";
  const apply = (index) => {
    state.liftScrubIndex = Math.max(0, Math.min(points.length - 1, index));
    const point = points[state.liftScrubIndex];
    const tooltip = root.querySelector(".lift-tooltip");
    if (tooltip) tooltip.innerHTML = liftPointDetailMarkup(point, { unit, grain, escapeHTML });
    const width = Number(svg.viewBox.baseVal.width || 640);
    const padL = Number(svg.dataset.padL || 46);
    const padR = Number(svg.dataset.padR || 40);
    const x = padL + (points.length === 1 ? (width - padL - padR) / 2 : state.liftScrubIndex * (width - padL - padR) / (points.length - 1));
    const line = svg.querySelector(".lift-scrub");
    if (line) { line.setAttribute("x1", x.toFixed(1)); line.setAttribute("x2", x.toFixed(1)); }
    svg.querySelectorAll(".lift-dot").forEach((circle) => {
      const active = Number(circle.dataset.liftIndex) === state.liftScrubIndex;
      circle.classList.toggle("is-active", active);
      circle.setAttribute("r", active ? "6.5" : "4.5");
    });
    positionLiftTooltip(root, svg, x);
  };
  const pick = (event) => {
    const box = svg.getBoundingClientRect();
    const padL = Number(svg.dataset.padL || 46);
    const padR = Number(svg.dataset.padR || 40);
    const width = Number(svg.viewBox.baseVal.width || 640);
    const scale = box.width / width;
    const left = box.left + padL * scale;
    const inner = Math.max(box.width - (padL + padR) * scale, 1);
    const ratio = (event.clientX - left) / inner;
    apply(Math.round(Math.max(0, Math.min(1, ratio)) * (points.length - 1)));
  };
  let dragging = false;
  svg.addEventListener("pointerdown", (event) => {
    dragging = event.pointerType !== "mouse";
    svg.setPointerCapture(event.pointerId);
    pick(event);
    if (event.pointerType !== "mouse") event.preventDefault();
  });
  svg.addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse" || dragging) pick(event);
  });
  svg.addEventListener("pointerup", () => { dragging = false; });
  svg.addEventListener("pointercancel", () => { dragging = false; });
  svg.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    dragging = false;
    const tooltip = root.querySelector(".lift-tooltip");
    if (tooltip) tooltip.hidden = true;
  });
}

function liftProgressPanel(exerciseId, large = false) {
  const { series, points } = liftDisplayedPoints(exerciseId);
  const visibleName = state.exercises.find(x => x.id === exerciseId)?.name || series.name || "动作曲线";
  const unit = state.liftUnit || "kg";
  const grain = state.liftGrain || "session";
  const deltas = lookbackLiftDeltas(series.points);
  const label = (key, title) => {
    const item = deltas[key];
    if (!item) return "";
    const shown = displayLiftKg(item.deltaWeightKg, unit);
    const sign = shown > 0 ? "+" : "";
    return `<article><small>${title}</small><strong>${sign}${shown} ${unit}</strong></article>`;
  };
  const previous = (series.points || []).length > 1 ? (() => {
    const latest = series.points.at(-1), before = series.points.at(-2);
    const shown = displayLiftKg(Math.round((Number(latest.weightKg) - Number(before.weightKg)) * 10000) / 10000, unit);
    const sign = shown > 0 ? "+" : "";
    return `<article><small>较上次</small><strong>${sign}${shown} ${unit}</strong></article>`;
  })() : "";
  const deltaRow = `${previous}${label("week","周进步")}${label("month","月进步")}${label("quarter","季度进步")}${label("year","年进步")}`;
  const status = state.training.busy
    ? "正在从云端拉取该动作的历史重量…"
    : state.training.error && !points.length
      ? state.training.error
      : !points.length && (canDirectBodyOs || state.cloud.session)
        ? "这张网页目前只读取你已上传到 Supabase 的训练。该动作还没有上传过的重量记录。"
        : !points.length ? "登录 Supabase 后打开动作会自动拉取历史。" : "";
  const grainHint = grain === "session" ? "每个点是一次训练当天工作组的平均重量；悬停或按住拖动可看全部组。" : "每个点是该时段内各次训练日均重的再平均。";
  return `<section class="lift-progress"><div class="lift-progress-head"><div><span class="label">进步栏</span><h2>${escapeHTML(visibleName)}</h2><p>${grainHint}</p></div><div class="lift-switch"><button type="button" class="${unit === "kg" ? "active" : ""}" data-lift-unit="kg">kg</button><button type="button" class="${unit === "lb" ? "active" : ""}" data-lift-unit="lb">lb</button></div></div><div class="lift-ranges">${[["session","按次"],["week","按周"],["month","按月"],["year","按年"]].map(([key,labelText]) => `<button type="button" class="${grain === key ? "active" : ""}" data-lift-grain="${key}">${labelText}</button>`).join("")}</div>${deltaRow ? `<div class="lift-deltas">${deltaRow}</div>` : ""}${status ? `<p class="lift-status">${escapeHTML(status)}</p>` : ""}${liftChartMarkup(points, { unit, grain, large, activeIndex: state.liftScrubIndex, escapeHTML })}${large ? "" : `<button class="secondary" id="openLiftSheet" type="button">放大曲线</button>`}</section>`;
}

function bindLiftProgressControls(root, exerciseId) {
  root.querySelectorAll("[data-lift-unit]").forEach((button) => button.onclick = () => { state.liftUnit = button.dataset.liftUnit; render(); });
  root.querySelectorAll("[data-lift-grain]").forEach((button) => button.onclick = () => { state.liftGrain = button.dataset.liftGrain; state.liftScrubIndex = -1; render(); });
  bindLiftChart(root, liftDisplayedPoints(exerciseId).points);
  const open = root.querySelector("#openLiftSheet");
  if (open) open.onclick = () => { state.liftSheetOpen = true; render(); };
}

function syncLiftSheet(exerciseId) {
  const sheet = document.getElementById("liftSheet");
  const body = document.getElementById("liftSheetBody");
  if (!sheet || !body) return;
  if (!state.liftSheetOpen) { sheet.classList.add("hidden"); return; }
  sheet.classList.remove("hidden");
  body.innerHTML = liftProgressPanel(exerciseId, true);
  bindLiftProgressControls(body, exerciseId);
  document.getElementById("liftSheetClose").onclick = () => { state.liftSheetOpen = false; render(); };
  sheet.onclick = (event) => { if (event.target === sheet) { state.liftSheetOpen = false; render(); } };
}

function sourceBadgeMarkup(item) { const label = historySourceLabel(item); return `<em class="source-badge ${label.kind}">${escapeHTML(localeText(label.zh, label.en))}</em>`; }
function historyEstimateMarkup(exerciseId) {
  const exercise = state.exercises.find((item) => item.id === exerciseId);
  if (!exercise) return "";
  const suggestion = suggestWeight({ exercise, snapshot: state.training.snapshot, catalog: state.exercises, targets: state.muscleTargets || {} });
  if (!["stale", "cross"].includes(suggestion.kind)) return "";
  return `<section class="section">${suggestionMarkup(suggestion).replace(/<button[\s\S]*?<\/button>/, "")}</section>`;
}
function renderExerciseHistory(history) {
  const groups = exerciseHistoryGroups(history);
  const active = groups.find((item) => item.id === state.historyExerciseId);
  if (active) {
    app.innerHTML = `<section class="history-detail-hero"><span class="label">历史动作库</span><h2>${escapeHTML(active.name)}</h2><div class="metrics"><div class="metric"><span class="label">训练次数</span><strong>${active.records.length}</strong></div><div class="metric"><span class="label">总组数</span><strong>${active.sets}</strong></div><div class="metric"><span class="label">总容量</span><strong>${Math.round(active.volume * 10) / 10}</strong><small>kg·次</small></div></div><p>按时间倒序展示全部 ${active.reps} 次重复。</p></section>
    ${liftProgressPanel(active.id)}${historyEstimateMarkup(active.id)}<section class="section"><div class="section-head"><h2>历史训练记录</h2><span class="label">最新优先</span></div><div class="exercise-history-records">${active.records.map((record) => `<article><header><div><strong>${formatTrainingDate(record.startedAt, {year:"numeric",month:"short",day:"numeric"})}</strong><small>${escapeHTML(record.activityType || "力量训练")}</small></div><span><em class="basis-pill real">${localeText("实测", "Measured")}</em> ${record.setCount} 组 · ${record.reps} 次 · ${Math.round(record.volume * 10) / 10} kg·次</span></header>${record.sets.map((set,index) => `<div class="set-row"><span class="set-index">${index + 1}</span><span class="set-main"><strong>${set.weight_value ?? set.weight_kg ?? 0}${set.weight_unit || "kg"} × ${set.reps || 0}</strong><small>${set.pulley_ratio != null ? `配重 ${set.stack_weight_value}${set.weight_unit || "kg"} · ${escapeHTML(pulleyLabel(set.pulley_ratio))} · ` : ""}${LOAD_LABELS[set.load_mode] || "重量"}${set.weight_basis === "suggested" ? ` · ${localeText("起点按推荐值", "started from suggestion")}` : ""}${set.rir != null ? ` · RIR ${set.rir}` : ""}${set.rpe != null ? ` · RPE ${set.rpe}` : ""}</small></span><em>${set.calculated_volume == null ? "—" : `${Math.round(Number(set.calculated_volume) * 10) / 10} kg·次`}</em></div>`).join("")}</article>`).join("")}</div></section>`;
    bottomBar.innerHTML = `<button class="secondary" id="exerciseHistoryList">返回动作列表</button><button class="primary" id="historyBack">返回训练</button>`;
    $("#exerciseHistoryList").onclick = () => { state.historyExerciseId = ""; state.liftSheetOpen = false; renderHistory(); };
    const panel = document.querySelector(".lift-progress"); if (panel) bindLiftProgressControls(panel, active.id);
    syncLiftSheet(active.id);
    $("#historyBack").onclick = () => navigate("home");
    return;
  }
  app.innerHTML = `<section class="history-summary"><div><span class="label">按动作汇总</span><h2>${groups.length} 个历史动作</h2><p>点开动作查看上次重量、容量、组数和全部逐组记录。</p></div><button id="historyRefresh">${state.training.busy ? "…" : "↻"}</button></section><div class="exercise-history-library">${groups.map((item) => { const latest = item.records[0], lastSet = latest.sets.at(-1) || {}; return `<button data-history-exercise="${escapeHTML(item.id)}"><span class="exercise-icon">${exerciseIcon(state.exercises.find((exercise) => exercise.id === item.id) || {movementPattern:""})}</span><span><strong>${escapeHTML(item.name)}</strong><small>最近 ${formatTrainingDate(latest.startedAt, {month:"short",day:"numeric"})} · ${lastSet.weight_value ?? lastSet.weight_kg ?? 0}${lastSet.weight_unit || "kg"} × ${lastSet.reps || 0}</small></span><em>${item.records.length} 次<br>${item.sets} 组</em></button>`; }).join("")}</div>`;
  bottomBar.innerHTML = `<button class="secondary" id="historyWorkoutMode">按训练查看</button><button class="primary" id="historyBack">返回训练</button>`;
  $("#historyWorkoutMode").onclick = () => { state.historyMode = "workouts"; renderHistory(); };
  $("#historyBack").onclick = () => navigate("home");
  $("#historyRefresh").onclick = () => loadTrainingSnapshot();
  document.querySelectorAll("[data-history-exercise]").forEach((button) => button.onclick = () => { state.historyExerciseId = button.dataset.historyExercise; renderHistory(); refreshTrainingSnapshotForExercise(); });
}

function renderHistory() {
  setScreenHeading("训练历史");
  const history = state.training.snapshot?.workoutHistory || [];
  if (!history.length) {
    app.innerHTML = `<div class="empty">${state.training.busy ? "正在同步训练历史…" : escapeHTML(state.training.error || "暂无已同步的结构化训练记录。")}</div>`;
    bottomBar.innerHTML = `<button class="primary" id="historyRefresh">重新同步</button>`;
    $("#historyRefresh").onclick = () => loadTrainingSnapshot();
    return;
  }
  if (state.historyMode === "exercises") return renderExerciseHistory(history);
  const activeIndex = Math.max(0, history.findIndex((item) => item.id === state.historyWorkoutId));
  const active = state.historyWorkoutId ? history[activeIndex] : null;
  if (active) {
    const previous = previousComparableWorkout(history, activeIndex);
    const comparison = compareWorkoutHistory(active, previous);
    app.innerHTML = `<section class="history-detail-hero"><span class="label">${formatTrainingDate(active.startedAt, {year:"numeric",month:"long",day:"numeric",weekday:"short"})}</span><h2>${escapeHTML(active.activityType || "力量训练")}</h2>${sourceBadgeMarkup(active)}<div class="metrics"><div class="metric"><span class="label">训练量变化</span><strong class="${comparison.volumeDelta >= 0 ? "positive" : "negative"}">${signedDelta(comparison.volumeDelta)}</strong><small>kg</small></div><div class="metric"><span class="label">组数变化</span><strong>${signedDelta(comparison.setDelta)}</strong></div><div class="metric"><span class="label">次数变化</span><strong>${signedDelta(comparison.repsDelta)}</strong></div></div><p>${previous ? `对比 ${formatTrainingDate(previous.startedAt, {month:"numeric",day:"numeric"})} 的最近同类训练` : "这是目前最早的可比训练"}</p></section>
    <section class="section"><div class="section-head"><h2>动作进步</h2><span class="label">${active.summary?.setCount || 0} 组</span></div><div class="history-exercises">${comparison.exercises.map((item) => `<article><div><strong>${escapeHTML(item.name || item.exerciseId)}</strong><small>${item.setCount} 组 · ${item.reps} 次 · 最大 ${item.maxWeight}${item.weightUnit}</small></div><span class="${item.volumeDelta >= 0 ? "positive" : "negative"}">${item.previous ? `${signedDelta(item.volumeDelta)} kg` : "首次"}</span></article>`).join("")}</div></section>
    <section class="section"><div class="section-head"><h2>全部组明细</h2></div>${active.exercises.map((exercise) => `<details class="history-exercise-detail"><summary>${escapeHTML(exercise.name)} · ${exercise.sets.length} 组</summary>${exercise.sets.map((set,index) => `<div class="set-row"><span class="set-index">${index + 1}</span><span class="set-main"><strong>${set.weight_value ?? set.weight_kg ?? 0}${set.weight_unit || "kg"} × ${set.reps || 0}</strong><small>${set.pulley_ratio != null ? `配重 ${set.stack_weight_value}${set.weight_unit || "kg"} · ${escapeHTML(pulleyLabel(set.pulley_ratio))} · ` : ""}${LOAD_LABELS[set.load_mode] || "重量"}${set.weight_basis === "suggested" ? ` · ${localeText("起点按推荐值", "started from suggestion")}` : ""}${set.rir != null ? ` · RIR ${set.rir}` : ""}</small></span></div>`).join("")}</details>`).join("")}</section>`;
    bottomBar.innerHTML = `<button class="secondary" id="historyList">返回历史列表</button><button class="primary" id="repeatWorkout">按此训练选动作</button>`;
    $("#historyList").onclick = () => { state.historyWorkoutId = ""; renderHistory(); };
    $("#repeatWorkout").onclick = () => {
      const ids = active.exercises.map((item) => canonicalExerciseId(item.exerciseId));
      const today = { date: active.startedAt?.slice(0, 10), title: "复用历史训练", readinessLabel: "历史模板", exercises: active.exercises.map((item) => ({ exerciseId: canonicalExerciseId(item.exerciseId), name: item.name, sets: item.sets.length })) };
      state.training.snapshot = { ...state.training.snapshot, today: { ...today, ids } };
      navigate("picker", { pickerPresetKey: "bodyos_today" });
    };
    return;
  }
  app.innerHTML = `<section class="history-summary"><div><span class="label">BODY.OS 已同步</span><h2>${history.length} 次训练</h2><p>点开任意一次，自动与上一场包含相同动作的训练比较。</p></div><button id="historyRefresh">${state.training.busy ? "…" : "↻"}</button></section><div class="history-list">${history.map((item,index) => { const previous = previousComparableWorkout(history,index); const comparison = compareWorkoutHistory(item, previous); return `<button data-history-id="${escapeHTML(item.id)}"><time>${formatTrainingDate(item.startedAt, {month:"short",day:"numeric"})}</time><span><strong>${escapeHTML(item.activityType || "力量训练")}</strong><small>${(item.exercises || []).map((exercise) => exercise.name).slice(0,3).join(" · ") || "无动作明细"}</small>${sourceBadgeMarkup(item)}</span><em class="${comparison.volumeDelta >= 0 ? "positive" : "negative"}">${previous ? signedDelta(comparison.volumeDelta, " kg") : "首次"}</em></button>`; }).join("")}</div>`;
  bottomBar.innerHTML = `<button class="secondary" id="historyExerciseMode">历史动作库</button><button class="primary" id="historyBack">返回训练</button>`;
  $("#historyExerciseMode").onclick = () => { state.historyMode = "exercises"; state.historyWorkoutId = ""; renderHistory(); };
  $("#historyBack").onclick = () => navigate("home");
  $("#historyRefresh").onclick = () => loadTrainingSnapshot();
  document.querySelectorAll("[data-history-id]").forEach((button) => button.onclick = () => { state.historyWorkoutId = button.dataset.historyId; renderHistory(); });
}

function renderSummary() {
  setScreenHeading("训练总结"); const summary = sessionSummary(state.session); const groups = groupSets();
  app.innerHTML = `<section class="hero"><div class="label">训练完成</div><div class="timer">${summary.durationMinutes}<small style="font-size:16px"> 分钟</small></div><div class="metrics"><div class="metric"><span class="label">动作</span><strong>${summary.exerciseCount}</strong></div><div class="metric"><span class="label">组数</span><strong>${summary.setCount}</strong></div><div class="metric"><span class="label">训练量</span><strong>${summary.volume}</strong></div></div></section>
  ${state.session.sync.workoutId ? `<div class="import-state">✓ 已导入 Body.OS · <a class="link" href="/?view=fitness">查看训练</a></div>` : ""}
    <section class="section"><div class="section-head"><h2>${localeText("动作记录", "Exercise log")}</h2><span class="label">${summary.reps} ${localeText("次", "reps")}</span></div>${[...groups.entries()].map(([exerciseId, sets]) => `<article class="summary-card"><header class="summary-card-head"><div>${exerciseLabel(sets[0])}${setPreviewMarkup(sets.length, sets.at(-1))}</div><button class="summary-delete" data-delete-exercise="${escapeHTML(exerciseId)}" aria-label="删除 ${escapeHTML(sets[0].exerciseName)}">${localeText("删除", "Delete")}</button></header><details class="exercise-set-details"><summary>${localeText(`查看 / 编辑 ${sets.length} 组明细`, `View / edit ${sets.length} set details`)}</summary><div>${sets.map((set,index) => `<div class="set-row"><span class="set-index">${index + 1}</span><span class="set-main"><strong>${set.weightValue}${set.weightUnit} × ${set.reps}</strong><small>${RECORDING_MODE_LABELS[recordingModeForSet(set)]}${effectiveSuffix(set, " · ")}${set.rir != null ? ` · RIR ${set.rir}` : ""}</small></span><time>${formatTrainingDate(set.completedAt, {hour:"2-digit",minute:"2-digit",hour12:false})}</time><button class="set-edit" data-edit-set="${state.session.sets.indexOf(set)}">${localeText("编辑", "Edit")}</button></div>`).join("")}</div></details></article>`).join("")}</section>
  <section class="section"><div class="section-head"><h2>导出与联动</h2></div><div class="card-list"><button class="exercise-card cloud-action" id="supabaseUpload"><span class="exercise-icon">☁</span><span><strong>${state.session.sync.supabaseDirty ? "有修改，重新上传 Supabase" : state.session.sync.supabaseId ? "已同步 Supabase" : "上传到 Supabase"}</strong><small>${state.session.sync.supabaseId ? "再次上传会安全更新同一条记录" : state.cloud.session ? `已登录 ${escapeHTML(cloudAccountLabel())}` : "使用 Supabase Auth + RLS 保护写入"}</small></span><span class="chevron">${state.cloud.busy ? "…" : "↑"}</span></button><button class="exercise-card" id="copyJson"><span class="exercise-icon">⧉</span><span><strong>复制 Body.OS JSON</strong><small>粘贴到 Body.OS「智能训练捕获」即可快速读取</small></span><span class="chevron">›</span></button>${canDirectBodyOs ? `<button class="exercise-card" id="watchLink"><span class="exercise-icon">⌚</span><span><strong>Apple Watch 训练</strong><small>${state.selectedWatch ? "已选择匹配场次" : state.watchCandidates.length ? `${state.watchCandidates.length} 个候选可选` : "暂不匹配"}</small></span><span class="chevron">›</span></button>` : ""}<button class="exercise-card" id="json"><span class="exercise-icon">{ }</span><span><strong>下载结构化 JSON</strong><small>Body.OS Quick Workout v1</small></span><span class="chevron">↓</span></button><button class="exercise-card" id="markdown"><span class="exercise-icon">M↓</span><span><strong>导出 Markdown</strong><small>可读训练备份</small></span><span class="chevron">↓</span></button></div></section>
  <section class="danger-zone"><div><strong>管理本次训练</strong><small>清空全部组、计时和待同步状态；动作库与离线缓存会保留。</small></div><button class="${state.resetArmed ? "armed" : ""}" id="resetSession">${state.resetArmed ? "确认重置" : "重置本次训练"}</button></section>`;
  bottomBar.innerHTML = `<button class="secondary" id="continue">继续训练</button><button class="primary" id="primaryExport">${canDirectBodyOs ? "一键导入 Body.OS" : "复制 Body.OS JSON"}</button>`;
  $("#continue").onclick = () => { state.session.endedAt = ""; navigate("home"); };
  $("#copyJson").onclick = copyBodyJson; $("#primaryExport").onclick = canDirectBodyOs ? importBodyOS : copyBodyJson;
  $("#supabaseUpload").onclick = state.cloud.config && state.cloud.session ? syncCurrentWorkoutToCloud : () => navigate("cloud");
  document.querySelectorAll("[data-edit-set]").forEach((button) => button.onclick = () => editSessionSet(Number(button.dataset.editSet)));
  $("#watchLink")?.addEventListener("click", () => navigate("watch")); $("#json").onclick = () => download("json"); $("#markdown").onclick = () => download("md");
  bindSessionManagement();
}
function groupSets() { const groups = new Map(); state.session.sets.forEach((set) => { if (!groups.has(set.exerciseId)) groups.set(set.exerciseId, []); groups.get(set.exerciseId).push(set); }); return groups; }

function renderWatch() {
  setScreenHeading("关联 Apple Watch"); app.innerHTML = `<p class="muted">选择与本次力量训练时间最接近的 Apple Watch 场次。不会自动覆盖已有结构化训练。</p><div class="card-list"><label class="watch-card ${!state.selectedWatch ? "active" : ""}"><input type="radio" name="watch" value="" ${!state.selectedWatch ? "checked" : ""}><span><strong>暂不匹配 Apple Watch</strong><small class="muted">保存为独立的 Body.OS 训练</small></span></label>${state.watchCandidates.map((item) => `<label class="watch-card ${state.selectedWatch === item.workoutId ? "active" : ""}"><input type="radio" name="watch" value="${escapeHTML(item.workoutId)}" ${state.selectedWatch === item.workoutId ? "checked" : ""}><span><strong>${formatTrainingDate(item.startTime, {month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit",hour12:false})} · ${Math.round(item.durationMinutes || 0)} 分钟</strong><small class="muted">${Math.round(item.energyKcal || 0)} kcal · 匹配度 ${Math.round((item.matchConfidence || 0)*100)}%</small></span></label>`).join("")}</div>`;
  bottomBar.innerHTML = `<button class="primary" id="watchSave">确认选择</button>`; document.querySelectorAll("input[name=watch]").forEach((input) => input.onchange = () => { state.selectedWatch = input.value; renderWatch(); }); $("#watchSave").onclick = () => navigate("summary");
}

async function importBodyOS() {
  if (!navigator.onLine) { state.session.sync.status = "pending"; await persist(); showToast("当前离线，记录已保存在本机"); return; }
  state.importing = true; renderSummary();
  try {
    const markdown = toMarkdown(state.session); let draftId = state.session.sync.draftId;
    if (!draftId) { const recognized = await api("/api/workout-capture/recognize", { source_type: "manual", text: markdown, original_text: markdown, source_started_at: state.session.startedAt, source_ended_at: state.session.endedAt }); draftId = recognized.draft_id; state.session.sync.draftId = draftId; await persist(); }
    const confirmed = await api("/api/workout-capture/confirm", { draft_id: draftId, matched_workout_id: state.selectedWatch, candidate: buildBodyCandidate(state.session) });
    state.session.sync = { status: "imported", draftId, workoutId: confirmed.workout_id, importedAt: new Date().toISOString() }; await persist(); showToast("已导入 Body.OS");
  } catch (error) { state.session.sync.status = "pending"; await persist(); showToast(error.message || "导入失败，已保留本机记录"); }
  state.importing = false; renderSummary();
}
async function api(url, body) { const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || data.message || `请求失败 ${response.status}`); return data; }

function legacyCopy(value) {
  const input = document.createElement("textarea");
  input.value = value; input.setAttribute("readonly", ""); input.setAttribute("aria-hidden", "true");
  input.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:.01";
  document.body.append(input); input.focus({ preventScroll: true }); input.select(); input.setSelectionRange(0, input.value.length);
  const copied = document.execCommand("copy"); input.remove(); return copied;
}

function showCopyFallback(value) {
  const panel = $("#copyFallback"), input = $("#copyFallbackText");
  input.value = value; panel.classList.remove("hidden"); input.focus({ preventScroll: true }); input.select(); input.setSelectionRange(0, input.value.length);
  $("#copyFallbackRetry").onclick = () => {
    if (legacyCopy(value)) { panel.classList.add("hidden"); showToast("已复制；到 Body.OS 智能训练捕获中粘贴即可"); }
    else { input.focus({ preventScroll: true }); input.select(); input.setSelectionRange(0, input.value.length); showToast("请长按上方内容并选择“复制”"); }
  };
  $("#copyFallbackClose").onclick = () => panel.classList.add("hidden");
}

async function copyBodyJson() {
  const value = JSON.stringify(createExport(state.session), null, 2);
  let copied = false;
  try {
    if (navigator.clipboard?.writeText && window.isSecureContext) { await navigator.clipboard.writeText(value); copied = true; }
  } catch { /* Fall through to the iOS/Safari-compatible selection path. */ }
  if (!copied) copied = legacyCopy(value);
  if (copied) showToast("已复制；到 Body.OS 智能训练捕获中粘贴即可");
  else { showCopyFallback(value); showToast("浏览器未授予剪贴板权限；已显示可手动复制的 JSON"); }
}

function download(type) { const value = type === "json" ? JSON.stringify(createExport(state.session), null, 2) : toMarkdown(state.session); const blob = new Blob([value], { type: type === "json" ? "application/json;charset=utf-8" : "text/markdown;charset=utf-8" }); const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = `body-os-${state.session.startedAt.slice(0,10)}.${type}`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); }

$("#homeButton").onclick = () => { if (canDirectBodyOs) { location.assign("/?view=overview"); } else { navigate("home"); } };
backButton.onclick = navigateBack; quickFinish.onclick = finishSession; window.addEventListener("popstate", () => { const target = location.hash.slice(1) || "home"; state.screen = target; render(); });
$("#languageToggle").onclick = toggleLocale;
window.addEventListener("online", () => { status.textContent = "本机已保存"; if (state.session?.sync.status === "pending") showToast("网络已恢复，可导入 Body.OS"); }); window.addEventListener("offline", () => { status.textContent = "离线记录中"; status.style.color = "var(--orange)"; });
async function queueFinishedSession() {
  const workout = state.session;
  if (!shouldUploadFinishedSession(workout, true, true)) return;
  // Capture before awaiting the queue lock so a new active session cannot replace it.
  const queued = { ...structuredClone(workout), cloudOwnerId: state.cloud.session?.user?.id || "", cloudProjectUrl: state.cloud.config?.url || "" };
  await serializePendingQueueWrite(async () => {
    const pending = (await DB.get("pending-cloud-workouts")) || {};
    pending[queued.id] = queued;
    await DB.set("pending-cloud-workouts", pending);
  });
}

async function removePendingWorkout(id) {
  await serializePendingQueueWrite(async () => {
    const pending = (await DB.get("pending-cloud-workouts")) || {};
    delete pending[id];
    await DB.set("pending-cloud-workouts", pending);
  });
}

async function uploadFinishedSessionAutomatically() {
  if (automaticUploadTask) return automaticUploadTask;
  if (state.cloud.busy || !navigator.onLine || !state.cloud.config || !state.cloud.session) return;
  automaticUploadTask = (async () => {
    await queueFinishedSession();
    const pending = (await DB.get("pending-cloud-workouts")) || {};
    if (!Object.keys(pending).length) return;
    try {
      const session = await ensureCloudSession();
      let uploadedCount = 0;
      for (const workout of Object.values(pending)) {
        if ((workout.cloudOwnerId && workout.cloudOwnerId !== session.user.id) || (workout.cloudProjectUrl && workout.cloudProjectUrl !== state.cloud.config.url)) continue;
        const rows = await uploadWorkout(state.cloud.config, session, createExport(workout));
        const remote = Array.isArray(rows) ? rows[0] : rows;
        uploadedCount += 1;
        let changedDuringUpload = false;
        if (state.session.id === workout.id) {
          changedDuringUpload = JSON.stringify(state.session.sets) !== JSON.stringify(workout.sets);
          state.session.sync = { ...state.session.sync, supabaseId: remote?.id || "uploaded", supabaseUploadedAt: new Date().toISOString(), supabaseDirty: changedDuringUpload };
          await persist();
        }
        if (changedDuringUpload) await queueFinishedSession();
        else await removePendingWorkout(workout.id);
      }
      if (!uploadedCount) return;
      showToast("已完成的训练已上传，Mac 同步后会更新下一次建议");
      await loadTrainingSnapshot({ quiet: true });
    } catch {
      if (pending[state.session.id] && state.session.endedAt) {
        state.session.sync = { ...state.session.sync, supabaseDirty: true };
        await persist();
      }
      showToast("训练已保存在本机，云端暂未上传；联网后会自动重试");
    }
  })();
  try { await automaticUploadTask; } finally { automaticUploadTask = null; }
}

function refreshTrainingInBackground() {
  if (!document.hidden && navigator.onLine && (canDirectBodyOs || (state.cloud.config && state.cloud.session))) { uploadFinishedSessionAutomatically(); loadTrainingSnapshot({ quiet: true }); }
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) { updateClocks(); refreshTrainingInBackground(); uploadFinishedSessionAutomatically(); } });
window.addEventListener("online", refreshTrainingInBackground);
setInterval(refreshTrainingInBackground, 60000);
document.addEventListener("error", (event) => { if (event.target?.classList?.contains("exercise-gif")) { event.target.hidden = true; event.target.parentElement?.classList.add("is-media-error"); } }, true);

async function loadMuscleTargets() { try { const response = await fetch("./catalog/muscle-targets.json"); if (response.ok) state.muscleTargets = (await response.json()).items || {}; } catch { state.muscleTargets = {}; } }
async function loadExerciseLibrary() {
  const cached = await DB.get("exercise-library"), custom = (cached || []).filter((item) => item.isCustom || item.isWger);
  state.exercises = mergeExerciseCatalog(BASE_EXERCISES, custom.map(enrichExercise));
  if (!canDirectBodyOs) { await DB.set("exercise-library", state.exercises); await DB.set("exercise-catalog-version", EXERCISE_CATALOG_VERSION); return; }
  try { const response = await fetch("/api/training/snapshot"); if (!response.ok) return; const data = await response.json(); const items = data.exercise_library || data.exerciseLibrary || []; if (data.body_weight_kg != null) state.session.bodyWeightKg = Number(data.body_weight_kg); if (Array.isArray(items) && items.length) { const remote = items.map((item) => enrichExercise(bodyLibraryExercise(item))).filter((x) => x.id && x.name); const seenIds = new Set(remote.map((item) => item.id)), seenNames = new Set(remote.map((item) => `${item.name}|${item.canonicalNameEn}`.toLowerCase())); state.exercises = mergeOwnerExerciseCatalog(remote, BASE_EXERCISES.filter((item) => !seenIds.has(item.id) && !seenNames.has(`${item.name}|${item.canonicalNameEn}`.toLowerCase())), custom); await DB.set("exercise-library", state.exercises); } } catch {}
}

async function boot() {
  state.locale = (await DB.get("display-locale")) === "en" ? "en" : "zh";
  const savedCloudConfig = await DB.get("supabase-config");
  const savedCloudSession = await DB.get("supabase-session");
  const migration = migrateSupabaseConfig(savedCloudConfig, DEFAULT_SUPABASE_CONFIG, ["https://zvmesprbvoakonvxzpaj.supabase.co"]);
  // Earlier versions used the old default without saving its project config.
  if (!savedCloudConfig && savedCloudSession) migration.projectChanged = true;
  state.cloud.config = migration.config;
  await DB.set("supabase-config", migration.config);
  if (migration.projectChanged) {
    await DB.set("supabase-session", null);
    await DB.set("training-snapshot", null);
  }
  state.cloud.session = await DB.get("supabase-session");
  state.gym = normalizeGymProfile(await DB.get("gym-profile"));
  state.recordingModes = (await DB.get("recording-modes")) || {};
  state.training.raw = await DB.get("training-snapshot"); deriveTrainingSnapshot();
  const saved = await DB.get("active-session"); state.session = saved?.sets && !saved.sync?.workoutId ? saved : createSession();
  state.session.sync = state.session.sync || { status: "local", draftId: "", workoutId: "" };
  if (migration.projectChanged) {
    delete state.session.sync.supabaseId;
    delete state.session.sync.supabaseUploadedAt;
    state.session.sync.supabaseDirty = false;
  }
  state.session.sets = (state.session.sets || []).map((set) => ({ ...set, exerciseId: canonicalExerciseId(set.exerciseId) }));
  state.session.currentExerciseId = canonicalExerciseId(state.session.currentExerciseId || "");
  if (!state.session.timer) {
    const completedDuration = state.session.endedAt ? Math.max(0, new Date(state.session.endedAt) - new Date(state.session.startedAt)) : 0;
    state.session.timer = { running: false, elapsedMs: completedDuration, startedAtMs: null };
  }
  if (state.session.rest && state.session.rest.remainingSeconds == null) {
    state.session.rest = { durationSeconds: state.session.rest.pausedSeconds || 90, remainingSeconds: state.session.rest.endsAt ? Math.max(0, Math.ceil((state.session.rest.endsAt - Date.now()) / 1000)) : (state.session.rest.pausedSeconds || 90), running: false, endsAt: null };
  }
  loadMuscleTargets().then(() => { if (["picker", "entry", "home"].includes(state.screen) && !document.activeElement?.matches("input,textarea,select")) render(); }); await loadExerciseLibrary(); await persist(); const requested = location.hash.slice(1); state.screen = ["home","picker","custom","entry","summary","watch","cloud","history","recommendation","recovery"].includes(requested) ? requested : "home"; if (state.screen === "entry" && !state.draft) state.screen = "home"; render();
  if (canDirectBodyOs || (state.cloud.config && state.cloud.session)) { loadTrainingSnapshot(); uploadFinishedSessionAutomatically(); }
  if ("serviceWorker" in navigator) navigator.serviceWorker.register(new URL("./sw.js", location.href), { scope: "./" }).catch(() => {});
}
boot();
