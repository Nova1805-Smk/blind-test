const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { EventEmitter } = require('node:events');
const BlindTestEngine = require('../public/js/engine.js');
const { createServer } = require('../server.js');

describe('BlindTestEngine', () => {
  it('handles player join, duplicate pseudo check, and score-preserving reconnect', () => {
    const game = BlindTestEngine.createGame();

    const j1 = game.joinPlayer({ pseudo: '  Anniv  ' });
    assert.equal(j1.ok, true);
    assert.equal(j1.player.pseudo, 'Anniv');

    const dup = game.joinPlayer({ pseudo: 'anniv' });
    assert.equal(dup.ok, false);

    // Give Anniv a point, disconnect, and reclaim
    game.startGame();
    game.armBuzzer();
    game.buzz({ playerId: j1.player.id, roundId: game.state.roundId });
    game.judgeAnswer({ correct: true });
    assert.equal(game.state.players.get(j1.player.id).score, 1);

    game.setConnected(j1.player.id, false);
    const rec = game.joinPlayer({ pseudo: 'Anniv' });
    assert.equal(rec.ok, true);
    assert.equal(rec.reconnected, true);
    assert.equal(rec.player.id, j1.player.id);
    assert.equal(rec.player.score, 1);
  });

  it('locks buzzer to first player, tracks deltaMs for second, and awards +1 / 0', () => {
    const game = BlindTestEngine.createGame();
    const p1 = game.joinPlayer({ pseudo: 'Alice' }).player;
    const p2 = game.joinPlayer({ pseudo: 'Bob' }).player;

    game.startGame();
    const armed = game.armBuzzer({ trackLabel: 'Daft Punk - One More Time' });
    assert.equal(game.state.phase, 'armed');

    // Secret track must not leak in public snapshot
    assert.equal(game.getPublicSnapshot().revealedTrack, null);
    assert.equal('currentTrack' in game.getPublicSnapshot(), false);
    assert.equal(game.getAdminSnapshot().currentTrack, 'Daft Punk - One More Time');

    const b1 = game.buzz({ playerId: p1.id, roundId: armed.roundId, now: 1000 });
    assert.equal(b1.ok, true);
    assert.equal(b1.isFirst, true);
    assert.equal(game.state.phase, 'buzzed');

    const b2 = game.buzz({ playerId: p2.id, roundId: armed.roundId, now: 1042 });
    assert.equal(b2.ok, true);
    assert.equal(b2.isFirst, false);
    assert.equal(b2.entry.deltaMs, 42);

    // Stale roundId rejected
    const stale = game.buzz({ playerId: p2.id, roundId: armed.roundId - 1, now: 1050 });
    assert.equal(stale.ok, false);

    // Judge false -> 0 points and Alice locked for rebound
    const wrong = game.judgeAnswer({ correct: false });
    assert.equal(wrong.ok, true);
    assert.equal(wrong.result.points, 0);
    assert.equal(game.state.players.get(p1.id).score, 0);
    assert.deepEqual(game.state.lockedPlayerIds, [p1.id]);

    // Rebound -> Alice cannot buzz, Bob can buzz and score +1
    const reb = game.armBuzzer({ rebound: true });
    const aliceRebuzz = game.buzz({ playerId: p1.id, roundId: reb.roundId, now: 2000 });
    assert.equal(aliceRebuzz.ok, false);

    const bobRebuzz = game.buzz({ playerId: p2.id, roundId: reb.roundId, now: 2050 });
    assert.equal(bobRebuzz.ok, true);
    assert.equal(bobRebuzz.isFirst, true);

    const right = game.judgeAnswer({ correct: true });
    assert.equal(right.ok, true);
    assert.equal(right.result.points, 1);
    assert.equal(game.state.players.get(p2.id).score, 1);
    assert.equal(game.getPublicSnapshot().revealedTrack, 'Daft Punk - One More Time');
  });

  it('supports score adjustment, kicking players, and resetting game', () => {
    const game = BlindTestEngine.createGame();
    const p1 = game.joinPlayer({ pseudo: 'Clara' }).player;
    game.adjustScore(p1.id, 3);
    assert.equal(game.state.players.get(p1.id).score, 3);
    game.adjustScore(p1.id, -10);
    assert.equal(game.state.players.get(p1.id).score, 0);

    game.finishGame();
    assert.equal(game.state.phase, 'finished');

    game.resetGame({ keepPlayers: true });
    assert.equal(game.state.phase, 'lobby');
    assert.equal(game.state.players.size, 1);

    game.kickPlayer(p1.id);
    assert.equal(game.state.players.size, 0);
  });

  it('supports team mode, custom buzzer style/sound, and team standings', () => {
    const game = BlindTestEngine.createGame();
    game.configureTeams({
      enabled: true,
      teams: [
        { id: 'famiglia', name: 'Les Parrains', color: '#DC2626', emblem: '🌹' },
        { id: 'syndicat', name: 'Le Syndicat', color: '#D4AF37', emblem: '🥃' }
      ]
    });

    const p1 = game.joinPlayer({
      pseudo: 'Anniv',
      teamId: 'famiglia',
      buzzerStyle: 'crimson',
      buzzerSound: 'jazz'
    }).player;
    const p2 = game.joinPlayer({
      pseudo: 'Vito',
      teamId: 'syndicat',
      buzzerStyle: 'gold',
      buzzerSound: 'horn'
    }).player;

    assert.equal(p1.buzzerStyle, 'crimson');
    assert.equal(p1.buzzerSound, 'jazz');
    assert.equal(p1.teamId, 'famiglia');

    game.startGame();
    const armed = game.armBuzzer();
    const buzz = game.buzz({ playerId: p1.id, roundId: armed.roundId, now: 500 });
    assert.equal(buzz.entry.teamName, 'Les Parrains');
    assert.equal(buzz.entry.buzzerSound, 'jazz');

    game.judgeAnswer({ correct: true });
    const snap = game.getPublicSnapshot();
    assert.equal(snap.teamMode, true);
    assert.equal(snap.teamStandings[0].id, 'famiglia');
    assert.equal(snap.teamStandings[0].score, 1);
    assert.equal(snap.teamStandings[1].id, 'syndicat');
    assert.equal(snap.teamStandings[1].score, 0);

    // Switch Vito's team via prefs
    game.setPlayerPrefs(p2.id, { teamId: 'famiglia' });
    assert.equal(game.state.players.get(p2.id).teamId, 'famiglia');

    // Random team assignment & shuffle
    game.configureTeams({ enabled: true, assignment: 'random' });
    assert.equal(game.getPublicSnapshot().teamAssignment, 'random');
    const p3 = game.joinPlayer({ pseudo: 'Lina', teamId: 'famiglia' }).player;
    const p4 = game.joinPlayer({ pseudo: 'Max', teamId: 'famiglia' }).player;
    assert.ok(p3.teamId && p4.teamId);
    game.shufflePlayersIntoTeams();
    const counts = new Map();
    for (const p of game.state.players.values()) {
      counts.set(p.teamId, (counts.get(p.teamId) || 0) + 1);
    }
    assert.equal(counts.get('famiglia'), 2);
    assert.equal(counts.get('syndicat'), 2);
  });

  it('stores custom buzzer audio cleanly and reveals cover only after validation', () => {
    const game = BlindTestEngine.createGame();
    const fakeAudio = 'data:audio/mp3;base64,SUQzBAAAAAA=';
    const p1 = game.joinPlayer({
      pseudo: 'Mimi',
      buzzerSound: 'custom',
      buzzerCustomAudio: fakeAudio
    }).player;

    // Must not expose custom audio in public players array
    const lobbySnap = game.getPublicSnapshot();
    assert.equal('buzzerCustomAudio' in lobbySnap.players[0], false);

    game.startGame();
    const armed = game.armBuzzer({
      trackLabel: 'Daft Punk - Instant Crush',
      trackCover: 'https://cdn-images.dzcdn.net/cover.jpg'
    });
    assert.equal(game.getPublicSnapshot().revealedCover, null);

    const buzzRes = game.buzz({ playerId: p1.id, roundId: armed.roundId, now: 1200 });
    assert.equal(buzzRes.entry.buzzerSound, 'custom');
    assert.equal(buzzRes.entry.buzzerCustomAudio, fakeAudio);

    game.judgeAnswer({ correct: true });
    const postSnap = game.getPublicSnapshot();
    assert.equal(postSnap.revealedTrack, 'Daft Punk - Instant Crush');
    assert.equal(postSnap.revealedCover, 'https://cdn-images.dzcdn.net/cover.jpg');
  });

  it('handles 5-4-3-2-1-GO countdown, synced audio without leaking title, and 15s celebration clip', () => {
    const game = BlindTestEngine.createGame();
    const p1 = game.joinPlayer({ pseudo: 'Soso' }).player;

    const cd = game.startCountdown({
      trackLabel: 'Stromae - Alors on danse',
      trackCover: 'https://cdn-images.dzcdn.net/stromae.jpg',
      audioUrl: 'https://cdnt-preview.dzcdn.net/api/1/1/random-hash.mp3',
      countdownSec: 5
    });
    assert.equal(cd.ok, true);
    assert.equal(game.state.phase, 'countdown');

    const cdSnap = game.getPublicSnapshot();
    assert.equal(cdSnap.revealedTrack, null);
    assert.equal(cdSnap.revealedCover, null);
    assert.equal('currentTrack' in cdSnap, false);
    assert.equal(cdSnap.audio.status, 'ready');
    assert.equal(cdSnap.audio.url, 'https://cdnt-preview.dzcdn.net/api/1/1/random-hash.mp3');

    // Countdown finishes -> buzzer opens & music starts playing
    const armed = game.armBuzzer();
    assert.equal(game.state.phase, 'armed');
    assert.equal(game.getPublicSnapshot().audio.status, 'playing');
    assert.equal(game.getPublicSnapshot().audio.mode, 'guess');
    assert.equal(game.getPublicSnapshot().guessDurationMs, 30000);
    assert.ok(game.getPublicSnapshot().guessEndsAt > Date.now() - 1000);

    // Timeout if nobody buzzes pauses music cleanly
    const toRes = game.timeoutRound();
    assert.equal(toRes.ok, true);
    assert.equal(game.state.phase, 'waiting');
    assert.equal(game.getPublicSnapshot().roundTimedOut, true);
    assert.equal(game.getPublicSnapshot().audio.status, 'paused');

    // Re-arm and buzz -> pauses music
    const armed2 = game.armBuzzer();
    game.buzz({ playerId: p1.id, roundId: armed2.roundId, now: 3000 });
    assert.equal(game.getPublicSnapshot().audio.status, 'paused');

    // Correct answer reveals title + plays 20s celebration clip at peak moment (startSec=8, maxSec=20)
    game.judgeAnswer({ correct: true });
    const resSnap = game.getPublicSnapshot();
    assert.equal(resSnap.revealedTrack, 'Stromae - Alors on danse');
    assert.equal(resSnap.audio.status, 'playing');
    assert.equal(resSnap.audio.mode, 'celebrate');
    assert.equal(resSnap.audio.startSec, 8);
    assert.equal(resSnap.audio.maxSec, 20);
    assert.equal(resSnap.celebrationDurationMs, 20000);
    assert.ok(resSnap.celebrationEndsAt > Date.now() - 1000);
  });
});

