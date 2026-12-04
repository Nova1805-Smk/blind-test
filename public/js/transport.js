(function (root) {
  'use strict';

  const PEER_CDN = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';

  function getParams() {
    return new URLSearchParams(root.location.search);
  }

  function normalizeBaseUrl(raw) {
    if (!raw) return '';
    return raw.trim().replace(/\/+$/, '');
  }

  function detectMode() {
    const params = getParams();
    const serverParam = normalizeBaseUrl(params.get('server'));
    const modeParam = params.get('mode');
    const roomParam = params.get('room');

    if (serverParam) {
      return { mode: 'server', serverUrl: serverParam, roomCode: '' };
    }
    if (modeParam === 'p2p' || roomParam) {
      return {
        mode: 'p2p',
        serverUrl: '',
        roomCode: (roomParam || 'ANNIV').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12) || 'ANNIV'
      };
    }

    const host = root.location.hostname || '';
    const isLocalHost =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('192.168.') ||
      host.startsWith('10.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);

    if (host.endsWith('github.io') || root.location.protocol === 'file:') {
      return { mode: 'p2p', serverUrl: '', roomCode: 'ANNIV' };
    }

    if (isLocalHost || root.location.protocol === 'http:' || root.location.protocol === 'https:') {
      return { mode: 'server', serverUrl: '', roomCode: '' };
    }

    return { mode: 'p2p', serverUrl: '', roomCode: 'ANNIV' };
  }

  function loadPeerJs() {
    if (root.Peer) return Promise.resolve(root.Peer);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(`script[src="${PEER_CDN}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(root.Peer));
        existing.addEventListener('error', () => reject(new Error('Impossible de charger PeerJS')));
        return;
      }
      const script = document.createElement('script');
      script.src = PEER_CDN;
      script.async = true;
      script.onload = () => resolve(root.Peer);
      script.onerror = () => reject(new Error('Impossible de charger PeerJS (vérifie ta connexion internet)'));
      document.head.appendChild(script);
    });
  }

  // ==================== SERVER TRANSPORT (HTTP + SSE) ====================
  function createServerTransport(config) {
    const base = config.serverUrl;
    let eventSource = null;
    let onStateCb = () => {};
    let onStatusCb = () => {};

    async function postJson(path, body, pin) {
      const headers = { 'Content-Type': 'application/json' };
      if (pin) headers['X-Admin-Pin'] = pin;

      const res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body || {})
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'Réponse invalide' }));
      if (!res.ok && data.ok !== false) {
        data.ok = false;
      }
      data.httpStatus = res.status;
      return data;
    }

    function connectStream({ role, playerId, pin }) {
      disconnect();
      const q = new URLSearchParams();
      q.set('role', role || 'player');
      if (playerId) q.set('playerId', playerId);
      if (pin) q.set('pin', pin);

      onStatusCb('connecting');
      eventSource = new EventSource(`${base}/api/events?${q.toString()}`);

      eventSource.onopen = () => {
        onStatusCb('connected');
      };

      eventSource.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'state' && msg.state) {
            onStateCb(msg.state);
          }
        } catch {
          // ignore malformed event
        }
      };

      eventSource.onerror = () => {
        onStatusCb('reconnecting');
      };
    }

    function disconnect() {
      if (eventSource) {
        eventSource.close();
        eventSource = null;
      }
    }

    return {
      mode: 'server',
      serverUrl: base,
      onState(cb) {
        onStateCb = cb;
      },
      onStatus(cb) {
        onStatusCb = cb;
      },
      connectPlayerStream(playerId) {
        connectStream({ role: 'player', playerId });
      },
      connectAdminStream(pin) {
        connectStream({ role: 'admin', pin });
      },
      async getServerInfo() {
        try {
          const res = await fetch(`${base}/api/info`);
          return await res.json();
        } catch {
          return { ok: false, lanUrls: [] };
        }
      },
      async getPublicState() {
        try {
          const res = await fetch(`${base}/api/state`);
          return await res.json();
        } catch {
          return { ok: false };
        }
      },
      async join({ playerId, pseudo, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio }) {
        return postJson('/api/join', {
          playerId, pseudo, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio
        });
      },
      async updatePrefs({ playerId, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio }) {
        return postJson('/api/prefs', {
          playerId, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio
        });
      },
      async buzz({ playerId, roundId }) {
        return postJson('/api/buzz', { playerId, roundId });
      },
      async verifyAdminPin(pin) {
        return postJson('/api/admin/auth', { pin }, pin);
      },
      async adminAction(pin, action, payload = {}) {
        return postJson('/api/admin/action', { pin, action, ...payload }, pin);
      },
      disconnect
    };
  }

  // ==================== P2P TRANSPORT (PEERJS / GITHUB PAGES) ====================
  function createP2PTransport(config) {
    let roomCode = config.roomCode || 'ANNIV';
    let peer = null;
    let hostConn = null;
    const clientConns = new Map(); // conn -> { playerId }
    const pendingReqs = new Map();
    let reqCounter = 0;
    let game = null;
    let broadcastCh = null;
    let p2pCountdownTimer = null;
    let p2pGuessTimer = null;
    let reconnectTimer = null;
    let destroyedManually = false;
    let lastJoinPayload = null;
    let onStateCb = () => {};
    let onStatusCb = () => {};

    function clearReconnectTimer() {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function clearP2PCountdown() {
      if (p2pCountdownTimer) {
        clearTimeout(p2pCountdownTimer);
        p2pCountdownTimer = null;
      }
    }

    function clearP2PGuessTimer() {
      if (p2pGuessTimer) {
        clearTimeout(p2pGuessTimer);
        p2pGuessTimer = null;
      }
    }

    function scheduleP2PGuessTimeout(ms) {
      clearP2PGuessTimer();
      const waitMs = Math.max(500, Number(ms) || 30000);
      p2pGuessTimer = setTimeout(() => {
        p2pGuessTimer = null;
        if (game && game.state.phase === 'armed') {
          const res = game.timeoutRound();
          if (res.ok) broadcastP2PState();
        }
      }, waitMs);
    }

    function peerIdForRoom(code) {
      return `bt-anniv-${code.toUpperCase()}`;
    }

    function openBroadcast(code) {
      if (broadcastCh) broadcastCh.close();
      if (typeof root.BroadcastChannel !== 'undefined') {
        broadcastCh = new BroadcastChannel(`bt-display-${code.toUpperCase()}`);
      }
    }

    function broadcastP2PState() {
      if (!game) return;
      const publicSnap = game.getPublicSnapshot();
      const adminSnap = game.getAdminSnapshot();

      onStateCb(adminSnap);

      if (broadcastCh) {
        broadcastCh.postMessage({ type: 'state', state: publicSnap });
      }

      for (const conn of clientConns.keys()) {
        if (conn.open) {
          conn.send({ type: 'state', state: publicSnap });
        }
      }
    }

    function handleIncomingAdminMessage(conn, data) {
      if (!data || !game) return;
      const meta = clientConns.get(conn) || {};

      if (data.type === 'join') {
        const result = game.joinPlayer({
          playerId: data.playerId,
          pseudo: data.pseudo,
          teamId: data.teamId,
          buzzerStyle: data.buzzerStyle,
          buzzerSound: data.buzzerSound,
          buzzerCustomAudio: data.buzzerCustomAudio
        });
        if (result.ok) {
          meta.playerId = result.player.id;
          clientConns.set(conn, meta);
          conn.send({
            type: 'ack',
            reqId: data.reqId,
            payload: { ...result, state: game.getPublicSnapshot() }
          });
          broadcastP2PState();
        } else {
          conn.send({ type: 'ack', reqId: data.reqId, payload: result });
        }
        return;
      }

      if (data.type === 'prefs') {
        const result = game.setPlayerPrefs(data.playerId, {
          teamId: data.teamId,
          buzzerStyle: data.buzzerStyle,
          buzzerSound: data.buzzerSound,
          buzzerCustomAudio: data.buzzerCustomAudio
        });
        conn.send({
          type: 'ack',
          reqId: data.reqId,
          payload: { ...result, state: game.getPublicSnapshot() }
        });
        if (result.ok) {
          broadcastP2PState();
        }
        return;
      }

      if (data.type === 'buzz') {
        const result = game.buzz({
          playerId: data.playerId,
          roundId: data.roundId
        });
        if (result.ok && result.isFirst) {
          clearP2PGuessTimer();
        }
        conn.send({
          type: 'ack',
          reqId: data.reqId,
          payload: { ...result, state: game.getPublicSnapshot() }
        });
        if (result.ok) {
          broadcastP2PState();
        }
      }
    }

    async function startAdminHost(newRoomCode) {
      if (newRoomCode) {
        roomCode = newRoomCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12) || 'ANNIV';
      }
      disconnect();
      onStatusCb('connecting');

      const PeerClass = await loadPeerJs();
      game = root.BlindTestEngine.createGame();
      openBroadcast(roomCode);

      return new Promise((resolve, reject) => {
        const id = peerIdForRoom(roomCode);
        peer = new PeerClass(id, {
          debug: 1,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' }
            ]
          }
        });

        let settled = false;

        peer.on('open', () => {
          settled = true;
          onStatusCb('connected', roomCode);
          onStateCb(game.getAdminSnapshot());
          resolve({ ok: true, roomCode });
        });

        peer.on('connection', (conn) => {
          clientConns.set(conn, { playerId: null });
          conn.on('open', () => {
            conn.send({ type: 'state', state: game.getPublicSnapshot() });
          });
          conn.on('data', (msg) => handleIncomingAdminMessage(conn, msg));
          conn.on('close', () => {
            const meta = clientConns.get(conn);
            clientConns.delete(conn);
            if (meta && meta.playerId) {
              const stillThere = Array.from(clientConns.values()).some((m) => m.playerId === meta.playerId);
              if (!stillThere && game.setConnected(meta.playerId, false)) {
                broadcastP2PState();
              }
            }
          });
        });

        peer.on('error', (err) => {
          const msg =
            err.type === 'unavailable-id'
              ? `La salle "${roomCode}" est déjà ouverte ailleurs. Change de code salle.`
              : `Erreur P2P : ${err.message || err.type}`;
          onStatusCb('error', msg);
          if (!settled) {
            settled = true;
            reject(new Error(msg));
          }
        });

        peer.on('disconnected', () => {
          onStatusCb('reconnecting');
          try {
            peer.reconnect();
          } catch {
            // ignore
          }
        });
      });
    }

    async function connectToHost(targetRoomCode) {
      if (targetRoomCode) {
        roomCode = targetRoomCode.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 12) || 'ANNIV';
      }
      disconnect();
      destroyedManually = false;
      onStatusCb('connecting');

      // Also listen to local BroadcastChannel if same-PC TV display
      openBroadcast(roomCode);
      if (broadcastCh) {
        broadcastCh.onmessage = (ev) => {
          if (ev.data && ev.data.type === 'state') {
            onStatusCb('connected');
            onStateCb(ev.data.state);
          }
        };
      }

      const PeerClass = await loadPeerJs();

      function attachHostConn() {
        if (destroyedManually || !peer || peer.destroyed) return;
        if (hostConn && hostConn.open) return;

        hostConn = peer.connect(peerIdForRoom(roomCode), { reliable: true });

        hostConn.on('open', () => {
          clearReconnectTimer();
          onStatusCb('connected');
          if (lastJoinPayload) {
            sendRequest('join', lastJoinPayload).catch(() => {});
          }
        });

        hostConn.on('data', (msg) => {
          if (!msg) return;
          if (msg.type === 'state' && msg.state) {
            onStateCb(msg.state);
          } else if (msg.type === 'ack' && pendingReqs.has(msg.reqId)) {
            const p = pendingReqs.get(msg.reqId);
            pendingReqs.delete(msg.reqId);
            clearTimeout(p.timer);
            p.resolve(msg.payload);
          }
        });

        hostConn.on('close', () => {
          if (destroyedManually) return;
          onStatusCb('reconnecting');
          clearReconnectTimer();
          reconnectTimer = setTimeout(attachHostConn, 2000);
        });

        hostConn.on('error', () => {
          if (destroyedManually) return;
          clearReconnectTimer();
          reconnectTimer = setTimeout(attachHostConn, 2500);
        });
      }

      if (typeof document !== 'undefined' && !connectToHost._visBound) {
        connectToHost._visBound = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && !destroyedManually && peer && !peer.destroyed) {
            if (peer.disconnected) {
              try { peer.reconnect(); } catch {}
            }
            if (!hostConn || !hostConn.open) {
              attachHostConn();
            }
          }
        });
      }

      return new Promise((resolve, reject) => {
        peer = new PeerClass(undefined, {
          debug: 1,
          config: {
            iceServers: [
              { urls: 'stun:stun.l.google.com:19302' },
              { urls: 'stun:stun1.l.google.com:19302' }
            ]
          }
        });

        let settled = false;
        const timeout = setTimeout(() => {
          if (!settled) {
            settled = true;
            onStatusCb('error', `Salle "${roomCode}" introuvable. Vérifie que l'admin a bien ouvert sa page.`);
            reject(new Error('Délai dépassé'));
          }
        }, 12000);

        peer.on('open', () => {
          attachHostConn();
          const waitOpen = setInterval(() => {
            if (hostConn && hostConn.open) {
              clearInterval(waitOpen);
              clearTimeout(timeout);
              if (!settled) {
                settled = true;
                resolve({ ok: true });
              }
            }
          }, 80);
          setTimeout(() => clearInterval(waitOpen), 12500);
        });

        peer.on('error', (err) => {
          clearTimeout(timeout);
          const msg =
            err.type === 'peer-unavailable'
              ? `Salle "${roomCode}" introuvable. L'admin doit ouvrir sa page d'abord.`
              : `Erreur P2P : ${err.message || err.type}`;
          onStatusCb('error', msg);
          if (!settled) {
            settled = true;
            reject(new Error(msg));
          }
        });
      });
    }

    function sendRequest(type, payload) {
      return new Promise((resolve) => {
        if (!hostConn || !hostConn.open) {
          resolve({ ok: false, error: 'Non connecté à l’admin.' });
          return;
        }
        const reqId = ++reqCounter;
        const timer = setTimeout(() => {
          pendingReqs.delete(reqId);
          resolve({ ok: false, error: 'Pas de réponse de l’admin.' });
        }, 6000);

        pendingReqs.set(reqId, { resolve, timer });
        hostConn.send({ type, reqId, ...payload });
      });
    }

    function disconnect() {
      destroyedManually = true;
      clearReconnectTimer();
      for (const p of pendingReqs.values()) {
        clearTimeout(p.timer);
      }
      pendingReqs.clear();
      clientConns.clear();
      if (hostConn) {
        try { hostConn.close(); } catch {}
        hostConn = null;
      }
      if (peer) {
        try { peer.destroy(); } catch {}
        peer = null;
      }
      if (broadcastCh) {
        broadcastCh.close();
        broadcastCh = null;
      }
    }

    return {
      mode: 'p2p',
      getRoomCode() {
        return roomCode;
      },
      onState(cb) {
        onStateCb = cb;
      },
      onStatus(cb) {
        onStatusCb = cb;
      },
      startAdminHost,
      connectToHost,
      async join({ playerId, pseudo, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio, room }) {
        if (room && (!hostConn || !hostConn.open || room.toUpperCase() !== roomCode)) {
          await connectToHost(room);
        }
        const res = await sendRequest('join', {
          playerId, pseudo, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio
        });
        if (res && res.ok && res.player) {
          lastJoinPayload = {
            playerId: res.player.id,
            pseudo: res.player.pseudo,
            teamId: res.player.teamId,
            buzzerStyle: res.player.buzzerStyle,
            buzzerSound: res.player.buzzerSound
          };
        }
        return res;
      },
      async updatePrefs({ playerId, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio }) {
        return sendRequest('prefs', {
          playerId, teamId, buzzerStyle, buzzerSound, buzzerCustomAudio
        });
      },
      async buzz({ playerId, roundId }) {
        return sendRequest('buzz', { playerId, roundId });
      },
      async adminAction(_pin, action, payload = {}) {
        if (!game) return { ok: false, error: 'Hôte P2P non initialisé.' };
        let result;
        switch (action) {
          case 'start':
            clearP2PCountdown();
            clearP2PGuessTimer();
            result = game.startGame();
            break;
          case 'countdown': {
            clearP2PCountdown();
            clearP2PGuessTimer();
            const sec = Math.max(1, Math.min(10, Number(payload.countdownSec) || 5));
            result = game.startCountdown({
              trackLabel: payload.trackLabel,
              trackCover: payload.trackCover,
              audioUrl: payload.audioUrl,
              countdownSec: sec
            });
            if (result.ok) {
              p2pCountdownTimer = setTimeout(() => {
                p2pCountdownTimer = null;
                if (game && game.state.phase === 'countdown') {
                  const armedRes = game.armBuzzer();
                  if (armedRes.ok) scheduleP2PGuessTimeout(armedRes.guessRemainingMs);
                  broadcastP2PState();
                }
              }, sec * 1000);
            }
            break;
          }
          case 'arm':
            clearP2PCountdown();
            result = game.armBuzzer({
              rebound: Boolean(payload.rebound),
              trackLabel: payload.trackLabel,
              trackCover: payload.trackCover,
              audioUrl: payload.audioUrl
            });
            if (result.ok) scheduleP2PGuessTimeout(result.guessRemainingMs);
            break;
          case 'judge':
            clearP2PGuessTimer();
            result = game.judgeAnswer({ correct: Boolean(payload.correct) });
            break;
          case 'cancelBuzz':
            result = game.cancelBuzz();
            if (result.ok) scheduleP2PGuessTimeout(result.guessRemainingMs);
            break;
          case 'skip':
            clearP2PCountdown();
            clearP2PGuessTimer();
            result = game.skipRound({ reveal: Boolean(payload.reveal) });
            break;
          case 'setTrack':
            result = game.setCurrentTrack(payload.trackLabel, payload.trackCover, payload.audioUrl);
            break;
          case 'reveal':
            result = game.revealTrack(payload.trackLabel, payload.trackCover);
            break;
          case 'adjustScore':
            result = game.adjustScore(payload.playerId, payload.delta);
            break;
          case 'kick':
            result = game.kickPlayer(payload.playerId);
            break;
          case 'configureTeams':
            result = game.configureTeams({
              enabled: payload.enabled,
              assignment: payload.assignment,
              teams: payload.teams
            });
            break;
          case 'shuffleTeams':
            result = game.shufflePlayersIntoTeams();
            break;
          case 'setPlayerTeam':
            result = game.setPlayerPrefs(payload.playerId, { teamId: payload.teamId });
            break;
          case 'finish':
            clearP2PCountdown();
            clearP2PGuessTimer();
            result = game.finishGame();
            break;
          case 'reset':
            clearP2PCountdown();
            clearP2PGuessTimer();
            result = game.resetGame({ keepPlayers: payload.keepPlayers !== false });
            break;
          default:
            return { ok: false, error: 'Action inconnue.' };
        }
        if (result.ok) {
          broadcastP2PState();
        }
        return { ...result, state: game.getAdminSnapshot() };
      },
      disconnect
    };
  }

  function createTransport() {
    const cfg = detectMode();
    return cfg.mode === 'p2p' ? createP2PTransport(cfg) : createServerTransport(cfg);
  }

  root.BlindTestTransport = {
    detectMode,
    createTransport
  };
}(window));
