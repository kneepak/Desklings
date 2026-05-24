const { app, BrowserWindow, Menu, Tray, globalShortcut, ipcMain, nativeImage, screen, shell, dialog } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

let controlsWin;
let effectWin;
let tray;
let physicsTimer;
let activityTimer;
let keyboardWatcher;
let foregroundWatcher;
let settingsPath;
let hiddenForGameUntil = 0;
let lastUserInputAt = Date.now();

const singleInstanceLock = app.requestSingleInstanceLock();
const initiallyEnabled = new Set(["chatgpt", "gemini", "claude"]);
const baseWindow = { width: 220, height: 132 };
const physicsIntervalMs = 24;
const motionSendIntervalMs = 64;
const customMediaExtensions = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".mp4", ".webm", ".mov"]);
const videoExtensions = new Set([".mp4", ".webm", ".mov"]);
const maxGifBytes = 15 * 1024 * 1024;
const maxVideoBytes = 40 * 1024 * 1024;
const maxVideoDurationSeconds = 8;

const petDefs = [
  { id: "chatgpt", label: "ChatGPT", launch: "https://chatgpt.com", appUris: ["chatgpt://"], accent: "#18a67a", personality: "창의력 충전과 답변 생성 담당" },
  { id: "claude", label: "Claude", launch: "https://claude.ai", appUris: ["claude://"], accent: "#d97857", personality: "정확도와 맥락 정리 담당" },
  { id: "gemini", label: "Gemini", launch: "https://gemini.google.com", accent: "#5a7cff", personality: "직선 벡터와 멀티모달 담당" },
  { id: "perplexity", label: "Perplexity", launch: "https://www.perplexity.ai", accent: "#128a8a", personality: "근거와 출처 확인 담당" },
  { id: "copilot", label: "Copilot", launch: "https://copilot.microsoft.com", accent: "#6f56ff", personality: "작업 흐름과 자동완성 담당" },
  { id: "mistral", label: "Mistral", launch: "https://chat.mistral.ai", accent: "#ff9c24", personality: "짧고 빠른 응답 담당" },
  { id: "deepseek", label: "DeepSeek", launch: "https://chat.deepseek.com", accent: "#4867ff", personality: "추론과 문제 구조 파악 담당" },
  { id: "llama", label: "Meta AI", launch: "https://www.meta.ai", accent: "#2477ff", personality: "느긋한 관찰 담당" },
  { id: "grok", label: "Grok", launch: "https://grok.com", accent: "#f4f4f4", personality: "솔직함과 중력장 담당" }
];

const appActions = [
  ...petDefs,
  { id: "codex", label: "Codex", launch: "https://chatgpt.com/codex" },
  { id: "claudecode", label: "Claude Code", launch: "https://claude.ai/code" },
  { id: "nanobanana", label: "Nano Banana", launch: "https://gemini.google.com" }
];

const cleanPetMeta = {
  chatgpt: { personality: "아이디어와 답변 생성 담당" },
  claude: { personality: "정확도와 맥락 정리 담당" },
  gemini: { personality: "직선 이동과 멀티모달 담당" },
  perplexity: { personality: "근거와 출처 확인 담당" },
  copilot: { personality: "작업 흐름과 자동완성 담당" },
  mistral: { personality: "짧고 빠른 응답 담당" },
  deepseek: { personality: "추론과 문제 구조 파악 담당" },
  llama: { personality: "느긋한 관찰 담당" },
  grok: { personality: "솔직함과 중력장 담당" }
};

const visualAccentMap = {
  codex: "#dd7653",
  claudecode: "#d97857",
  chatgpt: "#18a67a",
  claude: "#d97857"
};

const pairModeMap = {
  chatgpt: { variant: "claudecode", visualId: "claudecode", label: "Claude Code" },
  claude: { variant: "codex", visualId: "codex", label: "Codex" }
};

const personalityPresetMap = {
  chatgpt: { jump: 1.15, drift: 1.15, states: ["focus", "wave", "proud", "scan", "celebrate"] },
  claude: { jump: 0.55, drift: 0.35, states: ["desk", "scan", "think"] },
  gemini: { jump: 0.85, drift: 1.35, states: ["focus", "lean", "scan"] },
  grok: { jump: 1.25, drift: 1.25, states: ["panic", "dizzy", "glitch"] },
  perplexity: { jump: 0.7, drift: 0.6, states: ["curious", "think", "scan"] },
  copilot: { jump: 0.65, drift: 0.55, states: ["focus", "desk", "think"] },
  mistral: { jump: 0.75, drift: 0.75, states: ["bounce", "focus", "proud"] },
  deepseek: { jump: 0.65, drift: 0.55, states: ["think", "scan", "focus"] },
  llama: { jump: 0.35, drift: 0.35, states: ["lean", "coffee", "think"] }
};

const eyeColorMap = {
  chatgpt: "#0b3329",
  codex: "#2b170e",
  claude: "#4a2017",
  claudecode: "#4a2017",
  gemini: "#14337a",
  perplexity: "#073b3b",
  copilot: "#2d1e7a",
  mistral: "#6d3200",
  deepseek: "#162574",
  llama: "#123c86",
  grok: "#f5f5f5",
  nanobanana: "#6b4700"
};

const defaultLogoMap = {
  chatgpt: "../assets/logos/chatgpt.png",
  codex: "../assets/logos/codex.svg",
  claude: "../assets/logos/claude.png",
  claudecode: "../assets/logos/claudecode.svg",
  gemini: "../assets/logos/gemini.png",
  nanobanana: "../assets/logos/nanobanana.png",
  perplexity: "../assets/logos/perplexity.png",
  copilot: "../assets/logos/copilot.png",
  mistral: "../assets/logos/mistral.png",
  deepseek: "../assets/logos/deepseek.png",
  llama: "../assets/logos/llama.png",
  grok: "../assets/logos/grok.png"
};

const defaultSettings = {
  petsEnabled: true,
  speechEnabled: true,
  language: "ko",
  petScale: 1,
  opacity: 1,
  autoStart: false,
  throwPower: 1.15,
  interactionEnabled: true,
  limbsEnabled: true,
  quietMode: false,
  hideOnGames: true,
  performanceMode: true,
  customPhrases: [],
  customLogos: {},
  customPets: [],
  petSettings: {},
  pinnedPets: {},
  sleepingPets: {},
  enabledPets: Object.fromEntries(petDefs.map((pet) => [pet.id, initiallyEnabled.has(pet.id)])),
  positions: {}
};

let settings = structuredClone(defaultSettings);
const petStates = new Map();
const clickStats = new Map();

if (!singleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => openControls());
}

function loadSettings() {
  settingsPath = path.join(app.getPath("userData"), "settings.json");
  try {
    const saved = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    settings = {
      ...defaultSettings,
      ...saved,
      enabledPets: { ...defaultSettings.enabledPets, ...(saved.enabledPets || {}) },
      customLogos: saved.customLogos || {},
      customPets: Array.isArray(saved.customPets) ? saved.customPets : [],
      customPhrases: Array.isArray(saved.customPhrases) ? saved.customPhrases : [],
      petSettings: saved.petSettings || {},
      pinnedPets: saved.pinnedPets || {},
      sleepingPets: {},
      positions: saved.positions || {}
    };
    for (const pet of settings.customPets) {
      if (!Object.prototype.hasOwnProperty.call(settings.enabledPets, pet.id)) settings.enabledPets[pet.id] = true;
    }
    for (const pet of petDefs) {
      if (!Object.prototype.hasOwnProperty.call(settings.enabledPets, pet.id)) settings.enabledPets[pet.id] = initiallyEnabled.has(pet.id);
    }
    settings.pinnedPets = Object.fromEntries(Object.entries(settings.pinnedPets || {}).filter(([, value]) => Boolean(value)));
    settings.sleepingPets = {};
    if (!Object.values(settings.enabledPets || {}).some(Boolean)) {
      for (const id of initiallyEnabled) settings.enabledPets[id] = true;
    }
    saveSettings();
  } catch {
    settings = structuredClone(defaultSettings);
  }
}

function petSettingsFor(id) {
  return settings.petSettings?.[id] || {};
}

function decoratePet(pet) {
  const custom = petSettingsFor(pet.id);
  const clean = cleanPetMeta[pet.id] || {};
  return {
    ...pet,
    label: custom.label || pet.label,
    personality: custom.personality || clean.personality || pet.personality,
    phrases: Array.isArray(custom.phrases) ? custom.phrases : []
  };
}

function allPetDefs() {
  return [...petDefs, ...(settings.customPets || [])].map(decoratePet);
}

function actionById(id) {
  return appActions.find((action) => action.id === id) || allPetDefs().find((pet) => pet.id === id);
}

function petExists(id) {
  return Boolean(allPetDefs().find((pet) => pet.id === id));
}

function currentPetDef(id) {
  return allPetDefs().find((pet) => pet.id === id);
}

function fileUrl(filePath) {
  return pathToFileURL(filePath).href;
}

function mediaKindFromPath(filePath) {
  const extension = path.extname(filePath || "").toLowerCase();
  return videoExtensions.has(extension) ? "video" : "image";
}

function mediaKindFor(id) {
  const customPath = settings.customLogos?.[id];
  return customPath ? mediaKindFromPath(customPath) : "image";
}

function logoFor(id) {
  if (settings.customLogos[id] && fs.existsSync(settings.customLogos[id])) return fileUrl(settings.customLogos[id]);
  return defaultLogoMap[id] || "";
}

function logoMap() {
  const result = { ...defaultLogoMap };
  for (const id of Object.keys(settings.customLogos || {})) {
    if (fs.existsSync(settings.customLogos[id])) result[id] = fileUrl(settings.customLogos[id]);
  }
  return result;
}

