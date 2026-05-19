const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");

const basePets = [
  { id: "chatgpt", name: "ChatGPT", color: "#111318", motion: "round", radius: 34 },
  { id: "claude", name: "Claude", color: "#D97757", motion: "calm", radius: 34 },
  { id: "gemini", name: "Gemini", color: "#8E75B2", motion: "linear", radius: 34 },
  { id: "perplexity", name: "Perplexity", color: "#1FB8CD", motion: "scanner", radius: 33 },
  { id: "copilot", name: "Copilot", color: "#24292F", motion: "helper", radius: 34 },
  { id: "mistral", name: "Mistral", color: "#FA520F", motion: "dash", radius: 32 },
  { id: "deepseek", name: "DeepSeek", color: "#5786FE", motion: "thinker", radius: 33 },
  { id: "llama", name: "Meta AI", color: "#0467DF", motion: "wander", radius: 34 },
  { id: "grok", name: "Grok", color: "#000000", motion: "dry", radius: 32 }
];

const config = {
  enabledPets: Object.fromEntries(basePets.map((pet) => [pet.id, true]))
};

const state = {
  pets: [],
  pointer: { x: 0, y: 0, down: false },
  activePet: null,
  effects: [],
  ignoringMouse: false,
  lastHitRegionUpdate: 0,
  lastTime: performance.now()
};

const logoImages = new Map();

const palette = {
  ink: "#111318",
  muted: "#68707d",
  panel: "#ffffff",
  line: "rgba(20,22,28,0.12)",
  shadow: "rgba(0,0,0,0.22)",
  banana: "#ffd84d"
};

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  keepPetsInBounds();
}

function floorY(pet) {
  return innerHeight - pet.radius - 8;
}

function topY(pet) {
  return pet.radius + 8;
}

function makePet(def, index) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(basePets.length)));
  const gap = Math.min(130, Math.max(86, innerWidth / (cols + 1)));
  return {
    ...def,
    x: 90 + (index % cols) * gap,
    y: 70 + Math.floor(index / cols) * 74,
    vx: 0,
    vy: -0.5 - Math.random(),
    rotation: 0,
    bubble: "",
    bubbleUntil: 0,
    dragging: false,
    dragOffsetX: 0,
    dragOffsetY: 0,
    samples: [],
    restUntil: performance.now() + 1200 + index * 300,
    nextMove: performance.now() + 1800 + index * 450,
    targetX: null,
    path: null
  };
}

function init() {
  state.pets = basePets.map(makePet);
}

function keepPetsInBounds() {
  for (const pet of state.pets) {
    pet.x = Math.max(pet.radius, Math.min(innerWidth - pet.radius, pet.x));
    pet.y = Math.max(topY(pet), Math.min(floorY(pet), pet.y));
  }
}

function visiblePets() {
  return state.pets.filter((pet) => config.enabledPets[pet.id]);
}

function hitTestPet(x, y) {
  const pets = visiblePets();
  for (let i = pets.length - 1; i >= 0; i -= 1) {
    const pet = pets[i];
    if (Math.hypot(x - pet.x, y - pet.y) <= pet.radius + 10) return pet;
  }
  return null;
}

function syncMousePassthrough(x, y) {
  state.ignoringMouse = false;
}

function sendHitRegions(now, force = false) {
  if (!window.deskPets?.setHitRegions) return;
  if (!force && now - state.lastHitRegionUpdate < 80) return;
  state.lastHitRegionUpdate = now;

  if (state.activePet) {
    window.deskPets.setHitRegions([{ x: 0, y: 0, width: innerWidth, height: innerHeight }]);
    return;
  }

  const padding = 18;
  const regions = visiblePets().map((pet) => ({
    x: pet.x - pet.radius - padding,
    y: pet.y - pet.radius - padding,
    width: (pet.radius + padding) * 2,
    height: (pet.radius + padding) * 2
  }));
  window.deskPets.setHitRegions(regions);
}

function speak(pet, text, ms = 1200) {
  pet.bubble = text;
  pet.bubbleUntil = performance.now() + ms;
}

