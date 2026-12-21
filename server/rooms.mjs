import crypto from 'node:crypto';
import { createBattle } from '../game/src/engine/battle.js';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const COOP_SEATS = ['warden', 'striker', 'mender'];
const VS_BOSS_SEATS = ['party', 'boss'];
const VALID_PINGS = new Set(['counter', 'break', 'heal', 'ready']);
const DEFAULT_SEED = 1989;
const MAX_ROOMS = 200;
const MAX_PLAYERS_PER_ROOM = 6;

function randomId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function generateRoomCode(existingRooms) {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!existingRooms.has(code)) return code;
  }
  return randomId('R').slice(0, 6).toUpperCase();
}

function sanitizeName(name, fallback) {
  const cleaned = String(name ?? '')
    .trim()
    .slice(0, 24);
  return cleaned || fallback;
}

function validSeatsForMode(mode) {
  return mode === 'vs_boss' ? VS_BOSS_SEATS : COOP_SEATS;
}

function createEmptySeats(mode) {
  const seats = {};
  for (const s of validSeatsForMode(mode)) {
    seats[s] = null;
  }
  return seats;
}

export function createRoomManager() {
  const rooms = new Map(); // code -> room
  const clients = new Map(); // clientId -> { clientId, ws, roomCode }

  function send(ws, payload) {
    if (ws && ws.readyState === 1) {
      ws.sendJson(payload);
    }
  }

  function sendError(ws, code, message) {
    send(ws, { type: 'error', code, message });
  }

  function serializeRoom(room) {
    return {
      code: room.code,
      mode: room.mode,
      phase: room.phase,
      paused: Boolean(room.paused),
      pauseReason: room.pauseReason ? { ...room.pauseReason } : null,
      hostId: room.hostId,
      players: room.players.map((p) => ({
        clientId: p.clientId,
        name: p.name,
        connected: p.connected,
      })),
      seats: { ...room.seats },
      seed: room.seed,
    };
  }

  function broadcast(room, payload) {
    for (const player of room.players) {
      if (!player.connected) continue;
      const client = clients.get(player.clientId);
      if (client) {
        send(client.ws, payload);
      }
    }
  }

  function broadcastRoomState(room) {
    broadcast(room, {
      type: 'room_state',
      room: serializeRoom(room),
    });
  }

  function broadcastGameState(room) {
    if (!room.battle) return;
    const state = room.battle.getState();
    broadcast(room, {
      type: 'game_state',
      state,
      events: Array.isArray(state.events) ? state.events : [],
    });
  }

  function getPlayer(room, clientId) {
    return room.players.find((p) => p.clientId === clientId) || null;
  }

  function isPlayerConnected(room, clientId) {
    if (!clientId) return false;
    const player = getPlayer(room, clientId);
    return Boolean(player && player.connected);
  }

  function hasDisconnectedSeat(room) {
    for (const seat of validSeatsForMode(room.mode)) {
      const ownerId = room.seats[seat];
      if (!ownerId || !isPlayerConnected(room, ownerId)) {
        return true;
      }
    }
    return false;
  }

  function allRequiredSeatsClaimed(room) {
    for (const seat of validSeatsForMode(room.mode)) {
      const ownerId = room.seats[seat];
      if (!ownerId || !isPlayerConnected(room, ownerId)) {
        return false;
      }
    }
    return true;
  }

  function syncBattlePhase(room) {
    if (!room.battle) return false;
    const state = room.battle.getState();
    if ((state.status === 'won' || state.status === 'lost') && room.phase !== 'ended') {
      room.phase = 'ended';
      return true;
    }
    return false;
  }

  function dissolveRoom(room, reason, actorName = '') {
    broadcast(room, {
      type: 'room_closed',
      code: room.code,
      reason,
      actorName,
    });
    for (const player of room.players) {
      const member = clients.get(player.clientId);
      if (member && member.roomCode === room.code) {
        member.roomCode = null;
      }
    }
    rooms.delete(room.code);
  }

  function detachClientFromRoom(client) {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    if (!room) return;

    const player = getPlayer(room, client.clientId);
    const playerName = player ? player.name : 'Player';
    const wasHost = room.hostId === client.clientId;
    if (player) {
      player.connected = false;
    }

    const connectedPlayers = room.players.filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      rooms.delete(room.code);
      return;
    }

    // Host leaving dissolves the room immediately in both lobby and playing phases
    if (wasHost && (room.phase === 'lobby' || room.phase === 'playing')) {
      dissolveRoom(room, 'host_left', playerName);
      return;
    }

    if (room.phase === 'playing') {
      // Party vs Boss requires both sides — dissolve immediately if opponent leaves
      if (room.mode === 'vs_boss') {
        dissolveRoom(room, 'opponent_left', playerName);
        return;
      }

      // Co-op non-host disconnect: auto-pause match so host can take over or dissolve
      room.paused = true;
      room.pauseReason = {
        kind: 'player_disconnected',
        playerName,
        disconnectedClientId: client.clientId,
      };
      broadcast(room, {
        type: 'player_left',
        clientId: client.clientId,
        name: playerName,
        roomPaused: true,
      });
      broadcastRoomState(room);
      return;
    }

    // Lobby or ended phase (non-host): free seats and notify remaining players
    if (room.phase === 'lobby') {
      for (const seat of validSeatsForMode(room.mode)) {
        if (room.seats[seat] === client.clientId) {
          room.seats[seat] = null;
        }
      }
    }
    if (wasHost) {
      room.hostId = connectedPlayers[0].clientId;
    }

    broadcast(room, {
      type: 'player_left',
      clientId: client.clientId,
      name: playerName,
      roomPaused: false,
    });
    broadcastRoomState(room);
  }

  function handleCreateRoom(client, msg) {
    const mode = msg.mode === 'vs_boss' ? 'vs_boss' : msg.mode === 'coop' ? 'coop' : null;
    if (!mode) {
      sendError(client.ws, 'INVALID_MODE', "Mode must be 'coop' or 'vs_boss'.");
      return;
    }

    detachClientFromRoom(client);

    if (rooms.size >= MAX_ROOMS) {
      sendError(client.ws, 'SERVER_FULL', 'Server has reached the maximum number of active rooms.');
      return;
    }

    const code = generateRoomCode(rooms);
    const parsedSeed = Number(msg.seed);
    const seed = Number.isFinite(parsedSeed) && msg.seed !== undefined && msg.seed !== ''
      ? Math.trunc(parsedSeed)
      : DEFAULT_SEED;

    const room = {
      code,
      mode,
      phase: 'lobby',
      paused: false,
      pauseReason: null,
      hostId: client.clientId,
      players: [
        {
          clientId: client.clientId,
          name: sanitizeName(msg.name, 'Player 1'),
          connected: true,
        },
      ],
      seats: createEmptySeats(mode),
      seed,
      battle: null,
    };

    rooms.set(code, room);
    client.roomCode = code;
    broadcastRoomState(room);
  }

  function handleJoinRoom(client, msg) {
    const code = String(msg.code ?? '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendError(client.ws, 'ROOM_NOT_FOUND', `Room '${code}' not found.`);
      return;
    }

    if (client.roomCode && client.roomCode !== code) {
      detachClientFromRoom(client);
    }

    let player = getPlayer(room, client.clientId);
    if (!player) {
      if (room.players.filter((p) => p.connected).length >= MAX_PLAYERS_PER_ROOM) {
        sendError(client.ws, 'ROOM_FULL', 'Room is full.');
        return;
      }
      player = {
        clientId: client.clientId,
        name: sanitizeName(msg.name, `Player ${room.players.length + 1}`),
        connected: true,
      };
      room.players.push(player);
    } else {
      player.connected = true;
      if (msg.name) {
        player.name = sanitizeName(msg.name, player.name);
      }
    }

    client.roomCode = code;
    broadcastRoomState(room);

    if (room.battle && (room.phase === 'playing' || room.phase === 'ended')) {
      const state = room.battle.getState();
      send(client.ws, {
        type: 'game_state',
        state,
        events: Array.isArray(state.events) ? state.events : [],
      });
    }
  }

  function requireRoom(client) {
    if (!client.roomCode) {
      sendError(client.ws, 'NOT_IN_ROOM', 'Join or create a room first.');
      return null;
    }
    const room = rooms.get(client.roomCode);
    if (!room) {
      client.roomCode = null;
      sendError(client.ws, 'ROOM_NOT_FOUND', 'Room no longer exists.');
      return null;
    }
    return room;
  }

  function handleClaimSeat(client, msg) {
    const room = requireRoom(client);
    if (!room) return;

    const seat = String(msg.seat ?? '');
    const allowedSeats = validSeatsForMode(room.mode);
    if (!allowedSeats.includes(seat)) {
      sendError(client.ws, 'INVALID_SEAT', `Seat '${seat}' is not valid for mode '${room.mode}'.`);
      return;
    }

    const currentOwner = room.seats[seat];

    // Toggle off if sender already owns this seat (only allowed in lobby)
    if (currentOwner === client.clientId) {
      if (room.phase !== 'lobby') {
        sendError(client.ws, 'MATCH_IN_PROGRESS', 'Cannot unclaim a seat during an active match.');
        return;
      }
      room.seats[seat] = null;
      broadcastRoomState(room);
      return;
    }

    // Seat is open
    if (currentOwner === null) {
      if (room.mode === 'vs_boss' && room.phase === 'lobby') {
        // In vs_boss lobby, switch seats cleanly if the player already holds the other seat
        for (const other of allowedSeats) {
          if (room.seats[other] === client.clientId) {
            room.seats[other] = null;
          }
        }
      }
      room.seats[seat] = client.clientId;
      broadcastRoomState(room);
      return;
    }

    // Seat is held by another player: allow host to reclaim if that player is disconnected
    if (!isPlayerConnected(room, currentOwner)) {
      if (room.hostId === client.clientId || room.phase === 'lobby') {
        room.seats[seat] = client.clientId;
        broadcastRoomState(room);
        return;
      }
    }

    sendError(client.ws, 'SEAT_TAKEN', `Seat '${seat}' is already claimed.`);
  }

  function handleStartMatch(client) {
    const room = requireRoom(client);
    if (!room) return;

    if (room.hostId !== client.clientId) {
      sendError(client.ws, 'NOT_HOST', 'Only the room host can start the match.');
      return;
    }

    if (room.phase === 'playing') {
      sendError(client.ws, 'ALREADY_PLAYING', 'Match is already in progress.');
      return;
    }

    if (!allRequiredSeatsClaimed(room)) {
      sendError(client.ws, 'SEATS_INCOMPLETE', 'All required seats must be claimed before starting.');
      return;
    }

    room.battle = createBattle({ seed: room.seed, mode: room.mode });
    room.phase = 'playing';
    room.paused = false;
    room.pauseReason = null;
    broadcastRoomState(room);
    broadcastGameState(room);
  }

  function handlePlayCard(client, msg) {
    const room = requireRoom(client);
    if (!room) return;

    if (room.phase !== 'playing' || !room.battle) {
      sendError(client.ws, 'NOT_PLAYING', 'Match is not currently active.');
      return;
    }
    if (room.paused) {
      sendError(client.ws, 'ROOM_PAUSED', 'Match is paused because a player disconnected.');
      return;
    }

    const handIndex = Number(msg.handIndex);
    if (!Number.isInteger(handIndex) || handIndex < 0) {
      sendError(client.ws, 'INVALID_ACTION', 'Invalid handIndex.');
      return;
    }

    let ok = false;

    if (room.mode === 'coop') {
      let seatHeroId = msg.heroId ? String(msg.heroId) : null;
      if (seatHeroId) {
        if (!COOP_SEATS.includes(seatHeroId) || room.seats[seatHeroId] !== client.clientId) {
          sendError(client.ws, 'UNAUTHORIZED_SEAT', `You do not control hero seat '${seatHeroId}'.`);
          return;
        }
      } else {
        const owned = COOP_SEATS.filter((h) => room.seats[h] === client.clientId);
        if (owned.length === 1) {
          seatHeroId = owned[0];
        } else if (owned.length === 0) {
          sendError(client.ws, 'UNAUTHORIZED_SEAT', 'You do not control any hero seat.');
          return;
        } else {
          sendError(client.ws, 'HERO_REQUIRED', 'Specify heroId when controlling multiple hero seats.');
          return;
        }
      }

      ok = room.battle.playCard(handIndex, msg.targetHeroId, seatHeroId);
    } else {
      // vs_boss
      if (room.seats.party !== client.clientId) {
        sendError(client.ws, 'UNAUTHORIZED_SEAT', 'Only the Party seat can play hero cards.');
        return;
      }
      ok = room.battle.playCard(handIndex, msg.targetHeroId);
    }

    if (!ok) {
      sendError(client.ws, 'INVALID_ACTION', 'Card cannot be played right now.');
      return;
    }

    if (syncBattlePhase(room)) {
      broadcastRoomState(room);
    }
    broadcastGameState(room);
  }

  function handleSetReady(client, msg) {
    const room = requireRoom(client);
    if (!room) return;

    if (room.phase !== 'playing' || !room.battle) {
      sendError(client.ws, 'NOT_PLAYING', 'Match is not currently active.');
      return;
    }
    if (room.paused) {
      sendError(client.ws, 'ROOM_PAUSED', 'Match is paused because a player disconnected.');
      return;
    }

    if (room.mode !== 'coop') {
      sendError(client.ws, 'INVALID_MODE', 'set_ready is only used in coop mode.');
      return;
    }

    const heroId = String(msg.heroId ?? '');
    if (!COOP_SEATS.includes(heroId) || room.seats[heroId] !== client.clientId) {
      sendError(client.ws, 'UNAUTHORIZED_SEAT', `You do not control hero seat '${heroId}'.`);
      return;
    }

    const ready = msg.ready !== false;
    if (typeof room.battle.setHeroReady !== 'function') {
      sendError(client.ws, 'UNSUPPORTED', 'Engine does not support setHeroReady.');
      return;
    }

    const res = room.battle.setHeroReady(heroId, ready);
    if (!res || res.ok === false) {
      sendError(client.ws, 'INVALID_ACTION', 'Could not update hero ready state.');
      return;
    }

    if (syncBattlePhase(room)) {
      broadcastRoomState(room);
    }
    broadcastGameState(room);
  }

  function handleEndTurn(client) {
    const room = requireRoom(client);
    if (!room) return;

    if (room.phase !== 'playing' || !room.battle) {
      sendError(client.ws, 'NOT_PLAYING', 'Match is not currently active.');
      return;
    }
    if (room.paused) {
      sendError(client.ws, 'ROOM_PAUSED', 'Match is paused because a player disconnected.');
      return;
    }

    if (room.mode === 'vs_boss') {
      if (room.seats.party !== client.clientId) {
        sendError(client.ws, 'UNAUTHORIZED_SEAT', 'Only the Party seat can end the party turn.');
        return;
      }
    } else if (room.mode === 'coop') {
      if (room.hostId !== client.clientId) {
        sendError(client.ws, 'UNAUTHORIZED_SEAT', 'Only the host can force-end a turn in co-op.');
        return;
      }
      if (!hasDisconnectedSeat(room)) {
        sendError(
          client.ws,
          'FORCE_END_NOT_ALLOWED',
          'In co-op, end_turn is only allowed when a seat is disconnected.'
        );
        return;
      }
    }

    const ok = room.battle.endTurn();
    if (!ok) {
      sendError(client.ws, 'INVALID_ACTION', 'Cannot end turn right now.');
      return;
    }

    if (syncBattlePhase(room)) {
      broadcastRoomState(room);
    }
    broadcastGameState(room);
  }

  function handleBossIntent(client, msg) {
    const room = requireRoom(client);
    if (!room) return;

    if (room.phase !== 'playing' || !room.battle) {
      sendError(client.ws, 'NOT_PLAYING', 'Match is not currently active.');
      return;
    }
    if (room.paused) {
      sendError(client.ws, 'ROOM_PAUSED', 'Match is paused because a player disconnected.');
      return;
    }

    if (room.mode !== 'vs_boss') {
      sendError(client.ws, 'INVALID_MODE', 'boss_intent is only used in vs_boss mode.');
      return;
    }

    if (room.seats.boss !== client.clientId) {
      sendError(client.ws, 'UNAUTHORIZED_SEAT', 'Only the Boss seat can commit a boss intent.');
      return;
    }

    if (typeof room.battle.commitBossIntent !== 'function') {
      sendError(client.ws, 'UNSUPPORTED', 'Engine does not support commitBossIntent.');
      return;
    }

    const ok = room.battle.commitBossIntent(msg.intentId, msg.targetHeroId);
    if (!ok) {
      sendError(client.ws, 'INVALID_ACTION', 'Boss intent could not be committed.');
      return;
    }

    broadcastGameState(room);
  }

  function handlePing(client, msg) {
    const room = requireRoom(client);
    if (!room) return;

    const pingKey = String(msg.pingKey ?? '');
    if (!VALID_PINGS.has(pingKey)) {
      sendError(client.ws, 'INVALID_PING', `Invalid pingKey '${pingKey}'.`);
      return;
    }

    const heroId = msg.heroId ? String(msg.heroId) : null;
    broadcast(room, {
      type: 'ping',
      fromClientId: client.clientId,
      heroId,
      pingKey,
    });
  }

  function handleRematch(client) {
    const room = requireRoom(client);
    if (!room) return;

    if (room.hostId !== client.clientId) {
      sendError(client.ws, 'NOT_HOST', 'Only the room host can start a rematch.');
      return;
    }

    if (!allRequiredSeatsClaimed(room)) {
      sendError(client.ws, 'SEATS_INCOMPLETE', 'All required seats must be claimed for a rematch.');
      return;
    }

    room.seed = Number(room.seed) + 1;
    room.battle = createBattle({ seed: room.seed, mode: room.mode });
    room.phase = 'playing';
    room.paused = false;
    room.pauseReason = null;
    broadcastRoomState(room);
    broadcastGameState(room);
  }

  function handleLeaveRoom(client) {
    detachClientFromRoom(client);
  }

  function handleDissolveRoom(client) {
    const room = requireRoom(client);
    if (!room) return;
    if (room.hostId !== client.clientId) {
      sendError(client.ws, 'NOT_HOST', 'Only the room host can dissolve the room.');
      return;
    }
    const host = getPlayer(room, client.clientId);
    dissolveRoom(room, 'host_dissolved', host ? host.name : 'Host');
  }

  function handleTakeoverAndResume(client) {
    const room = requireRoom(client);
    if (!room) return;
    if (room.hostId !== client.clientId) {
      sendError(client.ws, 'NOT_HOST', 'Only the room host can take over disconnected seats.');
      return;
    }
    if (room.mode !== 'coop' || room.phase !== 'playing' || !room.paused) {
      sendError(client.ws, 'INVALID_ACTION', 'Takeover is only available while a co-op match is paused.');
      return;
    }
    for (const seat of COOP_SEATS) {
      const ownerId = room.seats[seat];
      if (!ownerId || !isPlayerConnected(room, ownerId)) {
        room.seats[seat] = room.hostId;
      }
    }
    room.paused = false;
    room.pauseReason = null;
    broadcastRoomState(room);
    broadcastGameState(room);
  }

  function handleMessage(client, raw) {
    let msg;
    try {
      const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw);
      msg = JSON.parse(text);
    } catch {
      sendError(client.ws, 'INVALID_JSON', 'Message must be valid JSON.');
      return;
    }

    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      sendError(client.ws, 'INVALID_MESSAGE', 'Message must include a string type.');
      return;
    }

    switch (msg.type) {
      case 'create_room':
        handleCreateRoom(client, msg);
        break;
      case 'join_room':
        handleJoinRoom(client, msg);
        break;
      case 'claim_seat':
        handleClaimSeat(client, msg);
        break;
      case 'start_match':
        handleStartMatch(client);
        break;
      case 'play_card':
        handlePlayCard(client, msg);
        break;
      case 'set_ready':
        handleSetReady(client, msg);
        break;
      case 'end_turn':
        handleEndTurn(client);
        break;
      case 'boss_intent':
        handleBossIntent(client, msg);
        break;
      case 'ping':
        handlePing(client, msg);
        break;
      case 'rematch':
        handleRematch(client);
        break;
      case 'leave_room':
        handleLeaveRoom(client);
        break;
      case 'dissolve_room':
        handleDissolveRoom(client);
        break;
      case 'takeover_and_resume':
        handleTakeoverAndResume(client);
        break;
      default:
        sendError(client.ws, 'UNKNOWN_TYPE', `Unknown message type '${msg.type}'.`);
        break;
    }
  }

  function handleConnection(ws) {
    const clientId = randomId('p');
    const client = { clientId, ws, roomCode: null };
    clients.set(clientId, client);

    send(ws, { type: 'welcome', clientId });

    ws.on('message', (data) => {
      handleMessage(client, data);
    });

    ws.on('close', () => {
      clients.delete(clientId);
      detachClientFromRoom(client);
    });
  }

  return {
    handleConnection,
    getRoom(code) {
      const room = rooms.get(String(code || '').toUpperCase());
      return room ? serializeRoom(room) : null;
    },
    getRoomCount() {
      return rooms.size;
    },
  };
}
