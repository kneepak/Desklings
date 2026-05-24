let petId = "";
let petLabel = "AI";
let speechEnabled = true;
let quietMode = false;
let language = "ko";
let customPhrases = [];
let pointerDown = false;
let moved = false;
let pointerId = null;
let idleTimer = null;
let bubbleTimer = null;
let stateTimer = null;
let lastContextMenuAt = 0;

const pet = document.getElementById("pet");
const logo = document.getElementById("logo");
const logoVideo = document.getElementById("logoVideo");
const bubble = document.getElementById("bubble");
const prop = document.getElementById("prop");

const lines = {
  ko: {
    idle: ["데굴데굴", "빼꼼", "졸려요", "간식?", "오늘도 말랑"],
    drag: ["잡혔다", "어디 가요?", "들썩들썩", "손 따뜻함"],
    throw: ["슈웅", "날아간다", "통통", "착지할게"],
    click: ["불렀어?", "나야 나", "뭐 할까?", "하트 받아"],
    jump: ["폴짝", "뿅", "점프 성공"]
  },
  en: {
    idle: ["Roll roll", "Peekaboo", "Sleepy", "Snack?", "Soft today"],
    drag: ["Got me", "Where to?", "Wiggle wiggle", "Warm hand"],
    throw: ["Whoosh", "Flying", "Boing", "Landing now"],
    click: ["You called?", "It is me", "What now?", "Have a heart"],
    jump: ["Hop", "Boop", "Jumped"]
  }
};

const stateClasses = [
  "state-typing",
  "state-coffee",
  "state-desk",
  "state-sleep",
  "state-wave",
  "state-focus",
  "state-heart",
  "state-shock",
  "state-happy",
  "state-curious",
  "state-tired",
  "state-panic",
  "state-proud",
  "state-stretch",
  "state-scan",
  "state-dizzy",
  "state-bounce",
  "state-lean",
  "state-think",
  "state-celebrate",
  "state-glitch",
  "state-look",
  "state-nod",
  "state-sparkle",
  "state-shiver",
  "state-spin"
];

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function activeLines(kind) {
  const base = lines[language] || lines.ko;
  const extra = kind === "idle" ? customPhrases : [];
  return [...base[kind], ...extra].filter(Boolean);
}

function logoSrc(id) {
  return window.deskPets?.assetLogos?.[id] || "";
}

function mediaKindFromSource(src = "") {
  const clean = String(src).split("?")[0].toLowerCase();
  return /\.(mp4|webm|mov)$/.test(clean) ? "video" : "image";
}

function payload(event) {
  return { id: petId, screenX: event.screenX, screenY: event.screenY };
}

function openContextMenu() {
  const now = Date.now();
  if (!petId || now - lastContextMenuAt < 250) return;
  lastContextMenuAt = now;
  window.deskPets.petContextMenu(petId);
}

function readableAccentFromImage(image) {
  try {
    if (!image.naturalWidth || !image.naturalHeight) return null;
    const canvas = document.createElement("canvas");
    const size = 28;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, size, size);
    const data = context.getImageData(0, 0, size, size).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let weight = 0;

    for (let index = 0; index < data.length; index += 4) {
      const alpha = data[index + 3] / 255;
      if (alpha < 0.45) continue;
      const red = data[index];
      const green = data[index + 1];
      const blue = data[index + 2];
      const max = Math.max(red, green, blue);
      const min = Math.min(red, green, blue);
      const saturation = max - min;
      const brightness = (red + green + blue) / 3;
      if (brightness > 236 && saturation < 26) continue;
      if (brightness < 18) continue;
      const sampleWeight = alpha * (1 + saturation / 90);
      r += red * sampleWeight;
      g += green * sampleWeight;
      b += blue * sampleWeight;
      weight += sampleWeight;
    }

    if (!weight) return null;
    r = Math.round(r / weight);
    g = Math.round(g / weight);
    b = Math.round(b / weight);
    const brightness = (r + g + b) / 3;
    if (brightness > 210) {
      r = Math.round(r * 0.74);
      g = Math.round(g * 0.74);
      b = Math.round(b * 0.74);
    }
    return `rgb(${r}, ${g}, ${b})`;
  } catch {
    return null;
  }
}

