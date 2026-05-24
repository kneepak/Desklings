const state = {
  pets: [],
  actions: [],
  enabledPets: {},
  speechEnabled: true,
  language: "ko",
  petScale: 1,
  opacity: 1,
  throwPower: 1.15,
  autoStart: false,
  interactionEnabled: true,
  limbsEnabled: true,
  quietMode: false,
  hideOnGames: true,
  performanceMode: true,
  customPhrases: [],
  logoMap: {},
  mediaKindMap: {},
  overlayEnabled: true
};

const petList = document.getElementById("petList");
const actionList = document.getElementById("actionList");
const customPetList = document.getElementById("customPetList");
const toggleOverlay = document.getElementById("toggleOverlay");
const language = document.getElementById("language");
const speechEnabled = document.getElementById("speechEnabled");
const autoStart = document.getElementById("autoStart");
const interactionEnabled = document.getElementById("interactionEnabled");
const limbsEnabled = document.getElementById("limbsEnabled");
const quietMode = document.getElementById("quietMode");
const hideOnGames = document.getElementById("hideOnGames");
const performanceMode = document.getElementById("performanceMode");
const petScale = document.getElementById("petScale");
const petScaleValue = document.getElementById("petScaleValue");
const opacity = document.getElementById("opacity");
const opacityValue = document.getElementById("opacityValue");
const throwPower = document.getElementById("throwPower");
const throwPowerValue = document.getElementById("throwPowerValue");
const customPhrases = document.getElementById("customPhrases");
const addCustomPet = document.getElementById("addCustomPet");

const phrasePresets = {
  ko: {
    cute: ["빼꼼", "통통", "데굴데굴", "간식?", "나 불렀어?", "졸려요", "하트 받아", "오늘도 말랑"],
    calm: ["조용히 옆에 있을게", "살짝 끄덕", "작게 응원 중", "천천히 가자", "괜찮아", "차분하게 데굴"],
    spicy: ["나 좀 멋진 듯", "이건 좀 웃김", "솔직히 재밌음", "까만 창 무서움", "숫자 무서움", "일하는 척 성공"],
    dev: ["코드 냄새 난다", "빌드야 힘내", "초록 체크 기원", "버그야 숨어", "커밋 이름 뭐 하지", "작은 빌드 친구"]
  },
  en: {
    cute: ["Peekaboo", "Boing", "Roll roll", "Snack?", "You called?", "Sleepy", "Have a heart", "Soft today"],
    calm: ["I'll sit nearby", "Tiny nod", "Quietly cheering", "Let's go slow", "It's okay", "Soft roll"],
    spicy: ["Kinda cool", "This is funny", "Honestly fun", "Scary black window", "Numbers scary", "Pretending to work"],
    dev: ["Smells like code", "Build, hang in there", "Green checks please", "Bugs, hide", "Commit name?", "Tiny build buddy"]
  }
};

const copy = {
  ko: {
    title: "AI Desk Bots",
    settings: "설정",
    photoTitle: "미디어 봇 추가",
    photoText: "이미지, GIF, 8초 이하 영상을 새 데스크 봇으로 추가합니다.",
    pets: "봇 목록",
    actions: "AI 바로 열기",
    hide: "모든 봇 숨기기",
    show: "모든 봇 보이기",
    allOn: "모두 보이기",
    allOff: "모두 숨기기",
    reset: "위치 정리",
    visible: "켜기",
    open: "열기",
    run: "열기",
    remove: "삭제",
    rename: "이름 변경",
    replaceImage: "미디어 변경",
    addCustomPet: "미디어 선택",
    language: "언어",
    speech: "말풍선",
    autoStart: "Windows 시작 시 자동 실행",
    interaction: "마우스로 잡기",
    limbs: "팔다리 표시",
    quiet: "방해 금지 모드",
    hideGames: "게임/전체화면에서 자동 숨김",
    performance: "저전력 모드",
    scale: "봇 크기",
    opacity: "투명도",
    throwPower: "던지는 힘",
    phrases: "공통 커스텀 말",
    placeholder: "한 줄에 하나씩 입력"
  },
  en: {
    title: "AI Desk Bots",
    settings: "Settings",
    photoTitle: "Add Media Bot",
    photoText: "Choose an image, GIF, or video up to 8 seconds.",
    pets: "Bots",
    actions: "Open AI Apps",
    hide: "Hide all bots",
    show: "Show all bots",
    allOn: "Show all",
    allOff: "Hide all",
    reset: "Reset positions",
    visible: "On",
    open: "Open",
    run: "Open",
    remove: "Delete",
    rename: "Rename",
    replaceImage: "Change media",
    addCustomPet: "Choose media",
    language: "Language",
    speech: "Speech bubbles",
    autoStart: "Run at Windows startup",
    interaction: "Mouse grab",
    limbs: "Show limbs",
    quiet: "Do not disturb",
    hideGames: "Hide in games/fullscreen",
    performance: "Low power mode",
    scale: "Bot size",
    opacity: "Opacity",
    throwPower: "Throw strength",
    phrases: "Shared custom lines",
    placeholder: "One phrase per line"
  }
};

