// Trio of Rules — Main controller, DOM rendering, multiplayer lobby/HUD, audio wiring, keyboard shortcuts, and window.__GA__ API.

import { createBattle } from './engine/battle.js';
import { createScene } from './ui/scene.js';
import { createAudio } from './ui/audio.js';
import { createNetClient } from './net/client.js';
import { t, getLocale, toggleLocale, formatIntent } from './ui/i18n.js';

const HISTORY_KEY = 'trio-of-rules:history';
const COOP_SEATS = ['warden', 'striker', 'mender'];
const VS_BOSS_SEATS = ['party', 'boss'];
const EMPOWERED_BONUS = 15;

const $ = (id) => document.getElementById(id);

const els = {
  screenTitle: $('screen-title'),
  titleCoverImg: $('title-cover-img'),
  battleShell: $('battle-shell'),
  encounterBanner: $('encounter-banner'),
  encounterLabel: $('encounter-label'),
  bossName: $('boss-name'),
  statTurn: $('stat-turn'),
  statDeck: $('stat-deck'),
  statDiscard: $('stat-discard'),
  goalBanner: $('goal-banner'),
  btnLocale: $('btn-locale'),
  btnReadyLocale: $('btn-ready-locale'),
  btnSound: $('btn-sound'),
  btnReadySound: $('btn-ready-sound'),
  btnPause: $('btn-pause'),
  btnHudReset: $('btn-hud-reset'),
  canvas: $('battle-canvas'),
  toast: $('battle-toast'),
  cardPreviewBar: $('card-preview-bar'),
  targetBar: $('target-bar'),
  targetPrompt: $('target-prompt'),
  targetHeroBtns: $('target-hero-btns'),
  btnTargetCancel: $('btn-target-cancel'),
  coopBar: $('coop-bar'),
  coopSeatBar: $('coop-seat-bar'),
  pingBar: $('ping-bar'),
  bossPlanPanel: $('boss-plan-panel'),
  bossPlanTitle: $('boss-plan-title'),
  bossPlanNote: $('boss-plan-note'),
  bossPlanBody: $('boss-plan-body'),
  bossIntentList: $('boss-intent-list'),
  bossTargetRow: $('boss-target-row'),
  bossTargetLabel: $('boss-target-label'),
  bossTargetList: $('boss-target-list'),
  btnBossCommit: $('btn-boss-commit'),
  cardDock: $('card-dock'),
  cardHand: $('card-hand'),
  energyPips: $('energy-pips'),
  energyText: $('energy-text'),
  btnEndTurn: $('btn-end-turn'),
  readySubtitle: $('ready-subtitle'),
  readyTitle: $('ready-title'),
  readyRules: $('ready-rules'),
  btnStart: $('btn-start'),
  btnMultiplayer: $('btn-multiplayer'),
  overlayPause: $('overlay-pause'),
  pauseTitle: $('pause-title'),
  pauseNote: $('pause-note'),
  btnResume: $('btn-resume'),
  btnPauseReset: $('btn-pause-reset'),
  overlayEnd: $('overlay-end'),
  endTitle: $('end-title'),
  endNote: $('end-note'),
  lblMetricCounters: $('lbl-metric-counters'),
  valMetricCounters: $('val-metric-counters'),
  lblMetricArmor: $('lbl-metric-armor'),
  valMetricArmor: $('val-metric-armor'),
  lblMetricCleansed: $('lbl-metric-cleansed'),
  valMetricCleansed: $('val-metric-cleansed'),
  lblMetricTurns: $('lbl-metric-turns'),
  valMetricTurns: $('val-metric-turns'),
  historyTitle: $('history-title'),
  historyList: $('history-list'),
  btnRestart: $('btn-restart'),
  btnEndReset: $('btn-end-reset'),
  overlayLobby: $('overlay-lobby'),
  lobbyTitle: $('lobby-title'),
  lobbyStatus: $('lobby-status'),
  lobbySubtitle: $('lobby-subtitle'),
  lobbyError: $('lobby-error'),
  lobbyEntry: $('lobby-entry'),
  btnCreateCoop: $('btn-create-coop'),
  btnCreateVsBoss: $('btn-create-vs-boss'),
  lobbyCodeInput: $('lobby-code-input'),
  btnJoinRoom: $('btn-join-room'),
  btnLobbyClose: $('btn-lobby-close'),
  lobbyRoom: $('lobby-room'),
  lobbyRoomMode: $('lobby-room-mode'),
  lobbyRoomCodeLabel: $('lobby-room-code-label'),
  lobbyRoomCode: $('lobby-room-code'),
  btnCopyCode: $('btn-copy-code'),
  lobbySeatsTitle: $('lobby-seats-title'),
  lobbySeats: $('lobby-seats'),
  lobbyWaitNote: $('lobby-wait-note'),
  btnStartMatch: $('btn-start-match'),
  btnLeaveRoom: $('btn-leave-room'),
  overlayMpNotice: $('overlay-mp-notice'),
  mpNoticeTitle: $('mp-notice-title'),
  mpNoticeBody: $('mp-notice-body'),
  btnMpTakeover: $('btn-mp-takeover'),
  btnMpDissolve: $('btn-mp-dissolve'),
  btnMpReturn: $('btn-mp-return'),
};

// Graceful fallback if title-cover.png is unavailable
if (els.titleCoverImg) {
  els.titleCoverImg.addEventListener('error', () => {
    if (!els.titleCoverImg.dataset.fallback) {
      els.titleCoverImg.dataset.fallback = '1';
      els.titleCoverImg.src = 'assets/sprites/backdrop-meadow.png';
    }
  });
}

function parseSeedFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('seed');
    if (raw !== null && raw !== '' && Number.isFinite(Number(raw))) {
      return (Number(raw) >>> 0) || 1989;
    }
  } catch {
    // Ignore URL errors.
  }
  return 1989;
}

function loadHistory() {
  try {
    const raw = window.localStorage?.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 5) : [];
  } catch {
    return [];
  }
}

function saveRunToHistory(state) {
  const entry = {
    outcome: state.status === 'won' ? 'won' : 'lost',
    boss: Math.min(state.totalEncounters || 3, (state.encounterIndex ?? 0) + 1),
    turns: state.metrics?.turnsElapsed ?? state.turn ?? 1,
    counters: state.metrics?.countersReflected ?? 0,
    armorBroken: state.metrics?.armorBroken ?? 0,
    debuffsCleansed: state.metrics?.debuffsCleansed ?? 0,
    seed: state.seed,
  };
  const list = [entry, ...loadHistory()].slice(0, 5);
  try {
    window.localStorage?.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota/access errors.
  }
  return list;
}

const audio = createAudio();
const scene = createScene(els.canvas);

// Safe audio wrappers matching audio.js API
function sfxClick() {
  audio.unlock?.();
  if (typeof audio.playClick === 'function') audio.playClick();
  else audio.play?.('click');
}

function sfxCard() {
  audio.unlock?.();
  if (typeof audio.playCard === 'function') audio.playCard();
  else audio.play?.('card');
}

function sfxEndTurn() {
  audio.unlock?.();
  if (typeof audio.playEndTurn === 'function') audio.playEndTurn();
  else audio.play?.('click');
}

function sfxTarget() {
  audio.unlock?.();
  if (typeof audio.playTarget === 'function') audio.playTarget();
  else sfxClick();
}

