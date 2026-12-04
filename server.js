const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { URL } = require('node:url');
const BlindTestEngine = require('./public/js/engine.js');

const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

function getLanUrls(port) {
  const interfaces = os.networkInterfaces();
  const urls = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${port}`);
      }
    }
  }
  return urls;
}

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Pin');
}

function sendJson(res, statusCode, data) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function createServer(options = {}) {
  const adminPin = String(
    options.pin || process.env.ADMIN_PIN || Math.floor(1000 + Math.random() * 9000)
  );
  const game = BlindTestEngine.createGame();
  const clients = new Set(); // { res, role, playerId }
  let countdownTimer = null;
  let guessTimer = null;

  function clearCountdownTimer() {
    if (countdownTimer) {
      clearTimeout(countdownTimer);
      countdownTimer = null;
    }
  }

  function clearGuessTimer() {
    if (guessTimer) {
      clearTimeout(guessTimer);
      guessTimer = null;
    }
  }

  function scheduleGuessTimeout(ms) {
    clearGuessTimer();
    const waitMs = Math.max(500, Number(ms) || 30000);
    guessTimer = setTimeout(() => {
      guessTimer = null;
      if (game.state.phase === 'armed') {
        const res = game.timeoutRound();
        if (res.ok) broadcastState();
      }
    }, waitMs);
  }

  function broadcastState() {
    const publicPayload = `data: ${JSON.stringify({ type: 'state', state: game.getPublicSnapshot() })}\n\n`;
    const adminPayload = `data: ${JSON.stringify({ type: 'state', state: game.getAdminSnapshot() })}\n\n`;

    for (const client of clients) {
      try {
        client.res.write(client.role === 'admin' ? adminPayload : publicPayload);
      } catch {
        clients.delete(client);
      }
    }
  }

  function isAuthorizedAdmin(req, urlObj, bodyPin) {
    const supplied =
      req.headers['x-admin-pin'] ||
      bodyPin ||
      urlObj.searchParams.get('pin') ||
      '';
    return String(supplied) === adminPin;
  }

  function serveStatic(req, res, pathname) {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    let relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    if (relPath === 'admin') relPath = 'admin.html';
    if (relPath === 'display' || relPath === 'tv') relPath = 'display.html';

    const resolved = path.resolve(PUBLIC_DIR, relPath);
    if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== PUBLIC_DIR) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.readFile(resolved, (err, content) => {
      if (err) {
        res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(err.code === 'ENOENT' ? 'Not found' : 'Internal error');
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      setCorsHeaders(res);
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(content);
    });
  }

  const server = http.createServer(async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (req.method === 'OPTIONS') {
      setCorsHeaders(res);
      res.writeHead(204);
      res.end();
      return;
    }

    // SSE stream
    if (req.method === 'GET' && pathname === '/api/events') {
      const requestedRole = urlObj.searchParams.get('role') === 'admin' ? 'admin' : 'player';
      const playerId = urlObj.searchParams.get('playerId') || null;

      if (requestedRole === 'admin' && !isAuthorizedAdmin(req, urlObj)) {
        sendJson(res, 401, { ok: false, error: 'Code PIN admin invalide.' });
        return;
      }

      setCorsHeaders(res);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive'
      });
      res.write('retry: 1500\n\n');

      const client = { res, role: requestedRole, playerId };
      clients.add(client);

      if (playerId) {
        if (game.setConnected(playerId, true)) {
          broadcastState();
        }
      }

      const initialSnapshot =
        requestedRole === 'admin' ? game.getAdminSnapshot() : game.getPublicSnapshot();
      res.write(`data: ${JSON.stringify({ type: 'state', state: initialSnapshot })}\n\n`);

      req.on('close', () => {
        clients.delete(client);
        if (playerId) {
          // Only mark disconnected if no other SSE stream holds this playerId
          const stillConnected = Array.from(clients).some((c) => c.playerId === playerId);
          if (!stillConnected && game.setConnected(playerId, false)) {
            broadcastState();
          }
        }
      });
      return;
    }

    // Server info (LAN URLs for QR code)
    if (req.method === 'GET' && pathname === '/api/info') {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : (options.port || 3000);
      sendJson(res, 200, {
        ok: true,
        port,
        lanUrls: getLanUrls(port),
        playerCount: game.state.players.size
      });
      return;
    }

    // Deezer playlist proxy (resolves short links & CORS in server mode)
    if (req.method === 'GET' && pathname === '/api/deezer/playlist') {
      const rawUrl = urlObj.searchParams.get('url') || urlObj.searchParams.get('id') || '';
      try {
        let playlistId = (/playlist\/(\d+)/.exec(rawUrl) || /^(\d+)$/.exec(rawUrl.trim()) || [])[1];
        if (!playlistId && /^https?:\/\/(link\.deezer\.com|dzr\.page\.link|deezer\.page\.link)\//i.test(rawUrl)) {
          const redirectRes = await fetch(rawUrl, { method: 'GET', redirect: 'follow' });
          let resolved = redirectRes.url;
          try {
            resolved = decodeURIComponent(resolved);
          } catch {
            // keep raw
          }
          playlistId = (/playlist\/(\d+)/.exec(resolved) || [])[1];
        }
        if (!playlistId) {
          sendJson(res, 400, { ok: false, error: 'Lien ou ID de playlist Deezer invalide.' });
          return;
        }
        const dzRes = await fetch(`https://api.deezer.com/playlist/${playlistId}`);
        const dzData = await dzRes.json();
        if (dzData.error) {
          sendJson(res, 400, { ok: false, error: dzData.error.message || 'Playlist inaccessible.' });
          return;
        }
        sendJson(res, 200, { ok: true, playlist: dzData });
      } catch (err) {
        sendJson(res, 502, { ok: false, error: 'Impossible de joindre Deezer : ' + err.message });
      }
      return;
    }

    // Public state snapshot (fallback polling / initial check)
    if (req.method === 'GET' && pathname === '/api/state') {
      sendJson(res, 200, { ok: true, state: game.getPublicSnapshot() });
      return;
    }

    // Player join / reconnect
    if (req.method === 'POST' && pathname === '/api/join') {
      try {
        const body = await readJsonBody(req, 512 * 1024);
        const result = game.joinPlayer({
          playerId: body.playerId,
          pseudo: body.pseudo,
          teamId: body.teamId,
          buzzerStyle: body.buzzerStyle,
          buzzerSound: body.buzzerSound,
          buzzerCustomAudio: body.buzzerCustomAudio
        });
        if (!result.ok) {
          sendJson(res, 400, result);
          return;
        }
        broadcastState();
        sendJson(res, 200, {
          ok: true,
          player: result.player,
          reconnected: result.reconnected,
          state: game.getPublicSnapshot()
        });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    // Player update team / buzzer style / sound
    if (req.method === 'POST' && pathname === '/api/prefs') {
      try {
        const body = await readJsonBody(req, 512 * 1024);
        const result = game.setPlayerPrefs(body.playerId, {
          teamId: body.teamId,
          buzzerStyle: body.buzzerStyle,
          buzzerSound: body.buzzerSound,
          buzzerCustomAudio: body.buzzerCustomAudio
        });
        if (!result.ok) {
          sendJson(res, 400, result);
          return;
        }
        broadcastState();
        sendJson(res, 200, { ...result, state: game.getPublicSnapshot() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    // Player buzz
    if (req.method === 'POST' && pathname === '/api/buzz') {
      try {
        const body = await readJsonBody(req);
        const result = game.buzz({
          playerId: body.playerId,
          roundId: body.roundId
        });
        if (!result.ok) {
          sendJson(res, 409, { ...result, state: game.getPublicSnapshot() });
          return;
        }
        if (result.isFirst) {
          clearGuessTimer();
        }
        broadcastState();
        sendJson(res, 200, { ...result, state: game.getPublicSnapshot() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    // Admin auth check
    if (req.method === 'POST' && pathname === '/api/admin/auth') {
      try {
        const body = await readJsonBody(req);
        if (!isAuthorizedAdmin(req, urlObj, body.pin)) {
          sendJson(res, 401, { ok: false, error: 'Code PIN incorrect.' });
          return;
        }
        sendJson(res, 200, { ok: true, state: game.getAdminSnapshot() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    // Admin game control actions
    if (req.method === 'POST' && pathname === '/api/admin/action') {
      try {
        const body = await readJsonBody(req);
        if (!isAuthorizedAdmin(req, urlObj, body.pin)) {
          sendJson(res, 401, { ok: false, error: 'Code PIN admin requis.' });
          return;
        }

        let result;
        switch (body.action) {
          case 'start':
            clearCountdownTimer();
            clearGuessTimer();
            result = game.startGame();
            break;
          case 'countdown': {
            clearCountdownTimer();
            clearGuessTimer();
            const sec = Math.max(1, Math.min(10, Number(body.countdownSec) || 5));
            result = game.startCountdown({
              trackLabel: body.trackLabel,
              trackCover: body.trackCover,
              audioUrl: body.audioUrl,
              countdownSec: sec
            });
            if (result.ok) {
              countdownTimer = setTimeout(() => {
                countdownTimer = null;
                if (game.state.phase === 'countdown') {
                  const armedRes = game.armBuzzer();
                  if (armedRes.ok) scheduleGuessTimeout(armedRes.guessRemainingMs);
                  broadcastState();
                }
              }, sec * 1000);
            }
            break;
          }
          case 'arm':
            clearCountdownTimer();
            result = game.armBuzzer({
              rebound: Boolean(body.rebound),
              trackLabel: body.trackLabel,
              trackCover: body.trackCover,
              audioUrl: body.audioUrl
            });
            if (result.ok) scheduleGuessTimeout(result.guessRemainingMs);
            break;
          case 'judge':
            clearGuessTimer();
            result = game.judgeAnswer({ correct: Boolean(body.correct) });
            break;
          case 'cancelBuzz':
            result = game.cancelBuzz();
            if (result.ok) scheduleGuessTimeout(result.guessRemainingMs);
            break;
          case 'skip':
            clearCountdownTimer();
            clearGuessTimer();
            result = game.skipRound({ reveal: Boolean(body.reveal) });
            break;
          case 'setTrack':
            result = game.setCurrentTrack(body.trackLabel, body.trackCover, body.audioUrl);
            break;
          case 'reveal':
            result = game.revealTrack(body.trackLabel, body.trackCover);
            break;
          case 'adjustScore':
            result = game.adjustScore(body.playerId, body.delta);
            break;
          case 'kick':
            result = game.kickPlayer(body.playerId);
            break;
          case 'configureTeams':
            result = game.configureTeams({
              enabled: body.enabled,
              assignment: body.assignment,
              teams: body.teams
            });
            break;
          case 'shuffleTeams':
            result = game.shufflePlayersIntoTeams();
            break;
          case 'setPlayerTeam':
            result = game.setPlayerPrefs(body.playerId, { teamId: body.teamId });
            break;
          case 'finish':
            clearCountdownTimer();
            clearGuessTimer();
            result = game.finishGame();
            break;
          case 'reset':
            clearCountdownTimer();
            clearGuessTimer();
            result = game.resetGame({ keepPlayers: body.keepPlayers !== false });
            break;
          default:
            sendJson(res, 400, { ok: false, error: 'Action inconnue.' });
            return;
        }

        if (!result.ok) {
          sendJson(res, 400, result);
          return;
        }
        broadcastState();
        sendJson(res, 200, { ...result, state: game.getAdminSnapshot() });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err.message });
      }
      return;
    }

    if (req.method === 'GET') {
      serveStatic(req, res, pathname);
      return;
    }

    res.writeHead(405);
    res.end('Method Not Allowed');
  });

  const keepAliveTimer = setInterval(() => {
    for (const client of clients) {
      try {
        client.res.write(': ping\n\n');
      } catch {
        clients.delete(client);
      }
    }
  }, 15000);
  keepAliveTimer.unref();

  server.on('close', () => {
    clearCountdownTimer();
    clearGuessTimer();
    clearInterval(keepAliveTimer);
    for (const client of clients) {
      try {
        client.res.end();
      } catch {
        // ignore
      }
    }
    clients.clear();
  });

  return { server, game, adminPin, getLanUrls };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const { server, adminPin, getLanUrls } = createServer({ port });

  server.listen(port, '0.0.0.0', () => {
    const lanUrls = getLanUrls(port);
    console.log('');
    console.log('====================================================');
    console.log('  BLIND TEST BUZZER - SERVEUR PRET');
    console.log('====================================================');
    console.log(`  Joueurs (local PC) : http://localhost:${port}`);
    if (lanUrls.length > 0) {
      lanUrls.forEach((url) => {
        console.log(`  Joueurs (Wi-Fi)    : ${url}`);
      });
    }
    console.log(`  Admin              : http://localhost:${port}/admin.html?pin=${adminPin}`);
    console.log(`  Ecran TV / Proj    : http://localhost:${port}/display.html`);
    console.log(`  Code PIN Admin     : ${adminPin}`);
    console.log('====================================================');
    console.log('');
  });
}

module.exports = { createServer };