function popHeart(x, y, color) {
  state.effects.push({ x, y, color, life: 1, vy: -1.1 });
}

function launch(id, pet) {
  if (pet) speak(pet, id === "nanobanana" ? "Nano Banana" : `Open ${id}`);
  window.deskPets?.launch(id);
}

function closeMenu() {
}

function onPointerDown(event) {
  state.pointer.down = true;
  state.pointer.x = event.clientX;
  state.pointer.y = event.clientY;
  syncMousePassthrough(event.clientX, event.clientY);

  const pet = hitTestPet(event.clientX, event.clientY);
  if (!pet) {
    closeMenu();
    return;
  }

  event.preventDefault();
  closeMenu();
  state.activePet = pet;
  sendHitRegions(performance.now(), true);
  pet.dragging = true;
  pet.dragOffsetX = event.clientX - pet.x;
  pet.dragOffsetY = event.clientY - pet.y;
  pet.vx = 0;
  pet.vy = 0;
  pet.path = null;
  pet.samples = [{ x: event.clientX, y: event.clientY, t: performance.now() }];
}

function onPointerMove(event) {
  state.pointer.x = event.clientX;
  state.pointer.y = event.clientY;
  syncMousePassthrough(event.clientX, event.clientY);

  const pet = state.activePet;
  if (!pet || !pet.dragging) return;
  pet.x = clamp(event.clientX - pet.dragOffsetX, pet.radius, innerWidth - pet.radius);
  pet.y = clamp(event.clientY - pet.dragOffsetY, topY(pet), floorY(pet));
  pet.samples.push({ x: event.clientX, y: event.clientY, t: performance.now() });
  if (pet.samples.length > 8) pet.samples.shift();
}