function sfxPing() {
  audio.unlock?.();
  if (typeof audio.playPing === 'function') audio.playPing();
  else sfxClick();
}

function sfxWin() {
  if (typeof audio.playWin === 'function') audio.playWin();
  else audio.play?.('victory');
}

function sfxLose() {
  if (typeof audio.playLose === 'function') audio.playLose();
  else audio.play?.('defeat');
}

function sfxEvents(events) {
  if (!Array.isArray(events) || !events.length) return;
  if (typeof audio.playEvents === 'function') {
    audio.playEvents(events);
    return;
  }
  if (events.some((e) => e.kind === 'counter')) audio.play?.('counter');
  else if (events.some((e) => e.kind === 'break')) audio.play?.('break');
  else if (events.some((e) => e.kind === 'heal')) audio.play?.('heal');
  else if (events.some((e) => e.kind === 'shield')) audio.play?.('guard');
  else if (events.some((e) => e.kind === 'buff')) audio.play?.('buff');
  else if (events.some((e) => e.kind === 'damage' && e.target === 'boss')) audio.play?.('attack');
  else if (events.some((e) => e.kind === 'damage' && e.target !== 'boss')) audio.play?.('bossHit');
}

// App & battle state
let currentSeed = parseSeedFromUrl();
let battle = createBattle({ seed: currentSeed });
let appState = 'ready'; // 'ready' | 'playing' | 'paused' | 'won' | 'lost'
let runRecorded = false;
let firstActionDone = false;
let toastText = '';

// Tactical targeting state
let pendingTarget = null; // { handIndex, card, seatHeroId } | null

// Multiplayer state
let isMultiplayer = false;
let mpRoom = null;
let mpState = null;
let mpStatus = 'disconnected';
let mpError = '';
let pendingLobbyAction = null;
let activeCoopHeroId = null;
let bossSelectedIntentId = null;
let bossSelectedTargetId = null;
let prevMpEncounter = 0;
let copyFeedbackTimer = null;

function getActiveState() {
  return isMultiplayer && mpState ? mpState : battle.getState();
}

function setAppState(next) {
  appState = next;
  document.documentElement.dataset.gaState = next;

  const isReady = next === 'ready';
  els.screenTitle.hidden = !isReady;
  els.battleShell.hidden = isReady;
  els.overlayPause.hidden = next !== 'paused';
  els.overlayEnd.hidden = next !== 'won' && next !== 'lost';

  scene.setPaused(next === 'paused' || isReady);
  if (!isReady) {
    scene.resize?.();
  }
}

function setToast(msg) {
  toastText = msg || '';
  els.toast.textContent = toastText;
}

function setCardPreview(text) {
  if (!els.cardPreviewBar) return;
  if (!text) {
    els.cardPreviewBar.textContent = '';
    els.cardPreviewBar.hidden = true;
    return;
  }
  els.cardPreviewBar.textContent = text;
  els.cardPreviewBar.hidden = false;
}

function syncSoundButtons() {
  const muted = Boolean(audio.isMuted?.());
  const label = muted ? t('soundOff') : t('soundOn');
  for (const btn of [els.btnSound, els.btnReadySound]) {
    if (!btn) continue;
    btn.textContent = label;
    btn.setAttribute('aria-pressed', String(!muted));
  }
}

function syncStaticCopy() {
  document.documentElement.lang = getLocale();
  document.title = t('title');

  els.btnLocale.textContent = t('langToggle');
  els.btnReadyLocale.textContent = t('langToggle');
  syncSoundButtons();
  els.btnPause.textContent = t('pause');
  els.btnHudReset.textContent = t('reset');
  els.btnEndTurn.textContent = t('endTurn');

  els.readySubtitle.textContent = t('subtitle');
  els.readyTitle.textContent = t('title');
  els.readyRules.textContent = t('rulesShort');
  els.btnStart.textContent = t('start');
  els.btnMultiplayer.textContent = t('multiplayer');

  els.pauseTitle.textContent = t('pausedTitle');
  els.pauseNote.textContent = t('pausedNote');
  els.btnResume.textContent = t('resume');
  els.btnPauseReset.textContent = t('reset');

  els.lblMetricCounters.textContent = t('metric_counters');
  els.lblMetricArmor.textContent = t('metric_armor');
  els.lblMetricCleansed.textContent = t('metric_cleansed');
  els.lblMetricTurns.textContent = t('metric_turns');
  els.historyTitle.textContent = t('history_title');
  els.btnRestart.textContent = t('restart');
  els.btnEndReset.textContent = t('reset');

  // Target & Boss plan static labels
  els.btnTargetCancel.textContent = t('target_cancel');
  els.bossPlanTitle.textContent = t('boss_plan_title');
  els.bossTargetLabel.textContent = t('boss_plan_target');
  els.btnBossCommit.textContent = t('boss_plan_commit');

  // Ping buttons
  for (const btn of els.pingBar.querySelectorAll('.ping-btn')) {
    const key = btn.dataset.ping;
    if (key) btn.textContent = t(`ping_${key}`);
  }

  // Lobby copy
  els.lobbyTitle.textContent = t('lobby_title');
  els.lobbySubtitle.textContent = t('lobby_subtitle');
  els.btnCreateCoop.textContent = t('lobby_create_coop');
  els.btnCreateVsBoss.textContent = t('lobby_create_vs_boss');
  els.lobbyCodeInput.placeholder = t('lobby_code_placeholder');
  els.btnJoinRoom.textContent = t('lobby_join');
  els.btnLobbyClose.textContent = t('target_cancel');
  els.lobbyRoomCodeLabel.textContent = t('lobby_room_code');
  els.btnCopyCode.textContent = t('lobby_copy_code');
  els.lobbySeatsTitle.textContent = t('lobby_seats_title');
  els.btnStartMatch.textContent = t('lobby_start_match');
  els.btnLeaveRoom.textContent = t('lobby_leave');
  els.btnMpTakeover.textContent = t('mp_host_takeover');
  els.btnMpDissolve.textContent = t('mp_host_dissolve');
  els.btnMpReturn.textContent = t('mp_return_title');
}

// ============================================================================
// Live Card Preview Helper (Solo via battle.previewCard, MP via local math)
// ============================================================================

