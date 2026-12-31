/* =====================================================================
   MARVEL TRACKER — CINEMATIC COMIC-BOOK TRACKER INTRO MODULE
   Preserves the approved 6.8s 1920x1080 standalone animation faithfully.
   - Plays on EVERY deliberate Home -> MY TRACKER click (zero suppression flags).
   - Never blocks or slows Home page load (assets load lazily & cache in memory).
   - Full cleanup of rAF loops, listeners, and Web Audio nodes on finish or skip.
   - Accessible reduced-motion fallback & keyboard support (Escape to skip).
   ===================================================================== */

(function (root) {
  "use strict";

  const W = 1920;
  const H = 1080;
  const DURATION = 6.8;
  const SHUTTER_START = 5.95;

  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  function seeded(i) {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  const PANEL_DEFS = [
    { src: "assets/panel-lightning.jpg",   label: "ORIGINS",  accent: "#f0b429", start: 0.65, end: 1.18, tilt: -0.055, dir:  1 },
    { src: "assets/panel-gears.jpg",       label: "TECH",     accent: "#ed1d24", start: 1.14, end: 1.63, tilt:  0.048, dir: -1 },
    { src: "assets/panel-portal.jpg",      label: "COSMOS",   accent: "#f0b429", start: 1.59, end: 2.04, tilt: -0.042, dir:  1 },
    { src: "assets/hero-backdrop.jpg",     label: "NEXUS",    accent: "#ed1d24", start: 2.00, end: 2.42, tilt:  0.052, dir: -1 },
    { src: "assets/gauntlet-showcase.jpg", label: "POWER",    accent: "#f0b429", start: 2.38, end: 2.78, tilt: -0.036, dir:  1 },
    { src: "assets/panel-portal.jpg",      label: "ARCHIVE",  accent: "#ed1d24", start: 2.74, end: 3.16, tilt:  0.032, dir: -1 },
    { src: "assets/panel-lightning.jpg",   label: "ASSEMBLE", accent: "#f0b429", start: 3.12, end: 3.58, tilt: -0.02,  dir:  1 }
  ];

  const UNIQUE_SRCS = [...new Set(PANEL_DEFS.map((p) => p.src))];

  const EMBERS = Array.from({ length: 90 }, (_, i) => ({
    x: seeded(i * 3) * W,
    y: seeded(i * 3 + 1) * H,
    r: 1.5 + seeded(i * 3 + 2) * 3.8,
    speed: 70 + seeded(i * 5 + 4) * 190,
    drift: (seeded(i * 7 + 1) - 0.5) * 60,
    gold: seeded(i * 11) > 0.42
  }));

  const SHARDS = Array.from({ length: 28 }, (_, i) => {
    const angle = (i / 28) * Math.PI * 2 + (seeded(i) - 0.5) * 0.2;
    return {
      angle,
      dist: 300 + seeded(i * 2 + 9) * 820,
      size: 38 + seeded(i * 4 + 3) * 110,
      spin: (seeded(i * 6 + 2) - 0.5) * 4.5,
      gold: i % 2 === 0
    };
  });

  // Shared in-memory image cache so repeated plays never re-download assets
  const imageCache = new Map();
  let assetLoadPromise = null;

  function loadAssetsOnce() {
    if (assetLoadPromise) return assetLoadPromise;
    assetLoadPromise = Promise.all(
      UNIQUE_SRCS.map(
        (src) =>
          new Promise((resolve) => {
            if (imageCache.has(src)) {
              resolve();
              return;
            }
            const img = new Image();
            img.onload = () => {
              imageCache.set(src, img);
              resolve();
            };
            img.onerror = () => resolve();
            img.src = src;
          })
      )
    );
    return assetLoadPromise;
  }

  /* ---------------- Audio State (user-gesture unlocked, fully cleaned up) ---------------- */
  let audioCtx = null;
  let masterGain = null;
  let soundEnabled = false;
  let activeNodes = [];

  function ensureAudio() {
    try {
      if (!audioCtx) {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtor) return false;
        audioCtx = new AudioCtor();
        masterGain = audioCtx.createGain();
        masterGain.gain.value = soundEnabled ? 0.55 : 0;
        masterGain.connect(audioCtx.destination);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return true;
    } catch {
      return false;
    }
  }

  function updateMasterGain() {
    if (!audioCtx || !masterGain) return;
    try {
      masterGain.gain.setTargetAtTime(soundEnabled ? 0.55 : 0, audioCtx.currentTime, 0.02);
    } catch {
      masterGain.gain.value = soundEnabled ? 0.55 : 0;
    }
  }

  function stopAllAudio() {
    const nodes = activeNodes;
    activeNodes = [];
    for (const node of nodes) {
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
      try {
        node.disconnect();
      } catch {
        /* already disconnected */
      }
    }
  }

  function trackNode(node) {
    activeNodes.push(node);
    node.onended = () => {
      const idx = activeNodes.indexOf(node);
      if (idx !== -1) activeNodes.splice(idx, 1);
      try {
        node.disconnect();
      } catch {}
    };
  }

  function playNoiseBurst(dur, freqStart, freqEnd, vol) {
    if (!audioCtx || !masterGain || !soundEnabled) return;
    try {
      const now = audioCtx.currentTime;
      const len = Math.max(1, Math.floor(audioCtx.sampleRate * dur));
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      }

      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const filter = audioCtx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(freqStart, now);
      filter.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
      filter.Q.value = 1.4;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      trackNode(src);
      src.start(now);
    } catch {}
  }

  function playBassBoom(freqStart, freqEnd, dur, vol) {
    if (!audioCtx || !masterGain || !soundEnabled) return;
    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);

      const lp = audioCtx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(340, now);
      lp.frequency.exponentialRampToValueAtTime(60, now + dur);

      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(masterGain);
      trackNode(osc);
      osc.start(now);
      osc.stop(now + dur);
    } catch {}
  }

  function playTitleChord() {
    if (!audioCtx || !masterGain || !soundEnabled) return;
    try {
      const now = audioCtx.currentTime;
      [110, 164.81, 220, 329.63].forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = idx === 0 ? "sawtooth" : "triangle";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.08, now + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.65);

        const lp = audioCtx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(1800, now);
        lp.frequency.exponentialRampToValueAtTime(420, now + 1.65);

        osc.connect(lp);
        lp.connect(gain);
        gain.connect(masterGain);
        trackNode(osc);
        osc.start(now);
        osc.stop(now + 1.7);
      });
    } catch {}
  }

  /* ---------------- Runtime Controller State ---------------- */
  let overlay = null;
  let canvas = null;
  let ctx = null;
  let skipBtn = null;
  let soundBtn = null;
  let progressBar = null;
  let halftonePattern = null;

  let isPlaying = false;
  let rafId = null;
  let reducedTimer = null;
  let keydownHandler = null;
  let activeCallbacks = null;
  let revealFired = false;
  let triggeredCues = new Set();

  function bindElements() {
    if (overlay) return true;
    overlay = document.getElementById("trackerIntroOverlay");
    canvas = document.getElementById("trackerIntroCanvas");
    skipBtn = document.getElementById("trackerIntroSkipBtn");
    soundBtn = document.getElementById("trackerIntroSoundBtn");
    progressBar = document.getElementById("trackerIntroProgress");
    if (!overlay || !canvas) return false;

    ctx = canvas.getContext("2d");

    // Pre-bake halftone pattern once
    const hc = document.createElement("canvas");
    hc.width = 16;
    hc.height = 16;
    const hctx = hc.getContext("2d");
    hctx.fillStyle = "rgba(0,0,0,0.28)";
    hctx.beginPath();
    hctx.arc(4, 4, 2.1, 0, Math.PI * 2);
    hctx.arc(12, 12, 1.5, 0, Math.PI * 2);
    hctx.fill();
    halftonePattern = ctx.createPattern(hc, "repeat");

    skipBtn?.addEventListener("click", () => stop(true));
    soundBtn?.addEventListener("click", () => {
      soundEnabled = !soundEnabled;
      if (soundEnabled) ensureAudio();
      updateMasterGain();
      syncSoundButton();
    });

    return true;
  }

  function syncSoundButton() {
    if (!soundBtn) return;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    soundBtn.textContent = soundEnabled ? "🔊 SOUND ON" : "🔇 SOUND OFF";
    soundBtn.classList.toggle("is-on", soundEnabled);
  }

  function drawCoverImage(img, x, y, w, h, zoom = 1) {
    if (!img || !img.width || !img.height) return;
    const ir = img.width / img.height;
    const br = w / h;
    let dw, dh;
    if (ir > br) {
      dh = h * zoom;
      dw = dh * ir;
    } else {
      dw = w * zoom;
      dh = dw / ir;
    }
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function drawSpeedlines(cx, cy, t, alpha, color = "#f0b429", count = 34) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + t * 0.45;
      const inner = 260 + seeded(i * 13) * 180;
      const outer = 1120 + seeded(i * 17) * 320;
      const thick = 2 + seeded(i * 19) * 8;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 3 === 0 ? "#ed1d24" : color;
      ctx.beginPath();
      ctx.moveTo(inner, -thick * 0.35);
      ctx.lineTo(outer, -thick);
      ctx.lineTo(outer, thick);
      ctx.lineTo(inner, thick * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawEmbers(t, intensity = 1) {
    ctx.save();
    for (const e of EMBERS) {
      const y = ((e.y - e.speed * t) % (H + 40) + (H + 40)) % (H + 40) - 20;
      const x = ((e.x + e.drift * t) % (W + 40) + (W + 40)) % (W + 40) - 20;
      ctx.fillStyle = e.gold ? "rgba(240, 180, 41, 0.85)" : "rgba(237, 29, 36, 0.9)";
      ctx.globalAlpha = clamp((0.35 + 0.45 * Math.sin(t * 4 + e.x)) * intensity);
      ctx.beginPath();
      ctx.arc(x, y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawVignette() {
    const vg = ctx.createRadialGradient(W / 2, H / 2, 320, W / 2, H / 2, 1200);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.78)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function fireAudioCues(t) {
    if (!soundEnabled) return;
    const check = (key, at, fn) => {
      if (t >= at && !triggeredCues.has(key)) {
        triggeredCues.add(key);
        fn();
      }
    };
    check("riser", 0.05, () => playBassBoom(52, 130, 0.7, 0.18));
    PANEL_DEFS.forEach((p, idx) => {
      check(`flip-${idx}`, p.start, () => {
        playNoiseBurst(0.14, 1400 + idx * 180, 420, 0.24);
        if (idx % 2 === 0) playBassBoom(95, 38, 0.18, 0.14);
      });
    });
    check("converge", 3.55, () => playNoiseBurst(0.55, 320, 2600, 0.28));
    check("slam", 4.10, () => {
      playBassBoom(140, 32, 0.9, 0.34);
      playTitleChord();
    });
    check("slash", SHUTTER_START, () => {
      playNoiseBurst(0.38, 2800, 500, 0.3);
      playBassBoom(110, 36, 0.45, 0.22);
    });
  }

  function renderFrame(t) {
    const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 1180);
    bgGrad.addColorStop(0, "#1c070a");
    bgGrad.addColorStop(0.55, "#09070b");
    bgGrad.addColorStop(1, "#030305");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle camera shake during rapid panel flips & title slam
    let shakeX = 0;
    let shakeY = 0;
    if (t >= 0.65 && t <= 3.6) {
      shakeX = Math.sin(t * 58) * 8 * Math.sin((t - 0.65) * 4);
      shakeY = Math.cos(t * 47) * 4.8;
    } else if (t >= 4.10 && t <= 4.55) {
      const decay = 1 - (t - 4.10) / 0.45;
      shakeX = Math.sin(t * 90) * 18 * decay;
      shakeY = Math.cos(t * 76) * 12 * decay;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    /* ACT I — Dark Awakening (0.00s – 0.85s) */
    if (t < 0.85) {
      const p = clamp(t / 0.65);
      const lineW = W * easeOutExpo(p);
      drawEmbers(t, p * 0.8);

      const lg = ctx.createLinearGradient(W / 2 - lineW / 2, 0, W / 2 + lineW / 2, 0);
      lg.addColorStop(0, "transparent");
      lg.addColorStop(0.3, "#ed1d24");
      lg.addColorStop(0.5, "#ffe49c");
      lg.addColorStop(0.7, "#f0b429");
      lg.addColorStop(1, "transparent");
      ctx.fillStyle = lg;
      ctx.fillRect(W / 2 - lineW / 2, H / 2 - 4, lineW, 8);

      const cg = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 340 * p + 40);
      cg.addColorStop(0, `rgba(240, 180, 41, ${0.42 * p})`);
      cg.addColorStop(0.45, `rgba(237, 29, 36, ${0.22 * p})`);
      cg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, W, H);
    }

    /* ACT II — Rapid Comic-Book Panel Flips (0.65s – 3.58s) */
    if (t >= 0.65 && t <= 3.65) {
      drawSpeedlines(W / 2, H / 2, t * 2.2, 0.25, "#f0b429", 36);

      PANEL_DEFS.forEach((p, idx) => {
        if (t < p.start || t > p.end) return;
        const lt = clamp((t - p.start) / (p.end - p.start));
        const enter = easeOutCubic(clamp(lt / 0.28));
        const exit = lt > 0.78 ? (lt - 0.78) / 0.22 : 0;
        const flipScaleX = lerp(0.18, 1.0, enter) * lerp(1.0, 0.14, exit);
        const slideX = lerp(p.dir * 380, 0, enter) - p.dir * exit * 420;
        const img = imageCache.get(p.src);

        ctx.save();
        ctx.translate(W / 2 + slideX, H / 2);
        ctx.rotate(p.tilt);
        ctx.scale(flipScaleX, 1);

        const pw = 1360;
        const ph = 780;

        ctx.fillStyle = p.accent;
        ctx.fillRect(-pw / 2 + 22, -ph / 2 + 22, pw, ph);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-pw / 2 + 44, -ph / 2);
        ctx.lineTo(pw / 2, -ph / 2);
        ctx.lineTo(pw / 2 - 44, ph / 2);
        ctx.lineTo(-pw / 2, ph / 2);
        ctx.closePath();
        ctx.clip();

        drawCoverImage(img, -pw / 2, -ph / 2, pw, ph, 1.08 + lt * 0.14);

        if (halftonePattern) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = halftonePattern;
          ctx.fillRect(-pw / 2, -ph / 2, pw, ph);
          ctx.globalAlpha = 1;
        }

        const wash = ctx.createLinearGradient(-pw / 2, -ph / 2, pw / 2, ph / 2);
        wash.addColorStop(0, "rgba(237, 29, 36, 0.26)");
        wash.addColorStop(0.55, "rgba(0, 0, 0, 0.1)");
        wash.addColorStop(1, "rgba(240, 180, 41, 0.26)");
        ctx.fillStyle = wash;
        ctx.fillRect(-pw / 2, -ph / 2, pw, ph);

        const wordAlpha = clamp(Math.sin(lt * Math.PI) * 1.35);
        ctx.globalAlpha = wordAlpha;
        ctx.font = '400 185px "Anton", Impact, "Arial Narrow", sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 14;
        ctx.strokeStyle = "#060609";
        ctx.strokeText(p.label, 0, 10);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(p.label, 0, 10);

        ctx.font = '700 32px "Rajdhani", "Segoe UI", sans-serif';
        ctx.fillStyle = p.accent;
        ctx.textAlign = "left";
        ctx.fillText(`ISSUE 0${idx + 1} // EARTH-616`, -pw / 2 + 72, -ph / 2 + 58);

        ctx.restore();

        ctx.strokeStyle = "#0b0b0e";
        ctx.lineWidth = 16;
        ctx.beginPath();
        ctx.moveTo(-pw / 2 + 44, -ph / 2);
        ctx.lineTo(pw / 2, -ph / 2);
        ctx.lineTo(pw / 2 - 44, ph / 2);
        ctx.lineTo(-pw / 2, ph / 2);
        ctx.closePath();
        ctx.stroke();

        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();

        if (lt < 0.14) {
          ctx.fillStyle = idx % 2 === 0
            ? `rgba(240, 180, 41, ${(1 - lt / 0.14) * 0.28})`
            : `rgba(237, 29, 36, ${(1 - lt / 0.14) * 0.28})`;
          ctx.fillRect(0, 0, W, H);
        }
      });
    }

    /* ACT III — Converging Shards & Lens Flare (3.50s – 4.30s) */
    if (t >= 3.50 && t <= 4.30) {
      const p = clamp((t - 3.50) / 0.65);
      const pull = easeInOutCubic(p);

      ctx.save();
      ctx.translate(W / 2, H / 2);
      for (const s of SHARDS) {
        const r = lerp(s.dist, 0, pull);
        const x = Math.cos(s.angle) * r;
        const y = Math.sin(s.angle) * r;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(s.angle + s.spin * p);
        ctx.fillStyle = s.gold ? "rgba(240, 180, 41, 0.85)" : "rgba(237, 29, 36, 0.85)";
        ctx.beginPath();
        ctx.moveTo(0, -s.size * 0.5);
        ctx.lineTo(s.size * 0.85, 0);
        ctx.lineTo(0, s.size * 0.5);
        ctx.lineTo(-s.size * 0.3, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      const flareW = lerp(120, W * 1.4, p);
      const flareH = lerp(6, 36, Math.sin(p * Math.PI));
      const fg = ctx.createLinearGradient(W / 2 - flareW / 2, 0, W / 2 + flareW / 2, 0);
      fg.addColorStop(0, "transparent");
      fg.addColorStop(0.35, "rgba(237, 29, 36, 0.9)");
      fg.addColorStop(0.5, "#ffffff");
      fg.addColorStop(0.65, "rgba(240, 180, 41, 0.9)");
      fg.addColorStop(1, "transparent");
      ctx.fillStyle = fg;
      ctx.fillRect(W / 2 - flareW / 2, H / 2 - flareH / 2, flareW, flareH);
    }

    /* ACT IV — Powerful MARVEL TRACKER Title Reveal (4.10s – 6.80s) */
    if (t >= 4.10) {
      const lt = clamp((t - 4.10) / 0.55);
      const settle = easeOutExpo(lt);
      const hold = clamp((t - 4.10) / 1.9);
      const scale = lerp(1.55, 1.0, settle) + hold * 0.035;

      const portalImg = imageCache.get("assets/panel-portal.jpg");
      if (portalImg) {
        ctx.save();
        ctx.globalAlpha = 0.24;
        drawCoverImage(portalImg, 0, 0, W, H, 1.04 + hold * 0.08);
        ctx.restore();
      }

      drawSpeedlines(W / 2, H / 2, t * 0.35, 0.22, "#f0b429", 40);
      drawEmbers(t, 1.0);

      if (t < 4.55) {
        const fa = 1 - (t - 4.10) / 0.45;
        ctx.fillStyle = `rgba(255, 232, 163, ${fa * 0.65})`;
        ctx.fillRect(0, 0, W, H);
      }

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(scale, scale);

      const bw = 640;
      const bh = 210;
      ctx.save();
      ctx.fillStyle = "#ed1d24";
      ctx.shadowColor = "rgba(237, 29, 36, 0.78)";
      ctx.shadowBlur = 46;
      ctx.beginPath();
      ctx.moveTo(-bw / 2 + 24, -bh / 2 - 42);
      ctx.lineTo(bw / 2, -bh / 2 - 42);
      ctx.lineTo(bw / 2, bh / 2 - 66);
      ctx.lineTo(bw / 2 - 24, bh / 2 - 42);
      ctx.lineTo(-bw / 2, bh / 2 - 42);
      ctx.lineTo(-bw / 2, -bh / 2 - 18);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;

      const sweepX = lerp(-bw * 0.9, bw * 0.9, clamp((t - 4.35) / 0.85));
      ctx.save();
      ctx.clip();
      const sg = ctx.createLinearGradient(sweepX - 110, 0, sweepX + 110, 0);
      sg.addColorStop(0, "transparent");
      sg.addColorStop(0.5, "rgba(255,255,255,0.42)");
      sg.addColorStop(1, "transparent");
      ctx.fillStyle = sg;
      ctx.fillRect(-bw / 2, -bh / 2 - 50, bw, bh + 20);
      ctx.restore();

      ctx.strokeStyle = "rgba(240, 180, 41, 0.85)";
      ctx.lineWidth = 4;
      ctx.stroke();

      ctx.font = '400 172px "Anton", Impact, "Arial Narrow", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#ffffff";
      ctx.fillText("MARVEL", 0, -34);
      ctx.restore();

      const trAlpha = clamp((t - 4.25) / 0.35);
      ctx.globalAlpha = trAlpha;
      ctx.font = '400 94px "Anton", Impact, "Arial Narrow", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f0b429";
      ctx.shadowColor = "rgba(240, 180, 41, 0.55)";
      ctx.shadowBlur = 24;
      ctx.fillText("T R A C K E R", 0, 134);
      ctx.shadowBlur = 0;

      const subAlpha = clamp((t - 4.48) / 0.4);
      ctx.globalAlpha = subAlpha;
      ctx.font = '700 30px "Rajdhani", "Segoe UI", sans-serif';
      ctx.fillStyle = "#e5e7eb";
      ctx.fillText("THE MULTIVERSE ARCHIVE  //  OPENING MY TRACKER", 0, 206);

      ctx.fillStyle = "#ed1d24";
      ctx.fillRect(-430, 204, 72, 3);
      ctx.fillRect(358, 204, 72, 3);
      ctx.restore();
    }

    /* ACT V — Dramatic Golden Diagonal Shutter Transition (5.95s – 6.80s) */
    if (t >= SHUTTER_START) {
      const tp = clamp((t - SHUTTER_START) / (DURATION - SHUTTER_START));
      const eased = easeInOutCubic(tp);
      const gap = eased * (W * 0.95);

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.rotate(-0.18);

      // Transparent cutout slices directly open onto the real My Tracker page underneath
      ctx.clearRect(-gap / 2, -H * 1.4, gap, H * 2.8);

      ctx.fillStyle = "#f0b429";
      ctx.fillRect(-gap / 2 - 10, -H * 1.4, 10, H * 2.8);
      ctx.fillStyle = "#ed1d24";
      ctx.fillRect(gap / 2, -H * 1.4, 10, H * 2.8);
      ctx.restore();
    }

    ctx.restore();

    if (t < SHUTTER_START) {
      drawVignette();
      if (halftonePattern) {
        ctx.save();
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = halftonePattern;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }

    if (progressBar) {
      progressBar.style.transform = `scaleX(${clamp(t / DURATION).toFixed(4)})`;
    }
  }

  function renderReducedMotion() {
    const bg = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 1180);
    bg.addColorStop(0, "#1c070a");
    bg.addColorStop(1, "#030305");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.fillStyle = "#ed1d24";
    ctx.fillRect(-320, -145, 640, 190);
    ctx.strokeStyle = "#f0b429";
    ctx.lineWidth = 4;
    ctx.strokeRect(-320, -145, 640, 190);
    ctx.font = '400 172px "Anton", Impact, "Arial Narrow", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("MARVEL", 0, -48);
    ctx.font = '400 90px "Anton", Impact, "Arial Narrow", sans-serif';
    ctx.fillStyle = "#f0b429";
    ctx.fillText("T R A C K E R", 0, 128);
    ctx.restore();
    if (progressBar) progressBar.style.transform = "scaleX(1)";
  }

  function cleanup() {
    isPlaying = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (reducedTimer !== null) {
      clearTimeout(reducedTimer);
      reducedTimer = null;
    }
    if (keydownHandler) {
      document.removeEventListener("keydown", keydownHandler);
      keydownHandler = null;
    }
    stopAllAudio();
    overlay?.classList.remove("is-active");
    if (overlay) overlay.hidden = true;
    document.body.classList.remove("no-scroll");
  }

  function triggerReveal() {
    if (revealFired) return;
    revealFired = true;
    activeCallbacks?.onReveal?.();
  }

  function stop(wasSkipped = false) {
    if (!isPlaying && !overlay?.classList.contains("is-active")) return;
    const cb = activeCallbacks;
    triggerReveal();
    cleanup();
    activeCallbacks = null;
    cb?.onComplete?.({ skipped: wasSkipped });
  }

  function play(callbacks = {}) {
    if (!bindElements()) {
      callbacks.onReveal?.();
      callbacks.onComplete?.({ skipped: true });
      return;
    }

    // Single-instance guard: cancel any running intro cleanly before starting fresh
    if (isPlaying) {
      cleanup();
    }

    activeCallbacks = callbacks;
    revealFired = false;
    triggeredCues.clear();
    isPlaying = true;
    syncSoundButton();

    overlay.hidden = false;
    overlay.classList.add("is-active");
    document.body.classList.add("no-scroll");
    skipBtn?.focus({ preventScroll: true });

    if (soundEnabled) ensureAudio();

    keydownHandler = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        stop(true);
      }
    };
    document.addEventListener("keydown", keydownHandler);

    // Accessible reduced-motion fallback
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) {
      renderReducedMotion();
      reducedTimer = setTimeout(() => {
        stop(false);
      }, 1100);
      return;
    }

    // Start loading panels immediately (lazy on first click, memory-cached thereafter)
    const assetsReady = loadAssetsOnce();
    const startTsRef = { val: null };
    let started = false;

    const beginLoop = () => {
      if (!isPlaying || started) return;
      started = true;
      startTsRef.val = performance.now();

      const tick = (now) => {
        if (!isPlaying) return;
        const elapsed = (now - startTsRef.val) / 1000;
        if (elapsed >= SHUTTER_START && !revealFired) {
          // Reveal the real My Tracker underneath right as the golden shutter begins slicing open
          triggerReveal();
        }
        fireAudioCues(elapsed);
        renderFrame(Math.min(elapsed, DURATION));
        if (elapsed >= DURATION) {
          stop(false);
          return;
        }
        rafId = requestAnimationFrame(tick);
      };

      renderFrame(0);
      rafId = requestAnimationFrame(tick);
    };

    // Wait up to 900ms for first-ever panel load so flips never appear blank
    Promise.race([
      assetsReady,
      new Promise((resolve) => setTimeout(resolve, 900))
    ]).then(beginLoop);
  }

  root.MarvelTrackerIntro = {
    DURATION,
    play,
    stop: () => stop(true),
    isPlaying: () => isPlaying
  };
})(window);