describe('HTTP + SSE Server Handler', () => {
  function invokeHandler(server, { method = 'GET', url = '/', headers = {}, body = null }) {
    const handler = server.listeners('request')[0];
    const req = new PassThrough();
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:3000', ...headers };

    const res = new EventEmitter();
    res.headers = {};
    res.statusCode = 200;
    const chunks = [];
    res.setHeader = (k, v) => {
      res.headers[k.toLowerCase()] = v;
    };
    res.writeHead = (code, hdrs = {}) => {
      res.statusCode = code;
      for (const [k, v] of Object.entries(hdrs)) {
        res.headers[k.toLowerCase()] = v;
      }
    };
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      res.emit('chunk', Buffer.concat(chunks).toString('utf8'));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      res.emit('finish');
    };

    const done = new Promise((resolve) => {
      res.once('finish', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({ status: res.statusCode, headers: res.headers, text });
      });
    });

    const waitForChunk = (predicate) => new Promise((resolve) => {
      const current = Buffer.concat(chunks).toString('utf8');
      if (predicate(current)) {
        resolve(current);
        return;
      }
      const onChunk = (txt) => {
        if (predicate(txt)) {
          res.off('chunk', onChunk);
          resolve(txt);
        }
      };
      res.on('chunk', onChunk);
    });

    handler(req, res);
    if (body !== null) {
      req.end(typeof body === 'string' ? body : JSON.stringify(body));
    } else {
      req.end();
    }

    return { req, res, done, waitForChunk };
  }

  async function jsonReq(server, path, method = 'GET', body = null, headers = {}) {
    const { done } = invokeHandler(server, {
      method,
      url: path,
      headers: { 'content-type': 'application/json', ...headers },
      body
    });
    const res = await done;
    return { status: res.status, data: JSON.parse(res.text) };
  }

  it('serves static pages, enforces admin PIN, streams SSE, and executes a full round', async () => {
    const srv = createServer({ port: 3000, pin: '4242' });
    try {
      // Static HTML pages
      const playerHtml = await invokeHandler(srv.server, { url: '/' }).done;
      assert.equal(playerHtml.status, 200);
      assert.match(playerHtml.text, /Entre dans le Cercle/);

      const adminHtml = await invokeHandler(srv.server, { url: '/admin.html' }).done;
      assert.equal(adminHtml.status, 200);

      const displayHtml = await invokeHandler(srv.server, { url: '/display.html' }).done;
      assert.equal(displayHtml.status, 200);

      // Path traversal blocked
      const traversal = await invokeHandler(srv.server, { url: '/..%2fpackage.json' }).done;
      assert.equal(traversal.status, 403);

      // Admin auth check
      const badAuth = await jsonReq(srv.server, '/api/admin/action', 'POST', {
        pin: '0000',
        action: 'start'
      });
      assert.equal(badAuth.status, 401);

      const badSse = await jsonReq(srv.server, '/api/events?role=admin&pin=0000', 'GET');
      assert.equal(badSse.status, 401);

      // Enable Team Mode
      const teamCfg = await jsonReq(srv.server, '/api/admin/action', 'POST', {
        pin: '4242',
        action: 'configureTeams',
        enabled: true
      });
      assert.equal(teamCfg.status, 200);
      assert.equal(teamCfg.data.state.teamMode, true);

      // Players join with custom buzzer & team
      const j1 = await jsonReq(srv.server, '/api/join', 'POST', {
        pseudo: 'Anniv',
        teamId: 'famiglia',
        buzzerStyle: 'crimson',
        buzzerSound: 'jazz'
      });
      assert.equal(j1.status, 200);
      const j2 = await jsonReq(srv.server, '/api/join', 'POST', {
        pseudo: 'Léo',
        teamId: 'syndicat',
        buzzerStyle: 'sapphire',
        buzzerSound: 'snap'
      });
      assert.equal(j2.status, 200);

      // Player updates prefs via /api/prefs
      const prefRes = await jsonReq(srv.server, '/api/prefs', 'POST', {
        playerId: j2.data.player.id,
        teamId: 'cartel'
      });
      assert.equal(prefRes.status, 200);
      assert.equal(prefRes.data.player.teamId, 'cartel');

      // SSE initial push + disconnect cleanup
      const sseStream = invokeHandler(srv.server, {
        url: `/api/events?role=player&playerId=${j1.data.player.id}`
      });
      const sseText = await sseStream.waitForChunk((txt) => txt.includes('data: '));
      assert.match(sseText, /"phase":"lobby"/);
      sseStream.req.emit('close');

      // Admin starts & arms buzzer
      const startRes = await jsonReq(srv.server, '/api/admin/action', 'POST', {
        pin: '4242',
        action: 'start'
      });
      assert.equal(startRes.status, 200);

      const armRes = await jsonReq(srv.server, '/api/admin/action', 'POST', {
        pin: '4242',
        action: 'arm'
      });
      assert.equal(armRes.status, 200);
      const roundId = armRes.data.state.roundId;

      // Players buzz
      const buzz1 = await jsonReq(srv.server, '/api/buzz', 'POST', {
        playerId: j1.data.player.id,
        roundId
      });
      assert.equal(buzz1.status, 200);
      assert.equal(buzz1.data.isFirst, true);

      const buzz2 = await jsonReq(srv.server, '/api/buzz', 'POST', {
        playerId: j2.data.player.id,
        roundId
      });
      assert.equal(buzz2.status, 200);
      assert.equal(buzz2.data.isFirst, false);

      // Admin marks correct (+1)
      const judgeRes = await jsonReq(srv.server, '/api/admin/action', 'POST', {
        pin: '4242',
        action: 'judge',
        correct: true
      });
      assert.equal(judgeRes.status, 200);
      const annivPlayer = judgeRes.data.state.players.find((p) => p.id === j1.data.player.id);
      assert.equal(annivPlayer.score, 1);
    } finally {
      srv.server.close();
    }
  });
});
