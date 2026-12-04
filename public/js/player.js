(function () {
  'use strict';

  const cfg = window.BlindTestTransport.detectMode();
  const transport = window.BlindTestTransport.createTransport();
  const Engine = window.BlindTestEngine;
  const STORAGE_KEY = 'bt_player_session';

  // Elements
  const viewLogin = document.getElementById('viewLogin');
  const viewGame = document.getElementById('viewGame');
  const loginForm = document.getElementById('loginForm');
  const loginError = document.getElementById('loginError');
  const roomField = document.getElementById('roomField');
  const roomInput = document.getElementById('roomInput');
  const pseudoInput = document.getElementById('pseudoInput');
  const joinBtn = document.getElementById('joinBtn');

  const loginTeamField = document.getElementById('loginTeamField');
  const loginTeamGrid = document.getElementById('loginTeamGrid');
  const stylePickerGrid = document.getElementById('stylePickerGrid');
  const soundSelect = document.getElementById('soundSelect');
  const testSoundBtn = document.getElementById('testSoundBtn');
  const customSoundBox = document.getElementById('customSoundBox');
  const customSoundInput = document.getElementById('customSoundInput');
  const customSoundStatus = document.getElementById('customSoundStatus');

  const connStatus = document.getElementById('connStatus');
  const connStatusText = document.getElementById('connStatusText');
  const muteBtn = document.getElementById('muteBtn');
  const audioUnlockBar = document.getElementById('audioUnlockBar');
  const btnUnlockAudio = document.getElementById('btnUnlockAudio');

  const myAvatar = document.getElementById('myAvatar');
  const myPseudo = document.getElementById('myPseudo');
  const roundInfo = document.getElementById('roundInfo');
  const myScore = document.getElementById('myScore');

  const stageLobby = document.getElementById('stageLobby');
  const lobbyTeamPickerWrap = document.getElementById('lobbyTeamPickerWrap');
  const lobbyTeamGrid = document.getElementById('lobbyTeamGrid');
  const lobbyPlayers = document.getElementById('lobbyPlayers');
  const stageCountdown = document.getElementById('stageCountdown');
  const countdownNumber = document.getElementById('countdownNumber');
  const stageBuzzer = document.getElementById('stageBuzzer');
  const stageFinished = document.getElementById('stageFinished');
  const finishedSubtitle = document.getElementById('finishedSubtitle');

  const buzzerStatusText = document.getElementById('buzzerStatusText');
  const buzzerSubtext = document.getElementById('buzzerSubtext');
  const buzzerBtn = document.getElementById('buzzerBtn');
  const buzzerIcon = document.getElementById('buzzerIcon');
  const buzzerLabel = document.getElementById('buzzerLabel');
  const buzzerHint = document.getElementById('buzzerHint');

  const resultBanner = document.getElementById('resultBanner');
  const revealedTrack = document.getElementById('revealedTrack');
  const playerProgressWrap = document.getElementById('playerProgressWrap');
  const playerProgressLabel = document.getElementById('playerProgressLabel');
  const playerProgressTime = document.getElementById('playerProgressTime');
  const playerProgressGun = document.getElementById('playerProgressGun');
  const playerProgressFill = document.getElementById('playerProgressFill');
  const playerProgressBullet = document.getElementById('playerProgressBullet');
  const teamBoardWrap = document.getElementById('teamBoardWrap');
  const liveTeamBoard = document.getElementById('liveTeamBoard');
  const liveScoreboard = document.getElementById('liveScoreboard');
  const podiumContainer = document.getElementById('podiumContainer');
  const finalTeamWrap = document.getElementById('finalTeamWrap');
  const finalTeamBoard = document.getElementById('finalTeamBoard');
  const finalScoreboard = document.getElementById('finalScoreboard');

  let myPlayer = null;
  let currentState = null;
  let lastSoundKey = '';
  let buzzInFlight = false;
  let clockOffsetMs = 0;
  let countdownInterval = null;
  let progressInterval = null;
  let lastTickVal = null;

  let selectedStyle = localStorage.getItem('bt_pref_style') || 'gold';
  let selectedSound = localStorage.getItem('bt_pref_sound') || 'bell';
  let selectedTeamId = localStorage.getItem('bt_pref_team') || '';
  let customLocalPlayUrl = null;
  let customSharedDataUrl = null;

  const syncedAudio = window.SpeakeasyMusic
    ? window.SpeakeasyMusic.createSyncedAudioPlayer()
    : null;

  if (syncedAudio) {
    syncedAudio.onNeedsUnlock((needed) => {
      audioUnlockBar.classList.toggle('hidden', !needed);
    });
  }

  btnUnlockAudio.addEventListener('click', () => {
    window.SoundFX.unlock();
    if (syncedAudio) syncedAudio.unlock();
  });

  // Mute button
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

  // Render Style Picker
  function renderStylePicker() {
    stylePickerGrid.innerHTML = '';
    Engine.BUZZER_STYLES.forEach((style) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-option' + (selectedStyle === style.id ? ' is-selected' : '');
      btn.innerHTML = `
        <span class="picker-emoji">${style.icon}</span>
        <span>${escapeHtml(style.name)}</span>
      `;
      btn.addEventListener('click', () => {
        selectedStyle = style.id;
        localStorage.setItem('bt_pref_style', selectedStyle);
        renderStylePicker();
      });
      stylePickerGrid.appendChild(btn);
    });
  }
  renderStylePicker();

  // Render Sound Select + Custom MP3 support
  window.SoundFX.BUZZER_SOUNDS.forEach((s) => {
    const opt = document.createElement('option');
    opt.value = s.id;
    opt.textContent = `${s.icon} ${s.name}`;
    if (s.id === selectedSound) opt.selected = true;
    soundSelect.appendChild(opt);
  });

  function syncCustomBoxVisibility() {
    customSoundBox.classList.toggle('hidden', soundSelect.value !== 'custom');
  }
  syncCustomBoxVisibility();

  soundSelect.addEventListener('change', () => {
    selectedSound = soundSelect.value;
    localStorage.setItem('bt_pref_sound', selectedSound);
    syncCustomBoxVisibility();
    window.SoundFX.unlock();
    window.SoundFX.buzzWin(selectedSound, customLocalPlayUrl || customSharedDataUrl);
  });

  testSoundBtn.addEventListener('click', () => {
    window.SoundFX.unlock();
    window.SoundFX.buzzWin(soundSelect.value, customLocalPlayUrl || customSharedDataUrl);
  });

  customSoundInput.addEventListener('change', () => {
    const file = customSoundInput.files && customSoundInput.files[0];
    if (!file) return;

    if (customLocalPlayUrl) {
      try { URL.revokeObjectURL(customLocalPlayUrl); } catch {}
    }
    customLocalPlayUrl = URL.createObjectURL(file);
    customSharedDataUrl = null;

    if (file.size <= 220 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result.length <= 320 * 1024) {
          customSharedDataUrl = reader.result;
          customSoundStatus.textContent = `✓ "${file.name}" prêt (joué ici et sur l’écran Admin/TV !)`;
        } else {
          customSoundStatus.textContent = `✓ "${file.name}" prêt (joué sur ton téléphone)`;
        }
      };
      reader.readAsDataURL(file);
    } else {
      customSoundStatus.textContent = `✓ "${file.name}" prêt (> 220 Ko : joué sur ton téléphone)`;
    }
  });

  function renderTeamSelector(container, teams, activeTeamId, onSelect) {
    container.innerHTML = '';
    teams.forEach((team) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'team-pill-btn' + (activeTeamId === team.id ? ' is-selected' : '');
      btn.innerHTML = `
        <span style="font-size:1.1rem">${team.emblem}</span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(team.name)}</span>
        <span class="chip-dot" style="background:${team.color}"></span>
      `;
      btn.addEventListener('click', () => onSelect(team.id));
      container.appendChild(btn);
    });
  }

  if (cfg.mode === 'p2p') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) {
      roomInput.value = cfg.roomCode;
    } else {
      roomField.classList.remove('hidden');
      roomInput.value = cfg.roomCode || 'NANA';
    }
  }

  transport.onStatus((status, detail) => {
    connStatus.classList.remove('is-connected', 'is-error');
    if (status === 'connected') {
      connStatus.classList.add('is-connected');
      connStatusText.textContent = cfg.mode === 'p2p' ? `Salle ${transport.getRoomCode()}` : 'Connecté';
    } else if (status === 'error') {
      connStatus.classList.add('is-error');
      connStatusText.textContent = 'Erreur';
      if (detail && !myPlayer) {
        showLoginError(detail);
      }
    } else if (status === 'reconnecting') {
      connStatusText.textContent = 'Reconnexion…';
    } else {
      connStatusText.textContent = 'Connexion…';
    }
  });

  transport.onState((state) => {
    if (typeof state.serverNow === 'number') {
      clockOffsetMs = state.serverNow - Date.now();
    }
    currentState = state;
    updateLoginTeamPreview(state);

    if (!myPlayer) return;

    const me = state.players.find((p) => p.id === myPlayer.id);
    if (!me) {
      sessionStorage.removeItem(STORAGE_KEY);
      myPlayer = null;
      viewGame.classList.add('hidden');
      viewLogin.classList.remove('hidden');
      if (syncedAudio) syncedAudio.applyDirective(null);
      showLoginError('Tu as été retiré de la table par le Parrain.');
      return;
    }

    myPlayer = me;
    renderGame(state, me);
  });

  function updateLoginTeamPreview(state) {
    if (!state) return;
    if (state.teamMode && Array.isArray(state.teams) && state.teams.length > 0) {
      if (!selectedTeamId || !state.teams.some((t) => t.id === selectedTeamId)) {
        selectedTeamId = state.teams[0].id;
      }
      loginTeamField.classList.remove('hidden');
      renderTeamSelector(loginTeamGrid, state.teams, selectedTeamId, (teamId) => {
        selectedTeamId = teamId;
        localStorage.setItem('bt_pref_team', teamId);
        updateLoginTeamPreview(currentState);
      });
    } else {
      loginTeamField.classList.add('hidden');
    }
  }

  if (cfg.mode === 'server') {
    transport.getPublicState().then((res) => {
      if (res && res.ok && res.state) {
        currentState = res.state;
        updateLoginTeamPreview(res.state);
      }
    });
  } else {
    const params = new URLSearchParams(window.location.search);
    if (params.get('room')) {
      transport.connectToHost(cfg.roomCode).catch(() => {});
    }
  }

  function showLoginError(msg) {
    loginError.textContent = msg;
    loginError.classList.remove('hidden');
  }

  function hideLoginError() {
    loginError.classList.add('hidden');
  }

  async function doJoin({ playerId, pseudo, room, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio }) {
    hideLoginError();
    joinBtn.disabled = true;
    joinBtn.textContent = 'Entrée dans le club…';

    try {
      const res = await transport.join({
        playerId,
        pseudo,
        room,
        teamId,
        buzzerStyle,
        buzzerSound,
        buzzerCustomAudio
      });
      if (!res.ok) {
        showLoginError(res.error || 'Impossible de rejoindre la partie.');
        return false;
      }

      myPlayer = res.player;
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          playerId: myPlayer.id,
          pseudo: myPlayer.pseudo,
          room: room || cfg.roomCode || '',
          teamId: myPlayer.teamId,
          buzzerStyle: myPlayer.buzzerStyle,
          buzzerSound: myPlayer.buzzerSound
        })
      );

      if (transport.mode === 'server') {
        transport.connectPlayerStream(myPlayer.id);
      }

      viewLogin.classList.add('hidden');
      viewGame.classList.remove('hidden');

      if (res.state) {
        if (typeof res.state.serverNow === 'number') {
          clockOffsetMs = res.state.serverNow - Date.now();
        }
        currentState = res.state;
        const me = res.state.players.find((p) => p.id === myPlayer.id) || myPlayer;
        renderGame(res.state, me);
      }
      return true;
    } catch (err) {
      showLoginError(err.message || 'Erreur de connexion au serveur.');
      return false;
    } finally {
      joinBtn.disabled = false;
      joinBtn.textContent = 'Rejoindre la table →';
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.SoundFX.unlock();
    if (syncedAudio) syncedAudio.unlock();

    const pseudo = pseudoInput.value.trim();
    const room = roomInput.value.trim().toUpperCase();
    if (!pseudo) {
      showLoginError('Entre ton pseudo pour continuer.');
      return;
    }
    await doJoin({
      pseudo,
      room,
      teamId: selectedTeamId || undefined,
      buzzerStyle: selectedStyle,
      buzzerSound: soundSelect.value,
      buzzerCustomAudio: soundSelect.value === 'custom' ? customSharedDataUrl : null
    });
  });

  async function triggerBuzz() {
    if (!myPlayer || !currentState || buzzInFlight) return;
    if (currentState.phase !== 'armed') return;
    if (currentState.lockedPlayerIds.includes(myPlayer.id)) return;

    window.SoundFX.unlock();
    if (syncedAudio) syncedAudio.unlock();
    buzzInFlight = true;

    try {
      const res = await transport.buzz({
        playerId: myPlayer.id,
        roundId: currentState.roundId
      });
      if (res && res.state) {
        currentState = res.state;
        const me = res.state.players.find((p) => p.id === myPlayer.id) || myPlayer;
        renderGame(res.state, me);
      }
    } finally {
      buzzInFlight = false;
    }
  }

  buzzerBtn.addEventListener('pointerdown', (e) => {
    if (buzzerBtn.disabled) return;
    e.preventDefault();
    triggerBuzz();
  });

  buzzerBtn.addEventListener('click', (e) => {
    if (buzzerBtn.disabled) return;
    if (e.detail === 0) triggerBuzz();
  });

  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !viewGame.classList.contains('hidden')) {
      if (currentState && currentState.phase === 'armed' && !buzzerBtn.disabled) {
        e.preventDefault();
        triggerBuzz();
      }
    }
  });

  function stopCountdownLoop() {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    lastTickVal = null;
  }

  function stopProgressLoop() {
    if (progressInterval) {
      clearInterval(progressInterval);
      progressInterval = null;
    }
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function triggerGunFire() {
    if (!playerProgressGun) return;
    playerProgressGun.classList.remove('is-firing');
    void playerProgressGun.offsetWidth;
    playerProgressGun.classList.add('is-firing');
    setTimeout(() => playerProgressGun.classList.remove('is-firing'), 460);
  }

  function startProgressLoop({ totalMs, endsAt, label, urgentThresholdSec = 5 }) {
    stopProgressLoop();
    playerProgressWrap.classList.remove('hidden');
    playerProgressLabel.textContent = label;
    triggerGunFire();

    const tick = () => {
      const remainingMs = Math.max(0, endsAt - (Date.now() + clockOffsetMs));
      const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - remainingMs));
      const pct = totalMs > 0 ? (elapsedMs / totalMs) * 100 : 0;
      const isUrgent = urgentThresholdSec > 0 && remainingMs <= urgentThresholdSec * 1000;
      playerProgressFill.style.width = `${pct.toFixed(1)}%`;
      playerProgressFill.classList.toggle('is-urgent', isUrgent);
      if (playerProgressBullet) {
        playerProgressBullet.style.left = `${pct.toFixed(1)}%`;
        playerProgressBullet.classList.toggle('is-urgent', isUrgent);
      }
      playerProgressTime.textContent = `${formatSec(elapsedMs / 1000)} / ${formatSec(totalMs / 1000)}`;
      if (remainingMs <= 0) {
        stopProgressLoop();
      }
    };
    tick();
    progressInterval = setInterval(tick, 100);
  }

  function startCountdownLoop(endsAt) {
    stopCountdownLoop();
    const update = () => {
      const remainingMs = endsAt - (Date.now() + clockOffsetMs);
      const sec = Math.ceil(remainingMs / 1000);
      if (sec <= 0) {
        countdownNumber.textContent = 'GO !';
        return;
      }
      countdownNumber.textContent = String(sec);
      if (sec !== lastTickVal) {
        lastTickVal = sec;
        window.SoundFX.countdownTick(sec);
      }
    };
    update();
    countdownInterval = setInterval(update, 100);
  }

  function setBuzzerVisual(variant, styleId, icon, label, hint, enabled) {
    const themeClass = variant === 'armed' ? ` buzzer-theme-${styleId || 'gold'}` : '';
    buzzerBtn.className = `buzzer-btn buzzer-btn--${variant}${themeClass}`;
    buzzerIcon.textContent = icon;
    buzzerLabel.textContent = label;
    buzzerHint.textContent = hint || '';
    buzzerBtn.disabled = !enabled;
  }

  function renderTeamBoard(container, teamStandings, myTeamId) {
    container.innerHTML = '';
    teamStandings.forEach((team, idx) => {
      const row = document.createElement('div');
      row.className = 'score-row' + (team.id === myTeamId ? ' is-me' : '');
      row.innerHTML = `
        <div class="score-row-left">
          <span class="rank-num">${idx === 0 && team.score > 0 ? '👑' : idx + 1}</span>
          <span>${team.emblem}</span>
          <span style="font-weight:700;color:${team.color};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(team.name)}</span>
        </div>
        <span class="score-val">${team.score} pt${team.score > 1 ? 's' : ''}</span>
      `;
      container.appendChild(row);
    });
  }

  function renderScoreList(container, players, myId, teamMode) {
    container.innerHTML = '';
    players.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'score-row' + (p.id === myId ? ' is-me' : '');
      const teamTag = teamMode && p.teamName
        ? `<span class="team-badge" style="border-color:${p.teamColor};color:${p.teamColor}">${p.teamEmblem || ''} ${escapeHtml(p.teamName)}</span>`
        : '';
      row.innerHTML = `
        <div class="score-row-left">
          <span class="rank-num">${idx === 0 && p.score > 0 ? '👑' : idx + 1}</span>
          <span class="chip-dot" style="background:${p.color};opacity:${p.connected ? 1 : 0.4}"></span>
          <span style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(p.pseudo)}</span>
          ${teamTag}
        </div>
        <span class="score-val">${p.score} pt${p.score > 1 ? 's' : ''}</span>
      `;
      container.appendChild(row);
    });
  }

  function renderPodium(items, isTeams) {
    podiumContainer.innerHTML = '';
    const medals = ['🥇', '🥈', '🥉'];
    items.slice(0, 3).forEach((item, idx) => {
      const slot = document.createElement('div');
      slot.className = `podium-slot rank-${idx + 1}`;
      slot.innerHTML = `
        <div class="podium-medal">${medals[idx]}</div>
        <div class="podium-name">${isTeams ? `${item.emblem || ''} ` : ''}${escapeHtml(item.name || item.pseudo)}</div>
        <div class="podium-pts">${item.score} pt${item.score > 1 ? 's' : ''}</div>
      `;
      podiumContainer.appendChild(slot);
    });
  }

  function playPhaseSound(state, me) {
    const key = `${state.phase}:${state.roundId}:${state.winner ? state.winner.playerId : ''}:${state.lastResult ? state.lastResult.correct : ''}`;
    if (key === lastSoundKey) return;
    lastSoundKey = key;

    if (state.phase === 'armed' && !state.lockedPlayerIds.includes(me.id)) {
      window.SoundFX.arm();
    } else if (state.phase === 'buzzed' && state.winner) {
      if (state.winner.playerId === me.id) {
        const audioToPlay = customLocalPlayUrl || state.winner.buzzerCustomAudio || customSharedDataUrl;
        window.SoundFX.buzzWin(state.winner.buzzerSound || me.buzzerSound, audioToPlay);
        if (navigator.vibrate) navigator.vibrate([120, 40, 180]);
      } else {
        window.SoundFX.buzzOther();
      }
    } else if (state.phase === 'result' && state.lastResult) {
      if (state.lastResult.correct) {
        window.SoundFX.correct();
        if (state.lastResult.playerId === me.id && window.SpeakeasyFX) {
          window.SpeakeasyFX.burstGold();
        }
      } else {
        window.SoundFX.wrong();
      }
    } else if (state.phase === 'finished') {
      window.SoundFX.victory();
      if (window.SpeakeasyFX) window.SpeakeasyFX.victoryRain();
    }
  }

  function renderGame(state, me) {
    const styleObj = Engine.BUZZER_STYLES.find((s) => s.id === me.buzzerStyle) || Engine.BUZZER_STYLES[0];

    myAvatar.style.background = state.teamMode && me.teamColor ? me.teamColor : me.color;
    myAvatar.textContent = state.teamMode && me.teamEmblem ? me.teamEmblem : me.pseudo.slice(0, 2).toUpperCase();
    myPseudo.textContent = me.pseudo;
    myScore.textContent = me.score;

    const teamLabel = state.teamMode && me.teamName ? ` • ${me.teamName}` : '';
    roundInfo.textContent = state.phase === 'lobby'
      ? `Salle d’attente${teamLabel}`
      : `Manche ${state.round || 1}${teamLabel}`;

    playPhaseSound(state, me);

    if (syncedAudio) {
      syncedAudio.applyDirective(state.audio);
    }

    stageLobby.classList.toggle('hidden', state.phase !== 'lobby');
    stageCountdown.classList.toggle('hidden', state.phase !== 'countdown');
    stageFinished.classList.toggle('hidden', state.phase !== 'finished');
    stageBuzzer.classList.toggle(
      'hidden',
      state.phase === 'lobby' || state.phase === 'countdown' || state.phase === 'finished'
    );

    if (state.phase === 'countdown' && state.countdownEndsAt) {
      startCountdownLoop(state.countdownEndsAt);
      return;
    }
    stopCountdownLoop();

    if (state.phase === 'lobby') {
      if (state.teamMode && state.teams.length > 0) {
        lobbyTeamPickerWrap.classList.remove('hidden');
        renderTeamSelector(lobbyTeamGrid, state.teams, me.teamId, async (teamId) => {
          localStorage.setItem('bt_pref_team', teamId);
          await transport.updatePrefs({ playerId: me.id, teamId });
        });
      } else {
        lobbyTeamPickerWrap.classList.add('hidden');
      }

      lobbyPlayers.innerHTML = '';
      state.players.forEach((p) => {
        const chip = document.createElement('span');
        chip.className = 'player-chip' + (p.connected ? '' : ' is-offline');
        const dotColor = state.teamMode && p.teamColor ? p.teamColor : p.color;
        const prefix = state.teamMode && p.teamEmblem ? `${p.teamEmblem} ` : '';
        chip.innerHTML = `<span class="chip-dot" style="background:${dotColor}"></span>${prefix}${escapeHtml(p.pseudo)}`;
        lobbyPlayers.appendChild(chip);
      });
      return;
    }

    if (state.phase === 'finished') {
      if (state.teamMode && state.teamStandings.length > 0) {
        finishedSubtitle.textContent = 'Victoire de la meilleure Famille';
        renderPodium(state.teamStandings, true);
        finalTeamWrap.classList.remove('hidden');
        renderTeamBoard(finalTeamBoard, state.teamStandings, me.teamId);
      } else {
        finishedSubtitle.textContent = 'Le Cercle rend son verdict';
        renderPodium(state.players, false);
        finalTeamWrap.classList.add('hidden');
      }
      renderScoreList(finalScoreboard, state.players, me.id, state.teamMode);
      return;
    }

    const isLocked = state.lockedPlayerIds.includes(me.id);
    const myBuzz = state.buzzQueue.find((b) => b.playerId === me.id);

    resultBanner.classList.add('hidden');
    revealedTrack.classList.add('hidden');
    playerProgressWrap.classList.add('hidden');
    stopProgressLoop();

    if (state.phase === 'waiting') {
      if (state.roundTimedOut) {
        buzzerStatusText.textContent = '⏱ Temps écoulé !';
        buzzerSubtext.textContent = 'Personne n’a buzzé dans les 30 secondes — musique en pause';
        setBuzzerVisual('off', me.buzzerStyle, '⏱', 'EXPIRÉ', '30s écoulées', false);
      } else {
        buzzerStatusText.textContent = 'Prépare-toi…';
        buzzerSubtext.textContent = 'Le Parrain va bientôt lancer la manche';
        setBuzzerVisual('off', me.buzzerStyle, '⏳', 'ATTENDS', 'Buzzer fermé', false);
      }
    } else if (state.phase === 'armed') {
      if (isLocked) {
        buzzerStatusText.textContent = 'Rebond en cours';
        buzzerSubtext.textContent = 'Tu as déjà tenté cette manche, laisse les autres buzzer !';
        setBuzzerVisual('dimmed', me.buzzerStyle, '🚫', 'BLOQUÉ', 'Manche suivante', false);
      } else {
        buzzerStatusText.textContent = 'Écoute la musique et frappe vite !';
        buzzerSubtext.textContent = '30 secondes max pour buzzer';
        setBuzzerVisual('armed', me.buzzerStyle, styleObj.icon, 'BUZZ !', styleObj.name, true);
      }
      if (state.guessEndsAt) {
        startProgressLoop({
          totalMs: state.guessDurationMs || 30000,
          endsAt: state.guessEndsAt,
          label: 'Temps pour buzzer',
          urgentThresholdSec: 5
        });
      }
    } else if (state.phase === 'buzzed' && state.winner) {
      const winnerTeam = state.winner.teamName ? ` (${state.winner.teamName})` : '';
      const totalMs = state.guessDurationMs || 30000;
      const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - (state.guessRemainingMs || 0)));
      const pct = ((elapsedMs / totalMs) * 100).toFixed(1);
      playerProgressWrap.classList.remove('hidden');
      playerProgressLabel.textContent = 'En pause (buzz !)';
      playerProgressFill.classList.remove('is-urgent');
      playerProgressFill.style.width = `${pct}%`;
      if (playerProgressBullet) {
        playerProgressBullet.classList.remove('is-urgent');
        playerProgressBullet.style.left = `${pct}%`;
      }
      playerProgressTime.textContent = `${formatSec(elapsedMs / 1000)} / ${formatSec(totalMs / 1000)}`;

      if (state.winner.playerId === me.id) {
        buzzerStatusText.textContent = 'C’EST À TOI !';
        buzzerSubtext.textContent = 'Donne ta réponse à voix haute !';
        setBuzzerVisual('lit', me.buzzerStyle, '🔥', 'ALLUMÉ !', 'Parle maintenant', false);
      } else {
        buzzerStatusText.textContent = `${state.winner.pseudo}${winnerTeam} a buzzé !`;
        buzzerSubtext.textContent = myBuzz
          ? `Tu as cliqué à +${myBuzz.deltaMs} ms`
          : 'Ton buzzer reste éteint pour ce tour';
        setBuzzerVisual('dimmed', me.buzzerStyle, '🔒', 'ÉTEINT', `${state.winner.pseudo} a la main`, false);
      }
    } else if (state.phase === 'result' && state.lastResult) {
      const r = state.lastResult;
      const teamSuffix = r.teamName ? ` (${r.teamName})` : '';
      if (r.playerId === me.id && r.correct) {
        buzzerStatusText.textContent = 'Magnifico ! +1 point 🎉';
        buzzerSubtext.textContent = 'Extrait 20s au meilleur moment !';
        setBuzzerVisual('lit', me.buzzerStyle, '✅', '+1 PT', 'Bonne réponse !', false);
      } else {
        buzzerStatusText.textContent = r.correct
          ? `Point pour ${r.pseudo}${teamSuffix} !`
          : `Raté pour ${r.pseudo}${teamSuffix} (0 pt)`;
        buzzerSubtext.textContent = r.correct ? 'Extrait 20s au meilleur moment…' : 'En attente de la suite…';
        setBuzzerVisual('off', me.buzzerStyle, r.correct ? '🥂' : '❌', r.correct ? 'VALIDÉ' : 'FAUX', '', false);
      }

      if (r.correct && state.celebrationEndsAt) {
        startProgressLoop({
          totalMs: state.celebrationDurationMs || 20000,
          endsAt: state.celebrationEndsAt,
          label: 'Extrait meilleur moment (20s)',
          urgentThresholdSec: 0
        });
      }

      resultBanner.className = `result-banner ${r.correct ? 'is-correct' : 'is-wrong'}`;
      resultBanner.textContent = r.correct
        ? `✓ ${r.pseudo}${teamSuffix} marque 1 point !`
        : `✕ Mauvaise réponse de ${r.pseudo}${teamSuffix} — 0 point`;
      resultBanner.classList.remove('hidden');
    }

    if (state.revealedTrack) {
      revealedTrack.innerHTML = `
        ${state.revealedCover ? `<img class="revealed-cover" src="${escapeHtml(state.revealedCover)}" alt="Pochette" />` : ''}
        <span>🎵 ${escapeHtml(state.revealedTrack)}</span>
      `;
      revealedTrack.classList.remove('hidden');
    }

    if (state.teamMode && state.teamStandings.length > 0) {
      teamBoardWrap.classList.remove('hidden');
      renderTeamBoard(liveTeamBoard, state.teamStandings, me.teamId);
    } else {
      teamBoardWrap.classList.add('hidden');
    }

    renderScoreList(liveScoreboard, state.players, me.id, state.teamMode);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && saved.pseudo) {
      pseudoInput.value = saved.pseudo;
      if (saved.room) roomInput.value = saved.room;
      doJoin({
        playerId: saved.playerId,
        pseudo: saved.pseudo,
        room: saved.room || cfg.roomCode,
        teamId: saved.teamId || selectedTeamId || undefined,
        buzzerStyle: saved.buzzerStyle || selectedStyle,
        buzzerSound: saved.buzzerSound || selectedSound
      });
    }
  } catch {
    // ignore storage errors
  }
}());