function computeLocalPreview(state, card, seatHeroId) {
  const result = {
    damage: 0,
    shield: 0,
    heal: 0,
    reflectEstimate: 0,
    breaksArmor: false,
    cleanses: 0,
    energyGain: 0,
    draws: 0,
  };
  if (!state || !card || state.status !== 'playing') return result;
  const heroId = seatHeroId || card.heroId;
  const hero = state.heroes?.find((h) => h.id === heroId);
  const boss = state.boss;
  if (!hero || !hero.alive || !boss) return result;

  const alive = (state.heroes || []).filter((h) => h.alive);
  let mult = 1;
  if (boss.statuses?.vulnerable) mult *= 1.5;
  if (boss.statuses?.exposed) mult *= 1.5;

  const estAtk = (base, ignoreArmor = false) => {
    const emp = hero.statuses?.empowered ? base + EMPOWERED_BONUS : base;
    const total = Math.round(emp * mult);
    if (ignoreArmor) return total;
    return total - Math.min(boss.armor || 0, total);
  };

  switch (card.id) {
    case 'auro_counter':
      if (boss.intent && boss.intent.kind !== 'guard') {
        const base = (boss.intent.damage || 0) + (hero.statuses?.empowered ? EMPOWERED_BONUS : 0);
        result.reflectEstimate = Math.round(base * mult);
      }
      break;
    case 'armillary_guard':
      result.shield = card.power * alive.length;
      break;
    case 'bulwark_bash':
      result.damage = estAtk(card.power + Math.floor((hero.shield || 0) * 0.5), false);
      result.shield = 10;
      break;
    case 'aegis_swap':
      result.shield = card.power;
      break;
    case 'reckless_cleave':
      result.damage = estAtk(card.power, false);
      break;
    case 'shatter_strike':
      result.breaksArmor = (boss.armor || 0) > 0;
      result.damage = estAtk(card.power, true);
      break;
    case 'feint_step':
      result.damage = estAtk(card.power, false);
      result.shield = 12;
      break;
    case 'exploit_mark': {
      const marked = Boolean(
        boss.statuses?.vulnerable || boss.statuses?.poison || boss.statuses?.exposed
      );
      result.damage = estAtk(marked ? card.power * 2 : card.power, false);
      break;
    }
    case 'meadow_balm': {
      const lowest = alive.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (lowest) result.heal = Math.min(lowest.maxHp - lowest.hp, card.power);
      break;
    }
    case 'tactical_focus':
      result.energyGain = 2;
      break;
    case 'sunlit_ward':
      result.heal = alive.reduce((sum, a) => sum + Math.min(a.maxHp - a.hp, card.power), 0);
      result.shield = 10 * alive.length;
      break;
    case 'clarity_draught':
      result.draws = 1;
      break;
    default:
      break;
  }
  return result;
}

function getCardPreview(state, handIndex, card, seatHeroId) {
  if (!isMultiplayer && typeof battle.previewCard === 'function') {
    return battle.previewCard(handIndex, undefined, seatHeroId);
  }
  return computeLocalPreview(state, card, seatHeroId);
}

function formatPreviewLine(card, preview) {
  if (!preview) return '';
  const parts = [];
  if (preview.breaksArmor) parts.push(t('preview_break'));
  if (preview.damage > 0) parts.push(t('preview_dmg', { n: preview.damage }));
  if (preview.reflectEstimate > 0) parts.push(t('preview_reflect', { n: preview.reflectEstimate }));
  if (preview.shield > 0) parts.push(t('preview_shield', { n: preview.shield }));
  if (preview.heal > 0) parts.push(t('preview_heal', { n: preview.heal }));
  if (preview.energyGain > 0) parts.push(t('fx_energy', { n: preview.energyGain }));
  if (!parts.length) return '';
  return `${t(`card_${card.id}_name`)}: ${parts.join(' · ')}`;
}

// ============================================================================
// Ally Target Selection Mode
// ============================================================================

function cancelTargetMode() {
  if (!pendingTarget) return;
  pendingTarget = null;
  scene.setTargetHighlight?.(false, null);
  els.targetBar.hidden = true;
  for (const el of els.cardHand.querySelectorAll('.skill-card.is-targeting')) {
    el.classList.remove('is-targeting');
  }
}

function renderTargetBar(state) {
  if (!pendingTarget) {
    els.targetBar.hidden = true;
    return;
  }
  const living = (state.heroes || []).filter((h) => h.alive);
  if (!living.length) {
    cancelTargetMode();
    return;
  }
  els.targetBar.hidden = false;
  els.targetPrompt.textContent = t('target_prompt', {
    card: t(`card_${pendingTarget.card.id}_name`),
  });
  els.targetHeroBtns.replaceChildren();
  for (const hero of living) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'plaque-btn primary-cta';
    btn.textContent = `${t(`hero_${hero.id}_name`)} (${hero.hp}/${hero.maxHp})`;
    btn.addEventListener('mouseenter', () => scene.setTargetHighlight?.(true, hero.id));
    btn.addEventListener('mouseleave', () => scene.setTargetHighlight?.(true, null));
    btn.addEventListener('click', () => confirmTargetHero(hero.id));
    els.targetHeroBtns.append(btn);
  }
}

function enterTargetMode(handIndex, card, seatHeroId) {
  pendingTarget = { handIndex, card, seatHeroId };
  sfxTarget();
  scene.setTargetHighlight?.(true, null);
  renderTargetBar(getActiveState());
  const cards = els.cardHand.querySelectorAll('.skill-card');
  cards.forEach((btn, idx) => {
    btn.classList.toggle('is-targeting', idx === handIndex);
  });
}

function confirmTargetHero(targetHeroId) {
  if (!pendingTarget) return;
  const { handIndex, seatHeroId } = pendingTarget;
  cancelTargetMode();
  if (isMultiplayer) {
    sfxCard();
    netClient.playCard(handIndex, targetHeroId, seatHeroId);
  } else {
    if (!stepAction({ id: `play-${handIndex}`, handIndex, targetHeroId })) {
      setToast(t('toast_cannot_play'));
    }
  }
}

els.btnTargetCancel.addEventListener('click', () => {
  sfxClick();
  cancelTargetMode();
});

els.canvas.addEventListener('click', (e) => {
  if (!pendingTarget) return;
  const heroId = scene.pickHeroAt?.(e.clientX, e.clientY);
  if (!heroId) return;
  const hero = getActiveState().heroes?.find((h) => h.id === heroId);
  if (hero && hero.alive) {
    confirmTargetHero(heroId);
  }
});

els.canvas.addEventListener('mousemove', (e) => {
  if (!pendingTarget) return;
  const heroId = scene.pickHeroAt?.(e.clientX, e.clientY);
  scene.setTargetHighlight?.(true, heroId || null);
});

// ============================================================================
// Multiplayer Client & Lobby
// ============================================================================

function getOwnedCoopSeats() {
  if (!mpRoom || mpRoom.mode !== 'coop') return [];
  const myId = netClient.getClientId();
  return COOP_SEATS.filter((seat) => mpRoom.seats?.[seat] === myId);
}

function getVsBossRole() {
  if (!mpRoom || mpRoom.mode !== 'vs_boss') return null;
  const myId = netClient.getClientId();
  if (mpRoom.seats?.boss === myId) return 'boss';
  if (mpRoom.seats?.party === myId) return 'party';
  return 'spectator';
}

function allRequiredSeatsClaimed(room) {
  if (!room) return false;
  const seats = room.mode === 'vs_boss' ? VS_BOSS_SEATS : COOP_SEATS;
  const connectedIds = new Set(
    (room.players || []).filter((p) => p.connected).map((p) => p.clientId)
  );
  return seats.every((s) => room.seats?.[s] && connectedIds.has(room.seats[s]));
}

function setLobbyError(msg) {
  mpError = msg || '';
  els.lobbyError.textContent = mpError;
  els.lobbyError.hidden = !mpError;
}

