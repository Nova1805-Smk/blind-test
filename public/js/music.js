(function (root) {
  'use strict';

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

  function cleanFilenameToTitle(filename) {
    return String(filename || '')
      .replace(/\.[^/.]+$/, '')
      .replace(/^\d{1,3}\s*[-._)]\s*/, '')
      .replace(/_/g, ' ')
      .trim();
  }

  function parseDeezerPlaylistId(raw) {
    const str = String(raw || '').trim();
    const m1 = /playlist\/(\d+)/i.exec(str);
    if (m1) return m1[1];
    const m2 = /^(\d+)$/.exec(str);
    if (m2) return m2[1];
    return null;
  }

  async function fetchDeezerPlaylist(rawInput, serverBaseUrl) {
    const id = parseDeezerPlaylistId(rawInput);

    // If short link (link.deezer.com) in server mode, use server proxy
    if (!id && serverBaseUrl !== null && serverBaseUrl !== undefined) {
      const res = await fetch(`${serverBaseUrl}/api/deezer/playlist?url=${encodeURIComponent(rawInput)}`);
      const data = await res.json();
      if (!data.ok || !data.playlist) {
        throw new Error(data.error || 'Lien Deezer invalide. Utilise un lien deezer.com/playlist/...');
      }
      return normalizeDeezerPlaylist(data.playlist);
    }

    if (!id) {
      throw new Error('Colle un lien deezer.com/playlist/12345... ou l’ID de la playlist.');
    }

    const data = await jsonpRequest(`https://api.deezer.com/playlist/${id}`);
    if (!data || data.error) {
      throw new Error((data && data.error && data.error.message) || 'Playlist introuvable ou privée sur Deezer.');
    }
    return normalizeDeezerPlaylist(data);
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
        fetchedAt: now,
        source: 'deezer'
      }));

    return {
      playlistTitle: pl.title || 'Playlist Deezer',
      totalTracks: pl.nb_tracks || list.length,
      tracks: list
    };
  }

  async function refreshDeezerPreviewIfNeeded(track) {
    if (!track || track.source !== 'deezer' || !track.deezerId) return track;
    // Deezer preview signatures expire roughly after ~15 min; refresh if older than 10 min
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
      // keep existing previewUrl if refresh fails
    }
    return track;
  }

  function createAudioDeck() {
    const audio = new Audio();
    audio.preload = 'auto';

    let tracks = [];
    let currentIndex = -1;
    let onUpdate = () => {};

    function emit() {
      onUpdate({
        tracks,
        currentIndex,
        currentTrack: tracks[currentIndex] || null,
        playing: !audio.paused && !audio.ended && Boolean(audio.src),
        currentTime: audio.currentTime || 0,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0
      });
    }

    audio.addEventListener('timeupdate', emit);
    audio.addEventListener('play', emit);
    audio.addEventListener('pause', emit);
    audio.addEventListener('ended', emit);
    audio.addEventListener('loadedmetadata', emit);

    return {
      onUpdate(cb) {
        onUpdate = cb;
      },
      getTracks() {
        return tracks;
      },
      getCurrentTrack() {
        return tracks[currentIndex] || null;
      },
      setVolume(vol) {
        audio.volume = Math.max(0, Math.min(1, Number(vol)));
      },
      addLocalFiles(fileList) {
        const added = Array.from(fileList || [])
          .filter((f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(f.name))
          .map((file, idx) => ({
            id: `local_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            title: cleanFilenameToTitle(file.name),
            artist: '',
            label: cleanFilenameToTitle(file.name),
            cover: null,
            previewUrl: URL.createObjectURL(file),
            source: 'local'
          }));
        tracks = tracks.concat(added);
        if (currentIndex === -1 && tracks.length > 0) {
          currentIndex = 0;
        }
        emit();
        return added.length;
      },
      setDeezerTracks(dzTracks, replace = true) {
        tracks = replace ? [...dzTracks] : tracks.concat(dzTracks);
        currentIndex = tracks.length > 0 ? 0 : -1;
        audio.pause();
        audio.removeAttribute('src');
        emit();
      },
      shuffle() {
        for (let i = tracks.length - 1; i > 0; i -= 1) {
          const j = Math.floor(Math.random() * (i + 1));
          const tmp = tracks[i];
          tracks[i] = tracks[j];
          tracks[j] = tmp;
        }
        currentIndex = tracks.length > 0 ? 0 : -1;
        emit();
      },
      clear() {
        audio.pause();
        audio.removeAttribute('src');
        tracks.forEach((t) => {
          if (t.source === 'local' && t.previewUrl) {
            try { URL.revokeObjectURL(t.previewUrl); } catch {}
          }
        });
        tracks = [];
        currentIndex = -1;
        emit();
      },
      select(index) {
        if (index < 0 || index >= tracks.length) return null;
        currentIndex = index;
        emit();
        return tracks[currentIndex];
      },
      next() {
        if (tracks.length === 0) return null;
        currentIndex = (currentIndex + 1) % tracks.length;
        emit();
        return tracks[currentIndex];
      },
      async play(index) {
        if (typeof index === 'number') {
          if (index < 0 || index >= tracks.length) return false;
          currentIndex = index;
        }
        if (currentIndex < 0 || currentIndex >= tracks.length) return false;
        const track = await refreshDeezerPreviewIfNeeded(tracks[currentIndex]);
        if (audio.src !== track.previewUrl) {
          audio.src = track.previewUrl;
        }
        await audio.play();
        emit();
        return true;
      },
      pause() {
        audio.pause();
        emit();
      },
      seek(seconds) {
        if (Number.isFinite(audio.duration)) {
          audio.currentTime = Math.max(0, Math.min(audio.duration, Number(seconds) || 0));
          emit();
        }
      }
    };
  }

  root.SpeakeasyMusic = {
    fetchDeezerPlaylist,
    createAudioDeck,
    cleanFilenameToTitle
  };
}(window));