function onPointerUp(event) {
  state.pointer.down = false;
  const pet = state.activePet;
  if (!pet) {
    syncMousePassthrough(event.clientX, event.clientY);
    return;
  }

  pet.dragging = false;
  const first = pet.samples[0];
  const last = pet.samples[pet.samples.length - 1];
  const moved = first && last && Math.hypot(last.x - first.x, last.y - first.y) > 10;

  if (moved && first && last && last.t !== first.t) {
    const scale = 16 / Math.max(20, last.t - first.t);
    pet.vx = clamp((last.x - first.x) * scale, -12, 12);
    pet.vy = clamp((last.y - first.y) * scale, -13, 10);
    if (pet.id === "gemini") {
      const diagonal = Math.abs(pet.vx) > 0.1 && Math.abs(pet.vy) > 0.1;
      if (!diagonal && Math.abs(pet.vx) > Math.abs(pet.vy)) pet.vy = 0;
    }
    speak(pet, pet.id === "gemini" ? "Straight line" : "Whee");
  } else {
    popHeart(pet.x, pet.y - pet.radius, pet.color);
    launch(pet.id, pet);
  }

  state.activePet = null;
  sendHitRegions(performance.now(), true);
  syncMousePassthrough(event.clientX, event.clientY);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function updatePet(pet, now, dt) {
  if (pet.dragging || !config.enabledPets[pet.id]) return;
  if (pet.id === "gemini") updateGemini(pet, now, dt);
  else updateGravityPet(pet, now, dt);
  pet.rotation += pet.vx * 0.018 * dt;
}

function updateGravityPet(pet, now, dt) {
  const floor = floorY(pet);
  const top = topY(pet);
  const left = pet.radius;
  const right = innerWidth - pet.radius;

  const onFloor = pet.y >= floor - 0.5;
  pet.vy += 0.22 * dt;

  if (onFloor && now > pet.nextMove) {
    const moveChance = pet.motion === "scanner" || pet.motion === "dash" ? 0.9 : 0.65;
    if (Math.random() < moveChance) {
      const direction = Math.random() < 0.5 ? -1 : 1;
      const speedByMotion = {
        calm: 0.45,
        helper: 0.75,
        scanner: 1.0,
        dash: 1.35,
        thinker: 0.38,
        wander: 0.62,
        dry: 0.55,
        round: 0.75
      };
      pet.vx += direction * (speedByMotion[pet.motion] || 0.65);
      if (pet.motion === "round" && Math.random() < 0.25) pet.vy = -3.8;
      if (pet.motion === "dash" && Math.random() < 0.25) pet.vx += direction * 2.2;
      speakIdle(pet);
    }
    pet.nextMove = now + 2600 + Math.random() * 4600;
  }

  if (pet.motion === "helper" && onFloor && state.pointer.x) {
    pet.vx += clamp((state.pointer.x - pet.x) * 0.00045, -0.18, 0.18) * dt;
  }

  pet.vx *= Math.pow(onFloor ? 0.935 : 0.992, dt);
  pet.vy *= Math.pow(0.998, dt);
  pet.x += pet.vx * dt;
  pet.y += pet.vy * dt;

  if (pet.x < left || pet.x > right) {
    pet.x = clamp(pet.x, left, right);
    pet.vx *= -0.55;
  }

  if (pet.y < top) {
    pet.y = top;
    pet.vy *= -0.42;
    if (Math.abs(pet.vy) < 0.7) pet.vy = 0;
  }

  if (pet.y > floor) {
    pet.y = floor;
    pet.vy *= -0.42;
    if (Math.abs(pet.vy) < 0.7) pet.vy = 0;
  }

  if (Math.abs(pet.vx) < 0.02) pet.vx = 0;
}

function updateGemini(pet, now, dt) {
  const floor = floorY(pet);
  const left = pet.radius;
  const right = innerWidth - pet.radius;
  const top = topY(pet);

  if (pet.y < floor - 0.5 && !pet.path) {
    pet.vy = Math.min(7, pet.vy + 0.24 * dt);
    pet.y += pet.vy * dt;
  } else {
    if (pet.y >= floor - 0.5) {
      pet.y = floor;
      pet.vy = 0;
    }
    if (now > pet.nextMove) {
      const directions = [
        [1, 0],
        [-1, 0],
        [1, -1],
        [-1, -1]
      ];
      const [dx, dy] = directions[Math.floor(Math.random() * directions.length)];
      const speed = 0.9;
      pet.vx = dx * speed;
      pet.vy = dy * speed;
      pet.nextMove = now + 2200 + Math.random() * 3200;
      speak(pet, "Linear only", 900);
    }
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;
    pet.vx *= Math.pow(0.985, dt);
    pet.vy *= Math.pow(0.985, dt);
  }

  if (pet.x < left || pet.x > right) {
    pet.x = clamp(pet.x, left, right);
    pet.vx *= -0.8;
  }
  if (pet.y < top || pet.y > floor) {
    pet.y = clamp(pet.y, top, floor);
    pet.vy *= -0.55;
  }

  if (Math.abs(pet.vx) < 0.02) pet.vx = 0;
  if (Math.abs(pet.vy) < 0.02 && pet.y === floor) pet.vy = 0;
}

function speakIdle(pet) {
  const lines = {
    chatgpt: "Ready",
    claude: "Calm mode",
    perplexity: "Searching",
    copilot: "Beside you",
    mistral: "Fast",
    deepseek: "Thinking",
    llama: "Local vibe",
    grok: "Hmm"
  };
  if (Math.random() < 0.35) speak(pet, lines[pet.id] || pet.name, 900);
}

function updateEffects(dt) {
  state.effects = state.effects.filter((effect) => {
    effect.life -= 0.02 * dt;
    effect.y += effect.vy * dt;
    effect.vy -= 0.012 * dt;
    return effect.life > 0;
  });
}

function roundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
}

function svgDataUrl(logo) {
  const color = `#${logo?.hex || "111318"}`;
  const path = logo?.path || "";
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">',
    `<path fill="${color}" d="${path}"/>`,
    "</svg>"
  ].join("");
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function getLogoImage(id, logo) {
  const customSrc = window.deskPets?.assetLogos?.[id];
  const cacheKey = customSrc || `${id}:${logo?.hex}:${logo?.path?.length}`;
  if (logoImages.has(cacheKey)) return logoImages.get(cacheKey);
  const image = new Image();
  image.decoding = "async";
  image.src = customSrc || svgDataUrl(logo);
  logoImages.set(cacheKey, image);
  return image;
}