function renderLobby() {
  const connected = mpStatus === 'connected';
  els.lobbyStatus.textContent = connected ? t('lobby_connected') : t('lobby_disconnected');
  els.lobbyStatus.classList.toggle('is-connected', connected);

  if (!mpRoom) {
    els.lobbyEntry.hidden = false;
    els.lobbyRoom.hidden = true;
    return;
  }

  els.lobbyEntry.hidden = true;
  els.lobbyRoom.hidden = false;

  els.lobbyRoomMode.textContent =
    mpRoom.mode === 'vs_boss' ? t('lobby_mode_vs_boss') : t('lobby_mode_coop');
  els.lobbyRoomCode.textContent = mpRoom.code || '----';

  const myId = netClient.getClientId();
  const isHost = mpRoom.hostId === myId;
  const seatList = mpRoom.mode === 'vs_boss' ? VS_BOSS_SEATS : COOP_SEATS;

  els.lobbySeats.replaceChildren();
  for (const seat of seatList) {
    const ownerId = mpRoom.seats?.[seat] || null;
    const isMine = Boolean(ownerId && ownerId === myId);
    const ownerPlayer = (mpRoom.players || []).find((p) => p.clientId === ownerId);
    const isTaken = Boolean(ownerId && !isMine && ownerPlayer?.connected);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lobby-seat-btn';
    if (isMine) btn.classList.add('is-mine');
    else if (isTaken) btn.classList.add('is-taken');

    const seatName = document.createElement('span');
    if (seat === 'party') seatName.textContent = t('lobby_seat_party');
    else if (seat === 'boss') seatName.textContent = t('lobby_seat_boss');
    else seatName.textContent = t(`hero_${seat}_name`);

    const seatState = document.createElement('span');
    seatState.className = 'lobby-seat-status';
    if (isMine) {
      seatState.textContent = t('lobby_seat_you');
    } else if (isTaken) {
      seatState.textContent = ownerPlayer?.name || t('lobby_seat_taken');
    } else {
      seatState.textContent = t('lobby_seat_open');
    }

    btn.append(seatName, seatState);
    btn.disabled = isTaken && !isHost;
    btn.addEventListener('click', () => {
      sfxClick();
      setLobbyError('');
      netClient.claimSeat(seat);
    });
    els.lobbySeats.append(btn);
  }

  els.btnStartMatch.hidden = !isHost;
  els.btnStartMatch.disabled = !allRequiredSeatsClaimed(mpRoom);
  els.lobbyWaitNote.hidden = isHost;
  els.lobbyWaitNote.textContent = t('lobby_waiting_host');
}

function openLobby() {
  sfxClick();
  setLobbyError('');
  els.overlayLobby.hidden = false;
  if (!netClient.isConnected()) {
    netClient.connect();
  }
  renderLobby();
}

function closeLobby() {
  els.overlayLobby.hidden = true;
  pendingLobbyAction = null;
  if (!isMultiplayer && !mpRoom) {
    netClient.disconnect();
  }
}

let mpNoticeState = null; // null | { kind: 'paused', playerName } | { kind: 'closed', reason, actorName }

function renderMpNotice() {
  if (!mpNoticeState) {
    els.overlayMpNotice.hidden = true;
    return;
  }
  els.overlayMpNotice.hidden = false;
  if (mpNoticeState.kind === 'closed') {
    els.mpNoticeTitle.textContent = t('mp_room_closed_title');
    const name = mpNoticeState.actorName || 'Player';
    if (mpNoticeState.reason === 'host_left') {
      els.mpNoticeBody.textContent = t('mp_closed_host_left', { name });
    } else if (mpNoticeState.reason === 'opponent_left') {
      els.mpNoticeBody.textContent = t('mp_closed_opponent_left', { name });
    } else {
      els.mpNoticeBody.textContent = t('mp_closed_host_dissolved');
    }
    els.btnMpTakeover.hidden = true;
    els.btnMpDissolve.hidden = true;
    els.btnMpReturn.hidden = false;
    els.btnMpReturn.textContent = t('mp_return_title');
    return;
  }

  // Co-op auto-paused on non-host disconnect
  const myId = netClient.getClientId();
  const isHost = Boolean(mpRoom && mpRoom.hostId === myId);
  els.mpNoticeTitle.textContent = t('mp_paused_title');
  const who = mpNoticeState.playerName || 'Player';
  els.mpNoticeBody.textContent = isHost
    ? t('mp_paused_player_left', { name: who })
    : `${t('mp_paused_player_left', { name: who })} ${t('mp_waiting_host_decision')}`;
  els.btnMpTakeover.hidden = !isHost;
  els.btnMpDissolve.hidden = !isHost;
  els.btnMpReturn.hidden = isHost;
  els.btnMpReturn.textContent = t('lobby_leave');
}

function clearMpNotice() {
  mpNoticeState = null;
  els.overlayMpNotice.hidden = true;
}

function leaveMultiplayerAndReturnToTitle() {
  cancelTargetMode();
  setCardPreview('');
  clearMpNotice();
  if (netClient.isConnected() && mpRoom) {
    netClient.leaveRoom();
  }
  netClient.disconnect();
  isMultiplayer = false;
  mpRoom = null;
  mpState = null;
  activeCoopHeroId = null;
  bossSelectedIntentId = null;
  bossSelectedTargetId = null;
  pendingLobbyAction = null;
  els.overlayLobby.hidden = true;
  resetGame(currentSeed, 'ready');
}

const netClient = createNetClient({
  onStatus(status) {
    mpStatus = status;
    if (status === 'connected') {
      setLobbyError('');
      if (pendingLobbyAction) {
        const act = pendingLobbyAction;
        pendingLobbyAction = null;
        if (act.type === 'create') netClient.createRoom(act.mode, '', currentSeed);
        else if (act.type === 'join') netClient.joinRoom(act.code);
      }
    } else if (status === 'disconnected') {
      if (!els.overlayLobby.hidden && !mpRoom) {
        setLobbyError(t('lobby_offline_note'));
      }
      pendingLobbyAction = null;
    }
    if (!els.overlayLobby.hidden) renderLobby();
  },
  onRoomState(room) {
    mpRoom = room;
    setLobbyError('');
    if (room.phase === 'playing') {
      isMultiplayer = true;
      els.overlayLobby.hidden = true;
      runRecorded = false;
      if (room.paused) {
        audio.pauseBgm?.();
        scene.setPaused(true);
        mpNoticeState = {
          kind: 'paused',
          playerName: room.pauseReason?.playerName || 'Player',
        };
        renderMpNotice();
      } else {
        if (mpNoticeState?.kind === 'paused') {
          clearMpNotice();
          audio.resumeBgm?.();
          scene.setPaused(false);
        }
        if (appState !== 'playing') {
          audio.startBgm?.();
          setAppState('playing');
        }
      }
    } else if (room.phase === 'lobby') {
      isMultiplayer = false;
      mpState = null;
      if (!els.overlayLobby.hidden) renderLobby();
    }
    if (!els.overlayLobby.hidden) renderLobby();
    if (isMultiplayer && mpState) renderAll();
  },
  onGameState(state, events) {
    const prevEnc = mpState ? mpState.encounterIndex : prevMpEncounter;
    mpState = state;
    isMultiplayer = true;
    prevMpEncounter = state.encounterIndex ?? 0;

    if (els.overlayLobby && !els.overlayLobby.hidden && state.status === 'playing') {
      els.overlayLobby.hidden = true;
    }
    if (state.status === 'playing' && appState !== 'playing' && appState !== 'paused') {
      runRecorded = false;
      audio.startBgm?.();
      setAppState('playing');
    }

    cancelTargetMode();
    handleEventsAudioAndToast(events, prevEnc, state, null);
    renderAll();
  },
  onPing(msg) {
    const label = t(`ping_${msg.pingKey}`);
    const heroId = msg.heroId || 'warden';
    scene.pushPing?.(heroId, label);
    sfxPing();
  },
  onPlayerLeft(msg) {
    const name = msg?.name || 'Player';
    if (msg?.roomPaused) {
      audio.pauseBgm?.();
      scene.setPaused(true);
      mpNoticeState = { kind: 'paused', playerName: name };
      renderMpNotice();
    } else {
      setToast(t('mp_toast_player_left_lobby', { name }));
      if (!els.overlayLobby.hidden) {
        setLobbyError(t('mp_toast_player_left_lobby', { name }));
      }
    }
  },
  onRoomClosed(msg) {
    cancelTargetMode();
    setCardPreview('');
    audio.pauseBgm?.();
    scene.setPaused(true);
    els.overlayLobby.hidden = true;
    isMultiplayer = false;
    mpRoom = null;
    mpState = null;
    activeCoopHeroId = null;
    bossSelectedIntentId = null;
    bossSelectedTargetId = null;
    mpNoticeState = {
      kind: 'closed',
      reason: msg?.reason || 'host_dissolved',
      actorName: msg?.actorName || '',
    };
    renderMpNotice();
    els.btnMpReturn.focus();
  },
  onError(err) {
    if (err?.code === 'WS_ERROR' || err?.code === 'NOT_CONNECTED' || err?.code === 'NO_WEBSOCKET') {
      setLobbyError(t('lobby_offline_note'));
      if (isMultiplayer) setToast(t('lobby_offline_note'));
    } else if (err?.message) {
      setLobbyError(err.message);
      if (isMultiplayer) setToast(err.message);
    }
    if (!els.overlayLobby.hidden) renderLobby();
  },
});

