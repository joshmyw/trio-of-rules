import { createPrng } from './prng.js';
import {
  HEROES,
  CARDS,
  CARD_MAP,
  createStarterDeck,
  createHeroDeck,
} from './cards.js';
import {
  ENCOUNTERS,
  rollBossIntent,
  getIntentTemplate,
  getAvailableBossIntents,
} from './encounters.js';

export {
  HEROES,
  CARDS,
  CARD_MAP,
  createStarterDeck,
  createHeroDeck,
  ENCOUNTERS,
  getAvailableBossIntents,
};

const MAX_ENERGY = 3;
const HAND_SIZE = 4;
const COOP_MAX_ENERGY = 2;
const COOP_HAND_SIZE = 3;
const EMPOWERED_BONUS = 15;
const HERO_POISON_DAMAGE = 8;
const BOSS_POISON_DAMAGE = 10;

function createCleanHeroStatuses() {
  return {
    counter: false,
    taunt: false,
    exposed: false,
    poison: false,
    empowered: false,
  };
}

function createCleanBossStatuses() {
  return {
    vulnerable: false,
    poison: false,
    exposed: false,
  };
}

function cloneCard(card) {
  const copy = {
    id: card.id,
    heroId: card.heroId,
    cost: card.cost,
    type: card.type,
    power: card.power,
  };
  if (card.needsTarget) {
    copy.needsTarget = card.needsTarget;
  }
  return copy;
}

function createInitialHeroes(mode) {
  return HEROES.map((template) => {
    const base = {
      id: template.id,
      hp: template.maxHp,
      maxHp: template.maxHp,
      shield: 0,
      alive: true,
      statuses: createCleanHeroStatuses(),
    };
    if (mode === 'coop') {
      base.energy = COOP_MAX_ENERGY;
      base.maxEnergy = COOP_MAX_ENERGY;
      base.hand = [];
      base.drawPile = [];
      base.discardPile = [];
      base.ready = false;
    }
    return base;
  });
}

function cloneHeroForState(hero, mode) {
  const base = {
    id: hero.id,
    hp: hero.hp,
    maxHp: hero.maxHp,
    shield: hero.shield,
    alive: hero.alive,
    statuses: { ...hero.statuses },
  };
  if (mode === 'coop') {
    base.energy = hero.energy ?? 0;
    base.maxEnergy = hero.maxEnergy ?? COOP_MAX_ENERGY;
    base.hand = Array.isArray(hero.hand) ? hero.hand.map(cloneCard) : [];
    base.deckCount = Array.isArray(hero.drawPile) ? hero.drawPile.length : 0;
    base.discardCount = Array.isArray(hero.discardPile) ? hero.discardPile.length : 0;
    base.ready = Boolean(hero.ready);
  }
  return base;
}

function cloneHeroForSnapshot(hero, mode) {
  const base = {
    id: hero.id,
    hp: hero.hp,
    maxHp: hero.maxHp,
    shield: hero.shield,
    alive: hero.alive,
    statuses: { ...hero.statuses },
  };
  if (mode === 'coop') {
    base.energy = hero.energy ?? 0;
    base.maxEnergy = hero.maxEnergy ?? COOP_MAX_ENERGY;
    base.hand = Array.isArray(hero.hand) ? hero.hand.map(cloneCard) : [];
    base.drawPile = Array.isArray(hero.drawPile) ? hero.drawPile.map(cloneCard) : [];
    base.discardPile = Array.isArray(hero.discardPile) ? hero.discardPile.map(cloneCard) : [];
    base.ready = Boolean(hero.ready);
  }
  return base;
}

function cloneBoss(boss, mode) {
  const copy = {
    id: boss.id,
    hp: boss.hp,
    maxHp: boss.maxHp,
    armor: boss.armor,
    statuses: { ...boss.statuses },
    intent: boss.intent ? { ...boss.intent } : null,
  };
  if (mode === 'vs_boss') {
    copy.availableIntents = Array.isArray(boss.availableIntents)
      ? boss.availableIntents.map((item) => ({ ...item }))
      : [];
  }
  return copy;
}

function pickLowestHpHero(livingHeroes) {
  if (livingHeroes.length === 0) return null;
  const sorted = livingHeroes.slice().sort((a, b) => {
    const aInjured = a.hp < a.maxHp ? 0 : 1;
    const bInjured = b.hp < b.maxHp ? 0 : 1;
    if (aInjured !== bInjured) return aInjured - bInjured;
    const aRatio = a.hp / a.maxHp;
    const bRatio = b.hp / b.maxHp;
    if (aRatio !== bRatio) return aRatio - bRatio;
    return a.hp - b.hp;
  });
  return sorted[0];
}

