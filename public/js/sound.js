(function (root) {
  'use strict';

  let audioCtx = null;
  let activeCustomAudio = null;
  let customAudioTimer = null;
  let muted = localStorage.getItem('bt_muted') === '1';

  const BUZZER_SOUNDS = [
    { id: 'bell', name: 'Cloche de Ring', icon: '🔔' },
    { id: 'snap', name: 'Tampon Mafia', icon: '🔫' },
    { id: 'horn', name: 'Klaxon Rétro', icon: '🎺' },
    { id: 'jazz', name: 'Accord Jazz', icon: '🎷' },
    { id: 'laser', name: 'Sirène Don', icon: '🚨' },
    { id: 'custom', name: 'Mon MP3 Perso', icon: '🎵' }
  ];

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

  function playNoiseBurst(duration = 0.09, gain = 0.18, delay = 0) {
    const ctx = getContext();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.3));
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    const amp = ctx.createGain();
    amp.gain.value = gain;

    src.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    src.start(ctx.currentTime + delay);
  }

  function playBuzz(soundId = 'bell') {
    switch (soundId) {
      case 'snap':
        // Metallic cock + punchy thud
        playNoiseBurst(0.07, 0.28, 0);
        playTone({ freq: 210, endFreq: 75, duration: 0.14, type: 'triangle', gain: 0.25, delay: 0.03 });
        playTone({ freq: 1100, endFreq: 680, duration: 0.06, type: 'square', gain: 0.09, delay: 0.09 });
        break;
      case 'horn':
        // Vintage 1930s two-tone horn
        playTone({ freq: 311.13, duration: 0.16, type: 'sawtooth', gain: 0.14, delay: 0 });
        playTone({ freq: 392.0, duration: 0.16, type: 'sawtooth', gain: 0.14, delay: 0 });
        playTone({ freq: 311.13, duration: 0.24, type: 'sawtooth', gain: 0.14, delay: 0.18 });
        playTone({ freq: 392.0, duration: 0.24, type: 'sawtooth', gain: 0.14, delay: 0.18 });
        break;
      case 'jazz':
        // Sleek speakeasy minor-9th chord stab
        playTone({ freq: 293.66, duration: 0.38, type: 'triangle', gain: 0.14, delay: 0 });
        playTone({ freq: 349.23, duration: 0.36, type: 'triangle', gain: 0.13, delay: 0.03 });
        playTone({ freq: 440.0, duration: 0.34, type: 'triangle', gain: 0.13, delay: 0.06 });
        playTone({ freq: 523.25, duration: 0.38, type: 'sine', gain: 0.14, delay: 0.09 });
        playTone({ freq: 659.25, duration: 0.42, type: 'sine', gain: 0.12, delay: 0.12 });
        break;
      case 'laser':
        // Dramatic rising siren
        playTone({ freq: 420, endFreq: 1180, duration: 0.2, type: 'sawtooth', gain: 0.15, delay: 0 });
        playTone({ freq: 1180, endFreq: 640, duration: 0.22, type: 'triangle', gain: 0.16, delay: 0.19 });
        break;
      case 'bell':
      default:
        // Classic boxing ring brass bell
        playTone({ freq: 987.77, duration: 0.45, type: 'sine', gain: 0.2, delay: 0 });
        playTone({ freq: 1480.0, duration: 0.36, type: 'triangle', gain: 0.12, delay: 0 });
        playTone({ freq: 1975.5, duration: 0.28, type: 'sine', gain: 0.08, delay: 0.01 });
        break;
    }
  }

  function stopCustomAudio() {
    if (customAudioTimer) {
      clearTimeout(customAudioTimer);
      customAudioTimer = null;
    }
    if (activeCustomAudio) {
      try {
        activeCustomAudio.pause();
        activeCustomAudio.currentTime = 0;
      } catch {
        // ignore
      }
      activeCustomAudio = null;
    }
  }

  function playCustomAudio(src, fallbackSound = 'bell', maxMs = 4000) {
    if (muted || !src) {
      if (!muted) playBuzz(fallbackSound);
      return;
    }
    stopCustomAudio();
    try {
      const audio = new Audio(src);
      audio.volume = 0.85;
      activeCustomAudio = audio;
      audio.play().catch(() => playBuzz(fallbackSound));
      customAudioTimer = setTimeout(stopCustomAudio, maxMs);
    } catch {
      playBuzz(fallbackSound);
    }
  }

  const SoundFX = {
    BUZZER_SOUNDS,
    isMuted() {
      return muted;
    },
    setMuted(next) {
      muted = Boolean(next);
      localStorage.setItem('bt_muted', muted ? '1' : '0');
      if (muted) stopCustomAudio();
      return muted;
    },
    unlock() {
      getContext();
    },
    arm() {
      stopCustomAudio();
      playTone({ freq: 587.33, duration: 0.12, type: 'triangle', gain: 0.16 });
      playTone({ freq: 880, duration: 0.2, type: 'triangle', gain: 0.18, delay: 0.08 });
    },
    countdownTick(num) {
      const freq = num <= 1 ? 659.25 : 440;
      playTone({ freq, duration: 0.09, type: 'sine', gain: 0.12 });
    },
    playBuzz,
    playCustomAudio,
    stopCustomAudio,
    buzzWin(soundId, customAudioSrc) {
      if (soundId === 'custom' && customAudioSrc) {
        playCustomAudio(customAudioSrc, 'bell');
      } else {
        playBuzz(soundId === 'custom' ? 'bell' : soundId || 'bell');
      }
    },
    buzzOther() {
      playTone({ freq: 260, endFreq: 160, duration: 0.18, type: 'sine', gain: 0.1 });
    },
    correct() {
      playTone({ freq: 523.25, duration: 0.12, type: 'triangle', gain: 0.18 });
      playTone({ freq: 659.25, duration: 0.12, type: 'triangle', gain: 0.18, delay: 0.09 });
      playTone({ freq: 783.99, duration: 0.26, type: 'triangle', gain: 0.2, delay: 0.18 });
    },
    wrong() {
      playTone({ freq: 196, endFreq: 120, duration: 0.26, type: 'sawtooth', gain: 0.14 });
      playTone({ freq: 146.83, endFreq: 92, duration: 0.32, type: 'sawtooth', gain: 0.14, delay: 0.15 });
    },
    victory() {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((n, idx) => {
        playTone({ freq: n, duration: 0.25, type: 'triangle', gain: 0.18, delay: idx * 0.1 });
      });
    }
  };

  root.SoundFX = SoundFX;
}(window));
