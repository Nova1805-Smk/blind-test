(function (root) {
  'use strict';

  const CONFETTI_CDN = 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.min.js';
  let confettiLoading = false;

  function ensureConfetti() {
    if (typeof root.confetti === 'function' || confettiLoading) return;
    confettiLoading = true;
    const script = document.createElement('script');
    script.src = CONFETTI_CDN;
    script.async = true;
    document.head.appendChild(script);
  }

  function burstGold() {
    ensureConfetti();
    if (typeof root.confetti !== 'function') return;
    root.confetti({
      particleCount: 55,
      spread: 70,
      origin: { y: 0.65 },
      colors: ['#d4af37', '#f6df8b', '#dc2626', '#ffffff']
    });
  }

  function victoryRain() {
    ensureConfetti();
    if (typeof root.confetti !== 'function') return;
    const end = Date.now() + 1800;
    (function frame() {
      root.confetti({
        particleCount: 4,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#d4af37', '#f6df8b', '#dc2626']
      });
      root.confetti({
        particleCount: 4,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#d4af37', '#f6df8b', '#dc2626']
      });
      if (Date.now() < end) {
        root.requestAnimationFrame(frame);
      }
    }());
  }

  // Subtle radial cursor spotlight on Mafia Chic cards
  function initCardSpotlights() {
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest && e.target.closest('.card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    }, { passive: true });
  }

  ensureConfetti();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCardSpotlights);
  } else {
    initCardSpotlights();
  }

  root.SpeakeasyFX = {
    burstGold,
    victoryRain
  };
}(window));
