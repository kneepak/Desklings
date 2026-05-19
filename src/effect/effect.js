const effect = document.getElementById("effect");
let timer = null;

window.deskPets.onBigEffect((payload) => {
  clearTimeout(timer);
  effect.textContent = payload.text || "";
  effect.className = `show ${payload.kind || "fire"}`;
  timer = setTimeout(() => {
    effect.className = "";
    effect.textContent = "";
  }, payload.duration || 1800);
});
