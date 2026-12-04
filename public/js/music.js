(function (root) {
  'use strict';

  const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  function jsonpRequest(url, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const cbName = 'dz_cb_' + Math.random().toString(36).slice(2, 10);
      const script = document.createElement('script');
      let settled = false;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Délai dépassé en contactant Deezer.'));
      }, timeoutMs);

      function cleanup() {
        clearTimeout(timer);
        delete root[cbName];
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      root[cbName] = (data) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('Impossible de charger la playlist Deezer.'));
      };

      const sep = url.includes('?') ? '&' : '?';
      script.src = `${url}${sep}output=jsonp&callback=${cbName}`;
      document.head.appendChild(script);
    });
  }

  function parseDeezerPlaylistId(raw) {
    let str = String(raw || '').trim();
    try {
      str = decodeURIComponent(str);
    } catch {
      // keep raw
    }
    const m1 = /playlist\/(\d+)/i.exec(str);
    if (m1) return m1[1];
    const m2 = /^(\d+)$/.exec(str);
    if (m2) return m2[1];
    return null;
  }

  function isDeezerShortLink(raw) {
    return /^https?:\/\/(link\.deezer\.com|dzr\.page\.link|deezer\.page\.link)\//i.test(String(raw || '').trim());
  }

  async function resolveShortLinkBrowser(shortUrl) {
    const res = await fetch(`https://unshorten.me/json/${encodeURIComponent(shortUrl.trim())}`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.resolved_url) {
      return parseDeezerPlaylistId(data.resolved_url);
    }
    return null;
  }

  function normalizeDeezerPlaylist(pl) {
    const now = Date.now();
    const list = (pl.tracks && Array.isArray(pl.tracks.data) ? pl.tracks.data : [])
      .filter((t) => Boolean(t.preview))
      .map((t) => ({
        id: `dz_${t.id}`,
        deezerId: t.id,
        title: t.title || 'Titre inconnu',
        artist: (t.artist && t.artist.name) || 'Artiste inconnu',
        label: `${(t.artist && t.artist.name) ? t.artist.name + ' - ' : ''}${t.title || ''}`,
        cover: (t.album && (t.album.cover_medium || t.album.cover)) || null,
        previewUrl: t.preview,
        fetchedAt: now
      }));

    return {
      playlistTitle: pl.title || 'Playlist Deezer',
      totalTracks: pl.nb_tracks || list.length,
      tracks: list
    };
  }

  async function fetchDeezerPlaylist(rawInput, serverBaseUrl) {
    let id = parseDeezerPlaylistId(rawInput);

    if (!id && serverBaseUrl !== null && serverBaseUrl !== undefined) {
      const res = await fetch(`${serverBaseUrl}/api/deezer/playlist?url=${encodeURIComponent(rawInput)}`);
      const data = await res.json();
      if (!data.ok || !data.playlist) {
        throw new Error(data.error || 'Lien Deezer invalide. Utilise un lien deezer.com/playlist/...');
      }
      return normalizeDeezerPlaylist(data.playlist);
    }

    if (!id && isDeezerShortLink(rawInput)) {
      try {
        id = await resolveShortLinkBrowser(rawInput);
      } catch {
        id = null;
      }
    }

    if (!id) {
      throw new Error('Impossible de lire ce lien court. Colle un lien deezer.com/playlist/... ou l’ID numérique de ta playlist.');
    }

    const data = await jsonpRequest(`https://api.deezer.com/playlist/${id}`);
    if (!data || data.error) {
      throw new Error((data && data.error && data.error.message) || 'Playlist introuvable ou privée sur Deezer.');
    }
    return normalizeDeezerPlaylist(data);
  }

  async function refreshDeezerPreview(track) {
    if (!track || !track.deezerId) return track;
    if (Date.now() - (track.fetchedAt || 0) < 10 * 60 * 1000) {
      return track;
    }
    try {
      const fresh = await jsonpRequest(`https://api.deezer.com/track/${track.deezerId}`);
      if (fresh && fresh.preview) {
        track.previewUrl = fresh.preview;
        track.fetchedAt = Date.now();
      }
    } catch {
      // keep existing URL if refresh fails
    }
    return track;
  }

  // ==================== SYNCED AUDIO ENGINE (WITH 2s FADE-OUT) ====================
  function createSyncedAudioPlayer() {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.muted = localStorage.getItem('bt_muted') === '1';

    let unlocked = false;
    let lastNonce = -1;
    let lastDirective = null;
    let fadeStartTimer = null;
    let fadeInterval = null;
    let clipStopTimer = null;
    let onNeedsUnlockCb = () => {};

    function clearTimers() {
      if (fadeStartTimer) {
        clearTimeout(fadeStartTimer);
        fadeStartTimer = null;
      }
      if (fadeInterval) {
        clearInterval(fadeInterval);
        fadeInterval = null;
      }
      if (clipStopTimer) {
        clearTimeout(clipStopTimer);
        clipStopTimer = null;
      }
      audio.volume = 1;
    }

    function startFadeOut(fadeMs = 2000) {
      if (fadeInterval) {
        clearInterval(fadeInterval);
        fadeInterval = null;
      }
      const startVol = audio.volume;
      const startTime = Date.now();
      fadeInterval = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(1, elapsed / fadeMs);
        audio.volume = Math.max(0, startVol * (1 - progress));
        if (progress >= 1) {
          clearInterval(fadeInterval);
          fadeInterval = null;
          audio.pause();
          audio.volume = 1;
        }
      }, 45);
    }

    function scheduleEndFade(maxSec) {
      if (!maxSec || maxSec <= 0) return;
      const totalMs = maxSec * 1000;
      const fadeMs = Math.min(2000, totalMs * 0.4);
      const fadeDelay = Math.max(0, totalMs - fadeMs);

      fadeStartTimer = setTimeout(() => {
        fadeStartTimer = null;
        if (!audio.paused) {
          startFadeOut(fadeMs);
        }
      }, fadeDelay);

      clipStopTimer = setTimeout(() => {
        clearTimers();
        audio.pause();
      }, totalMs + 120);
    }

    function unlock() {
      if (unlocked) return Promise.resolve(true);
      const prevSrc = audio.src;
      const wasMuted = audio.muted;
      audio.muted = true;
      audio.src = SILENT_WAV;
      return audio.play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = wasMuted;
          audio.volume = 1;
          if (prevSrc && prevSrc !== SILENT_WAV) {
            audio.src = prevSrc;
          } else {
            audio.removeAttribute('src');
          }
          unlocked = true;
          onNeedsUnlockCb(false);
          if (lastDirective && lastDirective.status === 'playing') {
            applyDirective(lastDirective, true);
          }
          return true;
        })
        .catch(() => {
          audio.muted = wasMuted;
          return false;
        });
    }

    function seekAndPlay(targetSec, maxSec) {
      clearTimers();

      const doPlay = () => {
        if (typeof targetSec === 'number' && Number.isFinite(audio.duration) && audio.duration > 1) {
          const safeTime = Math.min(Math.max(0, targetSec), Math.max(0, audio.duration - 2));
          try {
            audio.currentTime = safeTime;
          } catch {
            // ignore seek errors before ready
          }
        }
        audio.volume = 1;
        audio.play()
          .then(() => {
            unlocked = true;
            onNeedsUnlockCb(false);
            scheduleEndFade(maxSec);
          })
          .catch(() => {
            onNeedsUnlockCb(true);
          });
      };

      if (audio.readyState >= 1) {
        doPlay();
      } else {
        const onMeta = () => {
          audio.removeEventListener('loadedmetadata', onMeta);
          doPlay();
        };
        audio.addEventListener('loadedmetadata', onMeta);
        audio.load();
      }
    }

    function applyDirective(directive, force = false) {
      if (!directive) {
        clearTimers();
        audio.pause();
        lastDirective = null;
        return;
      }

      if (!force && directive.nonce === lastNonce) {
        return;
      }
      lastNonce = directive.nonce;
      lastDirective = directive;

      if (directive.status === 'ready') {
        clearTimers();
        audio.pause();
        if (directive.url && audio.src !== directive.url) {
          audio.src = directive.url;
          audio.load();
        }
        return;
      }

      if (directive.status === 'paused') {
        clearTimers();
        audio.pause();
        return;
      }

      if (directive.status === 'stopped') {
        clearTimers();
        audio.pause();
        try { audio.currentTime = 0; } catch {}
        return;
      }

      if (directive.status === 'playing' && directive.url) {
        const isSameSrc = audio.src === directive.url;
        if (!isSameSrc) {
          audio.src = directive.url;
        }
        if (directive.resume && isSameSrc && audio.currentTime > 0.2) {
          seekAndPlay(audio.currentTime, directive.maxSec);
        } else {
          seekAndPlay(directive.startSec || 0, directive.maxSec);
        }
      }
    }

    return {
      unlock,
      setMuted(next) {
        audio.muted = Boolean(next);
      },
      onNeedsUnlock(cb) {
        onNeedsUnlockCb = cb;
      },
      applyDirective,
      getAudioElement() {
        return audio;
      }
    };
  }

  root.SpeakeasyMusic = {
    fetchDeezerPlaylist,
    refreshDeezerPreview,
    createSyncedAudioPlayer
  };
}(window));