els.btnMpTakeover.addEventListener('click', () => {
  sfxClick();
  netClient.takeoverAndResume();
});

els.btnMpDissolve.addEventListener('click', () => {
  sfxClick();
  netClient.dissolveRoom();
});

els.btnMpReturn.addEventListener('click', () => {
  sfxClick();
  leaveMultiplayerAndReturnToTitle();
});

function runOrConnectLobbyAction(action) {
  setLobbyError('');
  if (netClient.isConnected()) {
    if (action.type === 'create') netClient.createRoom(action.mode, '', currentSeed);
    else if (action.type === 'join') netClient.joinRoom(action.code);
  } else {
    pendingLobbyAction = action;
    netClient.connect();
  }
}

els.btnMultiplayer.addEventListener('click', openLobby);
els.btnLobbyClose.addEventListener('click', () => {
  sfxClick();
  closeLobby();
});
els.btnCreateCoop.addEventListener('click', () => {
  sfxClick();
  runOrConnectLobbyAction({ type: 'create', mode: 'coop' });
});
els.btnCreateVsBoss.addEventListener('click', () => {
  sfxClick();
  runOrConnectLobbyAction({ type: 'create', mode: 'vs_boss' });
});
els.btnJoinRoom.addEventListener('click', () => {
  sfxClick();
  const code = String(els.lobbyCodeInput.value || '').trim().toUpperCase();
  if (!code) return;
  runOrConnectLobbyAction({ type: 'join', code });
});
els.lobbyCodeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    els.btnJoinRoom.click();
  }
});
els.btnCopyCode.addEventListener('click', () => {
  sfxClick();
  const code = mpRoom?.code || '';
  if (!code) return;
  navigator.clipboard?.writeText?.(code).catch(() => {});
  els.btnCopyCode.textContent = t('lobby_copied');
  if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = setTimeout(() => {
    els.btnCopyCode.textContent = t('lobby_copy_code');
  }, 1500);
});
els.btnStartMatch.addEventListener('click', () => {
  sfxClick();
  audio.startBgm?.();
  netClient.startMatch();
});
els.btnLeaveRoom.addEventListener('click', () => {
  sfxClick();
  netClient.disconnect();
  mpRoom = null;
  mpState = null;
  isMultiplayer = false;
  setLobbyError('');
  renderLobby();
});

// Tactical ping buttons (Co-op)
for (const btn of els.pingBar.querySelectorAll('.ping-btn')) {
  btn.addEventListener('click', () => {
    if (!isMultiplayer) return;
    const key = btn.dataset.ping;
    if (!key) return;
    sfxClick();
    netClient.sendPing(key, activeCoopHeroId || getOwnedCoopSeats()[0] || 'warden');
  });
}

// Boss commit intent button (Party vs Boss)
els.btnBossCommit.addEventListener('click', () => {
  if (!isMultiplayer || !bossSelectedIntentId) return;
  const state = getActiveState();
  const avail = state.boss?.availableIntents || [];
  const chosen = avail.find((item) => item.id === bossSelectedIntentId);
  if (!chosen || chosen.cooldown) return;
  const needsTarget =
    chosen.kind === 'attack' || chosen.kind === 'heavy' || chosen.kind === 'debuff';
  sfxClick();
  netClient.commitBossIntent(chosen.id, needsTarget ? bossSelectedTargetId : null);
});

// ============================================================================
// Rendering
// ============================================================================

function renderHistory(history = loadHistory()) {
  els.historyList.replaceChildren();
  if (!history.length) {
    const li = document.createElement('li');
    li.textContent = t('history_empty');
    els.historyList.append(li);
    return;
  }
  for (const run of history) {
    const li = document.createElement('li');
    li.textContent = t('history_row', {
      outcome: run.outcome === 'won' ? t('outcome_won') : t('outcome_lost'),
      boss: run.boss,
      turns: run.turns,
      counters: run.counters,
    });
    els.historyList.append(li);
  }
}

function renderSettlement(state) {
  const won = state.status === 'won';
  els.endTitle.textContent = won ? t('end_won_title') : t('end_lost_title');
  els.endNote.textContent = won ? t('end_won_note') : t('end_lost_note');
  els.valMetricCounters.textContent = String(state.metrics?.countersReflected ?? 0);
  els.valMetricArmor.textContent = String(state.metrics?.armorBroken ?? 0);
  els.valMetricCleansed.textContent = String(state.metrics?.debuffsCleansed ?? 0);
  els.valMetricTurns.textContent = String(state.metrics?.turnsElapsed ?? state.turn ?? 1);
  renderHistory();

  if (isMultiplayer && mpRoom) {
    const isHost = mpRoom.hostId === netClient.getClientId();
    els.btnRestart.disabled = !isHost;
  } else {
    els.btnRestart.disabled = false;
  }
}

function ensureActiveCoopHero(state) {
  const owned = getOwnedCoopSeats();
  if (!owned.length) {
    activeCoopHeroId = null;
    return null;
  }
  if (!activeCoopHeroId || !owned.includes(activeCoopHeroId)) {
    const firstLiving = owned.find((id) => state.heroes?.find((h) => h.id === id)?.alive);
    activeCoopHeroId = firstLiving || owned[0];
  }
  return state.heroes?.find((h) => h.id === activeCoopHeroId) || null;
}

