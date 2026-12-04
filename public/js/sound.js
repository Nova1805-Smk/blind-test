(function (root) {
  'use strict';

  let audioCtx = null;
  let muted = localStorage.getItem('bt_muted') === '1';

  function getContext() {
    if (muted) return null;
    if (!audioCtx) {
      const Ctx = root.AudioContext || root.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone({ freq = 440, endFreq = null, duration = 0.18, type = 'sine', gain = 0.2, delay = 0 } = {}) {
    const ctx = getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.001, now);
    amp.gain.linearRampToValueAtTime(gain, now + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const SoundFX = {
    isMuted() {
      return muted;
    },
    setMuted(next) {
      muted = Boolean(next);
      localStorage.setItem('bt_muted', muted ? '1' : '0');
      return muted;
    },
    unlock() {
      getContext();
    },
    arm() {
      playTone({ freq: 587.33, duration: 0.1, type: 'triangle', gain: 0.14 });
      playTone({ freq: 880, duration: 0.16, type: 'triangle', gain: 0.16, delay: 0.07 });
    },
    countdownTick(num) {
      const freq = num <= 1 ? 659.25 : 440;
      playTone({ freq, duration: 0.09, type: 'sine', gain: 0.12 });
    },
    buzzWin() {
      // Crisp unified buzzer sound (no bell)
      playTone({ freq: 392, endFreq: 784, duration: 0.14, type: 'triangle', gain: 0.18 });
      playTone({ freq: 784, duration: 0.2, type: 'sine', gain: 0.18, delay: 0.09 });
    },
    buzzOther() {
      playTone({ freq: 240, endFreq: 160, duration: 0.15, type: 'sine', gain: 0.1 });
    },
    correct() {
      playTone({ freq: 523.25, duration: 0.11, type: 'triangle', gain: 0.18 });
      playTone({ freq: 659.25, duration: 0.11, type: 'triangle', gain: 0.18, delay: 0.08 });
      playTone({ freq: 783.99, duration: 0.22, type: 'triangle', gain: 0.2, delay: 0.16 });
    },
    wrong() {
      playTone({ freq: 196, endFreq: 120, duration: 0.22, type: 'sawtooth', gain: 0.13 });
      playTone({ freq: 146.83, endFreq: 92, duration: 0.26, type: 'sawtooth', gain: 0.13, delay: 0.13 });
    },
    victory() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        playTone({ freq: n, duration: 0.24, type: 'triangle', gain: 0.18, delay: idx * 0.1 });
      });
    }
  };

  root.SoundFX = SoundFX;
}(window));