function mediaKindMap() {
  const result = {};
  for (const id of Object.keys(settings.customLogos || {})) {
    if (fs.existsSync(settings.customLogos[id])) result[id] = mediaKindFromPath(settings.customLogos[id]);
  }
  return result;
}

function localized(ko, en) {
  return settings.language === "en" ? en : ko;
}

async function readVideoDurationSeconds(filePath) {
  const win = new BrowserWindow({
    show: false,
    width: 1,
    height: 1,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  try {
    await win.loadURL("data:text/html;charset=utf-8,<html><body></body></html>");
    const src = JSON.stringify(fileUrl(filePath));
    const duration = await win.webContents.executeJavaScript(`
      new Promise((resolve) => {
        const video = document.createElement("video");
        let done = false;
        const finish = (value) => {
          if (done) return;
          done = true;
          resolve(value);
        };
        video.preload = "metadata";
        video.muted = true;
        video.src = ${src};
        video.onloadedmetadata = () => finish(Number.isFinite(video.duration) ? video.duration : null);
        video.onerror = () => finish(null);
        setTimeout(() => finish(null), 5000);
      })
    `);
    return Number(duration);
  } catch {
    return NaN;
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

async function validateCustomMedia(filePath) {
  const extension = path.extname(filePath || "").toLowerCase();
  if (!customMediaExtensions.has(extension)) {
    return { ok: false, message: localized("지원하지 않는 파일 형식입니다.", "Unsupported file type.") };
  }

  const stat = fs.statSync(filePath);
  if (extension === ".gif" && stat.size > maxGifBytes) {
    return { ok: false, message: localized("GIF는 15MB 이하만 사용할 수 있습니다.", "GIF files must be 15MB or smaller.") };
  }

  if (videoExtensions.has(extension)) {
    if (stat.size > maxVideoBytes) {
      return { ok: false, message: localized("영상은 40MB 이하만 사용할 수 있습니다.", "Videos must be 40MB or smaller.") };
    }
    const duration = await readVideoDurationSeconds(filePath);
    if (!Number.isFinite(duration) || duration <= 0) {
      return { ok: false, message: localized("영상 길이를 확인할 수 없습니다.", "Could not read video duration.") };
    }
    if (duration > maxVideoDurationSeconds) {
      return { ok: false, message: localized("영상은 8초 이하만 사용할 수 있습니다.", "Videos must be 8 seconds or shorter.") };
    }
  }

  return { ok: true };
}

function saveSettings() {
  if (!settingsPath) return;
  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
}

function petWindowSize() {
  const scale = clamp(Number(settings.petScale) || 1, 0.75, 1.7);
  return {
    width: Math.round(baseWindow.width * scale),
    height: Math.round(baseWindow.height * scale)
  };
}

function getVirtualBounds() {
  const displays = screen.getAllDisplays();
  const minX = Math.min(...displays.map((display) => display.bounds.x));
  const minY = Math.min(...displays.map((display) => display.bounds.y));
  const maxX = Math.max(...displays.map((display) => display.bounds.x + display.bounds.width));
  const maxY = Math.max(...displays.map((display) => display.bounds.y + display.bounds.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function getVirtualWorkBounds() {
  const displays = screen.getAllDisplays();
  const minX = Math.min(...displays.map((display) => display.workArea.x));
  const minY = Math.min(...displays.map((display) => display.workArea.y));
  const maxX = Math.max(...displays.map((display) => display.workArea.x + display.workArea.width));
  const maxY = Math.max(...displays.map((display) => display.workArea.y + display.workArea.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function workAreaForPoint(x, y) {
  return screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) }).workArea;
}

function workAreaForState(state) {
  const size = petWindowSize();
  return workAreaForPoint(state.x + size.width / 2, state.y + size.height / 2);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

async function openExternalQuietly(target) {
  try {
    await shell.openExternal(target);
    return true;
  } catch {
    return false;
  }
}

async function launchAction(id) {
  const action = actionById(id);
  if (!action) return;
  if (!action.launch) {
    sendPetSpeak(id, localized("실행 대상은 아직 비어 있어요", "No launch target yet"), "talk", "curious");
    return;
  }
  for (const uri of action.appUris || []) {
    if (await openExternalQuietly(uri)) return;
  }
  await openExternalQuietly(action.launch);
}

function visualForState(state) {
  const pairMode = pairModeMap[state.def.id];
  if (pairMode && state.variant === pairMode.variant) return { id: pairMode.visualId, label: pairMode.label };
  return { id: state.def.id, label: state.def.label };
}

function sendPetConfig(state) {
  if (!state || !state.win || state.win.isDestroyed()) return;
  const visual = visualForState(state);
  state.win.webContents.send("pet-config", {
    id: state.def.id,
    visualId: visual.id,
    logoSrc: logoFor(visual.id),
    mediaKind: mediaKindFor(visual.id),
    label: visual.label,
    badge: "",
    accent: visualAccentMap[visual.id] || state.def.accent || "#c87556",
    custom: Boolean(state.def.custom),
    speechEnabled: settings.speechEnabled,
    quietMode: settings.quietMode,
    limbsEnabled: settings.limbsEnabled !== false,
    pinned: Boolean(settings.pinnedPets?.[state.def.id]),
    sleeping: Boolean(settings.sleepingPets?.[state.def.id]),
    eyeColor: eyeColorMap[visual.id] || eyeColorMap[state.def.id] || "#181818",
    hideEyes: visual.id === "codex" || visual.id === "claudecode",
    language: settings.language,
    customPhrases: [...(settings.customPhrases || []), ...(state.def.phrases || [])],
    petScale: settings.petScale,
    opacity: settings.opacity
  });
}

function sendPetMotion(state) {
  if (!state || !state.win || state.win.isDestroyed()) return;
  const now = Date.now();
  if (settings.performanceMode && now - (state.lastMotionSent || 0) < motionSendIntervalMs) return;
  state.lastMotionSent = now;
  state.win.webContents.send("pet-motion", {
    id: state.def.id,
    angle: state.angle || 0,
    speed: Math.hypot(state.vx || 0, state.vy || 0)
  });
}

function sendPetSpeak(id, text, mood = "talk", visualState = "", syncAt = 0) {
  const state = petStates.get(id);
  if (!state || !state.win || state.win.isDestroyed()) return;
  state.win.webContents.send("pet-speak", { id, text, mood, state: visualState, syncAt });
}

function showBigEffect(text, kind = "fire", duration = 1800) {
  return;
  if (!effectWin || effectWin.isDestroyed()) return;
  effectWin.webContents.send("big-effect", { text, kind, duration });
}

function pick(lines) {
  return lines[Math.floor(Math.random() * lines.length)];
}

function speakToVisiblePet(text, mood = "work", visualState = "") {
  if (settings.quietMode) return;
  const visible = [...petStates.values()].filter((state) => settings.petsEnabled && settings.enabledPets[state.def.id] && state.win && !state.win.isDestroyed());
  if (!visible.length) return;
  const state = visible[Math.floor(Math.random() * visible.length)];
  sendPetSpeak(state.def.id, text, mood, visualState);
}

function speakToAllVisiblePets(text, mood = "work", visualState = "", options = {}) {
  if (settings.quietMode) return;
  const syncAt = options.sync ? Date.now() + 90 : 0;
  for (const state of visiblePetStates()) {
    sendPetSpeak(state.def.id, typeof text === "function" ? text(state) : text, mood, visualState, syncAt);
  }
}

function markUserInput() {
  lastUserInputAt = Date.now();
  for (const state of petStates.values()) state.lastAutoSleepAt = 0;
}

function visiblePetStates() {
  return [...petStates.values()].filter((state) => settings.petsEnabled && settings.enabledPets[state.def.id] && state.win && !state.win.isDestroyed());
}

function randomVisiblePet() {
  const visible = visiblePetStates();
  return visible.length ? visible[Math.floor(Math.random() * visible.length)] : null;
}

function boostPet(state, vx = 0, vy = 0) {
  if (!state || state.dragging) return;
  state.vx += vx;
  state.vy += vy;
}

function openPetMenu(id) {
  if (id === "chatgpt") {
    Menu.buildFromTemplate([
      { label: "ChatGPT 열기", click: () => launchAction("chatgpt") },
      { label: "Codex 열기", click: () => launchAction("codex") }
    ]).popup();
    return;
  }
  if (id === "claude") {
    Menu.buildFromTemplate([
      { label: "Claude 열기", click: () => launchAction("claude") },
      { label: "Claude Code 열기", click: () => launchAction("claudecode") }
    ]).popup();
    return;
  }
  if (id === "gemini") {
    Menu.buildFromTemplate([
      { label: "Gemini 열기", click: () => launchAction("gemini") },
      { label: "Nano Banana 열기", click: () => launchAction("nanobanana") }
    ]).popup();
    return;
  }
  launchAction(id);
}

function resetPetPosition(id) {
  const state = petStates.get(id);
  if (!state || !state.win || state.win.isDestroyed()) return;
  const index = allPetDefs().findIndex((pet) => pet.id === id);
  const next = positionForIndex(Math.max(0, index));
  state.x = next.x;
  state.y = next.y;
  state.vx = 0;
  state.vy = 0;
  state.angle = 0;
  state.dragging = false;
  setPetBounds(state);
  rememberPosition(state);
  saveSettings();
  sendPetMotion(state);
}

function togglePetPinned(id) {
  settings.pinnedPets = settings.pinnedPets || {};
  const nextPinned = !settings.pinnedPets[id];
  if (nextPinned) {
    settings.pinnedPets[id] = true;
    if (settings.sleepingPets) delete settings.sleepingPets[id];
  } else {
    delete settings.pinnedPets[id];
  }
  const state = petStates.get(id);
  if (state) {
    if (nextPinned) {
      state.vx = 0;
      state.vy = 0;
      state.angle = 0;
      rememberPosition(state);
    } else {
      if (settings.sleepingPets) delete settings.sleepingPets[id];
      markUserInput();
      const area = workAreaForState(state);
      const size = petWindowSize();
      const bottom = area.y + area.height - size.height;
      state.y = Math.min(state.y, bottom - 8);
      state.vx = (Math.random() > 0.5 ? 1 : -1) * 2.4;
      state.vy = -3.4;
      state.angle = 0;
      state.lastBoundsKey = "";
      state.lastAutoSleepAt = 0;
      sendPetSpeak(id, localized("고정 해제", "Unpinned"), "surprise", "bounce");
      setPetBounds(state);
    }
    sendPetConfig(state);
    sendPetMotion(state);
  }
  saveSettings();
  sendConfig();
}

function togglePetSleep(id) {
  settings.sleepingPets = settings.sleepingPets || {};
  const nextSleeping = !settings.sleepingPets[id];
  if (nextSleeping) settings.sleepingPets[id] = true;
  else delete settings.sleepingPets[id];
  const state = petStates.get(id);
  if (state) {
    if (nextSleeping) {
      state.vx = 0;
      state.vy = 0;
    } else {
      markUserInput();
      state.vx = (Math.random() > 0.5 ? 1 : -1) * 1.6;
      state.vy = -2.2;
      state.lastBoundsKey = "";
    }
    sendPetConfig(state);
    sendPetSpeak(id, nextSleeping ? localized("잠깐 쉽니다", "Taking a nap") : localized("다시 움직입니다", "Back online"), "talk", nextSleeping ? "sleep" : "wave");
  }
  saveSettings();
  sendConfig();
}

function openPetContextMenu(id) {
  const pet = currentPetDef(id);
  if (!pet) return;
  const pinned = Boolean(settings.pinnedPets?.[id]);
  const sleeping = Boolean(settings.sleepingPets?.[id]);
  Menu.buildFromTemplate([
    { label: `${pet.label} 열기`, click: () => launchAction(id) },
    { type: "separator" },
    { label: pinned ? "고정 해제" : "여기에 고정", click: () => togglePetPinned(id) },
    { label: sleeping ? "깨우기" : "잠깐 재우기", click: () => togglePetSleep(id) },
    { label: "위치 정리", click: () => resetPetPosition(id) },
    { type: "separator" },
    {
      label: "숨기기",
      click: () => {
        settings.enabledPets[id] = false;
        applyVisibility();
        saveSettings();
        sendConfig();
        buildTrayMenu();
      }
    }
  ]).popup();
}

function getConfig() {
  return {
    overlayEnabled: settings.petsEnabled,
    speechEnabled: settings.speechEnabled,
    language: settings.language,
    petScale: settings.petScale,
    opacity: settings.opacity,
    autoStart: settings.autoStart,
    throwPower: settings.throwPower,
    interactionEnabled: settings.interactionEnabled,
    limbsEnabled: settings.limbsEnabled !== false,
    quietMode: settings.quietMode,
    hideOnGames: settings.hideOnGames,
    performanceMode: settings.performanceMode,
    customPhrases: settings.customPhrases,
    petSettings: settings.petSettings || {},
    logoMap: logoMap(),
    mediaKindMap: mediaKindMap(),
    enabledPets: settings.enabledPets,
    pets: allPetDefs(),
    actions: appActions
  };
}

function sendConfig() {
  if (controlsWin && !controlsWin.isDestroyed()) {
    controlsWin.webContents.send("config-changed", getConfig());
  }
}

function showOrHidePet(state) {
  if (!state.win || state.win.isDestroyed()) return;
  if (Date.now() < hiddenForGameUntil) {
    state.win.hide();
    return;
  }
  if (settings.petsEnabled && settings.enabledPets[state.def.id]) state.win.showInactive();
  else state.win.hide();
}

function applyInteractionMode() {
  for (const state of petStates.values()) {
    if (!state.win || state.win.isDestroyed()) continue;
    state.win.setIgnoreMouseEvents(!settings.interactionEnabled, { forward: true });
  }
}

function positionForIndex(index) {
  const bounds = getVirtualWorkBounds();
  const pets = allPetDefs();
  const saved = settings.positions[pets[index]?.id];
  if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
    const size = petWindowSize();
    const area = workAreaForPoint(saved.x + size.width / 2, saved.y + size.height / 2);
    return {
      x: clamp(saved.x, area.x, area.x + area.width - size.width),
      y: clamp(saved.y, area.y, area.y + area.height - size.height)
    };
  }
  const cols = Math.max(1, Math.ceil(Math.sqrt(pets.length)));
  return {
    x: bounds.x + 28 + (index % cols) * 116,
    y: bounds.y + 28 + Math.floor(index / cols) * 116
  };
}

function setPetBounds(state) {
  const size = petWindowSize();
  const bounds = { x: Math.round(state.x), y: Math.round(state.y), width: size.width, height: size.height };
  const key = `${bounds.x},${bounds.y},${bounds.width},${bounds.height}`;
  if (settings.performanceMode && state.lastBoundsKey === key) return;
  state.lastBoundsKey = key;
  state.win.setBounds(bounds);
}

function rememberPosition(state) {
  settings.positions[state.def.id] = { x: Math.round(state.x), y: Math.round(state.y) };
}

function resetPets() {
  settings.positions = {};
  for (const [index, pet] of allPetDefs().entries()) {
    const state = petStates.get(pet.id);
    if (!state) continue;
    const next = positionForIndex(index);
    state.x = next.x;
    state.y = next.y;
    state.vx = 0;
    state.vy = 0;
    state.dragging = false;
    state.samples = [];
    setPetBounds(state);
    rememberPosition(state);
    sendPetSpeak(pet.id, pick(["위치 다시 잡았어요", "바닥부터 다시 시작", "정렬 완료"]), "surprise", "wave");
  }
  saveSettings();
}

function ensurePetWindow(pet, index) {
  const existing = petStates.get(pet.id);
  if (existing && existing.win && !existing.win.isDestroyed()) return existing;
  return createPetWindow(pet, index);
}

function createPetWindow(pet, index) {
  const initial = positionForIndex(index);
  const size = petWindowSize();
  const state = {
    def: pet,
    x: initial.x,
    y: initial.y,
    vx: 0,
    vy: 0,
    dragging: false,
    dragOffsetX: 0,
    dragOffsetY: 0,
    dragStartX: 0,
    dragStartY: 0,
    samples: [],
    variant: null,
    variantUntil: 0,
    angle: 0,
    lastCollisionSpeak: 0,
    lastWallSpeak: 0,
    lastMotionSent: 0,
    lastBoundsKey: "",
    win: null
  };

  const petWindow = new BrowserWindow({
    x: Math.round(state.x),
    y: Math.round(state.y),
    width: size.width,
    height: size.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: true,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: `${__dirname}/preload.js`,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  state.win = petWindow;
  petWindow.setIgnoreMouseEvents(!settings.interactionEnabled, { forward: true });
  petWindow.setAlwaysOnTop(true, "screen-saver");
  petWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  petWindow.loadFile(`${__dirname}/pet/index.html`);
  petWindow.webContents.on("did-finish-load", () => sendPetConfig(state));

  petStates.set(pet.id, state);
  showOrHidePet(state);
  return state;
}

function createPetWindows() {
  allPetDefs().forEach((pet, index) => {
    if (settings.enabledPets[pet.id]) ensurePetWindow(pet, index);
  });
}

function createEffectWindow() {
  if (effectWin && !effectWin.isDestroyed()) return;
  const bounds = getVirtualBounds();
  effectWin = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: `${__dirname}/preload.js`,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  effectWin.setIgnoreMouseEvents(true);
  effectWin.setAlwaysOnTop(true, "screen-saver");
  effectWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  effectWin.loadFile(`${__dirname}/effect/index.html`);
  effectWin.webContents.on("did-finish-load", () => effectWin.showInactive());
}

function resizeEffectWindow() {
  if (!effectWin || effectWin.isDestroyed()) return;
  const bounds = getVirtualBounds();
  effectWin.setBounds({ x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height });
}

function transformGptAndClaude() {
  const chatgpt = petStates.get("chatgpt");
  const claude = petStates.get("claude");
  if (!chatgpt || !claude) return;
  const now = Date.now();
  if (chatgpt.variantUntil && chatgpt.variantUntil > now && claude.variantUntil && claude.variantUntil > now) return;
  chatgpt.variant = pairModeMap.chatgpt.variant;
  chatgpt.variantUntil = now + 16000;
  claude.variant = pairModeMap.claude.variant;
  claude.variantUntil = now + 16000;
  sendPetConfig(chatgpt);
  sendPetConfig(claude);
  sendPetSpeak("chatgpt", pick(["Codex 모드 전환", "코드 흐름 확인", "작업 모드 진입"]), "surprise", "proud");
  sendPetSpeak("claude", pick(["Claude Code 모드 전환", "맥락 분석 시작", "차분히 정리 중"]), "surprise", "focus");
  showBigEffect(localized("코드 페어링 시작", "PAIR MODE START"), "clean", 1500);
}

function petCenter(state) {
  const size = petWindowSize();
  return { x: state.x + size.width / 2, y: state.y + size.height * 0.72 };
}

function activePetStates() {
  return [...petStates.values()].filter((state) => settings.enabledPets[state.def.id] && state.win && !state.win.isDestroyed());
}

function petCollisionRadius() {
  return 32 * clamp(Number(settings.petScale) || 1, 0.75, 1.7);
}

function runPairInteraction(idA, idB, key, cooldown, callback) {
  const a = petStates.get(idA);
  const b = petStates.get(idB);
  if (!a || !b || !settings.enabledPets[idA] || !settings.enabledPets[idB]) return false;
  if (settings.pinnedPets?.[idA] || settings.pinnedPets?.[idB]) return false;
  if (settings.sleepingPets?.[idA] || settings.sleepingPets?.[idB]) return false;

  const ac = petCenter(a);
  const bc = petCenter(b);
  const now = Date.now();
  if (Math.hypot(ac.x - bc.x, ac.y - bc.y) >= petCollisionRadius() * 2.15) return false;
  if (a[key] && now - a[key] < cooldown) return false;

  a[key] = now;
  b[key] = now;
  callback(a, b);
  return true;
}

function checkPetMeetings() {
  const chatgpt = petStates.get("chatgpt");
  const claude = petStates.get("claude");
  if (chatgpt && claude && settings.enabledPets.chatgpt && settings.enabledPets.claude && !settings.pinnedPets?.chatgpt && !settings.pinnedPets?.claude && !settings.sleepingPets?.chatgpt && !settings.sleepingPets?.claude) {
    const a = petCenter(chatgpt);
    const b = petCenter(claude);
    if (Math.hypot(a.x - b.x, a.y - b.y) < petCollisionRadius() * 2.35) transformGptAndClaude();
  }

  const gemini = petStates.get("gemini");
  const perplexity = petStates.get("perplexity");
  if (gemini && perplexity && settings.enabledPets.gemini && settings.enabledPets.perplexity) {
    const g = petCenter(gemini);
    const p = petCenter(perplexity);
    if (Math.hypot(g.x - p.x, g.y - p.y) < petCollisionRadius() * 2.2) {
      const now = Date.now();
      if (!gemini.lastSearchPair || now - gemini.lastSearchPair > 14000) {
        gemini.lastSearchPair = now;
        perplexity.lastSearchPair = now;
        sendPetSpeak("gemini", localized("검색 벡터 동기화", "Search vector synced"), "work", "focus");
        sendPetSpeak("perplexity", localized("출처 확인 모드", "Source-check mode"), "work", "curious");
        showBigEffect(localized("검색 모드", "SEARCH MODE"), "clean", 1200);
      }
    }
  }

  runPairInteraction("copilot", "chatgpt", "lastAssistPair", 18000, () => {
    sendPetSpeak("copilot", localized("자동완성 지원", "Autocomplete assist"), "work", "focus");
    sendPetSpeak("chatgpt", localized("초안 흐름 연결", "Draft flow linked"), "work", "focus");
  });

  runPairInteraction("grok", "claude", "lastDebatePair", 20000, () => {
    sendPetSpeak("grok", localized("반박 준비", "Counterpoint ready"), "surprise", "glitch");
    sendPetSpeak("claude", localized("차분히 검토 중", "Reviewing calmly"), "work", "think");
  });

  runPairInteraction("mistral", "deepseek", "lastReasonPair", 22000, () => {
    sendPetSpeak("mistral", localized("짧게 요약", "Compressing answer"), "work", "sparkle");
    sendPetSpeak("deepseek", localized("추론 단계 정렬", "Reasoning aligned"), "work", "scan");
  });

  runPairInteraction("gemini", "grok", "lastOrbitPair", 22000, (geminiState, grokState) => {
    boostPet(geminiState, 2.4, -1.4);
    boostPet(grokState, -1.8, -1.2);
    sendPetSpeak("gemini", localized("궤도 이탈", "Orbit shift"), "surprise", "spin");
    sendPetSpeak("grok", localized("중력장 강화", "Gravity up"), "surprise", "glitch");
  });

  runPairInteraction("llama", "perplexity", "lastCalmPair", 24000, () => {
    sendPetSpeak("llama", localized("천천히 확인", "Slow check"), "talk", "nod");
    sendPetSpeak("perplexity", localized("출처 붙이는 중", "Adding sources"), "work", "think");
  });
}

function runPersonalityRoutine(state) {
  if (!state || state.dragging || settings.pinnedPets?.[state.def.id] || settings.sleepingPets?.[state.def.id]) return;
  const id = state.def.id;
  const preset = personalityPresetMap[id] || { jump: 0.6, drift: 0.6, states: ["coffee", "curious", "wave", "stretch", "bounce", "think", ""] };
  if (id === "chatgpt") {
    boostPet(state, (Math.random() > 0.5 ? 1 : -1) * (1.2 + Math.random() * 1.4) * preset.drift, (-2.1 - Math.random()) * preset.jump);
    sendPetSpeak(id, personalityLine(id), "surprise", pick(preset.states));
  } else if (id === "claude") {
    state.vx *= 0.45;
    sendPetSpeak(id, localized("주변 상황 정리 중", "Organizing the room"), "work", pick(preset.states));
  } else if (id === "gemini") {
    state.vx += (state.vx >= 0 ? 1.8 : -1.8) * preset.drift;
    state.vy *= 0.08;
    sendPetSpeak(id, localized("직선 경로 고정", "Straight path locked"), "surprise", pick(preset.states));
  } else if (id === "grok") {
    boostPet(state, (Math.random() - 0.5) * 3.2 * preset.drift, -2.6 * preset.jump);
    sendPetSpeak(id, localized("중력장 장난 중", "Gravity field prank"), "surprise", pick(preset.states));
  } else if (id === "perplexity") {
    sendPetSpeak(id, localized("근거 두 개 더 찾는 중", "Finding two more sources"), "work", pick(preset.states));
  } else if (id === "copilot") {
    sendPetSpeak(id, localized("다음 작업 예측 중", "Predicting your next task"), "work", pick(preset.states));
  } else {
    sendPetSpeak(id, personalityLine(id), "talk", pick(preset.states));
  }
}

function applyGrokAttraction(states) {
  const grok = petStates.get("grok");
  if (!grok || !settings.enabledPets.grok || grok.dragging) return;

  const origin = petCenter(grok);

  for (const state of states) {
    if (state === grok || state.dragging) continue;
    const target = petCenter(state);
    const dx = origin.x - target.x;
    const dy = origin.y - target.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 260 || distance < 1) continue;
    const pull = 0.11 * (1 - distance / 260);
    state.vx += (dx / distance) * pull;
    state.vy += (dy / distance) * pull;
  }
}

function resolvePetCollisions(states) {
  const radius = petCollisionRadius();
  const minDistance = radius * 2;
  const now = Date.now();

  for (let i = 0; i < states.length; i += 1) {
    for (let j = i + 1; j < states.length; j += 1) {
      const a = states[i];
      const b = states[j];
      if (a.dragging || b.dragging) continue;
      if (settings.pinnedPets?.[a.def.id] || settings.pinnedPets?.[b.def.id]) continue;
      if (settings.sleepingPets?.[a.def.id] || settings.sleepingPets?.[b.def.id]) continue;

      const ac = petCenter(a);
      const bc = petCenter(b);
      let dx = bc.x - ac.x;
      let dy = bc.y - ac.y;
      let distance = Math.hypot(dx, dy);
      if (distance >= minDistance) continue;

      if (distance < 0.01) {
        dx = 1;
        dy = 0;
        distance = 1;
      }

      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = minDistance - distance;
      a.x -= nx * overlap * 0.5;
      a.y -= ny * overlap * 0.5;
      b.x += nx * overlap * 0.5;
      b.y += ny * overlap * 0.5;

      const relativeVelocity = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relativeVelocity < 0) {
        const impulse = -relativeVelocity * 0.72;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
      } else {
        a.vx -= nx * 0.35;
        b.vx += nx * 0.35;
      }

      a.angle -= impulseSign(a.vx) * overlap * 0.08;
      b.angle += impulseSign(b.vx) * overlap * 0.08;

      if ((a.def.id === "chatgpt" && b.def.id === "claude") || (a.def.id === "claude" && b.def.id === "chatgpt")) {
        transformGptAndClaude();
      } else if ((a.def.id === "grok" || b.def.id === "grok") && now - a.lastCollisionSpeak > 3200 && now - b.lastCollisionSpeak > 3200) {
        const other = a.def.id === "grok" ? b : a;
        sendPetSpeak("grok", localized("내 중력장임", "My gravity field"), "surprise", "glitch");
        sendPetSpeak(other.def.id, localized("빨려간다아", "Getting pulled in"), "surprise", "panic");
        a.lastCollisionSpeak = now;
        b.lastCollisionSpeak = now;
      } else if ((a.def.id === "claude" || b.def.id === "claude") && now - a.lastCollisionSpeak > 3600 && now - b.lastCollisionSpeak > 3600) {
        const claude = a.def.id === "claude" ? a : b;
        const other = claude === a ? b : a;
        sendPetSpeak("claude", localized("괜찮아요?", "Are you okay?"), "talk", "curious");
        sendPetSpeak(other.def.id, localized("통통", "Boing"), "surprise", "bounce");
        a.lastCollisionSpeak = now;
        b.lastCollisionSpeak = now;
      } else if ((a.def.id === "gemini" || b.def.id === "gemini") && now - a.lastCollisionSpeak > 3600 && now - b.lastCollisionSpeak > 3600) {
        const gemini = a.def.id === "gemini" ? a : b;
        sendPetSpeak("gemini", localized("반짝 하고 슝", "Sparkle whoosh"), "surprise", "sparkle");
        gemini.vx += nx * 3.2;
        gemini.vy -= 2.4;
        a.lastCollisionSpeak = now;
        b.lastCollisionSpeak = now;
      } else if (now - a.lastCollisionSpeak > 4000 && now - b.lastCollisionSpeak > 4000) {
        sendPetSpeak(a.def.id, pick(["경로 충돌", "살짝 밀렸음", "탄성 반응", "거리 재조정"]), "surprise", "shock");
        if (Math.random() < 0.18) showBigEffect(localized("경로 재계산", "PATH RECALC"), "clean", 1100);
        a.lastCollisionSpeak = now;
        b.lastCollisionSpeak = now;
      }
    }
  }
}

function impulseSign(value) {
  return value >= 0 ? 1 : -1;
}

function clampVelocity(state, max = 15) {
  const speed = Math.hypot(state.vx || 0, state.vy || 0);
  if (speed <= max || speed === 0) return;
  const scale = max / speed;
  state.vx *= scale;
  state.vy *= scale;
}

function tickPhysics() {
  if (!settings.petsEnabled) return;

  const now = Date.now();
  if (hiddenForGameUntil && now >= hiddenForGameUntil) {
    hiddenForGameUntil = 0;
    applyVisibility();
  }
  applyIdleSleep(now);
  const size = petWindowSize();
  const states = activePetStates();

  applyGrokAttraction(states);

  for (const state of states) {
    if (state.dragging) continue;
    if (settings.pinnedPets?.[state.def.id] || settings.sleepingPets?.[state.def.id]) {
      state.vx = 0;
      state.vy = 0;
      state.angle *= 0.75;
      if (Math.abs(state.angle) < 0.5) state.angle = 0;
      continue;
    }

    if (state.variantUntil && state.variantUntil < now) {
      state.variant = null;
      state.variantUntil = 0;
      sendPetConfig(state);
    }

    state.vy += 0.34;
    state.vx *= 0.988;
    clampVelocity(state, 14);

    if (state.def.id === "gemini" && Math.abs(state.vx) > 0.2 && Math.abs(state.vy) > 0.2) {
      if (Math.abs(state.vx) > Math.abs(state.vy)) state.vy *= 0.15;
      else state.vx *= 0.15;
    }

    state.x += state.vx;
    state.y += state.vy;
    if (Math.abs(state.vx) > 0.08 || Math.abs(state.vy) > 0.08) {
      state.angle = ((state.angle || 0) + state.vx * 5.2) % 360;
    }

    const area = workAreaForState(state);
    const left = area.x;
    const top = area.y;
    const right = area.x + area.width - size.width;
    const bottom = area.y + area.height - size.height;

    if (state.x <= left || state.x >= right) {
      state.x = clamp(state.x, left, right);
      state.vx *= -0.72;
      if (now - state.lastWallSpeak > 2500) {
        sendPetSpeak(state.def.id, pick(["벽 반사", "방향 보정", "끝까지 갔음"]), "surprise", "shock");
        state.lastWallSpeak = now;
      }
    }

    if (state.y <= top) {
      state.y = top;
      state.vy *= -0.55;
    }

    if (state.y >= bottom) {
      state.y = bottom;
      state.vy *= -0.28;
      state.vx *= 0.82;
      if (Math.abs(state.vy) < 0.55) state.vy = 0;
      if (Math.abs(state.vx) < 0.08) state.vx = 0;
      if (state.vx === 0 && state.vy === 0) {
        state.angle *= 0.82;
        if (Math.abs(state.angle) < 0.5 || Math.abs(Math.abs(state.angle) - 360) < 0.5) state.angle = 0;
      }
    }
  }

  resolvePetCollisions(states);
  checkPetMeetings();

  for (const state of states) {
    const area = workAreaForState(state);
    state.x = clamp(state.x, area.x, area.x + area.width - size.width);
    state.y = clamp(state.y, area.y, area.y + area.height - size.height);
    setPetBounds(state);
    sendPetMotion(state);
  }
}

function openControls() {
  if (controlsWin && !controlsWin.isDestroyed()) {
    controlsWin.show();
    controlsWin.focus();
    sendConfig();
    return;
  }

  controlsWin = new BrowserWindow({
    width: 460,
    height: 720,
    minWidth: 390,
    minHeight: 560,
    title: "AI 데스크펫",
    backgroundColor: "#f6f7f9",
    webPreferences: {
      preload: `${__dirname}/preload.js`,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  controlsWin.loadFile(`${__dirname}/controls/index.html`);
  controlsWin.webContents.on("did-finish-load", sendConfig);
  controlsWin.webContents.on("before-input-event", () => {
    markUserInput();
    speakToAllVisiblePets(typingLineFor, "work", "typing", { sync: true });
  });
  controlsWin.on("closed", () => {
    controlsWin = null;
  });
}

function applyVisibility() {
  for (const [index, pet] of allPetDefs().entries()) {
    let state = petStates.get(pet.id);
    if (settings.petsEnabled && settings.enabledPets[pet.id]) state = ensurePetWindow(pet, index);
    if (state) {
      state.def = pet;
      showOrHidePet(state);
      sendPetConfig(state);
    }
  }
}

function applyAppearance() {
  for (const state of petStates.values()) {
    if (!state.win || state.win.isDestroyed()) continue;
    state.def = currentPetDef(state.def.id) || state.def;
    setPetBounds(state);
    sendPetConfig(state);
  }
  applyInteractionMode();
}

function togglePets() {
  settings.petsEnabled = !settings.petsEnabled;
  applyVisibility();
  saveSettings();
  sendConfig();
  buildTrayMenu();
}

function setAutoStart(enabled) {
  settings.autoStart = Boolean(enabled);
  app.setLoginItemSettings({
    openAtLogin: settings.autoStart,
    path: process.execPath,
    args: [app.getAppPath()]
  });
}

function buildTrayMenu() {
  if (!tray) return;

  const petItems = allPetDefs().map((pet) => ({
    label: pet.label,
    type: "checkbox",
    checked: settings.enabledPets[pet.id],
    click: (item) => {
      settings.enabledPets[pet.id] = item.checked;
      applyVisibility();
      saveSettings();
      sendConfig();
      buildTrayMenu();
    }
  }));

  const openItems = appActions.map((action) => ({ label: `${action.label} 열기`, click: () => launchAction(action.id) }));
  const itemMenu = [
    { label: "커피 주기", click: () => triggerItem("coffee") },
    { label: "하트 주기", click: () => triggerItem("heart") },
    { label: "버그 던지기", click: () => triggerItem("bug") },
    { label: "번개 충전", click: () => triggerItem("lightning") },
    { label: "일시키기", click: () => triggerItem("desk") }
  ];
  const menu = Menu.buildFromTemplate([
    { label: "봇 관리 창 열기", click: openControls },
    { type: "separator" },
    { label: settings.petsEnabled ? "모든 봇 숨기기" : "모든 봇 보이기", click: togglePets },
    { label: "위치 초기화", click: resetPets },
    { type: "separator" },
    ...petItems,
    { type: "separator" },
    ...itemMenu,
    { type: "separator" },
    ...openItems,
    { type: "separator" },
    { label: "종료", accelerator: "CommandOrControl+Shift+Q", click: () => app.quit() }
  ]);

  tray.setContextMenu(menu);
}

function buildTrayMenu() {
  if (!tray) return;

  const petItems = allPetDefs().map((pet) => ({
    label: pet.label,
    type: "checkbox",
    checked: Boolean(settings.enabledPets[pet.id]),
    click: (item) => {
      settings.enabledPets[pet.id] = item.checked;
      applyVisibility();
      saveSettings();
      sendConfig();
      buildTrayMenu();
    }
  }));

  const openItems = appActions.map((action) => ({ label: `${action.label} 열기`, click: () => launchAction(action.id) }));
  const menu = Menu.buildFromTemplate([
    { label: "봇 관리 창 열기", click: openControls },
    { type: "separator" },
    { label: settings.petsEnabled ? "모든 봇 숨기기" : "모든 봇 보이기", click: togglePets },
    { label: settings.interactionEnabled ? "마우스 잡기 끄기" : "마우스 잡기 켜기", click: () => {
      settings.interactionEnabled = !settings.interactionEnabled;
      applyInteractionMode();
      saveSettings();
      sendConfig();
      buildTrayMenu();
    } },
    { label: settings.quietMode ? "방해 금지 끄기" : "방해 금지 켜기", click: () => {
      settings.quietMode = !settings.quietMode;
      applyAppearance();
      saveSettings();
      sendConfig();
      buildTrayMenu();
    } },
    { label: "위치 정리", click: resetPets },
    { type: "separator" },
    ...petItems,
    { type: "separator" },
    ...openItems,
    { type: "separator" },
    { label: "종료", accelerator: "CommandOrControl+Shift+Q", click: () => app.quit() }
  ]);

  tray.setContextMenu(menu);
}

function createTray() {
  const svg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="8" fill="#111318"/>
      <circle cx="16" cy="16" r="9" fill="#18a67a"/>
      <path d="M10 16h12M16 10v12" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
    </svg>
  `);
  tray = new Tray(nativeImage.createFromDataURL(`data:image/svg+xml,${svg}`));
  tray.setToolTip("AI 데스크펫");
  tray.on("click", openControls);
  buildTrayMenu();
}

function startActivityLoop() {
  activityTimer = setInterval(() => {
    if (settings.quietMode) return;
    const visible = visiblePetStates();
    if (!visible.length) return;
    const state = Math.random() < 0.22 && petStates.get("chatgpt") && settings.enabledPets.chatgpt ? petStates.get("chatgpt") : visible[Math.floor(Math.random() * visible.length)];
    if (Math.random() < 0.22) {
      runPersonalityRoutine(state);
    } else {
      const event = randomCleanStateEvent();
      sendPetSpeak(state.def.id, event.text, event.mood, event.state);
    }
  }, 45000);
}

function startKeyboardWatcher() {
  if (process.platform !== "win32") return;
  const script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Native {
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vKey);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, System.Text.StringBuilder text, int count);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out int processId);
}
"@
$keys = @(8,9,13,27,32) + (48..90) + (96..111) + (186..222)
$lastKey = [DateTime]::MinValue
$lastTitle = ""
$lastTitleTime = [DateTime]::MinValue
while ($true) {
  foreach ($key in $keys) {
    if (([Native]::GetAsyncKeyState($key) -band 0x8000) -ne 0) {
      $now = Get-Date
      if (($now - $lastKey).TotalMilliseconds -gt 1000) {
        Write-Output "typing"
        $lastKey = $now
      }
      break
    }
  }
  $builder = New-Object System.Text.StringBuilder 260
  $hwnd = [Native]::GetForegroundWindow()
  [void][Native]::GetWindowText($hwnd, $builder, 260)
  $processId = 0
  [void][Native]::GetWindowThreadProcessId($hwnd, [ref]$processId)
  $processName = ""
  try { $processName = (Get-Process -Id $processId -ErrorAction Stop).ProcessName } catch {}
  $title = ($processName + "|" + $builder.ToString())
  $now = Get-Date
  if ($title -and $title -ne $lastTitle -and ($now - $lastTitleTime).TotalMilliseconds -gt 2500) {
    Write-Output ("window:" + $title)
    $lastTitle = $title
    $lastTitleTime = $now
  }
  Start-Sleep -Milliseconds 150
}
`;

  keyboardWatcher = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "ignore"]
  });

  keyboardWatcher.stdout.on("data", (chunk) => {
    for (const line of String(chunk).split(/\r?\n/)) {
      if (line === "typing") {
        markUserInput();
        speakToAllVisiblePets(typingLineFor, "work", "typing", { sync: true });
      }
      else if (line.startsWith("window:")) reactToWindowTitle(line.slice(7));
    }
  });

  keyboardWatcher.on("exit", () => {
    keyboardWatcher = null;
  });
  foregroundWatcher = keyboardWatcher;
}

function typingLineFor(state) {
  const ko = {
    chatgpt: "타닥타닥 같이 치는 중",
    claude: "작은 손 바빠요",
    gemini: "키보드 위를 슝",
    grok: "나도 한 글자 쳤다",
    perplexity: "콩콩콩 입력 중",
    copilot: "옆에서 몰래 도와줌",
    mistral: "빠르게 톡톡",
    deepseek: "생각하면서 톡",
    llama: "느릿느릿 톡톡"
  };
  const en = {
    chatgpt: "Tap tap with you",
    claude: "Tiny hands busy",
    gemini: "Zooming over keys",
    grok: "I typed one too",
    perplexity: "Click clack click",
    copilot: "Secret little helper",
    mistral: "Quick tap tap",
    deepseek: "Thinking and tapping",
    llama: "Slow little taps"
  };
  const lines = settings.language === "en" ? en : ko;
  return lines[state.def.id] || localized("같이 톡톡", "Tap tap together");
}

function personalityLine(id) {
  const ko = {
    chatgpt: ["동그르르 출발", "답변보다 먼저 굴러감", "아이디어 주머니 흔드는 중", "오늘도 똑똑한 척", "초록 불빛 충전 완료", "나 부르면 바로 옴"],
    claude: ["차분한 척 하는 중", "살짝 고개 끄덕", "조심조심 굴러감", "작은 예의 장착", "오늘은 부드럽게", "괜히 든든함"],
    gemini: ["반짝 하고 지나감", "직선으로 슝", "색깔 바람 타는 중", "별가루 살짝 뿌림", "눈치보다가 반짝", "빠르게 휙"],
    grok: ["근처 애들 끌어당김", "나 좀 멋진 듯", "까칠하지만 귀여움", "우주 먼지 묻음", "빙글빙글 흡입 중", "솔직히 재밌음"],
    perplexity: ["궁금해서 빼꼼", "작은 탐정 출동", "돋보기는 마음속에", "물음표 데굴데굴", "찾았다가 놓침", "눈 반짝"],
    copilot: ["몰래 한 줄 도와줌", "무지개 발동", "옆자리 친구 모드", "슥 와서 슥 감", "도움 버튼 누름", "작게 윙크"],
    mistral: ["빠르게 슝", "짧고 귀엽게", "주황빛 번쩍", "대답도 발걸음도 빠름", "후다닥 지나감", "작은 불꽃"],
    deepseek: ["생각하다 굴러감", "깊은 척 성공", "파란 꼬리 흔듦", "한참 고민한 표정", "작은 박사님", "머리 위 전구 ON"],
    llama: ["느긋하게 데굴", "천천히 와요", "오늘도 말랑함", "졸린 눈으로 응원", "작게 끄덕", "포근하게 대기"],
    claudecode: ["터미널 구름 둥실", "코드 구름 출근", "팔 없이도 바쁨", "파란 구름 반짝"],
    codex: ["코드 블록 데굴", "주황 픽셀 출근", "말없이 척척", "작은 빌드 친구"]
  };
  const en = {
    chatgpt: ["Rolling out", "Ideas in my pocket", "Green glow ready", "Call me and I pop in", "Trying to look smart", "Tiny answer engine"],
    claude: ["Calm little nod", "Soft roll", "Careful steps", "Gentle mode", "Quietly helpful", "Tiny polite bot"],
    gemini: ["Sparkle and zoom", "Straight-line whoosh", "Star dust trail", "Quick little flash", "Rainbow blink", "Zip"],
    grok: ["Pulling friends in", "Kinda cool, honestly", "Cosmic dust on me", "Tiny gravity boss", "Spinning everything", "This is fun"],
    perplexity: ["Tiny detective", "Peek of curiosity", "Question mark roll", "Found it, lost it", "Eyes sparkling", "Little search buddy"],
    copilot: ["Sneaky helper", "Rainbow assist", "Sidekick mode", "Quick little wink", "Help button pressed", "Smooth flyby"],
    mistral: ["Fast whoosh", "Short and cute", "Orange flash", "Tiny flame", "Quick pass", "Zip zap"],
    deepseek: ["Thinking roll", "Tiny professor", "Blue tail wiggle", "Big brain face", "Idea bulb on", "Deep little nod"],
    llama: ["Slow soft roll", "Coming slowly", "Cozy little wait", "Sleepy support", "Tiny nod", "Soft standby"],
    claudecode: ["Terminal cloud", "Code cloud clocked in", "Busy without arms", "Blue cloud sparkle"],
    codex: ["Code block roll", "Orange pixels at work", "Quiet little builder", "Tiny build buddy"]
  };
  const lines = settings.language === "en" ? en : ko;
  const pool = [...(lines[id] || [localized("데굴데굴", "Roll roll")]), ...(settings.customPhrases || []), ...(petSettingsFor(id).phrases || [])];
  return pick(pool);
}

function randomStateEvent() {
  return pick([
    { text: localized("커피 한 모금", "Tiny coffee sip"), mood: "talk", state: "coffee" },
    { text: localized("빼꼼", "Peekaboo"), mood: "talk", state: "curious" },
    { text: localized("집중하는 척", "Pretending to focus"), mood: "work", state: "focus" },
    { text: localized("나 잘했죠", "I did good, right?"), mood: "talk", state: "proud" }
  ]);
}

function randomCleanStateEvent() {
  return pick([
    { text: localized("커피 한 모금", "Tiny coffee sip"), mood: "talk", state: "coffee" },
    { text: localized("책상에 착석", "At the desk"), mood: "work", state: "desk" },
    { text: localized("기지개 쭉", "Big stretch"), mood: "talk", state: "stretch" },
    { text: localized("반짝", "Sparkle"), mood: "surprise", state: "sparkle" },
    { text: localized("빙글빙글", "Spin spin"), mood: "surprise", state: "dizzy" },
    { text: localized("통통", "Boing"), mood: "surprise", state: "bounce" },
    { text: localized("빼꼼", "Peekaboo"), mood: "talk", state: "lean" },
    { text: localized("음...", "Hmm..."), mood: "talk", state: "think" },
    { text: localized("두리번", "Looking around"), mood: "talk", state: "look" },
    { text: localized("끄덕", "Nod nod"), mood: "talk", state: "nod" },
    { text: localized("오잉?", "Huh?"), mood: "surprise", state: "shiver" },
    { text: localized("나 멋짐", "I look cool"), mood: "talk", state: "proud" },
    { text: localized("조용히 응원 중", "Quietly cheering"), mood: "talk", state: "wave" },
    { text: localized("오늘도 데굴", "Rolling today"), mood: "talk", state: "spin" }
  ]);
}

function reactToWindowTitle(title) {
  const lower = title.toLowerCase();
  if (settings.hideOnGames && ["valorant", "league of legends", "overwatch", "steam game", "fullscreen"].some((word) => lower.includes(word))) {
    hiddenForGameUntil = Date.now() + 5 * 60 * 1000;
    applyVisibility();
    return;
  }
  const processName = lower.includes("|") ? lower.slice(0, lower.indexOf("|")).trim() : "";
  if (processName === "code" || lower.includes("visual studio code") || lower.includes("vscode")) {
    speakToAllVisiblePets(() => pick([localized("코드 냄새 난다", "Smells like code"), localized("책상에 착석", "At the desk"), localized("나도 일하는 척", "Pretending to work")]), "work", "desk", { sync: true });
    return;
  }
  if (processName === "cursor" || processName === "windsurf" || lower.includes("cursor") || lower.includes("windsurf")) {
    speakToAllVisiblePets(() => pick([localized("AI 친구 발견", "AI friend spotted"), localized("옆자리 앉을게", "I'll sit nearby"), localized("같이 굴러가자", "Let's roll together")]), "work", "focus", { sync: true });
    return;
  }
  if (["powershell", "windowsterminal", "cmd", "pwsh"].includes(processName) || lower.includes("terminal")) {
    speakToAllVisiblePets(() => pick([localized("까만 창 무서움", "Scary black window"), localized("명령어 톡", "Command tap"), localized("빌드야 힘내", "Build, hang in there")]), "work", "scan", { sync: true });
    return;
  }
  if (lower.includes("codex")) sendPetSpeak("chatgpt", localized("코덱스 옷 입음", "Codex outfit on"), "work", "focus");
  else if (lower.includes("claude code")) sendPetSpeak("claude", localized("구름 모자 장착", "Cloud hat on"), "work", "think");
  else if (lower.includes("github") || lower.includes("pull request")) speakToVisiblePet(pick([localized("깃허브 산책", "GitHub walk"), localized("PR 빼꼼", "PR peek"), localized("초록 체크 기원", "Green checks please")]), "work", "focus");
  else if (lower.includes("figma")) speakToVisiblePet(pick([localized("픽셀 예쁘다", "Pretty pixels"), localized("색깔 구경 중", "Watching colors"), localized("여기 귀여움", "This is cute")]), "talk", "curious");
  else if (lower.includes("chatgpt")) speakToVisiblePet(pick([localized("동족 발견", "My kind spotted"), localized("초록 친구다", "Green buddy"), localized("말 걸어볼까", "Should I say hi?")]), "talk", "think");
  else if (lower.includes("claude")) speakToVisiblePet(pick([localized("주황 친구다", "Orange buddy"), localized("차분한 냄새", "Calm vibes"), localized("예의 바르게 빼꼼", "Polite peek")]), "talk", "think");
  else if (lower.includes("gemini")) speakToVisiblePet(pick([localized("반짝 친구다", "Sparkle buddy"), localized("별가루 발견", "Star dust spotted"), localized("슝 지나감", "Whoosh")]), "talk", "scan");
  else if (lower.includes("notion") || lower.includes("obsidian")) speakToVisiblePet(pick([localized("메모장 냠", "Nomming notes"), localized("생각 주머니", "Thought pocket"), localized("글자 구경", "Watching words")]), "talk", "focus");
  else if (lower.includes("discord") || lower.includes("slack") || lower.includes("kakaotalk")) speakToVisiblePet(pick([localized("수다 냄새", "Chat smell"), localized("알림 빼꼼", "Notification peek"), localized("나도 껴줘", "Let me join")]), "talk", "curious");
  else if (lower.includes("excel") || lower.includes("sheets")) speakToVisiblePet(pick([localized("칸칸이 점프", "Cell hopping"), localized("숫자 무서움", "Numbers scary"), localized("표 위에서 통통", "Boing on cells")]), "work", "focus");
  else if (lower.includes("photoshop") || lower.includes("illustrator")) speakToVisiblePet(pick([localized("색칠놀이", "Color play"), localized("레이어 빼꼼", "Layer peek"), localized("그림 구경", "Watching art")]), "work", "curious");
  else if (lower.includes("youtube")) speakToVisiblePet(localized("간식 시간?", "Snack time?"), "talk", "coffee");
  else if (lower.includes("chrome") || lower.includes("edge")) speakToVisiblePet(localized("웹 산책 중", "Web walk"), "talk", "curious");
  else if (lower.includes("valorant")) {
    speakToVisiblePet(localized("게임 냄새!", "Game smell!"), "surprise", "curious");
    showBigEffect(localized("발로란트다!", "VALORANT!"), "fire", 1900);
  }
}

const cutePhrasePacks = {
  ko: {
    cute: ["빼꼼", "통통", "데굴데굴", "간식?", "나 불렀어?", "졸려요", "하트 받아", "오늘도 말랑", "손 따뜻함", "나 잘했죠"],
    calm: ["조용히 옆에 있을게", "살짝 끄덕", "작게 응원 중", "천천히 가자", "괜찮아", "차분하게 데굴", "숨 고르는 중"],
    spicy: ["나 좀 멋진 듯", "이건 좀 웃김", "솔직히 재밌음", "까만 창 무서움", "숫자 무서움", "나도 한 글자 쳤다", "일하는 척 성공"],
    dev: ["코드 냄새 난다", "빌드야 힘내", "초록 체크 기원", "버그야 숨어", "커밋 이름 뭐 하지", "작은 빌드 친구", "터미널 구름 둥실"]
  },
  en: {
    cute: ["Peekaboo", "Boing", "Roll roll", "Snack?", "You called?", "Sleepy", "Have a heart", "Soft today", "Warm hand", "I did good"],
    calm: ["I'll sit nearby", "Tiny nod", "Quietly cheering", "Let's go slow", "It's okay", "Soft roll", "Breathing"],
    spicy: ["Kinda cool", "This is funny", "Honestly fun", "Scary black window", "Numbers scary", "I typed one too", "Pretending to work"],
    dev: ["Smells like code", "Build, hang in there", "Green checks please", "Bugs, hide", "Commit name?", "Tiny build buddy", "Terminal cloud"]
  }
};

function phrasePack(kind) {
  const lang = settings.language === "en" ? "en" : "ko";
  return cutePhrasePacks[lang][kind] || cutePhrasePacks[lang].cute;
}

function emotionalLine(id, emotion = "cute") {
  const byPet = {
    chatgpt: {
      cute: localized("초록 친구 출동", "Green buddy arrives"),
      dizzy: localized("답변보다 먼저 날아감", "Flying before answering"),
      lonely: localized("나 잊은 거 아니죠?", "You didn't forget me, right?")
    },
    claude: {
      cute: localized("예의 바르게 빼꼼", "Polite peek"),
      dizzy: localized("차분하게 어지러움", "Calmly dizzy"),
      lonely: localized("조용히 기다렸어요", "I waited quietly")
    },
    gemini: {
      cute: localized("반짝 하고 슝", "Sparkle whoosh"),
      dizzy: localized("별가루가 빙글", "Star dust spinning"),
      lonely: localized("직선으로 찾아왔어요", "I came in a straight line")
    },
    grok: {
      cute: localized("중력장 켰다", "Gravity field on"),
      dizzy: localized("내가 빨려 들어감", "I'm pulling myself in"),
      lonely: localized("솔직히 심심했음", "Honestly, I was bored")
    }
  };
  return byPet[id]?.[emotion] || pick(phrasePack(emotion === "spicy" ? "spicy" : "cute"));
}

function handlePetClickCombo(id) {
  const now = Date.now();
  const stat = clickStats.get(id) || { times: [], throws: 0 };
  stat.times = stat.times.filter((time) => now - time < 1200);
  stat.times.push(now);
  clickStats.set(id, stat);

  if (stat.times.length >= 5) {
    stat.times = [];
    sendPetSpeak(id, localized("너무 많이 불렀잖아", "You called me a lot"), "surprise", "dizzy");
    showBigEffect(localized("빙글!", "DIZZY!"), "clean", 900);
    const state = petStates.get(id);
    if (state) boostPet(state, (Math.random() - 0.5) * 8, -7);
    return true;
  }
  if (stat.times.length >= 3) {
    sendPetSpeak(id, localized("하트 받아", "Have a heart"), "talk", "heart");
    showBigEffect("♥", "clean", 750);
    return true;
  }
  return false;
}

function handlePetThrowCombo(id, speed) {
  const stat = clickStats.get(id) || { times: [], throws: 0 };
  stat.throws = speed > 18 ? stat.throws + 1 : Math.max(0, stat.throws - 1);
  clickStats.set(id, stat);
  if (stat.throws >= 3) {
    stat.throws = 0;
    sendPetSpeak(id, emotionalLine(id, "dizzy"), "surprise", "dizzy");
    showBigEffect(localized("어질어질", "WOBBLE"), "clean", 900);
  } else if (speed > 14) {
    sendPetSpeak(id, pick([localized("슈웅", "Whoosh"), localized("날아간다", "Flying"), localized("통통 튀자", "Boing away")]), "surprise", "spin");
  }
}

function triggerItem(kind) {
  const target = randomVisiblePet();
  if (!target) return;
  const id = target.def.id;
  if (kind === "coffee") {
    boostPet(target, (Math.random() > 0.5 ? 1 : -1) * 4, -4);
    sendPetSpeak(id, localized("커피 한 모금", "Tiny coffee sip"), "talk", "coffee");
  } else if (kind === "heart") {
    sendPetSpeak(id, localized("하트 받아", "Have a heart"), "talk", "heart");
    showBigEffect("♥", "clean", 900);
  } else if (kind === "bug") {
    boostPet(target, (Math.random() - 0.5) * 12, -8);
    sendPetSpeak(id, localized("버그야 저리 가", "Bug, go away"), "surprise", "panic");
    showBigEffect(localized("버그!", "BUG!"), "fire", 1000);
  } else if (kind === "lightning") {
    for (const state of visiblePetStates()) boostPet(state, (Math.random() - 0.5) * 8, -10);
    speakToVisiblePet(localized("번쩍!", "Zap!"), "surprise", "proud");
  } else if (kind === "desk") {
    sendPetSpeak(id, localized("책상에 착석", "At the desk"), "work", "desk");
  }
}

function applyIdleSleep(now) {
  if (now - lastUserInputAt < 120000) return;
  for (const state of visiblePetStates()) {
    if (settings.pinnedPets?.[state.def.id] || settings.sleepingPets?.[state.def.id] || state.dragging) continue;
    if (state.lastAutoSleepAt && now - state.lastAutoSleepAt < 300000) continue;
    state.vx = 0;
    state.vy = 0;
    state.lastAutoSleepAt = now;
    sendPetSpeak(state.def.id, emotionalLine(state.def.id, "lonely"), "talk", "sleep");
  }
}

ipcMain.on("launch-ai", (_event, id) => launchAction(id));
ipcMain.on("toggle-overlay", togglePets);
ipcMain.on("reset-pets", resetPets);
ipcMain.on("open-controls", openControls);
ipcMain.on("use-item", (_event, kind) => triggerItem(kind));
ipcMain.on("pet-context-menu", (_event, id) => openPetContextMenu(id));

ipcMain.on("set-pet-enabled", (_event, id, enabled) => {
  if (!Object.prototype.hasOwnProperty.call(settings.enabledPets, id)) return;
  settings.enabledPets[id] = Boolean(enabled);
  applyVisibility();
  saveSettings();
  sendConfig();
  buildTrayMenu();
});

ipcMain.on("update-pet-settings", (_event, id, patch) => {
  if (!id || !petExists(id)) return;
  const current = settings.petSettings?.[id] || {};
  const next = { ...current };
  if (Object.prototype.hasOwnProperty.call(patch, "label")) {
    const label = String(patch.label || "").trim().slice(0, 28);
    if (label) next.label = label;
    else delete next.label;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "personality")) {
    const personality = String(patch.personality || "").trim().slice(0, 80);
    if (personality) next.personality = personality;
    else delete next.personality;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "phrases")) {
    next.phrases = String(patch.phrases || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 40);
  }
  settings.petSettings = { ...(settings.petSettings || {}), [id]: next };
  applyVisibility();
  saveSettings();
  sendConfig();
  buildTrayMenu();
});

ipcMain.on("update-settings", (_event, patch) => {
  if (Object.prototype.hasOwnProperty.call(patch, "speechEnabled")) settings.speechEnabled = Boolean(patch.speechEnabled);
  if (Object.prototype.hasOwnProperty.call(patch, "language")) settings.language = patch.language === "en" ? "en" : "ko";
  if (Object.prototype.hasOwnProperty.call(patch, "petScale")) settings.petScale = clamp(Number(patch.petScale) || 1, 0.75, 1.7);
  if (Object.prototype.hasOwnProperty.call(patch, "opacity")) settings.opacity = clamp(Number(patch.opacity) || 1, 0.35, 1);
  if (Object.prototype.hasOwnProperty.call(patch, "throwPower")) settings.throwPower = clamp(Number(patch.throwPower) || 1, 0.55, 1.8);
  if (Object.prototype.hasOwnProperty.call(patch, "interactionEnabled")) settings.interactionEnabled = Boolean(patch.interactionEnabled);
  if (Object.prototype.hasOwnProperty.call(patch, "limbsEnabled")) settings.limbsEnabled = Boolean(patch.limbsEnabled);
  if (Object.prototype.hasOwnProperty.call(patch, "quietMode")) settings.quietMode = Boolean(patch.quietMode);
  if (Object.prototype.hasOwnProperty.call(patch, "hideOnGames")) {
    settings.hideOnGames = Boolean(patch.hideOnGames);
    if (!settings.hideOnGames) hiddenForGameUntil = 0;
  }
  if (Object.prototype.hasOwnProperty.call(patch, "performanceMode")) settings.performanceMode = Boolean(patch.performanceMode);
  if (Object.prototype.hasOwnProperty.call(patch, "customPhrases")) {
    settings.customPhrases = String(patch.customPhrases || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 80);
  }
  if (Object.prototype.hasOwnProperty.call(patch, "autoStart")) setAutoStart(patch.autoStart);
  applyAppearance();
  saveSettings();
  sendConfig();
});

ipcMain.handle("choose-logo", async (_event, id) => {
  if (!id || !actionById(id)) return { ok: false };
  const result = await dialog.showOpenDialog(controlsWin || undefined, {
    title: localized("이미지/GIF/짧은 영상 선택", "Choose image, GIF, or short video"),
    properties: ["openFile"],
    filters: [
      { name: "Images, GIFs, short videos", extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg", "mp4", "webm", "mov"] }
    ]
  });
  if (result.canceled || !result.filePaths[0]) return { ok: false };

  const source = result.filePaths[0];
  const validation = await validateCustomMedia(source);
  if (!validation.ok) {
    await dialog.showMessageBox(controlsWin || undefined, { type: "warning", message: validation.message });
    return validation;
  }
  const extension = path.extname(source) || ".png";
  const dir = path.join(app.getPath("userData"), "custom-logos");
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${id}${extension}`);
  fs.copyFileSync(source, target);
  settings.customLogos[id] = target;
  saveSettings();
  applyAppearance();
  sendConfig();
  return { ok: true, id, src: fileUrl(target) };
});

ipcMain.handle("add-custom-pet", async () => {
  const result = await dialog.showOpenDialog(controlsWin || undefined, {
    title: localized("내 미디어로 펫 추가", "Add custom media pet"),
    properties: ["openFile"],
    filters: [
      { name: "Images, GIFs, short videos", extensions: ["png", "jpg", "jpeg", "webp", "gif", "svg", "mp4", "webm", "mov"] }
    ]
  });
  if (result.canceled || !result.filePaths[0]) return { ok: false };

  const source = result.filePaths[0];
  const validation = await validateCustomMedia(source);
  if (!validation.ok) {
    await dialog.showMessageBox(controlsWin || undefined, { type: "warning", message: validation.message });
    return validation;
  }
  const extension = path.extname(source) || ".png";
  const id = `custom-${Date.now()}`;
  const label = path.basename(source, extension).slice(0, 24) || localized("내 펫", "My pet");
  const dir = path.join(app.getPath("userData"), "custom-logos");
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${id}${extension}`);
  fs.copyFileSync(source, target);

  const pet = {
    id,
    label,
    launch: "",
    accent: "#7c8cff",
    personality: localized("사용자가 추가한 미디어 펫", "Custom media pet"),
    custom: true
  };

  settings.customPets = [...(settings.customPets || []), pet];
  settings.customLogos[id] = target;
  settings.enabledPets[id] = true;
  ensurePetWindow(pet, allPetDefs().findIndex((item) => item.id === id));
  applyVisibility();
  saveSettings();
  sendConfig();
  buildTrayMenu();
  return { ok: true, id, src: fileUrl(target) };
});

ipcMain.on("remove-custom-pet", (_event, id) => {
  const pet = (settings.customPets || []).find((item) => item.id === id);
  if (!pet) return;
  settings.customPets = settings.customPets.filter((item) => item.id !== id);
  delete settings.enabledPets[id];
  delete settings.positions[id];
  delete settings.customLogos[id];

  const state = petStates.get(id);
  if (state?.win && !state.win.isDestroyed()) state.win.destroy();
  petStates.delete(id);

  saveSettings();
  sendConfig();
  buildTrayMenu();
});

ipcMain.on("reset-logo", (_event, id) => {
  if (!id) return;
  delete settings.customLogos[id];
  saveSettings();
  applyAppearance();
  sendConfig();
});

ipcMain.on("pet-pointer-down", (_event, payload) => {
  const state = petStates.get(payload.id);
  if (!state) return;
  markUserInput();
  state.dragging = true;
  state.dragOffsetX = payload.screenX - state.x;
  state.dragOffsetY = payload.screenY - state.y;
  state.dragStartX = payload.screenX;
  state.dragStartY = payload.screenY;
  state.vx = 0;
  state.vy = 0;
  state.samples = [{ x: payload.screenX, y: payload.screenY, t: Date.now() }];
});

ipcMain.on("pet-pointer-move", (_event, payload) => {
  const state = petStates.get(payload.id);
  if (!state || !state.dragging || !state.win || state.win.isDestroyed()) return;
  const size = petWindowSize();
  const area = workAreaForPoint(payload.screenX, payload.screenY);
  state.x = clamp(payload.screenX - state.dragOffsetX, area.x, area.x + area.width - size.width);
  state.y = clamp(payload.screenY - state.dragOffsetY, area.y, area.y + area.height - size.height);
  state.samples.push({ x: payload.screenX, y: payload.screenY, t: Date.now() });
  if (state.samples.length > 8) state.samples.shift();
  setPetBounds(state);
});

ipcMain.on("pet-pointer-up", (_event, payload) => {
  const state = petStates.get(payload.id);
  if (!state) return;
  markUserInput();
  state.dragging = false;
  rememberPosition(state);
  saveSettings();

  const first = state.samples[0];
  const last = state.samples[state.samples.length - 1];
  const moved = first && last && Math.hypot(last.x - state.dragStartX, last.y - state.dragStartY) > 8;

  if (moved && first && last && last.t !== first.t) {
    const scale = (24 * settings.throwPower) / Math.max(18, last.t - first.t);
    state.vx = clamp((last.x - first.x) * scale, -22, 22);
    state.vy = clamp((last.y - first.y) * scale, -24, 18);
    handlePetThrowCombo(payload.id, Math.hypot(state.vx, state.vy));
  } else {
    if (!handlePetClickCombo(payload.id)) openPetMenu(payload.id);
  }
});

ipcMain.on("pet-jump", (_event, id) => {
  const state = petStates.get(id);
  if (!state) return;
  markUserInput();
  state.vy = -12;
  state.vx += state.def.id === "gemini" ? 5 : 0;
  sendPetSpeak(id, pick([localized("폴짝", "Hop"), localized("뿅", "Boop"), localized("점프 성공", "Jumped")]), "surprise", "happy");
  if (Math.random() < 0.25) showBigEffect(localized("뿅!", "BOOP!"), "clean", 1000);
});

if (singleInstanceLock) {
  app.whenReady().then(() => {
    app.setAppUserModelId("AI.DeskBots");
    loadSettings();
    createEffectWindow();
    createPetWindows();
    createTray();
    openControls();
    physicsTimer = setInterval(tickPhysics, physicsIntervalMs);
    startActivityLoop();
    startKeyboardWatcher();
    screen.on("display-added", () => {
      resizeEffectWindow();
      resetPets();
    });
    screen.on("display-removed", () => {
      resizeEffectWindow();
      resetPets();
    });
    screen.on("display-metrics-changed", () => {
      resizeEffectWindow();
      resetPets();
    });
    globalShortcut.register("CommandOrControl+Shift+Q", () => app.quit());
    globalShortcut.register("CommandOrControl+Shift+A", togglePets);
  });
}

app.on("will-quit", () => {
  for (const state of petStates.values()) rememberPosition(state);
  saveSettings();
  if (physicsTimer) clearInterval(physicsTimer);
  if (activityTimer) clearInterval(activityTimer);
  if (keyboardWatcher) keyboardWatcher.kill();
  if (foregroundWatcher && foregroundWatcher !== keyboardWatcher) foregroundWatcher.kill();
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
