/**
 * kdsAudio.js — Alertas sonoras sintetizadas con Web Audio API (sin mp3 externos).
 */
(function (global) {
  let audioCtx = null;

  function getCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function beep(freq, duration, delay = 0, type = 'sine') {
    const ctx = getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + delay);
    osc.stop(ctx.currentTime + delay + duration);
  }

  function sonarNuevaComanda() {
    beep(880, 0.14, 0, 'triangle');
    beep(1174, 0.2, 0.15, 'triangle');
  }

  function sonarAlertaAtraso() {
    beep(520, 0.16, 0, 'sawtooth');
    beep(440, 0.16, 0.2, 'sawtooth');
    beep(520, 0.22, 0.4, 'sawtooth');
  }

  global.KdsAudio = {
    sonarNuevaComanda,
    sonarAlertaAtraso,
  };
})(window);