function renderCoopBar(state) {
  if (!isMultiplayer || state.mode !== 'coop') {
    els.coopBar.hidden = true;
    return;
  }
  const owned = getOwnedCoopSeats();
  els.coopBar.hidden = false;
  els.coopSeatBar.replaceChildren();

  if (owned.length > 1) {
    for (const heroId of owned) {
      const hero = state.heroes?.find((h) => h.id === heroId);
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'coop-seat-tab';
      if (heroId === activeCoopHeroId) tab.classList.add('active');
      const readyMark = hero?.ready ? ' ✓' : '';
      const koMark = hero && !hero.alive ? ` (${t('status_ko')})` : '';
      tab.textContent = `${t(`hero_${heroId}_name`)}${readyMark}${koMark}`;
      tab.addEventListener('click', () => {
        sfxClick();
        cancelTargetMode();
        activeCoopHeroId = heroId;
        renderAll();
      });
      els.coopSeatBar.append(tab);
    }
  } else if (owned.length === 1) {
    const lbl = document.createElement('span');
    lbl.className = 'coop-seat-label';
    lbl.textContent = `${t('coop_your_hero')}: ${t(`hero_${owned[0]}_name`)}`;
    els.coopSeatBar.append(lbl);
  }
}

function renderBossPlanPanel(state) {
  const isBossPlayer = isMultiplayer && state.mode === 'vs_boss' && getVsBossRole() === 'boss';
  if (!isBossPlayer) {
    els.bossPlanPanel.hidden = true;
    els.cardDock.hidden = false;
    return;
  }

  els.cardDock.hidden = true;
  els.bossPlanPanel.hidden = false;

  const inPlan = state.status === 'playing' && state.turnPhase === 'boss_plan';
  els.bossPlanBody.hidden = !inPlan;

  if (!inPlan) {
    els.bossPlanNote.textContent = t('goal_after_opening');
    return;
  }

  els.bossPlanNote.textContent = t('boss_plan_note');
  const avail = state.boss?.availableIntents || [];
  const living = (state.heroes || []).filter((h) => h.alive);

  // Validate selected intent
  const currentChosen = avail.find((item) => item.id === bossSelectedIntentId && !item.cooldown);
  if (!currentChosen) {
    const firstValid = avail.find((item) => !item.cooldown);
    bossSelectedIntentId = firstValid ? firstValid.id : null;
  }

  els.bossIntentList.replaceChildren();
  for (const intent of avail) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'boss-intent-btn';
    if (intent.id === bossSelectedIntentId && !intent.cooldown) {
      btn.classList.add('selected');
    }
    btn.disabled = Boolean(intent.cooldown);
    const label = formatIntent(intent, getLocale());
    btn.textContent = intent.cooldown ? `${label} (${t('boss_plan_cooldown')})` : label;
    btn.addEventListener('click', () => {
      sfxClick();
      bossSelectedIntentId = intent.id;
      renderBossPlanPanel(state);
    });
    els.bossIntentList.append(btn);
  }

  const chosen = avail.find((item) => item.id === bossSelectedIntentId && !item.cooldown);
  const needsTarget =
    chosen && (chosen.kind === 'attack' || chosen.kind === 'heavy' || chosen.kind === 'debuff');

  if (needsTarget && living.length > 0) {
    els.bossTargetRow.hidden = false;
    if (!living.some((h) => h.id === bossSelectedTargetId)) {
      bossSelectedTargetId = living[0].id;
    }
    els.bossTargetList.replaceChildren();
    for (const hero of living) {
      const tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.className = 'boss-target-btn';
      if (hero.id === bossSelectedTargetId) tBtn.classList.add('selected');
      tBtn.textContent = `${t(`hero_${hero.id}_name`)} (${hero.hp}/${hero.maxHp})`;
      tBtn.addEventListener('click', () => {
        sfxClick();
        bossSelectedTargetId = hero.id;
        renderBossPlanPanel(state);
      });
      els.bossTargetList.append(tBtn);
    }
  } else {
    els.bossTargetRow.hidden = true;
  }

  els.btnBossCommit.disabled = !chosen || (needsTarget && !bossSelectedTargetId);
}

function renderHand(state) {
  setCardPreview('');
  els.cardHand.replaceChildren();

  const isCoop = isMultiplayer && state.mode === 'coop';
  const isVsBoss = isMultiplayer && state.mode === 'vs_boss';
  const vsBossRole = isVsBoss ? getVsBossRole() : null;

  if (isVsBoss && vsBossRole === 'boss') {
    return;
  }

  const coopHero = isCoop ? ensureActiveCoopHero(state) : null;
  const hand = isCoop ? coopHero?.hand || [] : state.hand || [];
  const currentEnergy = isCoop ? coopHero?.energy ?? 0 : state.energy ?? 0;

  let playable = appState === 'playing' && state.status === 'playing';
  if (isCoop && (!coopHero || !coopHero.alive || coopHero.ready)) {
    playable = false;
  }
  if (isVsBoss && (vsBossRole !== 'party' || state.turnPhase !== 'party_act')) {
    playable = false;
  }

  hand.forEach((card, index) => {
    const owner = state.heroes?.find((h) => h.id === card.heroId);
    const canAfford = currentEnergy >= card.cost;
    const heroAlive = owner ? Boolean(owner.alive) : true;
    const enabled = playable && canAfford && heroAlive;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'skill-card';
    if (!isMultiplayer) {
      btn.dataset.gaAction = `play-${index}`;
    }
    btn.disabled = !enabled;

    const crest = document.createElement('div');
    crest.className = 'skill-card-crest';
    crest.dataset.hero = card.heroId;

    const heroLabel = document.createElement('span');
    heroLabel.className = 'hero-crest-label';
    heroLabel.textContent = t(`hero_${card.heroId}_name`);

    const cost = document.createElement('span');
    cost.className = 'card-cost';
    cost.setAttribute('aria-label', t('costLabel', { n: card.cost }));
    cost.textContent = String(card.cost);

    crest.append(heroLabel, cost);

    const body = document.createElement('div');
    body.className = 'skill-card-body';

    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = t(`card_${card.id}_name`);

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = t(`card_${card.id}_desc`);

    body.append(title, desc);

    if (!isMultiplayer && !firstActionDone && index === 0 && enabled) {
      btn.dataset.gaOpeningCue = 'play-0';
      const prompt = document.createElement('span');
      prompt.className = 'opening-cue-tag';
      prompt.dataset.gaPrompt = 'play-0';
      prompt.textContent = t('prompt_first_card');
      body.append(prompt);
    }

    btn.append(crest, body);

    const showPreview = () => {
      if (btn.disabled) return;
      const preview = getCardPreview(state, index, card, isCoop ? coopHero?.id : undefined);
      setCardPreview(formatPreviewLine(card, preview));
    };
    const hidePreview = () => setCardPreview('');

    btn.addEventListener('mouseenter', showPreview);
    btn.addEventListener('focus', showPreview);
    btn.addEventListener('mouseleave', hidePreview);
    btn.addEventListener('blur', hidePreview);

    btn.addEventListener('click', () => {
      audio.startBgm?.();
      if (card.needsTarget === 'ally') {
        enterTargetMode(index, card, isCoop ? coopHero?.id : undefined);
        return;
      }
      cancelTargetMode();
      if (isMultiplayer) {
        sfxCard();
        netClient.playCard(index, undefined, isCoop ? coopHero?.id : undefined);
      } else {
        if (!stepAction(`play-${index}`)) {
          setToast(t('toast_cannot_play'));
        }
      }
    });

    els.cardHand.append(btn);
  });
}

