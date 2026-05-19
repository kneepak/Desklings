const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("deskPets", {
  assetLogos: {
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
  },
  launch: (id) => ipcRenderer.send("launch-ai", id),
  setPetEnabled: (id, enabled) => ipcRenderer.send("set-pet-enabled", id, enabled),
  updateSettings: (patch) => ipcRenderer.send("update-settings", patch),
  chooseLogo: (id) => ipcRenderer.invoke("choose-logo", id),
  resetLogo: (id) => ipcRenderer.send("reset-logo", id),
  updatePetSettings: (id, patch) => ipcRenderer.send("update-pet-settings", id, patch),
  addCustomPet: () => ipcRenderer.invoke("add-custom-pet"),
  removeCustomPet: (id) => ipcRenderer.send("remove-custom-pet", id),
  useItem: (kind) => ipcRenderer.send("use-item", kind),
  toggleOverlay: () => ipcRenderer.send("toggle-overlay"),
  resetPets: () => ipcRenderer.send("reset-pets"),
  openControls: () => ipcRenderer.send("open-controls"),
  petPointerDown: (payload) => ipcRenderer.send("pet-pointer-down", payload),
  petPointerMove: (payload) => ipcRenderer.send("pet-pointer-move", payload),
  petPointerUp: (payload) => ipcRenderer.send("pet-pointer-up", payload),
  petContextMenu: (id) => ipcRenderer.send("pet-context-menu", id),
  petJump: (id) => ipcRenderer.send("pet-jump", id),
  onPetSpeak: (callback) => {
    ipcRenderer.on("pet-speak", (_event, message) => callback(message));
  },
  onPetMotion: (callback) => {
    ipcRenderer.on("pet-motion", (_event, message) => callback(message));
  },
  onBigEffect: (callback) => {
    ipcRenderer.on("big-effect", (_event, message) => callback(message));
  },
  onConfig: (callback) => {
    ipcRenderer.on("config-changed", (_event, config) => callback(config));
  },
  onPetConfig: (callback) => {
    ipcRenderer.on("pet-config", (_event, config) => callback(config));
  }
});
