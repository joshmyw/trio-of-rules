/**
 * Browser WebSocket client for Trio of Rules multiplayer rooms.
 * Zero external dependencies; wraps native WebSocket.
 */
export function createNetClient({
  url,
  onRoomState,
  onGameState,
  onPing,
  onRoomClosed,
  onPlayerLeft,
  onError,
  onStatus,
} = {}) {
  let socket = null;
  let clientId = null;
  let connected = false;

  function resolveWsUrl() {
    if (url) return url;
    if (typeof globalThis.location === 'object' && globalThis.location?.host) {
      const protocol = globalThis.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${protocol}//${globalThis.location.host}/ws`;
    }
    return 'ws://localhost:8787/ws';
  }

  function emitStatus(status) {
    if (typeof onStatus === 'function') {
      onStatus(status);
    }
  }

  function send(payload) {
    if (!socket || socket.readyState !== 1) {
      if (typeof onError === 'function') {
        onError({
          type: 'error',
          code: 'NOT_CONNECTED',
          message: 'WebSocket is not connected.',
        });
      }
      return false;
    }
    socket.send(JSON.stringify(payload));
    return true;
  }

  function connect() {
    if (socket && (socket.readyState === 0 || socket.readyState === 1)) {
      return socket;
    }

    const WsCtor = globalThis.WebSocket;
    if (typeof WsCtor !== 'function') {
      if (typeof onError === 'function') {
        onError({
          type: 'error',
          code: 'NO_WEBSOCKET',
          message: 'WebSocket is not available in this environment.',
        });
      }
      return null;
    }

    emitStatus('connecting');
    const ws = new WsCtor(resolveWsUrl());
    socket = ws;

    ws.addEventListener('open', () => {
      if (socket !== ws) return;
      connected = true;
      emitStatus('connected');
    });

    ws.addEventListener('message', (event) => {
      if (socket !== ws) return;
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (!msg || typeof msg !== 'object') return;

      switch (msg.type) {
        case 'welcome':
          clientId = msg.clientId || null;
          break;
        case 'room_state':
          if (typeof onRoomState === 'function') {
            onRoomState(msg.room);
          }
          break;
        case 'game_state':
          if (typeof onGameState === 'function') {
            onGameState(msg.state, Array.isArray(msg.events) ? msg.events : []);
          }
          break;
        case 'ping':
          if (typeof onPing === 'function') {
            onPing(msg);
          }
          break;
        case 'room_closed':
          if (typeof onRoomClosed === 'function') {
            onRoomClosed(msg);
          }
          break;
        case 'player_left':
          if (typeof onPlayerLeft === 'function') {
            onPlayerLeft(msg);
          }
          break;
        case 'error':
          if (typeof onError === 'function') {
            onError(msg);
          }
          break;
        default:
          break;
      }
    });

    ws.addEventListener('error', () => {
      if (socket !== ws) return;
      if (typeof onError === 'function') {
        onError({
          type: 'error',
          code: 'WS_ERROR',
          message: 'WebSocket connection error.',
        });
      }
    });

    ws.addEventListener('close', () => {
      if (socket !== ws) return;
      connected = false;
      clientId = null;
      socket = null;
      emitStatus('disconnected');
    });

    return ws;
  }

  function disconnect() {
    if (!socket) return;
    const ws = socket;
    socket = null;
    connected = false;
    clientId = null;
    try {
      ws.close(1000, 'Client disconnect');
    } catch {
      // ignore
    }
    emitStatus('disconnected');
  }

  function isConnected() {
    return Boolean(connected && socket && socket.readyState === 1);
  }

  function getClientId() {
    return clientId;
  }

  function createRoom(mode = 'coop', name = '', seed) {
    const payload = { type: 'create_room', mode };
    if (name) payload.name = name;
    if (seed !== undefined) payload.seed = seed;
    return send(payload);
  }

  function joinRoom(code, name = '') {
    const payload = { type: 'join_room', code: String(code || '').trim().toUpperCase() };
    if (name) payload.name = name;
    return send(payload);
  }

  function claimSeat(seat) {
    return send({ type: 'claim_seat', seat });
  }

  function startMatch() {
    return send({ type: 'start_match' });
  }

  function playCard(handIndex, targetHeroId, heroId) {
    const payload = { type: 'play_card', handIndex };
    if (targetHeroId !== undefined && targetHeroId !== null) {
      payload.targetHeroId = targetHeroId;
    }
    if (heroId !== undefined && heroId !== null) {
      payload.heroId = heroId;
    }
    return send(payload);
  }

  function setReady(heroId, ready = true) {
    return send({ type: 'set_ready', heroId, ready: Boolean(ready) });
  }

  function endTurn() {
    return send({ type: 'end_turn' });
  }

  function commitBossIntent(intentId, targetHeroId) {
    const payload = { type: 'boss_intent', intentId };
    if (targetHeroId !== undefined && targetHeroId !== null) {
      payload.targetHeroId = targetHeroId;
    }
    return send(payload);
  }

  function sendPing(pingKey, heroId) {
    const payload = { type: 'ping', pingKey };
    if (heroId !== undefined && heroId !== null) {
      payload.heroId = heroId;
    }
    return send(payload);
  }

  function rematch() {
    return send({ type: 'rematch' });
  }

  function leaveRoom() {
    return send({ type: 'leave_room' });
  }

  function dissolveRoom() {
    return send({ type: 'dissolve_room' });
  }

  function takeoverAndResume() {
    return send({ type: 'takeover_and_resume' });
  }

  return {
    connect,
    disconnect,
    isConnected,
    getClientId,
    createRoom,
    joinRoom,
    claimSeat,
    startMatch,
    playCard,
    setReady,
    endTurn,
    commitBossIntent,
    sendPing,
    rematch,
    leaveRoom,
    dissolveRoom,
    takeoverAndResume,
  };
}
