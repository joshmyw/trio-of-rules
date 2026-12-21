import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startServer } from './index.mjs';
import { createNetClient } from '../game/src/net/client.js';

function createTestSocket(url) {
  const queue = [];
  const waiters = [];
  let clientId = null;

  const ws = new WebSocket(url);

  const openPromise = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', (err) => reject(err), { once: true });
  });

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.type === 'welcome') {
      clientId = msg.clientId;
    }
    for (let i = 0; i < waiters.length; i++) {
      if (waiters[i].predicate(msg)) {
        const waiter = waiters.splice(i, 1)[0];
        clearTimeout(waiter.timer);
        waiter.resolve(msg);
        return;
      }
    }
    queue.push(msg);
  });

  function waitFor(predicate, timeoutMs = 4000) {
    for (let i = 0; i < queue.length; i++) {
      if (predicate(queue[i])) {
        return Promise.resolve(queue.splice(i, 1)[0]);
      }
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = waiters.findIndex((w) => w.resolve === resolve);
        if (idx >= 0) waiters.splice(idx, 1);
        reject(new Error(`Timed out waiting for WebSocket message (${timeoutMs}ms)`));
      }, timeoutMs);
      waiters.push({ predicate, resolve, reject, timer });
    });
  }

  function send(obj) {
    ws.send(JSON.stringify(obj));
  }

  async function close() {
    if (ws.readyState === WebSocket.CLOSED) return;
    await new Promise((resolve) => {
      ws.addEventListener('close', () => resolve(), { once: true });
      ws.close();
    });
  }

  return {
    ws,
    openPromise,
    waitFor,
    send,
    close,
    get clientId() {
      return clientId;
    },
  };
}

async function connectClient(wsUrl) {
  const c = createTestSocket(wsUrl);
  await c.openPromise;
  const welcome = await c.waitFor((m) => m.type === 'welcome');
  assert.ok(welcome.clientId);
  return c;
}

