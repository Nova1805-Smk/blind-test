(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BlindTestEngine = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const AVATAR_COLORS = [
    '#D4AF37', '#DC2626', '#10B981', '#8B5CF6',
    '#F59E0B', '#EC4899', '#38BDF8', '#FB7185',
    '#34D399', '#A78BFA', '#FBBF24', '#F87171'
  ];

  const BUZZER_STYLES = [
    { id: 'gold', name: 'Lingot d’Or', icon: '🪙', color: '#D4AF37' },
    { id: 'crimson', name: 'Velours Rouge', icon: '🌹', color: '#DC2626' },
    { id: 'emerald', name: 'Speakeasy', icon: '🍸', color: '#10B981' },
    { id: 'obsidian', name: 'As de Pique', icon: '♠️', color: '#94A3B8' },
    { id: 'sapphire', name: 'Diamant Bleu', icon: '💎', color: '#38BDF8' }
  ];

  const BUZZER_SOUND_IDS = ['bell', 'snap', 'horn', 'jazz', 'laser', 'custom'];

  const DEFAULT_TEAMS = [
    { id: 'famiglia', name: 'La Famiglia', color: '#DC2626', emblem: '🌹' },
    { id: 'syndicat', name: 'Le Syndicat', color: '#D4AF37', emblem: '🥃' },
    { id: 'cartel', name: 'Cartel Velours', color: '#10B981', emblem: '🃏' },
    { id: 'ombre', name: 'Clan de l’Ombre', color: '#8B5CF6', emblem: '🎩' }
  ];

  function createGame() {
    const state = {
      phase: 'lobby', // lobby | waiting | countdown | armed | buzzed | result | finished
      round: 0,
      roundId: 0,
      teamMode: false,
      teamAssignment: 'choose', // choose | random
      teams: DEFAULT_TEAMS.map((t) => ({ ...t })),
      players: new Map(),
      buzzQueue: [],
      winner: null,
      lockedPlayerIds: [],
      lastResult: null,
      currentTrack: '',
      currentCover: null,
      currentAudioUrl: null,
      revealedTrack: null,
      revealedCover: null,
      autoRevealOnCorrect: true,
      countdownEndsAt: null,
      guessDurationMs: 30000,
      guessRemainingMs: 30000,
      guessStartedAt: null,
      guessEndsAt: null,
      roundTimedOut: false,
      celebrationDurationMs: 20000,
      celebrationStartedAt: null,
      celebrationEndsAt: null,
      audioNonce: 0,
      audio: null,
      armedAt: null,
      colorIndex: 0
    };

    function sanitizePseudo(raw) {
      if (typeof raw !== 'string') return '';
      return raw.trim().replace(/\s+/g, ' ').slice(0, 24);
    }

    function sanitizeStyle(raw) {
      return BUZZER_STYLES.some((s) => s.id === raw) ? raw : 'gold';
    }

    function sanitizeSound(raw) {
      return BUZZER_SOUND_IDS.includes(raw) ? raw : 'bell';
    }

    function sanitizeCustomAudio(raw) {
      if (typeof raw !== 'string') return null;
      if (!raw.startsWith('data:audio/')) return null;
      if (raw.length > 320 * 1024) return null; // ~230 KB binary max for realtime sync
      return raw;
    }

    function sanitizeTeamId(raw) {
      if (
        state.teamAssignment !== 'random' &&
        typeof raw === 'string' &&
        state.teams.some((t) => t.id === raw)
      ) {
        return raw;
      }
      if (state.teams.length === 0) return null;
      const counts = new Map(state.teams.map((t) => [t.id, 0]));
      for (const p of state.players.values()) {
        if (p.teamId && counts.has(p.teamId)) {
          counts.set(p.teamId, counts.get(p.teamId) + 1);
        }
      }
      let minCount = Infinity;
      for (const count of counts.values()) {
        if (count < minCount) minCount = count;
      }
      const candidates = [];
      for (const [id, count] of counts.entries()) {
        if (count === minCount) candidates.push(id);
      }
      return candidates[Math.floor(Math.random() * candidates.length)] || state.teams[0].id;
    }

    function getTeamById(teamId) {
      return state.teams.find((t) => t.id === teamId) || null;
    }

    function generateId() {
      return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
    }

    function joinPlayer({ playerId, pseudo, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio } = {}) {
      const cleanPseudo = sanitizePseudo(pseudo);
      if (!cleanPseudo) {
        return { ok: false, error: 'Entre un pseudo valide.' };
      }

      const lower = cleanPseudo.toLowerCase();
      const style = sanitizeStyle(buzzerStyle);
      const sound = sanitizeSound(buzzerSound);
      const customAudio = sanitizeCustomAudio(buzzerCustomAudio);

      // Reconnect by explicit playerId
      if (playerId && state.players.has(playerId)) {
        const existing = state.players.get(playerId);
        for (const [id, p] of state.players.entries()) {
          if (id !== playerId && p.pseudo.toLowerCase() === lower) {
            return { ok: false, error: 'Ce pseudo est déjà utilisé.' };
          }
        }
        existing.pseudo = cleanPseudo;
        existing.connected = true;
        if (buzzerStyle) existing.buzzerStyle = style;
        if (buzzerSound) existing.buzzerSound = sound;
        if (customAudio) existing.buzzerCustomAudio = customAudio;
        if (teamId && state.teams.some((t) => t.id === teamId)) {
          existing.teamId = teamId;
        } else if (!existing.teamId || !state.teams.some((t) => t.id === existing.teamId)) {
          existing.teamId = sanitizeTeamId(null);
        }
        return { ok: true, player: { ...existing, buzzerCustomAudio: undefined }, reconnected: true };
      }

      // Check pseudo collision or reclaim disconnected slot
      for (const p of state.players.values()) {
        if (p.pseudo.toLowerCase() === lower) {
          if (!p.connected) {
            p.connected = true;
            if (buzzerStyle) p.buzzerStyle = style;
            if (buzzerSound) p.buzzerSound = sound;
            if (customAudio) p.buzzerCustomAudio = customAudio;
            if (teamId && state.teams.some((t) => t.id === teamId)) {
              p.teamId = teamId;
            }
            return { ok: true, player: { ...p, buzzerCustomAudio: undefined }, reconnected: true };
          }
          return { ok: false, error: 'Ce pseudo est déjà pris ! Choisis-en un autre.' };
        }
      }

      const id = playerId || generateId();
      const color = AVATAR_COLORS[state.colorIndex % AVATAR_COLORS.length];
      state.colorIndex += 1;

      const player = {
        id,
        pseudo: cleanPseudo,
        score: 0,
        connected: true,
        color,
        teamId: sanitizeTeamId(teamId),
        buzzerStyle: style,
        buzzerSound: sound,
        buzzerCustomAudio: customAudio,
        joinedAt: Date.now()
      };
      state.players.set(id, player);
      return { ok: true, player: { ...player, buzzerCustomAudio: undefined }, reconnected: false };
    }

    function setPlayerPrefs(playerId, { teamId, buzzerStyle, buzzerSound, buzzerCustomAudio } = {}) {
      const p = state.players.get(playerId);
      if (!p) return { ok: false, error: 'Joueur introuvable.' };
      if (teamId && state.teams.some((t) => t.id === teamId)) {
        p.teamId = teamId;
      }
      if (buzzerStyle) p.buzzerStyle = sanitizeStyle(buzzerStyle);
      if (buzzerSound) p.buzzerSound = sanitizeSound(buzzerSound);
      if (buzzerCustomAudio !== undefined) {
        p.buzzerCustomAudio = sanitizeCustomAudio(buzzerCustomAudio);
      }
      return { ok: true, player: { ...p, buzzerCustomAudio: undefined } };
    }

    function configureTeams({ enabled, assignment, teams } = {}) {
      if (typeof enabled === 'boolean') {
        state.teamMode = enabled;
      }
      if (assignment === 'choose' || assignment === 'random') {
        state.teamAssignment = assignment;
      }
      if (Array.isArray(teams) && teams.length >= 2 && teams.length <= 4) {
        state.teams = teams.map((t, idx) => {
          const fallback = DEFAULT_TEAMS[idx % DEFAULT_TEAMS.length];
          const cleanName = typeof t.name === 'string' && t.name.trim()
            ? t.name.trim().slice(0, 26)
            : fallback.name;
          return {
            id: typeof t.id === 'string' && t.id ? t.id : fallback.id,
            name: cleanName,
            color: typeof t.color === 'string' && t.color ? t.color : fallback.color,
            emblem: typeof t.emblem === 'string' && t.emblem ? t.emblem : fallback.emblem
          };
        });
        for (const p of state.players.values()) {
          if (!state.teams.some((t) => t.id === p.teamId)) {
            p.teamId = sanitizeTeamId(null);
          }
        }
      }
      return { ok: true };
    }

    function shufflePlayersIntoTeams() {
      if (state.teams.length === 0) return { ok: false };
      const list = Array.from(state.players.values());
      for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = list[i];
        list[i] = list[j];
        list[j] = tmp;
      }
      list.forEach((p, idx) => {
        p.teamId = state.teams[idx % state.teams.length].id;
      });
      return { ok: true };
    }

    function setConnected(playerId, isConnected) {
      const p = state.players.get(playerId);
      if (!p) return false;
      p.connected = Boolean(isConnected);
      return true;
    }

    function startGame() {
      if (state.phase === 'lobby' || state.phase === 'finished') {
        state.phase = 'waiting';
      }
      return { ok: true };
    }

    function startCountdown({ trackLabel, trackCover, audioUrl, countdownSec = 5 } = {}) {
      state.round += 1;
      state.roundId += 1;
      state.lockedPlayerIds = [];
      state.revealedTrack = null;
      state.revealedCover = null;
      state.buzzQueue = [];
      state.winner = null;
      state.lastResult = null;
      state.roundTimedOut = false;
      state.guessRemainingMs = state.guessDurationMs;
      state.guessStartedAt = null;
      state.guessEndsAt = null;
      state.celebrationStartedAt = null;
      state.celebrationEndsAt = null;
      if (typeof trackLabel === 'string') {
        state.currentTrack = trackLabel.trim();
      }
      if (trackCover !== undefined) {
        state.currentCover = typeof trackCover === 'string' && trackCover ? trackCover : null;
      }
      if (audioUrl !== undefined) {
        state.currentAudioUrl = typeof audioUrl === 'string' && trackUrlOrNull(audioUrl);
      }
      const sec = Math.max(1, Math.min(10, Number(countdownSec) || 5));
      state.countdownEndsAt = Date.now() + sec * 1000;
      state.audioNonce += 1;
      state.audio = state.currentAudioUrl
        ? { status: 'ready', url: state.currentAudioUrl, nonce: state.audioNonce }
        : null;
      state.phase = 'countdown';
      return { ok: true, round: state.round, countdownEndsAt: state.countdownEndsAt };
    }

    function trackUrlOrNull(u) {
      return typeof u === 'string' && u ? u : null;
    }

    function armBuzzer({ rebound = false, trackLabel, trackCover, audioUrl } = {}) {
      const fromCountdown = state.phase === 'countdown';
      if (!rebound && !fromCountdown) {
        state.round += 1;
        state.lockedPlayerIds = [];
        state.revealedTrack = null;
        state.revealedCover = null;
        state.guessRemainingMs = state.guessDurationMs;
        if (typeof trackLabel === 'string') {
          state.currentTrack = trackLabel.trim();
        }
        if (trackCover !== undefined) {
          state.currentCover = typeof trackCover === 'string' && trackCover ? trackCover : null;
        }
        if (audioUrl !== undefined) {
          state.currentAudioUrl = trackUrlOrNull(audioUrl);
        }
      }
      if (!rebound) {
        state.guessRemainingMs = state.guessDurationMs;
      }
      state.roundTimedOut = false;
      state.celebrationStartedAt = null;
      state.celebrationEndsAt = null;
      state.countdownEndsAt = null;
      state.roundId += 1;
      state.buzzQueue = [];
      state.winner = null;
      state.lastResult = null;
      const now = Date.now();
      state.armedAt = now;
      state.guessStartedAt = now;
      state.guessEndsAt = now + state.guessRemainingMs;
      state.phase = 'armed';

      if (state.currentAudioUrl) {
        state.audioNonce += 1;
        state.audio = {
          status: 'playing',
          mode: 'guess',
          resume: Boolean(rebound),
          url: state.currentAudioUrl,
          startSec: 0,
          maxSec: 30,
          startedAt: now,
          nonce: state.audioNonce
        };
      }
      return {
        ok: true,
        round: state.round,
        roundId: state.roundId,
        guessRemainingMs: state.guessRemainingMs
      };
    }

    function cancelBuzz() {
      if (state.phase !== 'buzzed' && state.phase !== 'armed') {
        return { ok: false, error: 'Aucun buzzer actif à annuler.' };
      }
      state.roundId += 1;
      state.buzzQueue = [];
      state.winner = null;
      state.lastResult = null;
      const now = Date.now();
      state.armedAt = now;
      state.guessStartedAt = now;
      state.guessEndsAt = now + state.guessRemainingMs;
      state.phase = 'armed';
      if (state.currentAudioUrl) {
        state.audioNonce += 1;
        state.audio = {
          status: 'playing',
          mode: 'guess',
          resume: true,
          url: state.currentAudioUrl,
          startSec: 0,
          maxSec: 30,
          startedAt: now,
          nonce: state.audioNonce
        };
      }
      return { ok: true, guessRemainingMs: state.guessRemainingMs };
    }

    function timeoutRound() {
      if (state.phase !== 'armed') {
        return { ok: false };
      }
      state.phase = 'waiting';
      state.roundTimedOut = true;
      state.guessEndsAt = null;
      state.guessRemainingMs = 0;
      if (state.currentAudioUrl) {
        state.audioNonce += 1;
        state.audio = {
          status: 'paused',
          url: state.currentAudioUrl,
          nonce: state.audioNonce
        };
      }
      return { ok: true };
    }

    function buildBuzzEntry(player, ts, deltaMs, includeAudio = false) {
      const team = state.teamMode ? getTeamById(player.teamId) : null;
      return {
        playerId: player.id,
        pseudo: player.pseudo,
        color: team ? team.color : player.color,
        teamId: team ? team.id : null,
        teamName: team ? team.name : null,
        teamEmblem: team ? team.emblem : null,
        buzzerStyle: player.buzzerStyle,
        buzzerSound: player.buzzerSound,
        buzzerCustomAudio: includeAudio ? player.buzzerCustomAudio : null,
        buzzedAt: ts,
        deltaMs
      };
    }

    function buzz({ playerId, roundId, now } = {}) {
      const player = state.players.get(playerId);
      if (!player) {
        return { ok: false, error: 'Joueur introuvable.' };
      }
      if (state.phase !== 'armed' && state.phase !== 'buzzed') {
        return { ok: false, error: 'Le buzzer est fermé.' };
      }
      if (roundId !== undefined && roundId !== null && Number(roundId) !== state.roundId) {
        return { ok: false, error: 'Manche expirée.' };
      }
      if (state.lockedPlayerIds.includes(playerId)) {
        return { ok: false, error: 'Tu es bloqué pour ce rebond.' };
      }
      if (state.buzzQueue.some((item) => item.playerId === playerId)) {
        return { ok: false, error: 'Tu as déjà buzzé.' };
      }

      const ts = typeof now === 'number' ? now : Date.now();

      if (state.buzzQueue.length === 0) {
        const entry = buildBuzzEntry(player, ts, 0, true);
        state.buzzQueue.push({ ...entry, buzzerCustomAudio: null });
        state.winner = { ...entry };
        state.phase = 'buzzed';
        const elapsed = state.guessStartedAt ? Math.max(0, Date.now() - state.guessStartedAt) : 0;
        state.guessRemainingMs = Math.max(1000, state.guessRemainingMs - elapsed);
        state.guessEndsAt = null;
        if (state.currentAudioUrl) {
          state.audioNonce += 1;
          state.audio = {
            status: 'paused',
            url: state.currentAudioUrl,
            nonce: state.audioNonce
          };
        }
        return { ok: true, isFirst: true, entry };
      }

      const firstTs = state.buzzQueue[0].buzzedAt;
      const deltaMs = Math.max(1, ts - firstTs);
      const entry = buildBuzzEntry(player, ts, deltaMs, false);
      state.buzzQueue.push(entry);
      return { ok: true, isFirst: false, entry };
    }

    function judgeAnswer({ correct } = {}) {
      if (state.phase !== 'buzzed' || !state.winner) {
        return { ok: false, error: 'Aucun joueur à valider.' };
      }
      const player = state.players.get(state.winner.playerId);
      if (!player) {
        return { ok: false, error: 'Joueur introuvable.' };
      }

      const team = state.teamMode ? getTeamById(player.teamId) : null;

      if (correct) {
        player.score += 1;
        if (state.autoRevealOnCorrect && state.currentTrack) {
          state.revealedTrack = state.currentTrack;
          state.revealedCover = state.currentCover;
        }
        const now = Date.now();
        state.celebrationStartedAt = now;
        state.celebrationEndsAt = now + state.celebrationDurationMs;
        if (state.currentAudioUrl) {
          state.audioNonce += 1;
          state.audio = {
            status: 'playing',
            mode: 'celebrate',
            resume: false,
            url: state.currentAudioUrl,
            startSec: 8,
            maxSec: 20,
            startedAt: now,
            nonce: state.audioNonce
          };
        }
        state.lastResult = {
          playerId: player.id,
          pseudo: player.pseudo,
          color: team ? team.color : player.color,
          teamId: team ? team.id : null,
          teamName: team ? team.name : null,
          teamEmblem: team ? team.emblem : null,
          correct: true,
          points: 1,
          trackLabel: state.revealedTrack,
          trackCover: state.revealedCover
        };
      } else {
        if (!state.lockedPlayerIds.includes(player.id)) {
          state.lockedPlayerIds.push(player.id);
        }
        state.lastResult = {
          playerId: player.id,
          pseudo: player.pseudo,
          color: team ? team.color : player.color,
          teamId: team ? team.id : null,
          teamName: team ? team.name : null,
          teamEmblem: team ? team.emblem : null,
          correct: false,
          points: 0,
          trackLabel: null,
          trackCover: null
        };
      }

      state.phase = 'result';
      return { ok: true, result: { ...state.lastResult } };
    }

    function skipRound({ reveal = false } = {}) {
      if (reveal && state.currentTrack) {
        state.revealedTrack = state.currentTrack;
        state.revealedCover = state.currentCover;
      }
      state.countdownEndsAt = null;
      state.guessStartedAt = null;
      state.guessEndsAt = null;
      state.roundTimedOut = false;
      state.celebrationStartedAt = null;
      state.celebrationEndsAt = null;
      state.buzzQueue = [];
      state.winner = null;
      state.lastResult = null;
      state.lockedPlayerIds = [];
      state.phase = 'waiting';
      state.audioNonce += 1;
      state.audio = { status: 'stopped', nonce: state.audioNonce };
      return { ok: true };
    }

    function setCurrentTrack(trackLabel, trackCover, audioUrl) {
      state.currentTrack = typeof trackLabel === 'string' ? trackLabel.trim() : '';
      if (trackCover !== undefined) {
        state.currentCover = typeof trackCover === 'string' && trackCover ? trackCover : null;
      }
      if (audioUrl !== undefined) {
        state.currentAudioUrl = typeof audioUrl === 'string' && audioUrl ? audioUrl : null;
      }
      return { ok: true };
    }

    function revealTrack(trackLabel, trackCover) {
      const label = typeof trackLabel === 'string' && trackLabel.trim()
        ? trackLabel.trim()
        : state.currentTrack;
      if (!label) {
        return { ok: false, error: 'Aucun titre à révéler.' };
      }
      state.revealedTrack = label;
      state.revealedCover = (typeof trackCover === 'string' && trackCover) || state.currentCover;
      if (state.lastResult) {
        state.lastResult.trackLabel = label;
        state.lastResult.trackCover = state.revealedCover;
      }
      return { ok: true, revealedTrack: label, revealedCover: state.revealedCover };
    }

    function adjustScore(playerId, delta) {
      const p = state.players.get(playerId);
      if (!p) return { ok: false, error: 'Joueur introuvable.' };
      const amount = Number(delta) || 0;
      p.score = Math.max(0, p.score + amount);
      return { ok: true, score: p.score };
    }

    function kickPlayer(playerId) {
      if (!state.players.has(playerId)) {
        return { ok: false, error: 'Joueur introuvable.' };
      }
      state.players.delete(playerId);
      state.buzzQueue = state.buzzQueue.filter((item) => item.playerId !== playerId);
      state.lockedPlayerIds = state.lockedPlayerIds.filter((id) => id !== playerId);
      if (state.winner && state.winner.playerId === playerId) {
        state.winner = state.buzzQueue[0] ? { ...state.buzzQueue[0] } : null;
        if (!state.winner && state.phase === 'buzzed') {
          state.phase = 'armed';
        }
      }
      return { ok: true };
    }

    function finishGame() {
      state.phase = 'finished';
      state.countdownEndsAt = null;
      state.audioNonce += 1;
      state.audio = { status: 'stopped', nonce: state.audioNonce };
      return { ok: true };
    }

    function resetGame({ keepPlayers = true } = {}) {
      state.phase = 'lobby';
      state.round = 0;
      state.roundId += 1;
      state.buzzQueue = [];
      state.winner = null;
      state.lockedPlayerIds = [];
      state.lastResult = null;
      state.currentTrack = '';
      state.currentCover = null;
      state.currentAudioUrl = null;
      state.revealedTrack = null;
      state.revealedCover = null;
      state.countdownEndsAt = null;
      state.guessStartedAt = null;
      state.guessEndsAt = null;
      state.roundTimedOut = false;
      state.celebrationStartedAt = null;
      state.celebrationEndsAt = null;
      state.audioNonce += 1;
      state.audio = null;
      state.armedAt = null;

      if (keepPlayers) {
        for (const p of state.players.values()) {
          p.score = 0;
        }
      } else {
        state.players.clear();
      }
      return { ok: true };
    }

    function getSortedPlayers() {
      return Array.from(state.players.values())
        .map((p) => {
          const team = state.teamMode ? getTeamById(p.teamId) : null;
          return {
            id: p.id,
            pseudo: p.pseudo,
            score: p.score,
            connected: p.connected,
            color: p.color,
            teamId: p.teamId,
            teamName: team ? team.name : null,
            teamColor: team ? team.color : null,
            teamEmblem: team ? team.emblem : null,
            buzzerStyle: p.buzzerStyle,
            buzzerSound: p.buzzerSound,
            joinedAt: p.joinedAt
          };
        })
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return a.joinedAt - b.joinedAt;
        });
    }

    function getTeamStandings() {
      const playersList = getSortedPlayers();
      return state.teams
        .map((team) => {
          const members = playersList.filter((p) => p.teamId === team.id);
          const score = members.reduce((sum, p) => sum + p.score, 0);
          return {
            id: team.id,
            name: team.name,
            color: team.color,
            emblem: team.emblem,
            score,
            memberCount: members.length,
            members
          };
        })
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return b.memberCount - a.memberCount;
        });
    }

    function getPublicSnapshot() {
      return {
        serverNow: Date.now(),
        phase: state.phase,
        round: state.round,
        roundId: state.roundId,
        countdownEndsAt: state.countdownEndsAt,
        guessDurationMs: state.guessDurationMs,
        guessRemainingMs: state.guessRemainingMs,
        guessEndsAt: state.guessEndsAt,
        roundTimedOut: state.roundTimedOut,
        celebrationDurationMs: state.celebrationDurationMs,
        celebrationEndsAt: state.celebrationEndsAt,
        audio: state.audio ? { ...state.audio } : null,
        teamMode: state.teamMode,
        teamAssignment: state.teamAssignment,
        teams: state.teams.map((t) => ({ ...t })),
        teamStandings: state.teamMode ? getTeamStandings() : [],
        players: getSortedPlayers(),
        buzzQueue: state.buzzQueue.map((item) => ({ ...item })),
        winner: state.winner ? { ...state.winner } : null,
        lockedPlayerIds: [...state.lockedPlayerIds],
        lastResult: state.lastResult ? { ...state.lastResult } : null,
        revealedTrack: state.revealedTrack,
        revealedCover: state.revealedCover
      };
    }

    function getAdminSnapshot() {
      return {
        ...getPublicSnapshot(),
        currentTrack: state.currentTrack,
        currentCover: state.currentCover,
        autoRevealOnCorrect: state.autoRevealOnCorrect
      };
    }

    return {
      state,
      joinPlayer,
      setPlayerPrefs,
      configureTeams,
      shufflePlayersIntoTeams,
      setConnected,
      startGame,
      startCountdown,
      armBuzzer,
      cancelBuzz,
      timeoutRound,
      buzz,
      judgeAnswer,
      skipRound,
      setCurrentTrack,
      revealTrack,
      adjustScore,
      kickPlayer,
      finishGame,
      resetGame,
      getPublicSnapshot,
      getAdminSnapshot
    };
  }

  return {
    createGame,
    AVATAR_COLORS,
    BUZZER_STYLES,
    BUZZER_SOUND_IDS,
    DEFAULT_TEAMS
  };
}));