function countHeroDebuffs(hero) {
  if (!hero || !hero.statuses) return 0;
  let count = 0;
  if (hero.statuses.exposed) count += 1;
  if (hero.statuses.poison) count += 1;
  if (hero.statuses.stun) count += 1;
  return count;
}

function cleanseHeroDebuffs(hero) {
  if (!hero || !hero.statuses) return 0;
  let cleansed = 0;
  if (hero.statuses.exposed) {
    hero.statuses.exposed = false;
    cleansed += 1;
  }
  if (hero.statuses.poison) {
    hero.statuses.poison = false;
    cleansed += 1;
  }
  if (hero.statuses.stun) {
    hero.statuses.stun = false;
    cleansed += 1;
  }
  return cleansed;
}

function pickDebuffedOrLowestHpHero(livingHeroes) {
  if (livingHeroes.length === 0) return null;
  const debuffed = livingHeroes.filter((h) => countHeroDebuffs(h) > 0);
  if (debuffed.length > 0) {
    return pickLowestHpHero(debuffed);
  }
  return pickLowestHpHero(livingHeroes);
}

export function createBattle({
  seed = 1989,
  mode = 'solo',
  disableCounterReflect = false,
} = {}) {
  const numericSeed = Number(seed);
  const prng = createPrng(numericSeed);
  let battleMode = mode === 'coop' || mode === 'vs_boss' ? mode : 'solo';

  let encounterIndex = 0;
  let turn = 1;
  let turnPhase = battleMode === 'vs_boss' ? 'boss_plan' : 'party_act';
  let energy = battleMode === 'coop' ? 0 : MAX_ENERGY;
  let status = 'playing';
  let heroes = createInitialHeroes(battleMode);
  let boss = null;
  let drawPile = [];
  let hand = [];
  let discardPile = [];
  let events = [];
  let lastIntentId = null;
  let metrics = {
    countersReflected: 0,
    armorBroken: 0,
    debuffsCleansed: 0,
    cardsPlayed: 0,
    totalDamageDealt: 0,
    turnsElapsed: 0,
  };

  function livingHeroes() {
    return heroes.filter((h) => h.alive);
  }

  function findHero(heroId) {
    return heroes.find((h) => h.id === heroId) || null;
  }

  function resolveAllyTarget(targetHeroId, fallbackFn) {
    const alive = livingHeroes();
    if (targetHeroId) {
      const requested = findHero(targetHeroId);
      if (requested && requested.alive) {
        return requested;
      }
    }
    return fallbackFn ? fallbackFn(alive) : pickLowestHpHero(alive);
  }

  function drawFromPiles(targetDrawPile, targetDiscardPile, targetHand, count) {
    for (let i = 0; i < count; i++) {
      if (targetDrawPile.length === 0) {
        if (targetDiscardPile.length === 0) break;
        const reshuffled = prng.shuffle(targetDiscardPile);
        targetDrawPile.push(...reshuffled);
        targetDiscardPile.length = 0;
      }
      const nextCard = targetDrawPile.pop();
      if (nextCard) {
        targetHand.push(nextCard);
      }
    }
  }

  function drawCards(count) {
    drawFromPiles(drawPile, discardPile, hand, count);
  }

  function drawHeroCards(hero, count) {
    if (!hero || !hero.alive) return;
    drawFromPiles(hero.drawPile, hero.discardPile, hero.hand, count);
  }

  function resetDeckAndDraw() {
    if (battleMode === 'coop') {
      drawPile = [];
      discardPile = [];
      hand = [];
      energy = 0;
      for (const hero of heroes) {
        if (hero.alive) {
          hero.drawPile = prng.shuffle(createHeroDeck(hero.id));
          hero.discardPile = [];
          hero.hand = [];
          hero.energy = COOP_MAX_ENERGY;
          hero.maxEnergy = COOP_MAX_ENERGY;
          hero.ready = false;
          drawHeroCards(hero, COOP_HAND_SIZE);
        } else {
          hero.drawPile = [];
          hero.discardPile = [];
          hero.hand = [];
          hero.energy = 0;
          hero.ready = false;
        }
      }
    } else {
      drawPile = prng.shuffle(createStarterDeck());
      discardPile = [];
      hand = [];
      drawCards(HAND_SIZE);
    }
  }

  function spawnEncounter(index) {
    encounterIndex = index;
    const template = ENCOUNTERS[encounterIndex];
    lastIntentId = null;
    boss = {
      id: template.id,
      hp: template.maxHp,
      maxHp: template.maxHp,
      armor: template.baseArmor,
      statuses: createCleanBossStatuses(),
      intent: null,
    };

    if (battleMode === 'vs_boss') {
      turnPhase = 'boss_plan';
      boss.intent = null;
      boss.availableIntents = getAvailableBossIntents(template, lastIntentId);
    } else {
      turnPhase = 'party_act';
      boss.intent = rollBossIntent(template, prng, livingHeroes(), lastIntentId);
      lastIntentId = boss.intent ? boss.intent.id : null;
    }
  }

  function handleBossDefeated() {
    if (encounterIndex >= ENCOUNTERS.length - 1) {
      status = 'won';
      return;
    }

    // Advance to next encounter: restore living heroes to fixed maxHp (zero stat creep).
    for (const hero of heroes) {
      if (hero.alive) {
        hero.hp = hero.maxHp;
        hero.shield = 0;
        hero.statuses = createCleanHeroStatuses();
        if (battleMode === 'coop') {
          hero.ready = false;
        }
      }
    }

    if (battleMode !== 'coop') {
      energy = MAX_ENERGY;
    }
    spawnEncounter(encounterIndex + 1);
    resetDeckAndDraw();
  }

  function peekBossDamageMultiplier() {
    let mult = 1;
    if (boss.statuses.vulnerable) {
      mult *= 1.5;
    }
    if (boss.statuses.exposed) {
      mult *= 1.5;
    }
    return mult;
  }

  function computeBossDamageMultiplier() {
    let mult = 1;
    if (boss.statuses.vulnerable) {
      mult *= 1.5;
      boss.statuses.vulnerable = false;
    }
    if (boss.statuses.exposed) {
      mult *= 1.5;
    }
    return mult;
  }

  function killHeroIfZero(hero) {
    if (hero.hp <= 0) {
      hero.hp = 0;
      hero.alive = false;
      hero.shield = 0;
      hero.statuses = createCleanHeroStatuses();
      if (battleMode === 'coop') {
        hero.energy = 0;
        hero.ready = false;
      }
    }
  }

  // Initialize Encounter 0
  spawnEncounter(0);
  resetDeckAndDraw();

  function getState() {
    return {
      seed: numericSeed,
      mode: battleMode,
      turnPhase,
      encounterIndex,
      totalEncounters: ENCOUNTERS.length,
      turn,
      energy,
      maxEnergy: battleMode === 'coop' ? COOP_MAX_ENERGY : MAX_ENERGY,
      status,
      heroes: heroes.map((h) => cloneHeroForState(h, battleMode)),
      boss: cloneBoss(boss, battleMode),
      hand: hand.map(cloneCard),
      deckCount: drawPile.length,
      discardCount: discardPile.length,
      events: events.map((e) => ({ ...e })),
      metrics: { ...metrics },
    };
  }

  function getLegalActions() {
    if (status !== 'playing') return [];

    if (battleMode === 'vs_boss' && turnPhase === 'boss_plan') {
      const actions = [];
      const avail = getAvailableBossIntents(ENCOUNTERS[encounterIndex], lastIntentId);
      const alive = livingHeroes();
      for (const intent of avail) {
        if (intent.cooldown) continue;
        if (
          intent.kind === 'attack' ||
          intent.kind === 'heavy' ||
          intent.kind === 'debuff'
        ) {
          for (const h of alive) {
            actions.push({
              id: `boss-intent-${intent.id}-${h.id}`,
              type: 'boss-intent',
              intentId: intent.id,
              targetHeroId: h.id,
              label: intent.id,
            });
          }
        } else {
          actions.push({
            id: `boss-intent-${intent.id}`,
            type: 'boss-intent',
            intentId: intent.id,
            targetHeroId: null,
            label: intent.id,
          });
        }
      }
      actions.push({ id: 'wait', type: 'wait', label: 'Wait', idle: true });
      return actions;
    }

    if (battleMode === 'coop') {
      const actions = [];
      for (const hero of livingHeroes()) {
        for (let i = 0; i < hero.hand.length; i++) {
          const card = hero.hand[i];
          if (hero.energy >= card.cost) {
            actions.push({
              id: `play-${hero.id}-${i}`,
              type: 'play',
              heroId: hero.id,
              handIndex: i,
              label: card.id,
            });
          }
        }
        actions.push({
          id: `ready-${hero.id}`,
          type: 'ready',
          heroId: hero.id,
          label: `Ready ${hero.id}`,
        });
      }
      actions.push({ id: 'wait', type: 'wait', label: 'Wait', idle: true });
      return actions;
    }

    const actions = [];
    for (let i = 0; i < hand.length; i++) {
      const card = hand[i];
      const hero = findHero(card.heroId);
      if (hero && hero.alive && energy >= card.cost) {
        actions.push({
          id: `play-${i}`,
          type: 'play',
          handIndex: i,
          label: card.id,
        });
      }
    }
    actions.push({ id: 'end-turn', type: 'end-turn', label: 'End Turn' });
    actions.push({ id: 'wait', type: 'wait', label: 'Wait', idle: true });
    return actions;
  }

  function previewCard(handIndex, targetHeroId, seatHeroId) {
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

    if (status !== 'playing') return result;
    if (battleMode === 'vs_boss' && turnPhase !== 'party_act') return result;

    let card = null;
    let hero = null;

    if (battleMode === 'coop') {
      hero = findHero(seatHeroId);
      if (!hero || !hero.alive) return result;
      if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= hero.hand.length) {
        return result;
      }
      card = hero.hand[handIndex];
    } else {
      if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= hand.length) {
        return result;
      }
      card = hand[handIndex];
      hero = card ? findHero(card.heroId) : null;
    }

    if (!card || !hero || !hero.alive) return result;

    const mult = peekBossDamageMultiplier();
    const estimateAttack = (baseDmg, ignoresArmor = false) => {
      const empoweredDmg = hero.statuses.empowered ? baseDmg + EMPOWERED_BONUS : baseDmg;
      const total = Math.round(empoweredDmg * mult);
      if (ignoresArmor) return total;
      const absorbed = Math.min(boss.armor, total);
      return total - absorbed;
    };

    const alive = livingHeroes();

    switch (card.id) {
      case 'auro_counter': {
        if (!disableCounterReflect && boss.intent && boss.intent.kind !== 'guard') {
          const baseReflect =
            boss.intent.damage + (hero.statuses.empowered ? EMPOWERED_BONUS : 0);
          result.reflectEstimate = Math.round(baseReflect * mult);
        }
        break;
      }

      case 'armillary_guard': {
        result.shield = card.power * alive.length;
        break;
      }

      case 'bulwark_bash': {
        const base = card.power + Math.floor(hero.shield * 0.5);
        result.damage = estimateAttack(base, false);
        result.shield = 10;
        break;
      }

      case 'aegis_swap': {
        result.shield = card.power;
        break;
      }

      case 'reckless_cleave': {
        result.damage = estimateAttack(card.power, false);
        break;
      }

      case 'shatter_strike': {
        result.breaksArmor = boss.armor > 0;
        result.damage = estimateAttack(card.power, true);
        break;
      }

      case 'feint_step': {
        result.damage = estimateAttack(card.power, false);
        result.cleanses = hero.statuses.exposed ? 1 : 0;
        result.shield = 12;
        break;
      }

      case 'exploit_mark': {
        const marked = Boolean(
          boss.statuses.vulnerable || boss.statuses.poison || boss.statuses.exposed
        );
        const base = marked ? card.power * 2 : card.power;
        result.damage = estimateAttack(base, false);
        break;
      }

      case 'meadow_balm': {
        const target = resolveAllyTarget(targetHeroId, pickLowestHpHero);
        if (target) {
          result.heal = Math.min(target.maxHp - target.hp, card.power);
        }
        let cleanseCount = 0;
        for (const ally of alive) {
          cleanseCount += countHeroDebuffs(ally);
        }
        result.cleanses = cleanseCount;
        break;
      }

      case 'tactical_focus': {
        result.energyGain = 2;
        break;
      }

      case 'sunlit_ward': {
        let totalHeal = 0;
        for (const ally of alive) {
          totalHeal += Math.min(ally.maxHp - ally.hp, card.power);
        }
        result.heal = totalHeal;
        result.shield = 10 * alive.length;
        break;
      }

      case 'clarity_draught': {
        const target = resolveAllyTarget(targetHeroId, pickDebuffedOrLowestHpHero);
        result.cleanses = target ? countHeroDebuffs(target) : 0;
        result.draws = 1;
        break;
      }

      default:
        break;
    }

    return result;
  }

  function playCard(handIndex, targetHeroId, seatHeroId) {
    if (status !== 'playing') return false;
    if (battleMode === 'vs_boss' && turnPhase !== 'party_act') return false;

    let card = null;
    let hero = null;

    if (battleMode === 'coop') {
      hero = findHero(seatHeroId);
      if (!hero || !hero.alive) return false;
      if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= hero.hand.length) {
        return false;
      }
      card = hero.hand[handIndex];
      if (!card || card.heroId !== hero.id) return false;
      if (hero.energy < card.cost) return false;

      events = [];
      hero.energy -= card.cost;
      hero.ready = false;
      hero.hand.splice(handIndex, 1);
      hero.discardPile.push(card);
      metrics.cardsPlayed += 1;
    } else {
      if (!Number.isInteger(handIndex) || handIndex < 0 || handIndex >= hand.length) {
        return false;
      }
      card = hand[handIndex];
      if (!card) return false;

      hero = findHero(card.heroId);
      if (!hero || !hero.alive) return false;
      if (energy < card.cost) return false;

      events = [];
      energy -= card.cost;
      hand.splice(handIndex, 1);
      discardPile.push(card);
      metrics.cardsPlayed += 1;
    }

    switch (card.id) {
      case 'auro_counter': {
        hero.statuses.counter = true;
        events.push({
          kind: 'buff',
          target: hero.id,
          amount: 0,
          heroId: hero.id,
        });
        break;
      }

      case 'armillary_guard': {
        hero.statuses.taunt = true;
        for (const ally of livingHeroes()) {
          ally.shield += card.power;
          events.push({
            kind: 'shield',
            target: ally.id,
            amount: card.power,
            heroId: hero.id,
          });
        }
        break;
      }

      case 'bulwark_bash': {
        let baseDmg = card.power + Math.floor(hero.shield * 0.5);
        if (hero.statuses.empowered) {
          baseDmg += EMPOWERED_BONUS;
          hero.statuses.empowered = false;
        }
        const totalDmg = Math.round(baseDmg * computeBossDamageMultiplier());
        const absorbed = Math.min(boss.armor, totalDmg);
        boss.armor -= absorbed;
        const hpDmg = totalDmg - absorbed;
        boss.hp = Math.max(0, boss.hp - hpDmg);
        metrics.totalDamageDealt += hpDmg;

        events.push({
          kind: 'damage',
          target: 'boss',
          amount: hpDmg,
          heroId: hero.id,
        });

        hero.shield += 10;
        events.push({
          kind: 'shield',
          target: hero.id,
          amount: 10,
          heroId: hero.id,
        });
        break;
      }

      case 'aegis_swap': {
        const target = resolveAllyTarget(targetHeroId, pickLowestHpHero);
        hero.statuses.taunt = true;
        if (target) {
          target.shield += card.power;
          events.push({
            kind: 'shield',
            target: target.id,
            amount: card.power,
            heroId: hero.id,
          });
        }
        events.push({
          kind: 'buff',
          target: hero.id,
          amount: 0,
          heroId: hero.id,
        });
        break;
      }

      case 'reckless_cleave': {
        let baseDmg = card.power;
        if (hero.statuses.empowered) {
          baseDmg += EMPOWERED_BONUS;
          hero.statuses.empowered = false;
        }
        const totalDmg = Math.round(baseDmg * computeBossDamageMultiplier());
        const absorbed = Math.min(boss.armor, totalDmg);
        boss.armor -= absorbed;
        const hpDmg = totalDmg - absorbed;
        boss.hp = Math.max(0, boss.hp - hpDmg);
        metrics.totalDamageDealt += hpDmg;

        events.push({
          kind: 'damage',
          target: 'boss',
          amount: hpDmg,
          heroId: hero.id,
        });

        hero.statuses.exposed = true;
        events.push({
          kind: 'debuff',
          target: hero.id,
          amount: 0,
          heroId: hero.id,
        });
        break;
      }

      case 'shatter_strike': {
        const hadArmor = boss.armor > 0;
        const brokenArmor = boss.armor;
        if (hadArmor) {
          boss.armor = 0;
          metrics.armorBroken += 1;
          events.push({
            kind: 'break',
            target: 'boss',
            amount: brokenArmor,
            heroId: hero.id,
          });
        }

        let baseDmg = card.power;
        if (hero.statuses.empowered) {
          baseDmg += EMPOWERED_BONUS;
          hero.statuses.empowered = false;
        }
        const totalDmg = Math.round(baseDmg * computeBossDamageMultiplier());
        boss.hp = Math.max(0, boss.hp - totalDmg);
        metrics.totalDamageDealt += totalDmg;

        events.push({
          kind: 'damage',
          target: 'boss',
          amount: totalDmg,
          heroId: hero.id,
        });

        if (hadArmor && boss.hp > 0) {
          boss.statuses.vulnerable = true;
          events.push({
            kind: 'debuff',
            target: 'boss',
            amount: 0,
            heroId: hero.id,
          });
        }
        break;
      }

      case 'feint_step': {
        let baseDmg = card.power;
        if (hero.statuses.empowered) {
          baseDmg += EMPOWERED_BONUS;
          hero.statuses.empowered = false;
        }
        const totalDmg = Math.round(baseDmg * computeBossDamageMultiplier());
        const absorbed = Math.min(boss.armor, totalDmg);
        boss.armor -= absorbed;
        const hpDmg = totalDmg - absorbed;
        boss.hp = Math.max(0, boss.hp - hpDmg);
        metrics.totalDamageDealt += hpDmg;

        events.push({
          kind: 'damage',
          target: 'boss',
          amount: hpDmg,
          heroId: hero.id,
        });

        if (hero.statuses.exposed) {
          hero.statuses.exposed = false;
          metrics.debuffsCleansed += 1;
          events.push({
            kind: 'buff',
            target: hero.id,
            amount: 1,
            heroId: hero.id,
          });
        }

        hero.shield += 12;
        events.push({
          kind: 'shield',
          target: hero.id,
          amount: 12,
          heroId: hero.id,
        });
        break;
      }

      case 'exploit_mark': {
        const bossHasDebuff = Boolean(
          boss.statuses.vulnerable || boss.statuses.poison || boss.statuses.exposed
        );
        let baseDmg = bossHasDebuff ? card.power * 2 : card.power;
        if (hero.statuses.empowered) {
          baseDmg += EMPOWERED_BONUS;
          hero.statuses.empowered = false;
        }
        const totalDmg = Math.round(baseDmg * computeBossDamageMultiplier());
        const absorbed = Math.min(boss.armor, totalDmg);
        boss.armor -= absorbed;
        const hpDmg = totalDmg - absorbed;
        boss.hp = Math.max(0, boss.hp - hpDmg);
        metrics.totalDamageDealt += hpDmg;

        events.push({
          kind: 'damage',
          target: 'boss',
          amount: hpDmg,
          heroId: hero.id,
        });
        break;
      }

      case 'meadow_balm': {
        const alive = livingHeroes();
        const target = resolveAllyTarget(targetHeroId, pickLowestHpHero);
        if (target) {
          const before = target.hp;
          target.hp = Math.min(target.maxHp, target.hp + card.power);
          const healed = target.hp - before;
          events.push({
            kind: 'heal',
            target: target.id,
            amount: healed,
            heroId: hero.id,
          });
        }

        let cleansed = 0;
        for (const ally of alive) {
          cleansed += cleanseHeroDebuffs(ally);
        }
        if (cleansed > 0) {
          metrics.debuffsCleansed += cleansed;
          events.push({
            kind: 'buff',
            target: 'party',
            amount: cleansed,
            heroId: hero.id,
          });
        }
        break;
      }

      case 'tactical_focus': {
        if (battleMode === 'coop') {
          const target = resolveAllyTarget(targetHeroId, () => hero);
          if (target) {
            target.energy += 2;
            target.statuses.empowered = true;
            events.push({
              kind: 'buff',
              target: target.id,
              amount: 2,
              heroId: hero.id,
            });
          }
        } else {
          energy += 2;
          for (const ally of livingHeroes()) {
            ally.statuses.empowered = true;
          }
          events.push({
            kind: 'buff',
            target: 'party',
            amount: 2,
            heroId: hero.id,
          });
        }
        break;
      }

      case 'sunlit_ward': {
        for (const ally of livingHeroes()) {
          const before = ally.hp;
          ally.hp = Math.min(ally.maxHp, ally.hp + card.power);
          const healed = ally.hp - before;
          events.push({
            kind: 'heal',
            target: ally.id,
            amount: healed,
            heroId: hero.id,
          });
          ally.shield += 10;
          events.push({
            kind: 'shield',
            target: ally.id,
            amount: 10,
            heroId: hero.id,
          });
        }
        break;
      }

      case 'clarity_draught': {
        const target = resolveAllyTarget(targetHeroId, pickDebuffedOrLowestHpHero);
        if (target) {
          const cleansed = cleanseHeroDebuffs(target);
          if (cleansed > 0) {
            metrics.debuffsCleansed += cleansed;
          }
          target.statuses.empowered = true;
          if (battleMode === 'coop') {
            drawHeroCards(target, 1);
          } else {
            drawCards(1);
          }
          events.push({
            kind: 'buff',
            target: target.id,
            amount: 1,
            heroId: hero.id,
          });
        }
        break;
      }

      default:
        break;
    }

    if (boss.hp <= 0) {
      handleBossDefeated();
    }

    return true;
  }

  function commitBossIntent(intentId, targetHeroId = null) {
    if (battleMode !== 'vs_boss') return false;
    if (status !== 'playing') return false;
    if (turnPhase !== 'boss_plan') return false;

    const encounter = ENCOUNTERS[encounterIndex];
    const available = getAvailableBossIntents(encounter, lastIntentId);
    const chosen = available.find((item) => item.id === intentId);
    if (!chosen || chosen.cooldown) return false;

    let resolvedTarget = null;
    if (
      chosen.kind === 'attack' ||
      chosen.kind === 'heavy' ||
      chosen.kind === 'debuff'
    ) {
      if (!targetHeroId) return false;
      const target = findHero(targetHeroId);
      if (!target || !target.alive) return false;
      resolvedTarget = target.id;
    }

    events = [];
    boss.intent = {
      id: chosen.id,
      kind: chosen.kind,
      damage: chosen.damage,
      debuff: chosen.debuff,
      targetHeroId: resolvedTarget,
    };
    lastIntentId = chosen.id;
    turnPhase = 'party_act';
    boss.availableIntents = getAvailableBossIntents(encounter, lastIntentId);
    return true;
  }

  function setHeroReady(heroId, ready = true) {
    if (battleMode !== 'coop' || status !== 'playing') {
      return { ok: false, resolved: false };
    }
    const hero = findHero(heroId);
    if (!hero || !hero.alive) {
      return { ok: false, resolved: false };
    }
    hero.ready = Boolean(ready);

    const alive = livingHeroes();
    const allReady = alive.length > 0 && alive.every((h) => h.ready);
    if (allReady) {
      endTurn();
      return { ok: true, resolved: true };
    }
    return { ok: true, resolved: false };
  }

  function endTurn() {
    if (status !== 'playing') return false;
    if (battleMode === 'vs_boss' && turnPhase !== 'party_act') return false;

    events = [];
    metrics.turnsElapsed += 1;

    const preExposedHeroes = new Set(
      heroes.filter((h) => h.alive && h.statuses.exposed).map((h) => h.id)
    );
    const bossWasExposedBeforeTurn = Boolean(boss.statuses.exposed);
    const bossAppliedExposed = new Set();

    const intent = boss.intent;
    const template = intent ? getIntentTemplate(encounterIndex, intent.id) : null;

    if (intent) {
      if (intent.kind === 'guard') {
        const armorGain = template ? template.armorGain : 16;
        const healAmount = template ? template.healAmount : 0;
        if (armorGain > 0) {
          boss.armor += armorGain;
          events.push({
            kind: 'shield',
            target: 'boss',
            amount: armorGain,
            heroId: 'boss',
          });
        }
        if (healAmount > 0) {
          const before = boss.hp;
          boss.hp = Math.min(boss.maxHp, boss.hp + healAmount);
          const healed = boss.hp - before;
          if (healed > 0) {
            events.push({
              kind: 'heal',
              target: 'boss',
              amount: healed,
              heroId: 'boss',
            });
          }
        }
      } else {
        // Offensive intent: 'attack' | 'heavy' | 'debuff' | 'aoe'
        const warden = findHero('warden');
        const counterActive =
          !disableCounterReflect && warden && warden.alive && warden.statuses.counter;

        if (counterActive) {
          let reflectBase = intent.damage;
          if (warden.statuses.empowered) {
            reflectBase += EMPOWERED_BONUS;
            warden.statuses.empowered = false;
          }
          const reflectedDmg = Math.round(reflectBase * computeBossDamageMultiplier());
          boss.hp = Math.max(0, boss.hp - reflectedDmg);
          metrics.countersReflected += 1;
          metrics.totalDamageDealt += reflectedDmg;

          events.push({
            kind: 'counter',
            target: 'boss',
            amount: reflectedDmg,
            heroId: 'warden',
          });

          if (intent.debuff && boss.hp > 0) {
            if (intent.debuff === 'poison') {
              boss.statuses.poison = true;
            } else if (intent.debuff === 'exposed') {
              boss.statuses.exposed = true;
            }
            events.push({
              kind: 'debuff',
              target: 'boss',
              amount: 0,
              heroId: 'warden',
            });
          }
        } else {
          // Resolve targets
          let targets = [];
          if (intent.kind === 'aoe') {
            targets = livingHeroes();
          } else if (warden && warden.alive && warden.statuses.taunt) {
            targets = [warden];
          } else {
            const preferred = intent.targetHeroId ? findHero(intent.targetHeroId) : null;
            if (preferred && preferred.alive) {
              targets = [preferred];
            } else {
              const alive = livingHeroes();
              if (alive.length > 0) targets = [alive[0]];
            }
          }

          for (const target of targets) {
            let incoming = intent.damage;
            if (target.statuses.exposed) {
              incoming = Math.round(incoming * 1.5);
            }
            const absorbed = Math.min(target.shield, incoming);
            target.shield -= absorbed;
            const hpDmg = incoming - absorbed;
            target.hp = Math.max(0, target.hp - hpDmg);

            if (hpDmg > 0) {
              events.push({
                kind: 'damage',
                target: target.id,
                amount: hpDmg,
                heroId: 'boss',
              });
            } else if (absorbed > 0) {
              events.push({
                kind: 'shield',
                target: target.id,
                amount: absorbed,
                heroId: 'boss',
              });
            }

            killHeroIfZero(target);

            if (target.alive && intent.debuff) {
              if (intent.debuff === 'poison') {
                target.statuses.poison = true;
              } else if (intent.debuff === 'exposed') {
                target.statuses.exposed = true;
                bossAppliedExposed.add(target.id);
              }
              events.push({
                kind: 'debuff',
                target: target.id,
                amount: 0,
                heroId: 'boss',
              });
            }
          }
        }
      }
    }

    // Check if boss died from Counter reflect
    if (boss.hp <= 0) {
      handleBossDefeated();
      return true;
    }

    // Tick boss poison
    if (boss.statuses.poison && boss.hp > 0) {
      boss.hp = Math.max(0, boss.hp - BOSS_POISON_DAMAGE);
      metrics.totalDamageDealt += BOSS_POISON_DAMAGE;
      events.push({
        kind: 'damage',
        target: 'boss',
        amount: BOSS_POISON_DAMAGE,
        heroId: 'warden',
      });
      if (boss.hp <= 0) {
        handleBossDefeated();
        return true;
      }
    }

    // Tick hero poison
    for (const hero of livingHeroes()) {
      if (hero.statuses.poison) {
        hero.hp = Math.max(0, hero.hp - HERO_POISON_DAMAGE);
        events.push({
          kind: 'damage',
          target: hero.id,
          amount: HERO_POISON_DAMAGE,
          heroId: 'boss',
        });
        killHeroIfZero(hero);
      }
    }

    // Check party wipe
    if (livingHeroes().length === 0) {
      status = 'lost';
      return true;
    }

    // Expire round statuses & shields
    for (const hero of livingHeroes()) {
      hero.shield = 0;
      hero.statuses.counter = false;
      hero.statuses.taunt = false;
      if (preExposedHeroes.has(hero.id) && !bossAppliedExposed.has(hero.id)) {
        hero.statuses.exposed = false;
      }
    }

    if (bossWasExposedBeforeTurn) {
      boss.statuses.exposed = false;
    }

    // Discard remaining hands, draw fresh cards, reset energy
    if (battleMode === 'coop') {
      for (const hero of heroes) {
        if (hero.alive) {
          while (hero.hand.length > 0) {
            hero.discardPile.push(hero.hand.pop());
          }
          drawHeroCards(hero, COOP_HAND_SIZE);
          hero.energy = COOP_MAX_ENERGY;
          hero.ready = false;
        } else {
          hero.energy = 0;
          hero.ready = false;
        }
      }
    } else {
      while (hand.length > 0) {
        discardPile.push(hand.pop());
      }
      drawCards(HAND_SIZE);
      energy = MAX_ENERGY;
    }

    turn += 1;

    const currentEncounter = ENCOUNTERS[encounterIndex];
    if (battleMode === 'vs_boss') {
      turnPhase = 'boss_plan';
      boss.intent = null;
      boss.availableIntents = getAvailableBossIntents(currentEncounter, lastIntentId);
    } else {
      boss.intent = rollBossIntent(currentEncounter, prng, livingHeroes(), lastIntentId);
      lastIntentId = boss.intent ? boss.intent.id : null;
    }

    return true;
  }

  function snapshot() {
    return {
      seed: numericSeed,
      mode: battleMode,
      turnPhase,
      prngState: prng.getState(),
      encounterIndex,
      turn,
      energy,
      status,
      heroes: heroes.map((h) => cloneHeroForSnapshot(h, battleMode)),
      boss: cloneBoss(boss, battleMode),
      drawPile: drawPile.map(cloneCard),
      hand: hand.map(cloneCard),
      discardPile: discardPile.map(cloneCard),
      events: events.map((e) => ({ ...e })),
      lastIntentId,
      metrics: { ...metrics },
    };
  }

  function restore(snap) {
    if (!snap || typeof snap !== 'object') return false;
    if (snap.mode === 'solo' || snap.mode === 'coop' || snap.mode === 'vs_boss') {
      battleMode = snap.mode;
    }
    prng.setState(snap.prngState);
    encounterIndex = snap.encounterIndex;
    turn = snap.turn;
    turnPhase =
      snap.turnPhase ??
      (battleMode === 'vs_boss' && !snap.boss?.intent ? 'boss_plan' : 'party_act');
    energy = snap.energy;
    status = snap.status;
    heroes = snap.heroes.map((h) => cloneHeroForSnapshot(h, battleMode));
    boss = cloneBoss(snap.boss, battleMode);
    if (battleMode === 'vs_boss' && (!boss.availableIntents || boss.availableIntents.length === 0)) {
      boss.availableIntents = getAvailableBossIntents(
        ENCOUNTERS[encounterIndex],
        snap.lastIntentId ?? null
      );
    }
    drawPile = snap.drawPile.map(cloneCard);
    hand = snap.hand.map(cloneCard);
    discardPile = snap.discardPile.map(cloneCard);
    events = snap.events.map((e) => ({ ...e }));
    lastIntentId = snap.lastIntentId ?? null;
    metrics = { ...snap.metrics };
    return true;
  }

  return {
    getState,
    playCard,
    previewCard,
    endTurn,
    setHeroReady,
    commitBossIntent,
    getLegalActions,
    snapshot,
    restore,
  };
}