function text() {
  return copy[state.language] || copy.ko;
}

function logoSrc(id) {
  return state.logoMap?.[id] || window.deskPets?.assetLogos?.[id] || "";
}

function mediaKindFor(id) {
  return state.mediaKindMap?.[id] || "image";
}

function percent(value) {
  return `${Math.round(Number(value) * 100)}%`;
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function ensurePhrasePresets() {
  let presets = document.getElementById("phrasePresets");
  if (!presets) {
    presets = document.createElement("div");
    presets.id = "phrasePresets";
    presets.className = "presetGrid";
    customPhrases.insertAdjacentElement("beforebegin", presets);
  }
  const labels = state.language === "en"
    ? { cute: "Cute", calm: "Calm", spicy: "Spicy", dev: "Dev" }
    : { cute: "귀여움", calm: "조용함", spicy: "매운맛", dev: "개발자" };
  presets.innerHTML = "";
  for (const key of ["cute", "calm", "spicy", "dev"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = labels[key];
    button.addEventListener("click", () => {
      const next = phrasePresets[state.language]?.[key] || phrasePresets.ko.cute;
      customPhrases.value = next.join("\n");
      window.deskPets.updateSettings({ customPhrases: customPhrases.value });
    });
    presets.append(button);
  }
}

function renderSettings() {
  const labels = text();
  language.value = state.language;
  speechEnabled.checked = state.speechEnabled !== false;
  autoStart.checked = Boolean(state.autoStart);
  interactionEnabled.checked = state.interactionEnabled !== false;
  limbsEnabled.checked = state.limbsEnabled !== false;
  quietMode.checked = Boolean(state.quietMode);
  hideOnGames.checked = state.hideOnGames !== false;
  performanceMode.checked = state.performanceMode !== false;
  petScale.value = state.petScale;
  petScaleValue.textContent = percent(state.petScale);
  opacity.value = state.opacity;
  opacityValue.textContent = percent(state.opacity);
  throwPower.value = state.throwPower;
  throwPowerValue.textContent = percent(state.throwPower);
  if (document.activeElement !== customPhrases) customPhrases.value = state.customPhrases.join("\n");
  ensurePhrasePresets();

  setText("titleText", labels.title);
  setText("subtitleText", "");
  setText("photoTitle", labels.photoTitle);
  setText("photoText", labels.photoText);
  setText("settingsTitle", labels.settings);
  setText("petsTitle", labels.pets);
  setText("actionsTitle", labels.actions);
  setText("languageLabel", labels.language);
  setText("autoStartLabel", labels.autoStart);
  setText("speechLabel", labels.speech);
  setText("interactionLabel", labels.interaction);
  setText("limbsLabel", labels.limbs);
  setText("quietLabel", labels.quiet);
  setText("hideGamesLabel", labels.hideGames);
  setText("performanceLabel", labels.performance);
  setText("scaleLabel", labels.scale);
  setText("opacityLabel", labels.opacity);
  setText("throwLabel", labels.throwPower);
  setText("customPhrasesLabel", labels.phrases);
  setText("allOn", labels.allOn);
  setText("allOff", labels.allOff);
  setText("resetPets", labels.reset);
  addCustomPet.textContent = labels.addCustomPet;
  customPhrases.placeholder = labels.placeholder;
}

function makeLogo(id) {
  const src = logoSrc(id);
  const element = mediaKindFor(id) === "video" ? document.createElement("video") : document.createElement("img");
  element.className = id === "grok" ? "logo grokLogo" : "logo";
  if (element.tagName === "VIDEO") {
    element.src = src;
    element.muted = true;
    element.loop = true;
    element.playsInline = true;
    element.autoplay = true;
  } else {
    element.src = src;
    element.alt = "";
  }
  return element;
}

function renderPets() {
  const labels = text();
  petList.innerHTML = "";
  for (const pet of state.pets) {
    const row = document.createElement("div");
    row.className = "row";

    const name = document.createElement("div");
    name.className = "name";
    name.textContent = pet.label;

    const toggleLabel = document.createElement("label");
    toggleLabel.className = "switch";
    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = Boolean(state.enabledPets[pet.id]);
    toggle.addEventListener("change", () => window.deskPets.setPetEnabled(pet.id, toggle.checked));
    toggleLabel.append(toggle, labels.visible);

    const open = document.createElement("button");
    open.textContent = labels.open;
    open.addEventListener("click", () => window.deskPets.launch(pet.id));

    row.append(makeLogo(pet.id), name, toggleLabel, open);

    if (pet.custom) {
      const remove = document.createElement("button");
      remove.textContent = labels.remove;
      remove.className = "danger";
      remove.addEventListener("click", () => window.deskPets.removeCustomPet(pet.id));
      row.append(remove);
    }

    petList.append(row);
  }
}

function renderCustomPets() {
  const labels = text();
  customPetList.innerHTML = "";
  const customPets = state.pets.filter((pet) => pet.custom);
  if (!customPets.length) return;

  for (const pet of customPets) {
    const row = document.createElement("div");
    row.className = "photoRow";

    const name = document.createElement("div");
    name.className = "name";
    name.textContent = pet.label;

    const rename = document.createElement("button");
    rename.textContent = labels.rename;
    rename.addEventListener("click", () => {
      const next = window.prompt(labels.rename, pet.label);
      if (next !== null) window.deskPets.updatePetSettings(pet.id, { label: next });
    });

    const replace = document.createElement("button");
    replace.textContent = labels.replaceImage;
    replace.addEventListener("click", () => window.deskPets.chooseLogo(pet.id));

    const remove = document.createElement("button");
    remove.textContent = labels.remove;
    remove.className = "danger";
    remove.addEventListener("click", () => window.deskPets.removeCustomPet(pet.id));

    row.append(makeLogo(pet.id), name, rename, replace, remove);
    customPetList.append(row);
  }
}

function renderActions() {
  const labels = text();
  actionList.innerHTML = "";
  for (const action of state.actions) {
    const row = document.createElement("div");
    row.className = "row compact";

    const name = document.createElement("div");
    name.className = "name";
    name.textContent = action.label;

    const spacer = document.createElement("span");
    const open = document.createElement("button");
    open.textContent = labels.run;
    open.addEventListener("click", () => window.deskPets.launch(action.id));

    row.append(makeLogo(action.id), name, spacer, open);
    actionList.append(row);
  }
}

function render() {
  renderSettings();
  renderCustomPets();
  renderPets();
  renderActions();
}

toggleOverlay.addEventListener("click", () => window.deskPets.toggleOverlay());
document.getElementById("resetPets").addEventListener("click", () => window.deskPets.resetPets());
document.getElementById("allOn").addEventListener("click", () => {
  if (!state.overlayEnabled) window.deskPets.toggleOverlay();
  for (const pet of state.pets) window.deskPets.setPetEnabled(pet.id, true);
});
document.getElementById("allOff").addEventListener("click", () => {
  for (const pet of state.pets) window.deskPets.setPetEnabled(pet.id, false);
});
addCustomPet.addEventListener("click", () => window.deskPets.addCustomPet());

language.addEventListener("change", () => window.deskPets.updateSettings({ language: language.value }));
speechEnabled.addEventListener("change", () => window.deskPets.updateSettings({ speechEnabled: speechEnabled.checked }));
autoStart.addEventListener("change", () => window.deskPets.updateSettings({ autoStart: autoStart.checked }));
interactionEnabled.addEventListener("change", () => window.deskPets.updateSettings({ interactionEnabled: interactionEnabled.checked }));
limbsEnabled.addEventListener("change", () => window.deskPets.updateSettings({ limbsEnabled: limbsEnabled.checked }));
quietMode.addEventListener("change", () => window.deskPets.updateSettings({ quietMode: quietMode.checked }));
hideOnGames.addEventListener("change", () => window.deskPets.updateSettings({ hideOnGames: hideOnGames.checked }));
performanceMode.addEventListener("change", () => window.deskPets.updateSettings({ performanceMode: performanceMode.checked }));
petScale.addEventListener("input", () => {
  petScaleValue.textContent = percent(petScale.value);
  window.deskPets.updateSettings({ petScale: Number(petScale.value) });
});
opacity.addEventListener("input", () => {
  opacityValue.textContent = percent(opacity.value);
  window.deskPets.updateSettings({ opacity: Number(opacity.value) });
});
throwPower.addEventListener("input", () => {
  throwPowerValue.textContent = percent(throwPower.value);
  window.deskPets.updateSettings({ throwPower: Number(throwPower.value) });
});
customPhrases.addEventListener("change", () => window.deskPets.updateSettings({ customPhrases: customPhrases.value }));

window.deskPets.onConfig((config) => {
  state.pets = config.pets || [];
  state.actions = config.actions || [];
  state.enabledPets = config.enabledPets || {};
  state.speechEnabled = config.speechEnabled !== false;
  state.language = config.language === "en" ? "en" : "ko";
  state.petScale = config.petScale || 1;
  state.opacity = config.opacity || 1;
  state.throwPower = config.throwPower || 1.15;
  state.autoStart = Boolean(config.autoStart);
  state.interactionEnabled = config.interactionEnabled !== false;
  state.limbsEnabled = config.limbsEnabled !== false;
  state.quietMode = Boolean(config.quietMode);
  state.hideOnGames = config.hideOnGames !== false;
  state.performanceMode = config.performanceMode !== false;
  state.customPhrases = config.customPhrases || [];
  state.logoMap = config.logoMap || {};
  state.mediaKindMap = config.mediaKindMap || {};
  state.overlayEnabled = Boolean(config.overlayEnabled);
  const labels = text();
  toggleOverlay.textContent = config.overlayEnabled ? labels.hide : labels.show;
  render();
});
