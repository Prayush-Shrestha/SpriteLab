(() => {
  const stage = document.getElementById("stage");
  const img = document.getElementById("sprite");
  const bubble = document.getElementById("bubble");
  const particlesEl = document.getElementById("particles");
  const shadow = document.getElementById("shadow");

  const BLINK_FRAMES = {
    "green-controller.png": "green-controller-blink.png",
    "blue-dog.png": "blue-dog-blink.png",
    "blue-coffee-cup.png": "blue-coffee-cup-blink.png",
    "red-hoodie-panda.png": "red-hoodie-panda-blink.png",
    "yellow-astronaut.png": "yellow-astronaut-blink.png",
    "orange-rocket.png": "orange-rocket-blink.png",
    "blue-sports-car.png": "blue-sports-car-blink.png",
    "blue-terminal-robot.png": "blue-terminal-robot-blink.png",
  };

  const preloaded = new Map();
  function preload(file) {
    if (!file || preloaded.has(file)) return;
    const i = new Image();
    i.src = `/sprites/${file}`;
    preloaded.set(file, i);
  }
  Object.values(BLINK_FRAMES).forEach(preload);
  preload("blue-terminal-robot-walk.png");

  const params = new URLSearchParams(location.search);
  const initialFile = params.get("sprite");
  let currentFilename = initialFile && /^[a-z0-9-]+\.png$/.test(initialFile) ? initialFile : "";
  if (currentFilename) {
    img.src = `/sprites/${currentFilename}`;
  }

  let lastReactionId = 0;
  let lastSpokenBubble = "";
  let currentParticles = ["✦", "★", "♥"];
  let currentState = "idle";
  let isMuted = false;
  let voiceEnabled = true;
  let voicePitch = 1.4;
  let voiceRate = 1.08;
  let walkFrame = false;
  let blinking = false;
  let typewriterTimer = 0;

  // Cozy retro chiptune & Animal-Crossing-style vocal pips via WebAudio
  let audioCtx = null;
  function getAudio() {
    if (isMuted) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") void audioCtx.resume();
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playChiptune(kind) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      kind === "trick"
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "boost"
        ? [392.0, 523.25, 783.99]
        : [587.33, 880.0];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.075, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  function playTalkBlip() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const baseFreq = 360 * voicePitch + (Math.random() - 0.5) * 90;
    osc.frequency.setValueAtTime(baseFreq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.032, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function speakAloud(text) {
    if (isMuted || !voiceEnabled || !text) return;
    try {
      if (!("speechSynthesis" in window)) return;
      // Strip decorative symbols so speech sounds clean and natural
      const clean = text.replace(/[✦✧★♥⚡🔥💨🐾♪♫🦊💚💜>_]/g, "").trim();
      if (!clean) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      utter.pitch = Math.max(0.6, Math.min(2.0, voicePitch));
      utter.rate = Math.max(0.7, Math.min(1.5, voiceRate));
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis is optional
    }
  }

  function showTypewriterBubble(text) {
    clearInterval(typewriterTimer);
    if (!text) {
      bubble.classList.remove("visible");
      lastSpokenBubble = "";
      return;
    }

    bubble.classList.add("visible");
    if (text === lastSpokenBubble) return;
    lastSpokenBubble = text;

    let idx = 0;
    bubble.textContent = "";
    speakAloud(text);

    typewriterTimer = setInterval(() => {
      idx += 1;
      bubble.textContent = text.slice(0, idx);
      if (idx % 3 === 1 && !voiceEnabled) {
        playTalkBlip();
      }
      if (idx >= text.length) {
        clearInterval(typewriterTimer);
      }
    }, 28);
  }

  function applySpriteFrame() {
    if (!currentFilename) return;

    if (currentFilename === "blue-terminal-robot.png" && currentState === "walk") {
      const walkImg = preloaded.get("blue-terminal-robot-walk.png");
      const target =
        walkFrame && walkImg && walkImg.complete && walkImg.naturalWidth
          ? "/sprites/blue-terminal-robot-walk.png"
          : `/sprites/${currentFilename}`;
      if (!img.src.endsWith(target)) img.src = target;
      return;
    }

    const blinkFile = BLINK_FRAMES[currentFilename];
    const blinkImg = blinkFile ? preloaded.get(blinkFile) : null;
    const blinkReady = Boolean(blinkImg && blinkImg.complete && blinkImg.naturalWidth);

    const shouldShowBlink =
      blinkReady && (currentState === "sleep" || currentState === "happy" || blinking);

    const target = shouldShowBlink ? `/sprites/${blinkFile}` : `/sprites/${currentFilename}`;
    if (!img.src.endsWith(target)) img.src = target;
  }

  function scheduleBlink() {
    const isRobot = currentFilename === "blue-terminal-robot.png";
    const delay = isRobot ? 560 : 2200 + Math.random() * 2600;
    setTimeout(() => {
      if (currentFilename && BLINK_FRAMES[currentFilename]) {
        blinking = true;
        applySpriteFrame();
        const holdMs = isRobot ? 380 : 165;
        setTimeout(() => {
          blinking = false;
          applySpriteFrame();
          if (!isRobot && currentState !== "sleep" && Math.random() < 0.22) {
            setTimeout(() => {
              blinking = true;
              applySpriteFrame();
              setTimeout(() => {
                blinking = false;
                applySpriteFrame();
                scheduleBlink();
              }, 145);
            }, 120);
          } else {
            scheduleBlink();
          }
        }, holdMs);
      } else {
        scheduleBlink();
      }
    }, delay);
  }
  scheduleBlink();

  setInterval(() => {
    if (currentFilename !== "blue-terminal-robot.png") return;
    if (currentState !== "walk") return;
    walkFrame = !walkFrame;
    applySpriteFrame();
  }, 260);

  function spawnParticleBurst(symbols, count = 6) {
    const list = symbols && symbols.length ? symbols : currentParticles;
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      p.className = "particle";
      p.textContent = list[Math.floor(Math.random() * list.length)];
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const dist = 34 + Math.random() * 34;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 18;
      const rot = Math.round((Math.random() - 0.5) * 60);
      p.style.left = "50%";
      p.style.top = "52%";
      p.style.setProperty("--dx", `${dx.toFixed(1)}px`);
      p.style.setProperty("--dy", `${dy.toFixed(1)}px`);
      p.style.setProperty("--rot", `${rot}deg`);
      particlesEl.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
  }

  if (window.petOverlay) {
    window.petOverlay.onState((payload) => {
      if (!payload || typeof payload !== "object") return;

      if (payload.filename && /^[a-z0-9-]+\.png$/.test(payload.filename)) {
        currentFilename = payload.filename;
      }

      if (typeof payload.muted === "boolean") isMuted = payload.muted;
      if (typeof payload.voiceEnabled === "boolean") voiceEnabled = payload.voiceEnabled;
      if (typeof payload.voicePitch === "number") voicePitch = payload.voicePitch;
      if (typeof payload.voiceRate === "number") voiceRate = payload.voiceRate;

      if (payload.accent) {
        document.documentElement.style.setProperty("--accent", payload.accent);
      }

      if (Array.isArray(payload.particles) && payload.particles.length) {
        currentParticles = payload.particles;
      }

      if (payload.state) {
        currentState = payload.state;
        stage.dataset.state = payload.state;
      }
      if (payload.facing) stage.dataset.facing = String(payload.facing);
      if (payload.movement) stage.dataset.movement = payload.movement;

      applySpriteFrame();
      showTypewriterBubble(payload.bubble || "");

      const airborne = typeof payload.airborneRatio === "number" ? payload.airborneRatio : 0;
      const scale = Math.max(0.35, 1 - airborne * 0.65);
      shadow.style.transform = `scale(${scale.toFixed(2)})`;
      shadow.style.opacity = String(Math.max(0.12, 1 - airborne * 0.8));

      if (payload.reactionId && payload.reactionId !== lastReactionId) {
        lastReactionId = payload.reactionId;
        const isSuper = payload.bubble && payload.bubble.includes("SUPER TRICK");
        spawnParticleBurst(currentParticles, isSuper ? 12 : payload.state === "boost" ? 8 : 6);
        playChiptune(isSuper ? "trick" : payload.state === "boost" ? "boost" : "happy");
      }
    });

    window.petOverlay.ready();
  }

  let pointerDown = false;
  let moved = false;
  let startScreenX = 0;
  let startScreenY = 0;
  let lastClickTime = 0;

  stage.addEventListener("pointerdown", (e) => {
    if (e.button === 2) return;
    if (e.button !== 0) return;
    pointerDown = true;
    moved = false;
    startScreenX = e.screenX;
    startScreenY = e.screenY;
    stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener("pointermove", (e) => {
    if (!pointerDown) return;
    const dist = Math.hypot(e.screenX - startScreenX, e.screenY - startScreenY);
    if (!moved && dist > 5) {
      moved = true;
      stage.classList.add("dragging");
      window.petOverlay?.dragStart(e.clientX, e.clientY);
    }
    if (moved) {
      window.petOverlay?.dragMove(e.screenX, e.screenY);
    }
  });

  function finishPointer(e) {
    if (!pointerDown) return;
    pointerDown = false;
    stage.classList.remove("dragging");
    try {
      stage.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (moved) {
      window.petOverlay?.dragEnd();
    } else {
      const now = Date.now();
      if (now - lastClickTime < 320) {
        lastClickTime = 0;
        window.petOverlay?.dblclick();
      } else {
        lastClickTime = now;
        window.petOverlay?.click();
      }
    }
  }

  stage.addEventListener("pointerup", finishPointer);
  stage.addEventListener("pointercancel", finishPointer);

  stage.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    window.petOverlay?.contextMenu();
  });
})();