function renderEnergy(state) {
  const isCoop = isMultiplayer && state.mode === 'coop';
  const isVsBoss = isMultiplayer && state.mode === 'vs_boss';
  const vsBossRole = isVsBoss ? getVsBossRole() : null;
  const coopHero = isCoop ? ensureActiveCoopHero(state) : null;

  const energy = isCoop ? coopHero?.energy ?? 0 : state.energy ?? 0;
  const maxEnergy = isCoop ? coopHero?.maxEnergy ?? 2 : state.maxEnergy ?? 3;
  const pipCount = Math.max(maxEnergy, energy);

  els.energyPips.replaceChildren();
  for (let i = 0; i < pipCount; i++) {
    const pip = document.createElement('span');
    pip.className = i < energy ? 'energy-pip active' : 'energy-pip';
    els.energyPips.append(pip);
  }
  els.energyText.textContent = t('energyLabel', { n: energy, max: maxEnergy });

  if (isCoop) {
    els.btnEndTurn.textContent = coopHero?.ready ? t('coop_unready') : t('coop_ready');
    els.btnEndTurn.disabled =
      appState !== 'playing' || state.status !== 'playing' || !coopHero || !coopHero.alive;
  } else {
    els.btnEndTurn.textContent = t('endTurn');
    let canEnd = appState === 'playing' && state.status === 'playing';
    if (isVsBoss && (vsBossRole !== 'party' || state.turnPhase !== 'party_act')) {
      canEnd = false;
    }
    els.btnEndTurn.disabled = !canEnd;
  }
}

function renderAll() {
  const state = getActiveState();
  scene.setState(state);

  els.encounterLabel.textContent = t('encounterLabel', {
    n: Math.min(state.totalEncounters || 3, (state.encounterIndex ?? 0) + 1),
    total: state.totalEncounters || 3,
  });
  els.bossName.textContent = state.boss?.id ? t(`boss_${state.boss.id}_name`) : '';
  els.statTurn.textContent = t('turnLabel', { n: state.turn ?? 1 });

  if (isMultiplayer && state.mode === 'coop') {
    const coopHero = ensureActiveCoopHero(state);
    els.statDeck.textContent = t('deckLabel', { n: coopHero?.deckCount ?? 0 });
    els.statDiscard.textContent = t('discardLabel', { n: coopHero?.discardCount ?? 0 });
    els.goalBanner.textContent = coopHero?.ready ? t('coop_waiting_allies') : t('goal_after_opening');
  } else if (isMultiplayer && state.mode === 'vs_boss') {
    els.statDeck.textContent = t('deckLabel', { n: state.deckCount ?? 0 });
    els.statDiscard.textContent = t('discardLabel', { n: state.discardCount ?? 0 });
    const role = getVsBossRole();
    if (state.turnPhase === 'boss_plan') {
      els.goalBanner.textContent = role === 'boss' ? t('boss_plan_note') : t('boss_plan_waiting');
    } else {
      els.goalBanner.textContent = t('goal_after_opening');
    }
  } else {
    els.statDeck.textContent = t('deckLabel', { n: state.deckCount ?? 0 });
    els.statDiscard.textContent = t('discardLabel', { n: state.discardCount ?? 0 });
    els.goalBanner.textContent = firstActionDone ? t('goal_after_opening') : t('goal_opening');
  }

  renderCoopBar(state);
  renderBossPlanPanel(state);
  renderHand(state);
  renderEnergy(state);
  renderTargetBar(state);

  if (state.status === 'won' || state.status === 'lost') {
    cancelTargetMode();
    if (!runRecorded) {
      runRecorded = true;
      saveRunToHistory(state);
      if (state.status === 'won') sfxWin();
      else sfxLose();
    }
    setAppState(state.status);
    renderSettlement(state);
  }
}

function handleEventsAudioAndToast(events, prevEncounter, nextState, playedCard) {
  const list = Array.isArray(events) ? events : [];
  if (list.length) {
    scene.pushEvents(list);
    sfxEvents(list);
    if (list.some((e) => e.kind === 'counter')) {
      const ref = list.find((e) => e.kind === 'counter');
      setToast(t('toast_counter_reflect', { dmg: ref?.amount ?? 0 }));
    } else if (list.some((e) => e.kind === 'break')) {
      setToast(t('toast_armor_broken'));
    }
  }

  if (nextState.encounterIndex > prevEncounter && nextState.status === 'playing') {
    sfxWin();
    setToast(t('toast_boss_cleared'));
  } else if (playedCard && !list.some((e) => e.kind === 'break' || e.kind === 'counter')) {
    setToast(
      t('toast_card_played', {
        hero: t(`hero_${playedCard.heroId}_name`),
        card: t(`card_${playedCard.id}_name`),
      })
    );
  }
}

function stepAction(action) {
  if (appState === 'paused') return false;
  const before = battle.getState();
  if (before.status !== 'playing') return false;

  // If invoked via window.__GA__.step() from Ready screen, enter playing seamlessly.
  if (appState === 'ready') {
    setAppState('playing');
  }

  const id = typeof action === 'string' ? action : action?.id;
  if (!id) return false;

  if (id === 'wait') {
    sfxClick();
    const bossName = before.boss?.id ? t(`boss_${before.boss.id}_name`) : '';
    const intentText = formatIntent(before.boss?.intent, getLocale());
    setToast(t('toast_wait', { boss: bossName, intent: intentText }));
    renderAll();
    return true;
  }

  if (id === 'end-turn') {
    const ok = battle.endTurn();
    if (!ok) return false;
    sfxEndTurn();
    const after = battle.getState();
    handleEventsAudioAndToast(after.events || [], before.encounterIndex, after, null);
    if (!after.events?.some((e) => e.kind === 'counter') && after.encounterIndex === before.encounterIndex) {
      setToast(t('toast_end_turn'));
    }
    renderAll();
    return true;
  }

  if (id.startsWith('play-')) {
    const handIndex = typeof action === 'object' && Number.isInteger(action.handIndex)
      ? action.handIndex
      : Number(id.slice(5));
    if (!Number.isInteger(handIndex) || handIndex < 0) return false;
    const playedCard = before.hand?.[handIndex] || null;
    const targetHeroId = typeof action === 'object' ? action.targetHeroId : undefined;
    const ok = battle.playCard(handIndex, targetHeroId);
    if (!ok) return false;
    if (!firstActionDone && handIndex === 0) {
      firstActionDone = true;
      els.toast.dataset.gaConfirmed = 'play-0';
    }
    sfxCard();
    const after = battle.getState();
    handleEventsAudioAndToast(after.events || [], before.encounterIndex, after, playedCard);
    renderAll();
    return true;
  }

  return false;
}

function resetGame(seedArg, targetState = 'ready') {
  cancelTargetMode();
  setCardPreview('');
  const nextSeed = typeof seedArg === 'object' && seedArg !== null
    ? Number(seedArg.seed ?? currentSeed)
    : seedArg !== undefined
      ? Number(seedArg)
      : currentSeed;
  currentSeed = (Number.isFinite(nextSeed) ? (nextSeed >>> 0) : 1989) || 1989;
  battle = createBattle({ seed: currentSeed });
  runRecorded = false;
  firstActionDone = false;
  delete els.toast.dataset.gaConfirmed;
  setToast(t('toast_ready'));
  if (targetState === 'ready') {
    audio.pauseBgm?.();
  }
  setAppState(targetState);
  renderAll();
}

