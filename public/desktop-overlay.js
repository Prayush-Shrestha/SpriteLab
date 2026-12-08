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

  function spriteUrlFor(name) {
    if (!name) return "";
    if (name.startsWith("custom:")) {
      const f = name.slice("custom:".length);
      return /^[a-z0-9-]+\.png$/.test(f) ? `/custom-sprites/${f}` : "";
    }
    return /^[a-z0-9-]+\.png$/.test(name) ? `/sprites/${name}` : "";
  }

  const params = new URLSearchParams(location.search);
  const initialFile = params.get("sprite");
  let currentFilename = spriteUrlFor(initialFile) ? initialFile : "";
  if (currentFilename) {
    img.src = spriteUrlFor(currentFilename);
  }

  let lastReactionId = 0;
  let lastSpokenBubble = "";
  let currentParticles = ["✦", "★", "♥"];
  let currentState = "idle";
  let isMuted = false;
  let voiceEnabled = true;
  let voicePitch = 1.25;
  let voiceRate = 1.05;
  let walkFrame = false;
  let blinking = false;
  let typewriterTimer = 0;
  let trickClearTimer = 0;

  // Elastic entrance pop-in when the pet first spawns
  stage.classList.add("spawning");
  setTimeout(() => {
    stage.classList.remove("spawning");
    spawnParticleBurst(["✦", "★", "♥"], 7);
  }, 540);

  function triggerTrick(kind, durationMs) {
    clearTimeout(trickClearTimer);
    stage.dataset.trick = kind;
    trickClearTimer = setTimeout(() => {
      delete stage.dataset.trick;
    }, durationMs);
  }

  // ==================== REALISTIC PER-PET AUDIO ENGINE ====================
  let audioCtx = null;
  let noiseBuffer = null;

  function getAudio() {
    if (isMuted) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") void audioCtx.resume();
      if (!noiseBuffer) {
        const len = audioCtx.sampleRate * 1.2;
        noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const ch = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playNoiseBurst(ctx, start, dur, filterType, freqStart, freqEnd, gainPeak) {
    if (!noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.linearRampToValueAtTime(gainPeak, start + dur * 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  function playPetSound(filename, isTrick) {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Puppy / Shiba: realistic energetic double bark ("woof-woof!")
    if (filename === "blue-dog.png" || filename === "pixel-shiba.png") {
      [0, 0.17].forEach((offset, idx) => {
        const t = now + offset;
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        const base = filename === "pixel-shiba.png" ? 420 : 340;
        osc.frequency.setValueAtTime(base * (idx === 0 ? 1 : 1.12), t);
        osc.frequency.exponentialRampToValueAtTime(145, t + 0.12);
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(950, t);
        filter.Q.value = 2.4;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.14);
        playNoiseBurst(ctx, t, 0.09, "bandpass", 1400, 600, 0.06);
      });
      return;
    }

    // 2. Cat: realistic vocal formant "mee-oww~"
    if (filename === "headphone-cat.png") {
      const osc = ctx.createOscillator();
      const f1 = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(760, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.44);
      f1.type = "bandpass";
      f1.frequency.setValueAtTime(1400, now);
      f1.frequency.linearRampToValueAtTime(2100, now + 0.16);
      f1.frequency.exponentialRampToValueAtTime(850, now + 0.44);
      f1.Q.value = 3.5;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(f1);
      f1.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.48);
      return;
    }

    // 3. Sports Car: engine rev + turbo blow-off whoosh
    if (filename === "blue-sports-car.png") {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc2.type = "triangle";
      osc.frequency.setValueAtTime(78, now);
      osc.frequency.exponentialRampToValueAtTime(255, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.54);
      osc2.frequency.setValueAtTime(156, now);
      osc2.frequency.exponentialRampToValueAtTime(510, now + 0.34);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(2200, now + 0.34);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.15, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.58);
      osc2.stop(now + 0.58);
      playNoiseBurst(ctx, now + 0.3, 0.22, "highpass", 2800, 1200, 0.07);
      return;
    }

    // 4. Rocket: thruster ignition rumble + whoosh
    if (filename === "orange-rocket.png") {
      playNoiseBurst(ctx, now, 0.58, "lowpass", 1800, 320, 0.22);
      const sub = ctx.createOscillator();
      const g = ctx.createGain();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(110, now);
      sub.frequency.exponentialRampToValueAtTime(48, now + 0.5);
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      sub.connect(g);
      g.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.55);
      return;
    }

    // 5. Baby Dragon: cute growly rawr + fire crackle
    if (filename === "pixel-dragon.png") {
      const osc = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.linearRampToValueAtTime(340, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.36);
      f.type = "bandpass";
      f.frequency.setValueAtTime(900, now);
      f.Q.value = 2.8;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(f);
      f.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
      playNoiseBurst(ctx, now + 0.06, 0.32, "bandpass", 2400, 900, 0.11);
      return;
    }

    // 6. Terminal Robot: expressive R2-D2 style sci-fi droid chirp
    if (filename === "blue-terminal-robot.png") {
      const steps = [880, 1320, 1046, 1760];
      steps.forEach((freq, i) => {
        const t = now + i * 0.055;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, t + 0.048);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.12, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.06);
      });
      return;
    }

    // 7. Game Controller: crisp retro arcade coin/powerup ding
    if (filename === "green-controller.png") {
      const notes = isTrick ? [523.25, 659.25, 783.99, 1046.5] : [987.77, 1318.51];
      notes.forEach((freq, i) => {
        const t = now + i * 0.075;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.07, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + (i === notes.length - 1 ? 0.26 : 0.07));
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.28);
      });
      return;
    }

    // 8. Coffee Buddy: espresso steam hiss + warm ceramic cup clink
    if (filename === "blue-coffee-cup.png") {
      playNoiseBurst(ctx, now, 0.26, "highpass", 3400, 2200, 0.08);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(2200, now + 0.04);
      g.gain.setValueAtTime(0.11, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + 0.04);
      osc.stop(now + 0.25);
      return;
    }

    // 9. Ghost Buddy: spooky-cute theremin glide
    if (filename === "pixel-ghost.png") {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(760, now + 0.22);
      osc.frequency.linearRampToValueAtTime(480, now + 0.48);
      lfo.frequency.value = 9;
      lfoGain.gain.value = 18;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.52);
      lfo.stop(now + 0.52);
      return;
    }

    // 10. Bunny: elastic cartoon "boing!"
    if (filename === "purple-scarf-bunny.png") {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.28);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
      return;
    }

    // 11. Astronaut: NASA walkie-talkie roger beep
    if (filename === "yellow-astronaut.png") {
      playNoiseBurst(ctx, now, 0.06, "bandpass", 1800, 1400, 0.07);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1600, now + 0.05);
      g.gain.setValueAtTime(0.11, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + 0.05);
      osc.stop(now + 0.24);
      return;
    }

    // 12. Cyber Fox & Hoodie Panda: cheerful natural marimba/yip chime
    const chime = filename === "pixel-fox.png" ? [659.25, 987.77, 1318.51] : [523.25, 659.25, 783.99];
    chime.forEach((freq, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  // ==================== NATURAL WINDOWS VOICE SPEECH ====================
  let preferredVoice = null;
  function pickNaturalVoice() {
    try {
      if (!("speechSynthesis" in window)) return;
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      preferredVoice =
        voices.find(v => /natural|aria|jenny|zira|google us english/i.test(v.name) && v.lang.startsWith("en")) ||
        voices.find(v => v.lang.startsWith("en")) ||
        voices[0];
    } catch {
      // ignore
    }
  }
  pickNaturalVoice();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = pickNaturalVoice;
  }

  function speakAloud(text) {
    if (isMuted || !voiceEnabled || !text) return;
    try {
      if (!("speechSynthesis" in window)) return;
      const clean = text.replace(/[✦✧★♥⚡🔥💨🐾♪♫🦊💚💜>_]/g, "").trim();
      if (!clean) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      if (preferredVoice) utter.voice = preferredVoice;
      utter.pitch = Math.max(0.85, Math.min(1.55, voicePitch));
      utter.rate = Math.max(0.85, Math.min(1.25, voiceRate));
      utter.volume = 0.92;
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
    // Slight 180ms delay so the real pet sound (bark/meow/vroom) plays right before the voice speaks!
    setTimeout(() => speakAloud(text), 180);

    typewriterTimer = setInterval(() => {
      idx += 1;
      bubble.textContent = text.slice(0, idx);
      if (idx >= text.length) {
        clearInterval(typewriterTimer);
      }
    }, 24);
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

    const target = shouldShowBlink ? `/sprites/${blinkFile}` : spriteUrlFor(currentFilename);
    if (target && !img.src.endsWith(target)) img.src = target;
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

      if (payload.filename && spriteUrlFor(payload.filename)) {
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
      if (payload.size) stage.dataset.size = payload.size;

      applySpriteFrame();
      showTypewriterBubble(payload.bubble || "");

      const airborne = typeof payload.airborneRatio === "number" ? payload.airborneRatio : 0;
      const scale = Math.max(0.35, 1 - airborne * 0.65);
      shadow.style.transform = `scale(${scale.toFixed(2)})`;
      shadow.style.opacity = String(Math.max(0.12, 1 - airborne * 0.8));

      if (payload.reactionId && payload.reactionId !== lastReactionId) {
        lastReactionId = payload.reactionId;
        const text = payload.bubble || "";
        const isSuper = text.includes("SUPER TRICK");
        const isMunch =
          text.includes("Yum!") ||
          text.includes("LEVEL") ||
          text.includes("tickles") ||
          text.includes("Got it!");

        if (isSuper) {
          triggerTrick("spin", 760);
          spawnParticleBurst(["★", "✦", "⚡", "🎉"], 12);
        } else if (isMunch) {
          triggerTrick("munch", 1120);
          spawnParticleBurst(["♥", "✦", "★"], 9);
        } else {
          stage.classList.remove("squish");
          void stage.offsetWidth;
          stage.classList.add("squish");
          setTimeout(() => stage.classList.remove("squish"), 300);
          spawnParticleBurst(currentParticles, payload.state === "boost" ? 8 : 6);
        }
        playPetSound(currentFilename, Boolean(isSuper));
      }
    });

    window.petOverlay.ready();
  }

  let pointerDown = false;
  let moved = false;
  let startScreenX = 0;
  let startScreenY = 0;
  let lastClickTime = 0;
  let lastPassThrough = false;

  function updatePassThrough(clientX, clientY) {
    if (pointerDown) {
      if (lastPassThrough) {
        lastPassThrough = false;
        window.petOverlay?.setPassThrough(false);
      }
      return;
    }
    const r = img.getBoundingClientRect();
    const overPet =
      r.width > 0 &&
      clientX >= r.left - 4 &&
      clientX <= r.right + 4 &&
      clientY >= r.top - 4 &&
      clientY <= r.bottom + 4;
    const shouldIgnore = !overPet;
    if (shouldIgnore !== lastPassThrough) {
      lastPassThrough = shouldIgnore;
      window.petOverlay?.setPassThrough(shouldIgnore);
    }
  }

  window.addEventListener("mousemove", (e) => {
    updatePassThrough(e.clientX, e.clientY);
  });

  window.addEventListener("pointermove", (e) => {
    updatePassThrough(e.clientX, e.clientY);
  });

  window.addEventListener("mouseleave", () => {
    if (!pointerDown && !lastPassThrough) {
      lastPassThrough = true;
      window.petOverlay?.setPassThrough(true);
    }
  });

  stage.addEventListener("pointerdown", (e) => {
    if (e.button === 2) return;
    if (e.button !== 0) return;
    // Unlock audio context immediately on user gesture
    getAudio();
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
