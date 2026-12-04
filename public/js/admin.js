(function () {
  'use strict';

  const cfg = window.BlindTestTransport.detectMode();
  const transport = window.BlindTestTransport.createTransport();
  const Engine = window.BlindTestEngine;
  const PIN_STORAGE_KEY = 'bt_admin_pin';

  // Elements
  const modeBadge = document.getElementById('modeBadge');
  const tvLink = document.getElementById('tvLink');
  const muteBtn = document.getElementById('muteBtn');
  const connStatus = document.getElementById('connStatus');
  const connStatusText = document.getElementById('connStatusText');

  const viewGate = document.getElementById('viewGate');
  const gateTitle = document.getElementById('gateTitle');
  const gateSubtitle = document.getElementById('gateSubtitle');
  const gateError = document.getElementById('gateError');
  const gateForm = document.getElementById('gateForm');
  const gateLabel = document.getElementById('gateLabel');
  const gateInput = document.getElementById('gateInput');
  const gateBtn = document.getElementById('gateBtn');

  const viewAdmin = document.getElementById('viewAdmin');
  const roundBadge = document.getElementById('roundBadge');
  const spotlightBox = document.getElementById('spotlightBox');
  const spotlightSubtitle = document.getElementById('spotlightSubtitle');
  const spotlightTitle = document.getElementById('spotlightTitle');
  const spotlightExtra = document.getElementById('spotlightExtra');
  const adminProgressWrap = document.getElementById('adminProgressWrap');
  const adminProgressLabel = document.getElementById('adminProgressLabel');
  const adminProgressTime = document.getElementById('adminProgressTime');
  const adminProgressGun = document.getElementById('adminProgressGun');
  const adminProgressFill = document.getElementById('adminProgressFill');
  const adminProgressBullet = document.getElementById('adminProgressBullet');
  const judgeRow = document.getElementById('judgeRow');
  const buzzQueueBox = document.getElementById('buzzQueueBox');

  const btnStartCountdown = document.getElementById('btnStartCountdown');
  const btnArmDirect = document.getElementById('btnArmDirect');
  const btnRebound = document.getElementById('btnRebound');
  const btnCancelBuzz = document.getElementById('btnCancelBuzz');
  const btnSkip = document.getElementById('btnSkip');
  const btnReveal = document.getElementById('btnReveal');
  const btnNewGame = document.getElementById('btnNewGame');
  const btnTrue = document.getElementById('btnTrue');
  const btnFalse = document.getElementById('btnFalse');
  const btnFinish = document.getElementById('btnFinish');
  const btnResetScores = document.getElementById('btnResetScores');

  // Deezer Playlist Elements
  const deckCountBadge = document.getElementById('deckCountBadge');
  const deezerUrlInput = document.getElementById('deezerUrlInput');
  const btnLoadDeezer = document.getElementById('btnLoadDeezer');
  const deezerStatus = document.getElementById('deezerStatus');
  const deckPlayerBox = document.getElementById('deckPlayerBox');
  const deckCover = document.getElementById('deckCover');
  const deckTrackTitle = document.getElementById('deckTrackTitle');
  const deckTrackSub = document.getElementById('deckTrackSub');
  const btnDeckNext = document.getElementById('btnDeckNext');
  const btnDeckShuffle = document.getElementById('btnDeckShuffle');
  const deckList = document.getElementById('deckList');

  const teamModeBadge = document.getElementById('teamModeBadge');
  const btnToggleTeamMode = document.getElementById('btnToggleTeamMode');
  const teamConfigBody = document.getElementById('teamConfigBody');
  const teamCountSelect = document.getElementById('teamCountSelect');
  const teamEditGrid = document.getElementById('teamEditGrid');
  const btnSaveTeams = document.getElementById('btnSaveTeams');
  const adminTeamsCard = document.getElementById('adminTeamsCard');
  const adminTeamStandings = document.getElementById('adminTeamStandings');

  const currentTrackInput = document.getElementById('currentTrackInput');

  const playerCountBadge = document.getElementById('playerCountBadge');
  const adminPlayersList = document.getElementById('adminPlayersList');

  const qrFrame = document.getElementById('qrFrame');
  const shareHint = document.getElementById('shareHint');
  const shareUrlInput = document.getElementById('shareUrlInput');
  const btnCopyUrl = document.getElementById('btnCopyUrl');
  const btnNativeShare = document.getElementById('btnNativeShare');
  const btnDownloadQr = document.getElementById('btnDownloadQr');

  let adminPin = '';
  let currentState = null;
  let lastBuzzedRoundKey = '';
  let adminCountdownInterval = null;
  let adminProgressInterval = null;
  let lastTickVal = null;

  // Deezer playlist state
  let dzTracks = [];
  let dzIndex = -1;

  const syncedAudio = window.SpeakeasyMusic
    ? window.SpeakeasyMusic.createSyncedAudioPlayer()
    : null;

  function updateMuteUI() {
    const muted = window.SoundFX.isMuted();
    muteBtn.textContent = muted ? '🔇' : '🔊';
    if (syncedAudio) syncedAudio.setMuted(muted);
  }
  updateMuteUI();
  muteBtn.addEventListener('click', () => {
    window.SoundFX.setMuted(!window.SoundFX.isMuted());
    updateMuteUI();
  });

  if (cfg.mode === 'p2p') {
    modeBadge.textContent = 'GitHub Pages P2P';
    gateTitle.textContent = 'Ouvrir le Club (Admin)';
    gateSubtitle.textContent = 'Mode sans serveur : ton navigateur héberge la partie directement pour les joueurs.';
    gateLabel.textContent = 'Code de la salle (lettres ou chiffres)';
    gateInput.value = cfg.roomCode || 'NANA';
    gateInput.placeholder = 'Ex: NANA';
    gateBtn.textContent = 'Ouvrir la salle en direct →';
  } else {
    modeBadge.textContent = 'Serveur Temps Réel';
  }

  transport.onStatus((status, detail) => {
    connStatus.classList.remove('is-connected', 'is-error');
    if (status === 'connected') {
      connStatus.classList.add('is-connected');
      connStatusText.textContent = cfg.mode === 'p2p' ? `Salle ${transport.getRoomCode()} ouverte` : 'Connecté';
    } else if (status === 'error') {
      connStatus.classList.add('is-error');
      connStatusText.textContent = 'Erreur';
      if (detail) showGateError(detail);
    } else if (status === 'reconnecting') {
      connStatusText.textContent = 'Reconnexion…';
    } else {
      connStatusText.textContent = 'Connexion…';
    }
  });

  transport.onState((state) => {
    currentState = state;
    renderAdmin(state);
  });

  function showGateError(msg) {
    gateError.textContent = msg;
    gateError.classList.remove('hidden');
  }

  function hideGateError() {
    gateError.classList.add('hidden');
  }

  async function enterServerAdmin(pin) {
    hideGateError();
    gateBtn.disabled = true;
    try {
      const res = await transport.verifyAdminPin(pin);
      if (!res.ok) {
        showGateError(res.error || 'Code PIN incorrect.');
        return false;
      }
      adminPin = pin;
      sessionStorage.setItem(PIN_STORAGE_KEY, pin);
      transport.connectAdminStream(pin);
      viewGate.classList.add('hidden');
      viewAdmin.classList.remove('hidden');
      if (res.state) {
        currentState = res.state;
        renderAdmin(res.state);
      }
      await setupShareUrl();
      return true;
    } catch (err) {
      showGateError(err.message || 'Erreur de connexion.');
      return false;
    } finally {
      gateBtn.disabled = false;
    }
  }

  async function enterP2PAdmin(roomCode) {
    hideGateError();
    gateBtn.disabled = true;
    gateBtn.textContent = 'Ouverture de la salle…';
    try {
      const res = await transport.startAdminHost(roomCode);
      viewGate.classList.add('hidden');
      viewAdmin.classList.remove('hidden');
      await setupShareUrl(res.roomCode);
      return true;
    } catch (err) {
      showGateError(err.message || 'Impossible de démarrer la salle P2P.');
      return false;
    } finally {
      gateBtn.disabled = false;
      gateBtn.textContent = 'Ouvrir la salle en direct →';
    }
  }

  gateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.SoundFX.unlock();
    if (syncedAudio) syncedAudio.unlock();
    const val = gateInput.value.trim();
    if (!val) return;
    if (cfg.mode === 'p2p') {
      await enterP2PAdmin(val);
    } else {
      await enterServerAdmin(val);
    }
  });

  // ==================== QR CODE & SIMPLE SHARE ====================
  async function setupShareUrl(roomCode) {
    let playerUrl = '';
    const baseDir = window.location.href.split('?')[0].replace(/\/admin(\.html)?$/, '/');

    if (cfg.mode === 'p2p') {
      const code = roomCode || transport.getRoomCode();
      playerUrl = `${baseDir}?room=${encodeURIComponent(code)}`;
      tvLink.href = `display.html?mode=p2p&room=${encodeURIComponent(code)}`;
      shareHint.textContent = `Salle "${code}" : les joueurs scannent ce QR code pour rejoindre !`;
    } else {
      const info = await transport.getServerInfo();
      const host = window.location.hostname;
      const isLocal = host === 'localhost' || host === '127.0.0.1';
      if (cfg.serverUrl) {
        playerUrl = `${baseDir}?server=${encodeURIComponent(cfg.serverUrl)}`;
        tvLink.href = `display.html?server=${encodeURIComponent(cfg.serverUrl)}`;
      } else if (isLocal && info.lanUrls && info.lanUrls.length > 0) {
        playerUrl = info.lanUrls[0];
        shareHint.textContent = 'Même Wi-Fi : les joueurs scannent ce QR code ou ouvrent cette adresse IP.';
      } else {
        playerUrl = window.location.origin + '/';
      }
    }

    shareUrlInput.value = playerUrl;
    if (window.QrHelper) {
      window.QrHelper.renderQrCanvas(qrFrame, playerUrl, 180);
    }
  }

  btnCopyUrl.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareUrlInput.value);
      btnCopyUrl.textContent = 'Copié ✓';
      setTimeout(() => { btnCopyUrl.textContent = 'Copier'; }, 1600);
    } catch {
      shareUrlInput.select();
      document.execCommand('copy');
    }
  });

  btnNativeShare.addEventListener('click', async () => {
    if (!window.QrHelper || !shareUrlInput.value) return;
    const res = await window.QrHelper.shareInvite({
      url: shareUrlInput.value,
      title: 'Le Speakeasy — Blind Test',
      text: 'Rejoins la partie de Blind Test !'
    });
    if (res.ok && res.method === 'clipboard') {
      btnNativeShare.textContent = 'Lien copié ✓';
      setTimeout(() => { btnNativeShare.textContent = '📤 Partager'; }, 1600);
    }
  });

  btnDownloadQr.addEventListener('click', () => {
    if (window.QrHelper) {
      window.QrHelper.downloadQrPng(qrFrame, 'blind-test-qr.png');
    }
  });

  // ==================== DEEZER LIVE PLAYLIST ====================
  function renderDeezerDeck() {
    deckCountBadge.textContent = `${dzTracks.length} titre${dzTracks.length > 1 ? 's' : ''}`;
    deckPlayerBox.classList.toggle('hidden', dzTracks.length === 0);

    const curr = dzTracks[dzIndex] || null;
    if (curr) {
      deckTrackTitle.textContent = curr.label;
      deckTrackSub.textContent = `Piste ${dzIndex + 1} / ${dzTracks.length} • Extrait Deezer 30s (20s bonus après validation)`;
      if (curr.cover) {
        deckCover.src = curr.cover;
        deckCover.classList.remove('hidden');
      } else {
        deckCover.classList.add('hidden');
      }
      currentTrackInput.value = curr.label;
    }

    deckList.innerHTML = '';
    dzTracks.forEach((t, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'deck-item' + (idx === dzIndex ? ' is-active' : '');
      item.innerHTML = `
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${idx + 1}. ${escapeHtml(t.label)}</span>
        <span>${idx === dzIndex ? '▶ Sélectionnée' : '🎧'}</span>
      `;
      item.addEventListener('click', () => {
        dzIndex = idx;
        renderDeezerDeck();
        const picked = dzTracks[dzIndex];
        runAction('setTrack', {
          trackLabel: picked.label,
          trackCover: picked.cover || null,
          audioUrl: picked.previewUrl
        });
      });
      deckList.appendChild(item);
    });
  }

  btnLoadDeezer.addEventListener('click', async () => {
    const raw = deezerUrlInput.value.trim();
    if (!raw || !window.SpeakeasyMusic) return;
    btnLoadDeezer.disabled = true;
    deezerStatus.textContent = 'Connexion à Deezer…';
    try {
      const serverBase = cfg.mode === 'server' ? (cfg.serverUrl || '') : null;
      const result = await window.SpeakeasyMusic.fetchDeezerPlaylist(raw, serverBase);
      if (result.tracks.length === 0) {
        deezerStatus.textContent = 'Aucun extrait 30s disponible dans cette playlist.';
        return;
      }
      dzTracks = result.tracks;
      dzIndex = 0;
      renderDeezerDeck();
      const first = dzTracks[0];
      await runAction('setTrack', {
        trackLabel: first.label,
        trackCover: first.cover || null,
        audioUrl: first.previewUrl
      });
      deezerStatus.textContent = `✓ "${result.playlistTitle}" chargée (${dzTracks.length} titres prêts)`;
    } catch (err) {
      deezerStatus.textContent = `✕ ${err.message}`;
    } finally {
      btnLoadDeezer.disabled = false;
    }
  });

  btnDeckNext.addEventListener('click', async () => {
    if (dzTracks.length === 0) return;
    dzIndex = (dzIndex + 1) % dzTracks.length;
    renderDeezerDeck();
    const curr = dzTracks[dzIndex];
    await window.SpeakeasyMusic.refreshDeezerPreview(curr);
    await runAction('setTrack', {
      trackLabel: curr.label,
      trackCover: curr.cover || null,
      audioUrl: curr.previewUrl
    });
  });

  btnDeckShuffle.addEventListener('click', () => {
    if (dzTracks.length === 0) return;
    for (let i = dzTracks.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = dzTracks[i];
      dzTracks[i] = dzTracks[j];
      dzTracks[j] = tmp;
    }
    dzIndex = 0;
    renderDeezerDeck();
    const curr = dzTracks[0];
    runAction('setTrack', {
      trackLabel: curr.label,
      trackCover: curr.cover || null,
      audioUrl: curr.previewUrl
    });
  });

  // ==================== GAME ACTIONS & 5-4-3-2-1-GO ====================
  async function runAction(action, payload) {
    window.SoundFX.unlock();
    if (syncedAudio) syncedAudio.unlock();
    return transport.adminAction(adminPin, action, payload);
  }

  async function getPreparedRoundPayload() {
    let curr = dzTracks[dzIndex] || null;
    if (curr && window.SpeakeasyMusic) {
      curr = await window.SpeakeasyMusic.refreshDeezerPreview(curr);
    }
    const label = currentTrackInput.value.trim() || (curr ? curr.label : '');
    return {
      trackLabel: label,
      trackCover: curr ? curr.cover : null,
      audioUrl: curr ? curr.previewUrl : null
    };
  }

  btnStartCountdown.addEventListener('click', async () => {
    const payload = await getPreparedRoundPayload();
    await runAction('countdown', { ...payload, countdownSec: 5 });
  });

  btnArmDirect.addEventListener('click', async () => {
    const payload = await getPreparedRoundPayload();
    await runAction('arm', { rebound: false, ...payload });
  });

  btnRebound.addEventListener('click', () => runAction('arm', { rebound: true }));

  btnTrue.addEventListener('click', async () => {
    await runAction('judge', { correct: true });
    // Advance selection to next track in Deezer queue for the next round
    if (dzTracks.length > 1) {
      dzIndex = (dzIndex + 1) % dzTracks.length;
      renderDeezerDeck();
    }
  });

  btnFalse.addEventListener('click', () => runAction('judge', { correct: false }));
  btnCancelBuzz.addEventListener('click', () => runAction('cancelBuzz'));
  btnSkip.addEventListener('click', () => runAction('skip', { reveal: true }));
  btnReveal.addEventListener('click', () => {
    const curr = dzTracks[dzIndex];
    runAction('reveal', {
      trackLabel: currentTrackInput.value.trim(),
      trackCover: curr ? curr.cover : null
    });
  });
  btnFinish.addEventListener('click', () => runAction('finish'));
  btnNewGame.addEventListener('click', () => runAction('reset', { keepPlayers: true }));

  btnResetScores.addEventListener('click', () => {
    if (window.confirm('Remettre tous les scores à 0 et revenir en salle d’attente ?')) {
      runAction('reset', { keepPlayers: true });
    }
  });

  // Team Mode controls
  function buildTeamsPayloadFromInputs(count) {
    const existingInputs = Array.from(teamEditGrid.querySelectorAll('input[data-team-idx]'));
    const list = [];
    for (let i = 0; i < count; i += 1) {
      const fallback = Engine.DEFAULT_TEAMS[i];
      const inputEl = existingInputs[i];
      const name = inputEl && inputEl.value.trim() ? inputEl.value.trim() : fallback.name;
      list.push({
        id: fallback.id,
        name,
        color: fallback.color,
        emblem: fallback.emblem
      });
    }
    return list;
  }

  function renderTeamInputs(teams) {
    teamEditGrid.innerHTML = '';
    teams.forEach((team, idx) => {
      const wrap = document.createElement('div');
      wrap.innerHTML = `
        <input class="input" data-team-idx="${idx}" type="text" maxlength="26" value="${escapeHtml(team.name)}" style="padding:9px 11px;font-size:0.88rem" />
      `;
      teamEditGrid.appendChild(wrap);
    });
  }

  btnToggleTeamMode.addEventListener('click', () => {
    if (!currentState) return;
    runAction('configureTeams', { enabled: !currentState.teamMode });
  });

  teamCountSelect.addEventListener('change', () => {
    const count = Number(teamCountSelect.value) || 4;
    const teams = buildTeamsPayloadFromInputs(count);
    renderTeamInputs(teams);
    runAction('configureTeams', { enabled: true, teams });
  });

  btnSaveTeams.addEventListener('click', () => {
    const count = Number(teamCountSelect.value) || 4;
    const teams = buildTeamsPayloadFromInputs(count);
    runAction('configureTeams', { enabled: true, teams });
    btnSaveTeams.textContent = 'Enregistré ✓';
    setTimeout(() => { btnSaveTeams.textContent = 'Enregistrer les noms'; }, 1400);
  });

  currentTrackInput.addEventListener('change', () => {
    runAction('setTrack', { trackLabel: currentTrackInput.value.trim() });
  });

  function stopAdminCountdownLoop() {
    if (adminCountdownInterval) {
      clearInterval(adminCountdownInterval);
      adminCountdownInterval = null;
    }
    lastTickVal = null;
  }

  function stopAdminProgressLoop() {
    if (adminProgressInterval) {
      clearInterval(adminProgressInterval);
      adminProgressInterval = null;
    }
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function triggerAdminGunFire() {
    if (!adminProgressGun) return;
    adminProgressGun.classList.remove('is-firing');
    void adminProgressGun.offsetWidth;
    adminProgressGun.classList.add('is-firing');
    setTimeout(() => adminProgressGun.classList.remove('is-firing'), 460);
  }

  function startAdminProgressLoop({ totalMs, endsAt, label, urgentThresholdSec = 5 }) {
    stopAdminProgressLoop();
    adminProgressWrap.classList.remove('hidden');
    adminProgressLabel.textContent = label;
    triggerAdminGunFire();

    const tick = () => {
      const remainingMs = Math.max(0, endsAt - Date.now());
      const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - remainingMs));
      const pct = totalMs > 0 ? (elapsedMs / totalMs) * 100 : 0;
      const isUrgent = urgentThresholdSec > 0 && remainingMs <= urgentThresholdSec * 1000;
      adminProgressFill.style.width = `${pct.toFixed(1)}%`;
      adminProgressFill.classList.toggle('is-urgent', isUrgent);
      if (adminProgressBullet) {
        adminProgressBullet.style.left = `${pct.toFixed(1)}%`;
        adminProgressBullet.classList.toggle('is-urgent', isUrgent);
      }
      adminProgressTime.textContent = `${formatSec(elapsedMs / 1000)} / ${formatSec(totalMs / 1000)}`;
      if (remainingMs <= 0) {
        stopAdminProgressLoop();
      }
    };
    tick();
    adminProgressInterval = setInterval(tick, 100);
  }

  function startAdminCountdownLoop(endsAt) {
    stopAdminCountdownLoop();
    const update = () => {
      const sec = Math.ceil((endsAt - Date.now()) / 1000);
      spotlightTitle.textContent = sec <= 0 ? 'GO !' : String(sec);
      if (sec > 0 && sec !== lastTickVal) {
        lastTickVal = sec;
        window.SoundFX.countdownTick(sec);
      }
    };
    update();
    adminCountdownInterval = setInterval(update, 100);
  }

  function renderAdmin(state) {
    const phaseLabels = {
      lobby: 'Salle d’attente',
      waiting: `Manche ${state.round || 1} — En pause`,
      countdown: `Manche ${state.round} — Décompte…`,
      armed: `Manche ${state.round} — Musique & Buzzer OUVERTS`,
      buzzed: `Manche ${state.round} — Buzz !`,
      result: `Manche ${state.round} — Résultat`,
      finished: 'Partie terminée'
    };
    roundBadge.textContent = phaseLabels[state.phase] || state.phase;

    if (syncedAudio) {
      syncedAudio.applyDirective(state.audio);
    }

    if (state.phase === 'buzzed' && state.winner) {
      const buzzKey = `${state.roundId}:${state.winner.playerId}`;
      if (buzzKey !== lastBuzzedRoundKey) {
        lastBuzzedRoundKey = buzzKey;
        window.SoundFX.buzzWin(state.winner.buzzerSound, state.winner.buzzerCustomAudio);
      }
    }

    if (state.phase === 'result' && state.lastResult && state.lastResult.correct && window.SpeakeasyFX) {
      window.SpeakeasyFX.burstGold();
    }

    teamModeBadge.textContent = state.teamMode ? 'Équipes actives' : 'Solo';
    btnToggleTeamMode.textContent = state.teamMode ? 'Désactiver' : 'Activer';
    teamConfigBody.classList.toggle('hidden', !state.teamMode);
    adminTeamsCard.classList.toggle('hidden', !state.teamMode);

    if (state.teamMode) {
      teamCountSelect.value = String(state.teams.length);
      const isEditingTeamName = teamEditGrid.contains(document.activeElement);
      if (!isEditingTeamName) {
        renderTeamInputs(state.teams);
      }

      adminTeamStandings.innerHTML = state.teamStandings.map((team, idx) => `
        <div class="score-row">
          <div class="score-row-left">
            <span class="rank-num">${idx === 0 && team.score > 0 ? '👑' : idx + 1}</span>
            <span>${team.emblem}</span>
            <span style="font-weight:700;color:${team.color}">${escapeHtml(team.name)}</span>
            <span style="font-size:0.78rem;color:var(--text-muted)">(${team.memberCount})</span>
          </div>
          <span class="score-val">${team.score} pt${team.score > 1 ? 's' : ''}</span>
        </div>
      `).join('');
    }

    spotlightBox.className = 'spotlight-box';
    judgeRow.classList.add('hidden');
    buzzQueueBox.classList.add('hidden');
    adminProgressWrap.classList.add('hidden');
    stopAdminProgressLoop();
    spotlightExtra.textContent = '';

    if (state.phase === 'countdown' && state.countdownEndsAt) {
      spotlightBox.classList.add('is-armed');
      spotlightSubtitle.textContent = '⏳ DÉCOMPTE EN COURS';
      spotlightExtra.textContent = state.currentTrack
        ? `Prochain son : ${state.currentTrack}`
        : 'La musique démarre au GO !';
      startAdminCountdownLoop(state.countdownEndsAt);
    } else {
      stopAdminCountdownLoop();
    }

    if (state.phase === 'lobby') {
      spotlightSubtitle.textContent = `${state.players.length} joueur${state.players.length > 1 ? 's' : ''} connecté${state.players.length > 1 ? 's' : ''}`;
      spotlightTitle.textContent = 'En attente du lancement';
      spotlightExtra.textContent = 'Charge une playlist Deezer puis clique sur « Lancer la partie (5-4-3-2-1-GO) ».';
    } else if (state.phase === 'waiting') {
      if (state.roundTimedOut) {
        spotlightSubtitle.textContent = '⏱ TEMPS ÉCOULÉ (30s)';
        spotlightTitle.textContent = 'Personne n’a buzzé';
        spotlightExtra.textContent = 'La musique est en pause. Tu peux révéler le titre ou passer à la manche suivante.';
      } else {
        spotlightSubtitle.textContent = 'Buzzers éteints';
        spotlightTitle.textContent = 'Prêt pour la manche';
        spotlightExtra.textContent = state.currentTrack
          ? `Piste prête : ${state.currentTrack}`
          : 'Lance le décompte 5-4-3-2-1-GO !';
      }
    } else if (state.phase === 'armed') {
      spotlightBox.classList.add('is-armed');
      spotlightSubtitle.textContent = '🎵 MUSIQUE EN COURS • BUZZER ACTIF';
      spotlightTitle.textContent = 'Qui va cliquer en premier ?';
      spotlightExtra.textContent = state.currentTrack
        ? `Titre secret : ${state.currentTrack}`
        : 'Tous les joueurs peuvent buzzer';
      if (state.guessEndsAt) {
        startAdminProgressLoop({
          totalMs: state.guessDurationMs || 30000,
          endsAt: state.guessEndsAt,
          label: 'Temps pour buzzer',
          urgentThresholdSec: 5
        });
      }
    } else if (state.phase === 'buzzed' && state.winner) {
      spotlightBox.classList.add('is-buzzed');
      const teamSuffix = state.winner.teamName ? ` • ${state.winner.teamEmblem || ''} ${state.winner.teamName}` : '';
      spotlightSubtitle.textContent = `🔥 PREMIER À BUZZER${teamSuffix}`;
      spotlightTitle.textContent = state.winner.pseudo;
      spotlightTitle.style.color = state.winner.color;
      spotlightExtra.textContent = state.currentTrack
        ? `Réponse attendue : ${state.currentTrack}`
        : 'Écoute sa réponse et valide Vrai ou Faux :';
      judgeRow.classList.remove('hidden');

      const totalMs = state.guessDurationMs || 30000;
      const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - (state.guessRemainingMs || 0)));
      const pct = ((elapsedMs / totalMs) * 100).toFixed(1);
      adminProgressWrap.classList.remove('hidden');
      adminProgressLabel.textContent = 'En pause (buzz !)';
      adminProgressFill.classList.remove('is-urgent');
      adminProgressFill.style.width = `${pct}%`;
      if (adminProgressBullet) {
        adminProgressBullet.classList.remove('is-urgent');
        adminProgressBullet.style.left = `${pct}%`;
      }
      adminProgressTime.textContent = `${formatSec(elapsedMs / 1000)} / ${formatSec(totalMs / 1000)}`;

      if (state.buzzQueue.length > 1) {
        buzzQueueBox.classList.remove('hidden');
        buzzQueueBox.innerHTML = state.buzzQueue
          .map((item, idx) => `
            <div class="buzz-queue-item">
              <span>${idx + 1}. ${escapeHtml(item.pseudo)}${item.teamName ? ` (${escapeHtml(item.teamName)})` : ''}</span>
              <span>${idx === 0 ? '1er' : `+${item.deltaMs} ms`}</span>
            </div>
          `)
          .join('');
      }
    } else if (state.phase === 'result' && state.lastResult) {
      spotlightTitle.style.color = '';
      const r = state.lastResult;
      const teamSuffix = r.teamName ? ` (${r.teamName})` : '';
      spotlightSubtitle.textContent = r.correct ? '✅ BONNE RÉPONSE' : '❌ MAUVAISE RÉPONSE';
      spotlightTitle.textContent = r.correct
        ? `+1 point pour ${r.pseudo}${teamSuffix}`
        : `0 point pour ${r.pseudo}${teamSuffix}`;
      spotlightExtra.textContent = r.correct
        ? 'Extrait de 20s en cours ! Passe à la manche suivante quand tu es prêt.'
        : 'Tu peux relancer en Rebond ou passer à la manche suivante.';
      if (r.correct && state.celebrationEndsAt) {
        startAdminProgressLoop({
          totalMs: state.celebrationDurationMs || 20000,
          endsAt: state.celebrationEndsAt,
          label: 'Extrait meilleur moment (20s)',
          urgentThresholdSec: 0
        });
      }
    } else if (state.phase === 'finished') {
      spotlightTitle.style.color = '';
      if (state.teamMode && state.teamStandings.length > 0) {
        const topTeam = state.teamStandings[0];
        spotlightSubtitle.textContent = '👑 FAMILLE GAGNANTE';
        spotlightTitle.textContent = `${topTeam.emblem} ${topTeam.name} (${topTeam.score} pts)`;
      } else {
        const leader = state.players[0];
        spotlightSubtitle.textContent = '🏆 CLASSEMENT FINAL';
        spotlightTitle.textContent = leader ? `Victoire : ${leader.pseudo} (${leader.score} pts)` : 'Partie terminée';
      }
      spotlightExtra.textContent = 'Le podium est affiché sur tous les écrans.';
    }

    if (state.phase !== 'buzzed') {
      spotlightTitle.style.color = '';
    }

    const canStartRound = state.phase === 'lobby' || state.phase === 'waiting' || state.phase === 'result';
    btnStartCountdown.classList.toggle('hidden', !canStartRound);
    btnStartCountdown.textContent = state.phase === 'lobby'
      ? '🎬 Lancer la partie (5-4-3-2-1-GO)'
      : '⚡ Manche suivante (5-4-3-2-1-GO)';

    btnArmDirect.classList.toggle('hidden', !canStartRound);

    const canRebound =
      state.phase === 'result' &&
      state.lastResult &&
      !state.lastResult.correct &&
      state.lockedPlayerIds.length < state.players.length;
    btnRebound.classList.toggle('hidden', !canRebound);

    btnCancelBuzz.classList.toggle('hidden', state.phase !== 'buzzed');
    btnSkip.classList.toggle(
      'hidden',
      state.phase !== 'countdown' && state.phase !== 'armed' && state.phase !== 'buzzed'
    );

    const canReveal = Boolean(
      state.currentTrack &&
      !state.revealedTrack &&
      (state.phase === 'result' || state.phase === 'waiting' || state.phase === 'buzzed')
    );
    btnReveal.classList.toggle('hidden', !canReveal);
    btnNewGame.classList.toggle('hidden', state.phase !== 'finished');

    if (document.activeElement !== currentTrackInput && typeof state.currentTrack === 'string' && dzTracks.length === 0) {
      currentTrackInput.value = state.currentTrack;
    }

    playerCountBadge.textContent = `${state.players.length} joueur${state.players.length > 1 ? 's' : ''}`;
    if (state.players.length === 0) {
      adminPlayersList.innerHTML = `
        <p style="color:var(--text-muted);font-size:0.92rem;text-align:center;padding:12px 0">
          Aucun joueur connecté pour l’instant.
        </p>
      `;
    } else {
      adminPlayersList.innerHTML = '';
      state.players.forEach((p, idx) => {
        const row = document.createElement('div');
        row.className = 'admin-player-row';

        const teamOptions = state.teams.map((t) =>
          `<option value="${t.id}" ${p.teamId === t.id ? 'selected' : ''}>${t.emblem} ${escapeHtml(t.name)}</option>`
        ).join('');

        row.innerHTML = `
          <div class="score-row-left">
            <span class="rank-num">${idx === 0 && p.score > 0 ? '👑' : idx + 1}</span>
            <span class="chip-dot" style="background:${p.color};opacity:${p.connected ? 1 : 0.35}" title="${p.connected ? 'Connecté' : 'Déconnecté'}"></span>
            <span style="font-weight:700;opacity:${p.connected ? 1 : 0.55}">${escapeHtml(p.pseudo)}</span>
          </div>
          <div class="admin-player-actions">
            ${state.teamMode ? `<select class="team-mini-select" data-act="team">${teamOptions}</select>` : ''}
            <span class="score-val" style="margin:0 4px">${p.score} pt${p.score > 1 ? 's' : ''}</span>
            <button class="mini-btn" data-act="minus" title="Retirer 1 point">-1</button>
            <button class="mini-btn" data-act="plus" title="Ajouter 1 point">+1</button>
            <button class="mini-btn is-kick" data-act="kick" title="Exclure ce joueur">✕</button>
          </div>
        `;

        const teamSel = row.querySelector('[data-act="team"]');
        if (teamSel) {
          teamSel.addEventListener('change', () => {
            runAction('setPlayerTeam', { playerId: p.id, teamId: teamSel.value });
          });
        }
        row.querySelector('[data-act="minus"]').addEventListener('click', () => {
          runAction('adjustScore', { playerId: p.id, delta: -1 });
        });
        row.querySelector('[data-act="plus"]').addEventListener('click', () => {
          runAction('adjustScore', { playerId: p.id, delta: 1 });
        });
        row.querySelector('[data-act="kick"]').addEventListener('click', () => {
          if (window.confirm(`Exclure ${p.pseudo} ?`)) {
            runAction('kick', { playerId: p.id });
          }
        });
        adminPlayersList.appendChild(row);
      });
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  if (cfg.mode === 'server') {
    const params = new URLSearchParams(window.location.search);
    const urlPin = params.get('pin') || sessionStorage.getItem(PIN_STORAGE_KEY);
    if (urlPin) {
      gateInput.value = urlPin;
      enterServerAdmin(urlPin);
    }
  }
}());