function applyCustomImageAccent() {
  const color = readableAccentFromImage(logo);
  document.documentElement.style.setProperty("--pet-accent", color || "#7c8cff");
}

function setVisualState(stateName = "") {
  clearTimeout(stateTimer);
  pet.classList.remove(...stateClasses);
  prop.textContent = "";
  prop.dataset.state = "";

  if (!stateName) return;
  pet.classList.add(`state-${stateName}`);
  prop.dataset.state = stateName;

  stateTimer = setTimeout(() => {
    pet.classList.remove(...stateClasses);
    prop.textContent = "";
    prop.dataset.state = "";
  }, 2800);
}

function say(text, mood = "talk", stateName = "") {
  setVisualState(stateName);
  pet.classList.remove("talk", "work", "surprise");
  pet.classList.add(mood);

  if (!speechEnabled || quietMode) {
    clearTimeout(bubbleTimer);
    bubble.className = "";
    bubbleTimer = setTimeout(() => {
      pet.classList.remove("talk", "work", "surprise");
    }, 1200);
    return;
  }

  clearTimeout(bubbleTimer);
  bubble.textContent = text;
  bubble.className = `show ${mood}`;

  bubbleTimer = setTimeout(() => {
    bubble.className = "";
    pet.classList.remove("talk", "work", "surprise");
  }, 1900);
}

function scheduleIdle() {
  clearInterval(idleTimer);
  idleTimer = setInterval(() => {
    if (pointerDown || document.hidden || quietMode) return;
    const stateName = pick(["focus", "desk", "coffee", "curious", "tired", "stretch", "scan", "bounce", "lean", "think", "look", "nod", "sparkle", ""]);
    say(pick(activeLines("idle")), stateName === "focus" || stateName === "desk" ? "work" : "talk", stateName);
  }, 11000 + Math.random() * 6000);
}

window.deskPets.onPetConfig((config) => {
  let visualId = config.visualId || config.id;
  let logoSource = config.logoSrc || logoSrc(visualId);
  let hideEyes = Boolean(config.hideEyes);

  if (config.id === "chatgpt" && visualId === "claudecode") {
    visualId = "codex";
    logoSource = logoSrc("codex");
    hideEyes = true;
  } else if (config.id === "claude" && visualId === "codex") {
    visualId = "claudecode";
    logoSource = logoSrc("claudecode");
    hideEyes = true;
  } else if (config.id === "chatgpt" && visualId !== "chatgpt" && visualId !== "codex") {
    visualId = "chatgpt";
    logoSource = logoSrc("chatgpt");
    hideEyes = false;
  } else if (config.id === "claude" && visualId !== "claude" && visualId !== "claudecode") {
    visualId = "claude";
    logoSource = logoSrc("claude");
    hideEyes = false;
  }

  petId = config.id;
  petLabel = config.label;
  speechEnabled = config.speechEnabled !== false;
  quietMode = Boolean(config.quietMode);
  language = config.language === "en" ? "en" : "ko";
  customPhrases = Array.isArray(config.customPhrases) ? config.customPhrases : [];
  document.documentElement.style.setProperty("--pet-scale", String(config.petScale || 1));
  document.documentElement.style.setProperty("--pet-accent", config.accent || "#c87556");
  document.documentElement.style.setProperty("--eye-color", config.eyeColor || "#181818");
  document.body.style.opacity = String(config.opacity || 1);
  document.body.classList.toggle("grok", visualId === "grok");
  const isCustomImage = Boolean(config.custom);
  document.body.classList.toggle("custom-image", isCustomImage);
  document.body.classList.toggle("no-limbs", config.limbsEnabled === false);
  document.body.classList.toggle("variant-no-limbs", visualId === "codex" || visualId === "claudecode");
  document.body.classList.toggle("no-eyes", hideEyes || isCustomImage);
  document.body.classList.toggle("muted", !speechEnabled || quietMode);
  document.body.classList.toggle("pinned", Boolean(config.pinned));
  document.body.classList.toggle("sleeping", Boolean(config.sleeping));
  pet.setAttribute("aria-label", `${config.label} 열기`);
  const isVideo = (config.mediaKind || mediaKindFromSource(logoSource)) === "video";
  document.body.classList.toggle("custom-video", isVideo);
  logo.hidden = isVideo;
  logoVideo.hidden = !isVideo;
  logo.onload = isCustomImage && !isVideo ? applyCustomImageAccent : null;
  if (isVideo) {
    logo.removeAttribute("src");
    if (logoVideo.src !== logoSource) logoVideo.src = logoSource || "";
    logoVideo.play().catch(() => {});
  } else {
    logoVideo.pause();
    logoVideo.removeAttribute("src");
    logo.src = logoSource || logoSrc(visualId);
    if (isCustomImage && logo.complete) applyCustomImageAccent();
  }
  if (config.sleeping) setVisualState("sleep");

  if (!document.body.dataset.ready) {
    document.body.dataset.ready = "true";
    say(language === "en" ? `${config.label} ready` : `${config.label} 준비 완료`, "talk", "wave");
    scheduleIdle();
  }
});