describe('Trio of Rules Multiplayer Server', () => {
  let srv;
  let baseUrl;
  let wsUrl;

  before(async () => {
    srv = await startServer({ port: 0, host: '127.0.0.1' });
    baseUrl = `http://127.0.0.1:${srv.port}`;
    wsUrl = `ws://127.0.0.1:${srv.port}/ws`;
  });

  after(async () => {
    if (srv) {
      await srv.close();
    }
  });

  it('serves static game files and blocks path traversal', async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/html/);
    const html = await res.text();
    assert.ok(html.length > 50);

    const rawStatus = (rawPath) =>
      new Promise((resolve, reject) => {
        const req = http.get(
          { hostname: '127.0.0.1', port: srv.port, path: rawPath },
          (resp) => {
            resp.resume();
            resolve(resp.statusCode);
          }
        );
        req.on('error', reject);
      });

    assert.equal(await rawStatus('/../server/index.mjs'), 403);
    assert.equal(await rawStatus('/%2e%2e/server/index.mjs'), 403);
  });

  it('supports room creation, joining, multi-seat claiming, and unauthorized rejection', async () => {
    const p1 = await connectClient(wsUrl);
    const p2 = await connectClient(wsUrl);

    try {
      p1.send({ type: 'create_room', mode: 'coop', name: 'Alice', seed: 1989 });
      const created = await p1.waitFor((m) => m.type === 'room_state');
      const code = created.room.code;
      assert.equal(created.room.mode, 'coop');
      assert.equal(created.room.hostId, p1.clientId);
      assert.equal(created.room.phase, 'lobby');

      p2.send({ type: 'join_room', code, name: 'Bob' });
      const p2Joined = await p2.waitFor((m) => m.type === 'room_state');
      assert.equal(p2Joined.room.players.length, 2);
      await p1.waitFor((m) => m.type === 'room_state' && m.room.players.length === 2);

      // Non-host cannot start match
      p2.send({ type: 'start_match' });
      const notHostErr = await p2.waitFor((m) => m.type === 'error');
      assert.equal(notHostErr.code, 'NOT_HOST');

      // Host cannot start with unclaimed seats
      p1.send({ type: 'start_match' });
      const incompleteErr = await p1.waitFor((m) => m.type === 'error');
      assert.equal(incompleteErr.code, 'SEATS_INCOMPLETE');

      // P1 claims warden & mender (2P covering 3 heroes), P2 claims striker
      p1.send({ type: 'claim_seat', seat: 'warden' });
      await p1.waitFor((m) => m.type === 'room_state' && m.room.seats.warden === p1.clientId);

      // P2 tries to claim already-taken warden seat
      p2.send({ type: 'claim_seat', seat: 'warden' });
      const takenErr = await p2.waitFor((m) => m.type === 'error');
      assert.equal(takenErr.code, 'SEAT_TAKEN');

      // P1 toggles warden off then back on
      p1.send({ type: 'claim_seat', seat: 'warden' });
      await p1.waitFor((m) => m.type === 'room_state' && m.room.seats.warden === null);
      p1.send({ type: 'claim_seat', seat: 'warden' });
      await p1.waitFor((m) => m.type === 'room_state' && m.room.seats.warden === p1.clientId);
    } finally {
      await p1.close();
      await p2.close();
    }
  });

  it('runs a full Co-op match flow with seat checks, pings, ready resolution, and disconnect reclaim', async () => {
    const p1 = await connectClient(wsUrl);
    const p2 = await connectClient(wsUrl);

    try {
      p1.send({ type: 'create_room', mode: 'coop', name: 'Host', seed: 2025 });
      const { room } = await p1.waitFor((m) => m.type === 'room_state');

      p2.send({ type: 'join_room', code: room.code, name: 'Ally' });
      await p2.waitFor((m) => m.type === 'room_state');

      // P1 claims warden + mender; P2 claims striker
      p1.send({ type: 'claim_seat', seat: 'warden' });
      p1.send({ type: 'claim_seat', seat: 'mender' });
      p2.send({ type: 'claim_seat', seat: 'striker' });

      await p1.waitFor(
        (m) =>
          m.type === 'room_state' &&
          m.room.seats.warden === p1.clientId &&
          m.room.seats.mender === p1.clientId &&
          m.room.seats.striker === p2.clientId
      );

      p1.send({ type: 'start_match' });
      const gs1 = await p1.waitFor((m) => m.type === 'game_state');
      const gs2 = await p2.waitFor((m) => m.type === 'game_state');

      assert.equal(gs1.state.mode, 'coop');
      assert.equal(gs1.state.turn, 1);
      assert.equal(gs2.state.turn, 1);

      const wardenHero = gs1.state.heroes.find((h) => h.id === 'warden');
      const strikerHero = gs2.state.heroes.find((h) => h.id === 'striker');
      assert.ok(wardenHero.hand && wardenHero.hand.length > 0);
      assert.ok(strikerHero.hand && strikerHero.hand.length > 0);

      // P2 tries to play Warden's card -> rejected
      p2.send({ type: 'play_card', handIndex: 0, heroId: 'warden' });
      const unauth = await p2.waitFor((m) => m.type === 'error');
      assert.equal(unauth.code, 'UNAUTHORIZED_SEAT');

      // P1 plays a playable Warden card
      const wardenCardIdx = wardenHero.hand.findIndex((c) => c.cost <= wardenHero.energy);
      assert.ok(wardenCardIdx >= 0);
      p1.send({ type: 'play_card', handIndex: wardenCardIdx, heroId: 'warden' });
      const afterWardenPlay = await p1.waitFor(
        (m) => m.type === 'game_state' && m.state.metrics.cardsPlayed >= 1
      );
      assert.ok(afterWardenPlay.state.metrics.cardsPlayed >= 1);

      // P2 sends tactical ping -> both receive
      p2.send({ type: 'ping', heroId: 'striker', pingKey: 'break' });
      const ping1 = await p1.waitFor((m) => m.type === 'ping');
      const ping2 = await p2.waitFor((m) => m.type === 'ping');
      assert.equal(ping1.pingKey, 'break');
      assert.equal(ping1.heroId, 'striker');
      assert.equal(ping2.fromClientId, p2.clientId);

      // Ready all 3 living heroes -> auto-resolves turn to turn 2
      p1.send({ type: 'set_ready', heroId: 'warden', ready: true });
      p1.send({ type: 'set_ready', heroId: 'mender', ready: true });
      p2.send({ type: 'set_ready', heroId: 'striker', ready: true });

      const turn2 = await p1.waitFor((m) => m.type === 'game_state' && m.state.turn === 2);
      assert.equal(turn2.state.turn, 2);

      // P2 disconnects -> Co-op match auto-pauses, blocks plays, and host can take over & resume
      await p2.close();
      const leftNotice = await p1.waitFor((m) => m.type === 'player_left');
      assert.equal(leftNotice.roomPaused, true);
      const afterDisc = await p1.waitFor(
        (m) =>
          m.type === 'room_state' &&
          m.room.paused === true &&
          m.room.players.some((p) => p.clientId === p2.clientId && p.connected === false)
      );
      assert.equal(afterDisc.room.paused, true);

      // Gameplay actions are rejected while paused
      p1.send({ type: 'play_card', handIndex: 0, heroId: 'warden' });
      const pausedErr = await p1.waitFor((m) => m.type === 'error');
      assert.equal(pausedErr.code, 'ROOM_PAUSED');

      // Host takes over disconnected seat and resumes
      p1.send({ type: 'takeover_and_resume' });
      const resumed = await p1.waitFor(
        (m) =>
          m.type === 'room_state' &&
          m.room.paused === false &&
          m.room.seats.striker === p1.clientId
      );
      assert.equal(resumed.room.paused, false);
      assert.equal(resumed.room.seats.striker, p1.clientId);
    } finally {
      await p1.close();
      await p2.close();
    }
  });

  it('runs a Party vs Boss match flow with boss_plan, party_act, seat validation, and rematch', async () => {
    const partyClient = await connectClient(wsUrl);
    const bossClient = await connectClient(wsUrl);

    try {
      partyClient.send({ type: 'create_room', mode: 'vs_boss', name: 'Heroes', seed: 3000 });
      const { room } = await partyClient.waitFor((m) => m.type === 'room_state');

      bossClient.send({ type: 'join_room', code: room.code, name: 'Overlord' });
      await bossClient.waitFor((m) => m.type === 'room_state');

      partyClient.send({ type: 'claim_seat', seat: 'party' });
      bossClient.send({ type: 'claim_seat', seat: 'boss' });

      await partyClient.waitFor(
        (m) =>
          m.type === 'room_state' &&
          m.room.seats.party === partyClient.clientId &&
          m.room.seats.boss === bossClient.clientId
      );

      partyClient.send({ type: 'start_match' });
      const initial = await bossClient.waitFor((m) => m.type === 'game_state');
      assert.equal(initial.state.mode, 'vs_boss');
      assert.equal(initial.state.turnPhase, 'boss_plan');
      assert.equal(initial.state.boss.intent, null);
      assert.ok(
        Array.isArray(initial.state.boss.availableIntents) &&
          initial.state.boss.availableIntents.length > 0
      );

      const chosenIntent = initial.state.boss.availableIntents.find((i) => !i.cooldown);
      assert.ok(chosenIntent);

      // Party client cannot commit boss intent
      partyClient.send({ type: 'boss_intent', intentId: chosenIntent.id, targetHeroId: 'warden' });
      const partyBossErr = await partyClient.waitFor((m) => m.type === 'error');
      assert.equal(partyBossErr.code, 'UNAUTHORIZED_SEAT');

      // Boss client commits intent -> switches to party_act
      bossClient.send({ type: 'boss_intent', intentId: chosenIntent.id, targetHeroId: 'warden' });
      const partyActState = await partyClient.waitFor(
        (m) => m.type === 'game_state' && m.state.turnPhase === 'party_act'
      );
      assert.equal(partyActState.state.boss.intent.id, chosenIntent.id);

      // Boss client cannot play hero cards
      bossClient.send({ type: 'play_card', handIndex: 0 });
      const bossPlayErr = await bossClient.waitFor((m) => m.type === 'error');
      assert.equal(bossPlayErr.code, 'UNAUTHORIZED_SEAT');

      // Party plays a playable card and ends turn -> returns to boss_plan on turn 2
      const playableIdx = partyActState.state.hand.findIndex(
        (c) => c.cost <= partyActState.state.energy
      );
      assert.ok(playableIdx >= 0);
      partyClient.send({ type: 'play_card', handIndex: playableIdx });
      await partyClient.waitFor(
        (m) => m.type === 'game_state' && m.state.metrics.cardsPlayed >= 1
      );

      partyClient.send({ type: 'end_turn' });
      const nextTurn = await bossClient.waitFor(
        (m) => m.type === 'game_state' && m.state.turn === 2 && m.state.turnPhase === 'boss_plan'
      );
      assert.equal(nextTurn.state.turn, 2);

      // Host triggers rematch -> seed increments and resets to turn 1
      partyClient.send({ type: 'rematch' });
      const rematchRoom = await partyClient.waitFor(
        (m) => m.type === 'room_state' && m.room.seed === 3001
      );
      assert.equal(rematchRoom.room.seed, 3001);
      const rematchGame = await partyClient.waitFor(
        (m) => m.type === 'game_state' && m.state.seed === 3001 && m.state.turn === 1
      );
      assert.equal(rematchGame.state.turnPhase, 'boss_plan');
    } finally {
      await partyClient.close();
      await bossClient.close();
    }
  });

  it('works end-to-end with game/src/net/client.js createNetClient', async () => {
    let latestRoom = null;
    let statusHistory = [];

    const roomReady = new Promise((resolve) => {
      const client = createNetClient({
        url: wsUrl,
        onStatus(status) {
          statusHistory.push(status);
          if (status === 'connected') {
            client.createRoom('coop', 'BrowserTest', 4242);
          }
        },
        onRoomState(room) {
          latestRoom = room;
          resolve(client);
        },
      });
      client.connect();
    });

    const client = await roomReady;
    assert.ok(client.isConnected());
    assert.ok(client.getClientId());
    assert.equal(latestRoom.mode, 'coop');
    assert.equal(latestRoom.seed, 4242);
    assert.ok(statusHistory.includes('connected'));

    client.disconnect();
    assert.equal(client.isConnected(), false);
  });

  it('dissolves room with room_closed when host leaves lobby or opponent leaves Party vs Boss', async () => {
    const host = await connectClient(wsUrl);
    const guest = await connectClient(wsUrl);
    try {
      // 1. Host leaves lobby -> guest receives room_closed (host_left)
      host.send({ type: 'create_room', mode: 'coop', name: 'HostA' });
      const { room } = await host.waitFor((m) => m.type === 'room_state');
      guest.send({ type: 'join_room', code: room.code, name: 'GuestB' });
      await guest.waitFor((m) => m.type === 'room_state');

      host.send({ type: 'leave_room' });
      const closedLobby = await guest.waitFor((m) => m.type === 'room_closed');
      assert.equal(closedLobby.reason, 'host_left');
      assert.equal(closedLobby.actorName, 'HostA');

      // 2. Party vs Boss mid-match non-host disconnect -> host receives room_closed (opponent_left)
      host.send({ type: 'create_room', mode: 'vs_boss', name: 'HostA', seed: 5000 });
      const vsRoom = (
        await host.waitFor((m) => m.type === 'room_state' && m.room.mode === 'vs_boss')
      ).room;
      guest.send({ type: 'join_room', code: vsRoom.code, name: 'BossB' });
      await guest.waitFor((m) => m.type === 'room_state' && m.room.code === vsRoom.code);

      host.send({ type: 'claim_seat', seat: 'party' });
      guest.send({ type: 'claim_seat', seat: 'boss' });
      await host.waitFor(
        (m) =>
          m.type === 'room_state' &&
          m.room.code === vsRoom.code &&
          m.room.seats.party &&
          m.room.seats.boss
      );
      host.send({ type: 'start_match' });
      await guest.waitFor((m) => m.type === 'game_state');

      await guest.close();
      const closedVs = await host.waitFor((m) => m.type === 'room_closed');
      assert.equal(closedVs.reason, 'opponent_left');
      assert.equal(closedVs.actorName, 'BossB');
    } finally {
      await host.close();
      await guest.close();
    }
  });

  it('serves /health with security headers and rejects oversized WS payloads (> 16 KiB)', async () => {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(healthRes.headers.get('content-security-policy')?.includes("default-src 'self'"));
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(typeof healthJson.rooms, 'number');

    // Oversized WS payload should close the abusing socket cleanly without crashing server
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    const closed = new Promise((resolve) => {
      ws.addEventListener('close', (ev) => resolve(ev.code), { once: true });
    });
    ws.send('x'.repeat(20 * 1024));
    const closeCode = await closed;
    assert.ok(closeCode === 1009 || closeCode === 1006);

    // Server remains healthy after rejecting oversized payload
    const afterRes = await fetch(`${baseUrl}/health`);
    assert.equal(afterRes.status, 200);
  });
});