function startBattle() {
  sfxClick();
  audio.startBgm?.();
  isMultiplayer = false;
  mpRoom = null;
  mpState = null;
  els.overlayLobby.hidden = true;
  if (battle.getState().status !== 'playing') {
    resetGame(currentSeed, 'playing');
  } else {
    setAppState('playing');
    setToast(t('toast_ready'));
    renderAll();
  }
}

function togglePause() {
  if (appState === 'playing') {
    sfxClick();
    audio.pauseBgm?.();
    setAppState('paused');
    els.btnResume.focus();
  } else if (appState === 'paused') {
    sfxClick();
    audio.resumeBgm?.();
    setAppState('playing');
    renderAll();
  }
}

// Button bindings
els.btnStart.addEventListener('click', startBattle);
els.btnPause.addEventListener('click', togglePause);
els.btnResume.addEventListener('click', togglePause);

for (const resetBtn of [els.btnHudReset, els.btnPauseReset, els.btnEndReset]) {
  resetBtn.addEventListener('click', () => {
    sfxClick();
    if (isMultiplayer || mpRoom) {
      leaveMultiplayerAndReturnToTitle();
    } else {
      resetGame(currentSeed, 'ready');
    }
  });
}

els.btnRestart.addEventListener('click', () => {
  sfxClick();
  audio.startBgm?.();
  if (isMultiplayer) {
    netClient.rematch();
  } else {
    resetGame((currentSeed + 1) >>> 0, 'playing');
  }
});

els.btnEndTurn.addEventListener('click', () => {
  audio.startBgm?.();
  cancelTargetMode();
  if (isMultiplayer) {
    const state = getActiveState();
    if (state.mode === 'coop') {
      const hero = ensureActiveCoopHero(state);
      if (hero && hero.alive) {
        sfxClick();
        netClient.setReady(hero.id, !hero.ready);
      }
    } else if (state.mode === 'vs_boss') {
      sfxEndTurn();
      netClient.endTurn();
    }
  } else {
    stepAction('end-turn');
  }
});

els.encounterBanner.addEventListener('click', () => {
  audio.startBgm?.();
  if (isMultiplayer) {
    sfxClick();
    const st = getActiveState();
    const bossName = st.boss?.id ? t(`boss_${st.boss.id}_name`) : '';
    const intentText = formatIntent(st.boss?.intent, getLocale());
    setToast(t('toast_wait', { boss: bossName, intent: intentText }));
  } else {
    stepAction('wait');
  }
});

for (const btn of [els.btnLocale, els.btnReadyLocale]) {
  btn.addEventListener('click', () => {
    sfxClick();
    toggleLocale();
    syncStaticCopy();
    if (!els.overlayLobby.hidden) renderLobby();
    renderAll();
    if (appState === 'won' || appState === 'lost') {
      renderSettlement(getActiveState());
    }
  });
}

for (const btn of [els.btnSound, els.btnReadySound]) {
  btn.addEventListener('click', () => {
    audio.toggleMute?.();
    syncSoundButtons();
    if (!audio.isMuted?.()) {
      sfxClick();
    }
  });
}

// Keyboard shortcuts:
// - Escape closes lobby or cancels ally targeting first; otherwise Escape / P pauses or resumes
// - R resets to Ready (ignored while typing in an input)
// - Enter on Ready starts Solo (respecting focused <button> and lobby overlay)
window.addEventListener('keydown', (e) => {
  const activeTag = document.activeElement?.tagName;
  const buttonFocused = activeTag === 'BUTTON';
  const inputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';

  if (e.key === 'Escape') {
    if (!els.overlayLobby.hidden) {
      e.preventDefault();
      closeLobby();
      return;
    }
    if (pendingTarget) {
      e.preventDefault();
      cancelTargetMode();
      return;
    }
    if (appState === 'playing' || appState === 'paused') {
      e.preventDefault();
      togglePause();
    }
    return;
  }

  if (inputFocused) return;

  if (e.key === 'p' || e.key === 'P') {
    if (appState === 'playing' || appState === 'paused') {
      e.preventDefault();
      togglePause();
    }
    return;
  }

  if (e.key === 'r' || e.key === 'R') {
    e.preventDefault();
    if (isMultiplayer || mpRoom) {
      leaveMultiplayerAndReturnToTitle();
    } else {
      resetGame(currentSeed, 'ready');
    }
    return;
  }

  if (e.key === 'Enter' && appState === 'ready' && els.overlayLobby.hidden && !buttonFocused) {
    e.preventDefault();
    startBattle();
  }
});

// Expose Game-Anything verification contract: window.__GA__
function computeScore(state) {
  const total = state.totalEncounters || 3;
  const bossRatio = state.boss?.maxHp ? 1 - Math.max(0, state.boss.hp) / state.boss.maxHp : 0;
  const cleared = state.status === 'won' ? total : (state.encounterIndex ?? 0);
  const m = state.metrics || {};
  const living = (state.heroes || []).filter((h) => h.alive).length;
  return Math.round(
    cleared * 1000 +
    (state.status === 'won' ? 0 : bossRatio * 500) +
    (m.countersReflected || 0) * 120 +
    (m.armorBroken || 0) * 80 +
    (m.debuffsCleansed || 0) * 60 +
    living * 100
  );
}

function computeProgress(state) {
  if (state.status === 'won') return 1;
  const total = state.totalEncounters || 3;
  const bossRatio = state.boss?.maxHp ? 1 - Math.max(0, state.boss.hp) / state.boss.maxHp : 0;
  return Math.max(0, Math.min(1, ((state.encounterIndex ?? 0) + bossRatio) / total));
}

function getActionTags(action) {
  const id = typeof action === 'string' ? action : action?.id;
  if (!id) return [];
  if (id === 'wait') return ['idle', 'inspect'];
  if (id === 'end-turn') return ['turn-end'];
  if (id.startsWith('play-')) {
    const idx = Number(id.slice(5));
    const card = battle.getState().hand?.[idx];
    return card ? ['card', card.heroId, card.type] : ['card'];
  }
  return [];
}

window.__GA__ = {
  version: 1,
  id: 'trio-of-rules',
  reset(seed) {
    const target = appState === 'ready' ? 'ready' : 'playing';
    resetGame(seed, target);
    return battle.getState();
  },
  state() {
    return battle.getState();
  },
  status() {
    return battle.getState().status;
  },
  phase() {
    const st = battle.getState();
    return `encounter-${(st.encounterIndex ?? 0) + 1}`;
  },
  score() {
    return computeScore(battle.getState());
  },
  progress() {
    return computeProgress(battle.getState());
  },
  actionTags(action) {
    return getActionTags(action);
  },
  legalActions() {
    const st = battle.getState();
    return st.status === 'playing' ? battle.getLegalActions() : [];
  },
  step(action) {
    return stepAction(action);
  },
  snapshot() {
    return battle.snapshot();
  },
  restore(snap) {
    battle.restore(snap);
    const st = battle.getState();
    if (st.status === 'won' || st.status === 'lost') {
      setAppState(st.status);
    } else if (appState === 'won' || appState === 'lost') {
      setAppState('playing');
    }
    renderAll();
  },
};

// Boot sequence
syncStaticCopy();
setAppState('ready');
setToast(t('toast_ready'));
renderAll();
scene.start();
window.__GA_READY__ = true;