window.deskPets.onPetSpeak((message) => {
  if (!message || message.id !== petId) return;
  const delay = Math.max(0, Number(message.syncAt || 0) - Date.now());
  if (delay > 0) {
    setTimeout(() => say(message.text, message.mood || "talk", message.state || ""), delay);
  } else {
    say(message.text, message.mood || "talk", message.state || "");
  }
});

window.deskPets.onPetMotion((message) => {
  if (!message || message.id !== petId) return;
  document.documentElement.style.setProperty("--roll", `${message.angle || 0}deg`);
  document.documentElement.style.setProperty("--motion-speed", String(Math.min(message.speed || 0, 12)));
  pet.classList.toggle("moving", (message.speed || 0) > 0.35 && !pointerDown);
});

pet.addEventListener("pointerdown", (event) => {
  if (!petId) return;
  event.preventDefault();
  if (event.button === 2) {
    openContextMenu();
    return;
  }
  pointerDown = true;
  moved = false;
  pointerId = event.pointerId;
  pet.setPointerCapture(event.pointerId);
  pet.classList.remove("moving");
  say(pick(activeLines("drag")), "surprise", "shock");
  window.deskPets.petPointerDown(payload(event));
});

pet.addEventListener("pointermove", (event) => {
  if (!petId || !pointerDown || event.pointerId !== pointerId) return;
  event.preventDefault();
  moved = true;
  window.deskPets.petPointerMove(payload(event));
});

function finishPointer(event, forceMoved = false) {
  if (!petId || !pointerDown || event.pointerId !== pointerId) return;
  event.preventDefault();
  pointerDown = false;
  pointerId = null;
  if (forceMoved || moved) say(pick(activeLines("throw")), "surprise", "proud");
  else say(`${petLabel} ${pick(activeLines("click"))}`, "talk", "focus");
  window.deskPets.petPointerUp({ ...payload(event), moved: forceMoved || moved });
}

pet.addEventListener("pointerup", (event) => finishPointer(event));
pet.addEventListener("pointercancel", (event) => finishPointer(event, true));
pet.addEventListener("dblclick", () => {
  say(pick(activeLines("jump")), "surprise", "happy");
  window.deskPets.petJump(petId);
});
pet.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  openContextMenu();
});
pet.addEventListener("auxclick", (event) => {
  if (event.button !== 2 || !petId) return;
  event.preventDefault();
  openContextMenu();
});
