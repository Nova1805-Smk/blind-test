(function (root) {
  'use strict';

  function renderQrCanvas(container, url, size = 180) {
    if (!container) return null;
    container.innerHTML = '';

    if (typeof root.qrcode !== 'function') {
      container.innerHTML = `<div style="color:#222;font-size:0.8rem;padding:10px;word-break:break-all">${url}</div>`;
      return null;
    }

    const qr = root.qrcode(0, 'M');
    qr.addData(String(url), 'Byte');
    qr.make();

    const moduleCount = qr.getModuleCount();
    const quiet = 3;
    const totalModules = moduleCount + quiet * 2;
    const dpr = Math.min(root.devicePixelRatio || 1, 2);
    const cellSize = Math.max(3, Math.floor((size * dpr) / totalModules));
    const finalPx = totalModules * cellSize;

    const canvas = document.createElement('canvas');
    canvas.width = finalPx;
    canvas.height = finalPx;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    canvas.style.display = 'block';
    canvas.style.borderRadius = '8px';

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, finalPx, finalPx);

    ctx.fillStyle = '#120f17';
    for (let r = 0; r < moduleCount; r += 1) {
      for (let c = 0; c < moduleCount; c += 1) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(
            (c + quiet) * cellSize,
            (r + quiet) * cellSize,
            cellSize,
            cellSize
          );
        }
      }
    }

    container.appendChild(canvas);
    return canvas;
  }

  function downloadQrPng(container, filename = 'blind-test-qr.png') {
    const canvas = container && container.querySelector('canvas');
    if (!canvas) return false;
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
    return true;
  }

  async function shareInvite({ url, title = 'Le Speakeasy — Blind Test', text = 'Rejoins le Blind Test !' }) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return { ok: true, method: 'native' };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { ok: false, aborted: true };
        }
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      return { ok: true, method: 'clipboard' };
    } catch {
      return { ok: false };
    }
  }

  function getWhatsAppShareUrl(url, text = 'Rejoins notre Blind Test Mafia Chic !') {
    return `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  }

  root.QrHelper = {
    renderQrCanvas,
    downloadQrPng,
    shareInvite,
    getWhatsAppShareUrl
  };
}(window));
