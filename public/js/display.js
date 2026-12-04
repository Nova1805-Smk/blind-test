(function () {
  'use strict';

  const cfg = window.BlindTestTransport.detectMode();
  const transport = window.BlindTestTransport.createTransport();

  const tvRoundTag = document.getElementById('tvRoundTag');
  const tvMuteBtn = document.getElementById('tvMuteBtn');
  const tvUnlockAudioBtn = document.getElementById('tvUnlockAudioBtn');
  const tvEmoji = document.getElementById('tvEmoji');
  const tvTitle = document.getElementById('tvTitle');
  const tvSub = document.getElementById('tvSub');
  const tvRevealed = document.getElementById('tvRevealed');
  const tvProgressWrap = document.getElementById('tvProgressWrap');
  const tvProgressLabel = document.getElementById('tvProgressLabel');
  const tvProgressTime = document.getElementById('tvProgressTime');
  const tvProgressGun = document.getElementById('tvProgressGun');
  const tvProgressFill = document.getElementById('tvProgressFill');
  const tvProgressBullet = document.getElementById('tvProgressBullet');
  const tvPodium = document.getElementById('tvPodium');
  const tvTeamsWrap = document.getElementById('tvTeamsWrap');
  const tvTeamBoard = document.getElementById('tvTeamBoard');
  const tvCount = document.getElementById('tvCount');
  const tvScoreboard = document.getElementById('tvScoreboard');
  const tvQrFrame = document.getElementById('tvQrFrame');
  const tvUrlText = document.getElementById('tvUrlText');

  let lastTvBuzzKey = '';
  let lastResultKey = '';
  let clockOffsetMs = 0;
  let tvCountdownInterval = null;
  let tvProgressInterval = null;
  let lastTickVal = null;

  const syncedAudio = window.SpeakeasyMusic
    ? window.SpeakeasyMusic.createSyncedAudioPlayer()
    : null;

  function updateTvMuteUI() {
    const muted = window.SoundFX ? window.SoundFX.isMuted() : false;
    if (tvMuteBtn) tvMuteBtn.textContent = muted ? '🔇' : '🔊';
    if (syncedAudio) syncedAudio.setMuted(muted);
  }
  updateTvMuteUI();

  if (tvMuteBtn) {
    tvMuteBtn.addEventListener('click', () => {
      if (window.SoundFX) window.SoundFX.setMuted(!window.SoundFX.isMuted());
      updateTvMuteUI();
    });
  }

  if (syncedAudio) {
    syncedAudio.onNeedsUnlock((needed) => {
      if (tvUnlockAudioBtn) tvUnlockAudioBtn.classList.toggle('hidden', !needed);
    });
  }

  if (tvUnlockAudioBtn) {
    tvUnlockAudioBtn.addEventListener('click', () => {
      if (window.SoundFX) window.SoundFX.unlock();
      if (syncedAudio) syncedAudio.unlock();
    });
  }

  document.addEventListener('click', () => {
    if (window.SoundFX) window.SoundFX.unlock();
    if (syncedAudio) syncedAudio.unlock();
  }, { once: true });

  transport.onState(renderTV);

  if (cfg.mode === 'p2p') {
    transport.connectToHost(cfg.roomCode).catch(() => {});
  } else {
    transport.connectPlayerStream('');
  }

  async function initQr() {
    let url = window.location.origin + '/';
    const baseDir = window.location.href.split('?')[0].replace(/\/display(\.html)?$/, '/');

    if (cfg.mode === 'p2p') {
      url = `${baseDir}?room=${encodeURIComponent(cfg.roomCode)}`;
    } else {
      const info = await transport.getServerInfo();
      const host = window.location.hostname;
      if (cfg.serverUrl) {
        url = `${baseDir}?server=${encodeURIComponent(cfg.serverUrl)}`;
      } else if ((host === 'localhost' || host === '127.0.0.1') && info.lanUrls && info.lanUrls.length > 0) {
        url = info.lanUrls[0];
      }
    }

    tvUrlText.textContent = url;
    if (window.QrHelper) {
      window.QrHelper.renderQrCanvas(tvQrFrame, url, 154);
    }
  }
  initQr();

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function stopTvCountdown() {
    if (tvCountdownInterval) {
      clearInterval(tvCountdownInterval);
      tvCountdownInterval = null;
    }
    lastTickVal = null;
  }

  function stopTvProgress() {
    if (tvProgressInterval) {
      clearInterval(tvProgressInterval);
      tvProgressInterval = null;
    }
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' : ''}${r}`;
  }

  function triggerTvGunFire() {
    if (!tvProgressGun) return;
    tvProgressGun.classList.remove('is-firing');
    void tvProgressGun.offsetWidth;
    tvProgressGun.classList.add('is-firing');
    setTimeout(() => tvProgressGun.classList.remove('is-firing'), 460);
  }

  function startTvProgress({ totalMs, endsAt, label, urgentThresholdSec = 5 }) {
    stopTvProgress();
    tvProgressWrap.classList.remove('hidden');
    tvProgressLabel.textContent = label;
    triggerTvGunFire();

    const tick = () => {
      const remainingMs = Math.max(0, endsAt - (Date.now() + clockOffsetMs));
      const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - remainingMs));
      const pct = totalMs > 0 ? (elapsedMs / totalMs) * 100 : 0;
      const isUrgent = urgentThresholdSec > 0 && remainingMs <= urgentThresholdSec * 1000;
      tvProgressFill.style.width = `${pct.toFixed(1)}%`;
      tvProgressFill.classList.toggle('is-urgent', isUrgent);
      if (tvProgressBullet) {
        tvProgressBullet.style.left = `${pct.toFixed(1)}%`;
        tvProgressBullet.classList.toggle('is-urgent', isUrgent);
      }
      tvProgressTime.textContent = `${formatSec(elapsedMs / 1000)} / ${formatSec(totalMs / 1000)}`;
      if (remainingMs <= 0) {
        stopTvProgress();
      }
    };
    tick();
    tvProgressInterval = setInterval(tick, 100);
  }

  function startTvCountdown(endsAt) {
    stopTvCountdown();
    const update = () => {
      const remainingMs = endsAt - (Date.now() + clockOffsetMs);
      const sec = Math.ceil(remainingMs / 1000);
      tvTitle.textContent = sec <= 0 ? 'GO !' : String(sec);
      if (sec > 0 && sec !== lastTickVal) {
        lastTickVal = sec;
        if (window.SoundFX) window.SoundFX.countdownTick(sec);
      }
    };
    update();
    tvCountdownInterval = setInterval(update, 100);
  }

  function renderTV(state) {
    if (typeof state.serverNow === 'number') {
      clockOffsetMs = state.serverNow - Date.now();
    }

    if (syncedAudio) {
      syncedAudio.applyDirective(state.audio);
    }

    tvCount.textContent = `${state.players.length} joueur${state.players.length > 1 ? 's' : ''}`;

    tvRevealed.classList.add('hidden');
    tvProgressWrap.classList.add('hidden');
    stopTvProgress();
    tvPodium.classList.add('hidden');
    tvTitle.style.color = '';

    if (state.phase === 'countdown' && state.countdownEndsAt) {
      tvRoundTag.textContent = `Manche ${state.round}`;
      tvEmoji.textContent = '⏳';
      tvSub.textContent = 'Préparez-vous…';
      startTvCountdown(state.countdownEndsAt);
    } else {
      stopTvCountdown();
    }

    if (state.phase === 'lobby') {
      tvRoundTag.textContent = 'Salle d’attente';
      tvEmoji.textContent = '🥃';
      tvTitle.textContent = 'Le Speakeasy';
      tvSub.textContent = 'Scannez le QR code pour rejoindre';
    } else if (state.phase === 'waiting') {
      tvRoundTag.textContent = `Manche ${state.round || 1}`;
      if (state.roundTimedOut) {
        tvEmoji.textContent = '⏱';
        tvTitle.textContent = 'Temps écoulé !';
        tvSub.textContent = 'Personne n’a buzzé';
      } else {
        tvEmoji.textContent = '⏳';
        tvTitle.textContent = 'Préparez-vous…';
        tvSub.textContent = '';
      }
    } else if (state.phase === 'armed') {
      tvRoundTag.textContent = `Manche ${state.round}`;
      tvEmoji.textContent = '⚡';
      tvTitle.textContent = 'BUZZEZ !';
      tvSub.textContent = '';
      if (state.guessEndsAt) {
        startTvProgress({
          totalMs: state.guessDurationMs || 30000,
          endsAt: state.guessEndsAt,
          label: 'Temps',
          urgentThresholdSec: 5
        });
      }
    } else if (state.phase === 'buzzed' && state.winner) {
      tvRoundTag.textContent = `Manche ${state.round}`;
      tvEmoji.textContent = state.winner.teamEmblem || '🔥';
      tvTitle.textContent = state.winner.pseudo;
      tvTitle.style.color = state.winner.color;
      tvSub.textContent = state.winner.teamName
        ? `A buzzé pour ${state.winner.teamName}`
        : 'A buzzé en premier !';

      const totalMs = state.guessDurationMs || 30000;
      const elapsedMs = Math.max(0, Math.min(totalMs, totalMs - (state.guessRemainingMs || 0)));
      const pct = ((elapsedMs / totalMs) * 100).toFixed(1);
      tvProgressWrap.classList.remove('hidden');
      tvProgressLabel.textContent = 'En pause';
      tvProgressFill.classList.remove('is-urgent');
      tvProgressFill.style.width = `${pct}%`;
      if (tvProgressBullet) {
        tvProgressBullet.classList.remove('is-urgent');
        tvProgressBullet.style.left = `${pct}%`;
      }
      tvProgressTime.textContent = `${formatSec(elapsedMs / 1000)} / ${formatSec(totalMs / 1000)}`;

      const buzzKey = `${state.roundId}:${state.winner.playerId}`;
      if (buzzKey !== lastTvBuzzKey) {
        lastTvBuzzKey = buzzKey;
        if (window.SoundFX) {
          window.SoundFX.buzzWin();
        }
      }
    } else if (state.phase === 'result' && state.lastResult) {
      const r = state.lastResult;
      const teamSuffix = r.teamName ? ` (${r.teamName})` : '';
      tvRoundTag.textContent = `Manche ${state.round}`;
      tvEmoji.textContent = r.correct ? '🥂' : '❌';
      tvTitle.textContent = r.correct ? `+1 point pour ${r.pseudo}${teamSuffix}` : `Raté pour ${r.pseudo}${teamSuffix}`;
      tvSub.textContent = '';

      if (r.correct && state.celebrationEndsAt) {
        startTvProgress({
          totalMs: state.celebrationDurationMs || 20000,
          endsAt: state.celebrationEndsAt,
          label: 'Son',
          urgentThresholdSec: 0
        });
      }

      const resKey = `${state.roundId}:${r.playerId}:${r.correct}`;
      if (resKey !== lastResultKey) {
        lastResultKey = resKey;
        if (r.correct && window.SpeakeasyFX) window.SpeakeasyFX.burstGold();
      }
    } else if (state.phase === 'finished') {
      tvRoundTag.textContent = 'Fin de la soirée';
      tvEmoji.textContent = '👑';
      const useTeams = state.teamMode && state.teamStandings.length > 0;
      const topItem = useTeams ? state.teamStandings[0] : state.players[0];
      tvTitle.textContent = topItem
        ? `Victoire : ${topItem.name || topItem.pseudo} !`
        : 'Fin de partie';
      tvSub.textContent = 'Merci d’avoir joué au Speakeasy !';

      if (window.SpeakeasyFX) window.SpeakeasyFX.victoryRain();

      tvPodium.classList.remove('hidden');
      const medals = ['🥇', '🥈', '🥉'];
      const list = useTeams ? state.teamStandings : state.players;
      tvPodium.innerHTML = list.slice(0, 3).map((item, idx) => `
        <div class="podium-slot rank-${idx + 1}">
          <div class="podium-medal">${medals[idx]}</div>
          <div class="podium-name">${item.emblem ? `${item.emblem} ` : ''}${escapeHtml(item.name || item.pseudo)}</div>
          <div class="podium-pts">${item.score} pt${item.score > 1 ? 's' : ''}</div>
        </div>
      `).join('');
    }

    if (state.revealedTrack) {
      tvRevealed.innerHTML = `
        ${state.revealedCover ? `<img class="revealed-cover" src="${escapeHtml(state.revealedCover)}" alt="Pochette" />` : ''}
        <span>🎵 ${escapeHtml(state.revealedTrack)}</span>
      `;
      tvRevealed.classList.remove('hidden');
    }

    if (state.teamMode && state.teamStandings.length > 0) {
      tvTeamsWrap.classList.remove('hidden');
      tvTeamBoard.innerHTML = state.teamStandings.map((team, idx) => `
        <div class="score-row" style="padding:10px 14px">
          <div class="score-row-left">
            <span class="rank-num">${idx === 0 && team.score > 0 ? '👑' : idx + 1}</span>
            <span>${team.emblem}</span>
            <span style="font-weight:700;color:${team.color}">${escapeHtml(team.name)}</span>
          </div>
          <span class="score-val">${team.score} pt${team.score > 1 ? 's' : ''}</span>
        </div>
      `).join('');
    } else {
      tvTeamsWrap.classList.add('hidden');
    }

    tvScoreboard.innerHTML = state.players.map((p, idx) => `
      <div class="score-row" style="padding:10px 14px">
        <div class="score-row-left">
          <span class="rank-num">${idx === 0 && p.score > 0 ? '👑' : idx + 1}</span>
          <span class="chip-dot" style="background:${p.color};opacity:${p.connected ? 1 : 0.4}"></span>
          <span style="font-weight:700;font-size:1.02rem">${escapeHtml(p.pseudo)}</span>
          ${state.teamMode && p.teamName ? `<span class="team-badge" style="border-color:${p.teamColor};color:${p.teamColor}">${p.teamEmblem || ''} ${escapeHtml(p.teamName)}</span>` : ''}
        </div>
        <span class="score-val" style="font-size:1.05rem">${p.score} pt${p.score > 1 ? 's' : ''}</span>
      </div>
    `).join('');
  }
}());