function drawLogoImage(id, logo, size) {
  const image = getLogoImage(id, logo);
  if (!image || !image.complete || image.naturalWidth === 0) return false;
  if (id === "gemini" || id === "nanobanana") {
    const s = size * 1.36;
    ctx.drawImage(image, -s / 2, -s / 2, s, s);
    return true;
  }
  ctx.drawImage(image, -size / 2, -size / 2, size, size);
  return true;
}

function drawPetShell(pet, logo) {
  ctx.save();
  ctx.translate(pet.x, pet.y);
  ctx.rotate(pet.id === "gemini" ? Math.PI / 4 : pet.rotation);

  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = 14;
  if (pet.id === "gemini") {
    const gradient = ctx.createLinearGradient(-pet.radius, -pet.radius, pet.radius, pet.radius);
    gradient.addColorStop(0, "#4285F4");
    gradient.addColorStop(0.5, "#8E75B2");
    gradient.addColorStop(1, "#EA4335");
    ctx.fillStyle = gradient;
    ctx.fillRect(-pet.radius * 0.72, -pet.radius * 0.72, pet.radius * 1.44, pet.radius * 1.44);
  } else {
    ctx.fillStyle = palette.panel;
    ctx.beginPath();
    ctx.arc(0, 0, pet.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  if (pet.id === "gemini") ctx.rotate(-Math.PI / 4);
  if (!drawLogoImage(pet.id, logo, pet.radius * 1.18)) {
    ctx.fillStyle = pet.color;
    ctx.font = "700 15px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pet.name.slice(0, 2), 0, 0);
  }

  ctx.restore();
}

function drawBubble(pet) {
  if (!pet.bubble || performance.now() > pet.bubbleUntil) return;
  ctx.save();
  ctx.font = "700 13px system-ui, sans-serif";
  const width = Math.ceil(ctx.measureText(pet.bubble).width) + 22;
  const x = clamp(pet.x - width / 2, 8, innerWidth - width - 8);
  const y = Math.max(8, pet.y - pet.radius - 43);
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = 10;
  roundedRect(x, y, width, 30, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = palette.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pet.bubble, x + width / 2, y + 15);
  ctx.restore();
}

function drawEffects() {
  for (const effect of state.effects) {
    ctx.save();
    ctx.globalAlpha = effect.life;
    ctx.translate(effect.x, effect.y);
    ctx.scale(1 + (1 - effect.life) * 0.5, 1 + (1 - effect.life) * 0.5);
    ctx.fillStyle = effect.color;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-24, -6, -9, -25, 0, -10);
    ctx.bezierCurveTo(9, -25, 24, -6, 0, 10);
    ctx.fill();
    ctx.restore();
  }
}

function drawPet(pet) {
  if (!config.enabledPets[pet.id]) return;
  drawPetShell(pet, window.deskPets?.logos?.[pet.id]);
  drawBubble(pet);
}

function frame(now) {
  const dt = clamp((now - state.lastTime) / 16.67, 0.3, 2.2);
  state.lastTime = now;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  for (const pet of state.pets) updatePet(pet, now, dt);
  sendHitRegions(now);
  updateEffects(dt);
  drawEffects();
  for (const pet of state.pets) drawPet(pet);
  requestAnimationFrame(frame);
}

window.deskPets?.onConfig((nextConfig) => {
  config.enabledPets = { ...config.enabledPets, ...nextConfig.enabledPets };
  closeMenu();
  sendHitRegions(performance.now(), true);
});

window.deskPets?.onResetPets(() => {
  init();
  closeMenu();
});

window.addEventListener("resize", resize);
window.addEventListener("pointerdown", onPointerDown);
window.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);
window.addEventListener("pointercancel", onPointerUp);
window.addEventListener("contextmenu", (event) => event.preventDefault());

resize();
init();
sendHitRegions(performance.now(), true);
requestAnimationFrame(frame);
