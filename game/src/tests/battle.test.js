import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HEROES,
  CARDS,
  CARD_MAP,
  ENCOUNTERS,
  createStarterDeck,
  createHeroDeck,
  getAvailableBossIntents,
  createBattle,
} from '../engine/battle.js';

function playGreedyTurn(battle) {
  const startEncounter = battle.getState().encounterIndex;
  let guard = 0;
  while (guard < 12) {
    guard += 1;
    const state = battle.getState();
    if (state.status !== 'playing' || state.encounterIndex !== startEncounter) return;

    const intent = state.boss.intent;
    const offensiveIntent = intent && intent.kind !== 'guard';
    const isPlayable = (c) =>
      state.energy >= c.cost &&
      Boolean(state.heroes.find((h) => h.id === c.heroId)?.alive);

    // Priority 1: Tactical Focus or Clarity Draught for energy/empower/draw
    let idx = state.hand.findIndex(
      (c) => (c.id === 'tactical_focus' || c.id === 'clarity_draught') && isPlayable(c)
    );
    // Priority 2: Auro Counter when boss is attacking/debuffing
    if (idx === -1 && offensiveIntent) {
      idx = state.hand.findIndex((c) => c.id === 'auro_counter' && isPlayable(c));
    }
    // Priority 3: Shatter Strike if boss has armor
    if (idx === -1 && state.boss.armor > 0) {
      idx = state.hand.findIndex((c) => c.id === 'shatter_strike' && isPlayable(c));
    }
    // Priority 4: Meadow Balm or Sunlit Ward if anyone is hurt or debuffed
    const needsHealOrCleanse = state.heroes.some(
      (h) =>
        h.alive &&
        (h.hp < h.maxHp * 0.75 || h.statuses.poison || h.statuses.exposed)
    );
    if (idx === -1 && needsHealOrCleanse) {
      idx = state.hand.findIndex(
        (c) => (c.id === 'meadow_balm' || c.id === 'sunlit_ward') && isPlayable(c)
      );
    }
    // Priority 5: High-value attacks (Exploit Mark on debuffed boss, Reckless Cleave, Shatter, Feint, Bulwark)
    if (idx === -1) {
      idx = state.hand.findIndex(
        (c) =>
          (c.id === 'exploit_mark' ||
            c.id === 'reckless_cleave' ||
            c.id === 'shatter_strike' ||
            c.id === 'feint_step' ||
            c.id === 'bulwark_bash') &&
          isPlayable(c)
      );
    }
    // Priority 6: Armillary Guard or Aegis Swap for shields
    if (idx === -1 && offensiveIntent) {
      idx = state.hand.findIndex(
        (c) => (c.id === 'armillary_guard' || c.id === 'aegis_swap') && isPlayable(c)
      );
    }

    if (idx === -1) break;
    const ok = battle.playCard(idx);
    if (!ok) break;
  }

  if (
    battle.getState().status === 'playing' &&
    battle.getState().encounterIndex === startEncounter
  ) {
    battle.endTurn();
  }
}

test('exports fixed HEROES, 12 CARDS, ENCOUNTERS, deck builders, and initial solo state contract', () => {
  assert.equal(HEROES.length, 3);
  assert.deepEqual(
    HEROES.map((h) => [h.id, h.maxHp, h.role]),
    [
      ['warden', 120, 'tank'],
      ['striker', 85, 'dps'],
      ['mender', 95, 'healer'],
    ]
  );
  assert.equal(CARDS.length, 12);
  assert.equal(CARDS.filter((c) => c.heroId === 'warden').length, 4);
  assert.equal(CARDS.filter((c) => c.heroId === 'striker').length, 4);
  assert.equal(CARDS.filter((c) => c.heroId === 'mender').length, 4);
  // Mender has 0 direct ATK cards
  assert.equal(
    CARDS.filter((c) => c.heroId === 'mender' && (c.type === 'attack' || c.type === 'break')).length,
    0
  );

  const starterDeck = createStarterDeck();
  assert.equal(starterDeck.length, 12);
  assert.equal(new Set(starterDeck.map((c) => c.id)).size, 12);

  for (const hero of HEROES) {
    const heroDeck = createHeroDeck(hero.id);
    assert.equal(heroDeck.length, 8);
    assert.ok(heroDeck.every((c) => c.heroId === hero.id));
    assert.equal(new Set(heroDeck.map((c) => c.id)).size, 4);
  }

  assert.equal(ENCOUNTERS.length, 3);
  assert.deepEqual(
    ENCOUNTERS.map((e) => e.id),
    ['mossback_boar', 'thorn_stag', 'omega_bear']
  );

  const battle = createBattle({ seed: 1989 });
  const state = battle.getState();

  assert.equal(state.seed, 1989);
  assert.equal(state.mode, 'solo');
  assert.equal(state.turnPhase, 'party_act');
  assert.equal(state.encounterIndex, 0);
  assert.equal(state.totalEncounters, 3);
  assert.equal(state.turn, 1);
  assert.equal(state.energy, 3);
  assert.equal(state.maxEnergy, 3);
  assert.equal(state.status, 'playing');
  assert.equal(state.hand.length, 4);
  assert.equal(state.deckCount, 8);
  assert.equal(state.discardCount, 0);
  assert.equal(state.boss.id, 'mossback_boar');
  assert.equal(state.boss.maxHp, 135);
  assert.equal(state.boss.armor, 12);
  assert.ok(state.boss.intent);
});

test('fixed stats across encounters: zero leveling or stat creep when advancing bosses', () => {
  const battle = createBattle({ seed: 2026 });
  let sawEncounter1 = false;
  let sawEncounter2 = false;

  for (let t = 0; t < 80 && battle.getState().status === 'playing'; t++) {
    const prevEnc = battle.getState().encounterIndex;
    playGreedyTurn(battle);
    const next = battle.getState();

    assert.deepEqual(
      next.heroes.map((h) => [h.id, h.maxHp]),
      [
        ['warden', 120],
        ['striker', 85],
        ['mender', 95],
      ]
    );

    if (next.encounterIndex > prevEnc) {
      for (const hero of next.heroes) {
        if (hero.alive) {
          assert.equal(hero.hp, hero.maxHp);
          assert.equal(hero.shield, 0);
        }
      }
      if (next.encounterIndex === 1) sawEncounter1 = true;
      if (next.encounterIndex === 2) sawEncounter2 = true;
    }
  }

  assert.ok(sawEncounter1, 'should advance to encounter 1 (thorn_stag)');
  assert.ok(sawEncounter2, 'should advance to encounter 2 (omega_bear)');
});

test('Auro Counter reflects 100% boss damage (+15 if empowered) and debuff onto boss with 0 party damage', () => {
  const battle = createBattle({ seed: 42 });
  const snap = battle.snapshot();

  snap.encounterIndex = 1;
  snap.boss = {
    id: 'thorn_stag',
    hp: 165,
    maxHp: 165,
    armor: 16,
    statuses: { vulnerable: false, poison: false, exposed: false },
    intent: {
      id: 'thorn_hex',
      kind: 'debuff',
      damage: 20,
      debuff: 'poison',
      targetHeroId: 'striker',
    },
  };
  snap.energy = 3;
  snap.hand = [
    { ...CARD_MAP.tactical_focus },
    { ...CARD_MAP.auro_counter },
  ];
  battle.restore(snap);

  assert.equal(battle.playCard(0), true);
  assert.equal(battle.getState().energy, 4);
  assert.equal(battle.playCard(0), true);
  assert.equal(battle.getState().heroes[0].statuses.counter, true);

  const hpBefore = battle.getState().heroes.map((h) => h.hp);
  assert.equal(battle.endTurn(), true);

  const after = battle.getState();
  assert.deepEqual(
    after.heroes.map((h) => h.hp),
    hpBefore
  );
  assert.equal(
    after.heroes.some((h) => h.statuses.poison),
    false
  );

  // Boss took 20 + 15 empowered reflect = 35 dmg + 10 poison tick = 45 total dmg
  assert.equal(after.boss.hp, 165 - 35 - 10);
  assert.equal(after.boss.statuses.poison, true);
  assert.equal(after.metrics.countersReflected, 1);
  assert.ok(
    after.events.some((e) => e.kind === 'counter' && e.target === 'boss' && e.amount === 35)
  );
});

test('new Warden cards: bulwark_bash scales with shield + grants 10 shield; aegis_swap shields ally + taunts', () => {
  const battle = createBattle({ seed: 101 });
  const snap = battle.snapshot();
  snap.energy = 3;
  snap.boss.armor = 0;
  snap.boss.hp = 135;
  snap.heroes[0].shield = 20; // Warden has 20 shield -> +10 bonus dmg -> 26 total
  snap.heroes[1].hp = 50; // Striker injured
  snap.hand = [
    { ...CARD_MAP.bulwark_bash },
    { ...CARD_MAP.aegis_swap },
  ];
  battle.restore(snap);

  assert.equal(battle.playCard(0), true);
  let st = battle.getState();
  assert.equal(st.boss.hp, 135 - 26);
  assert.equal(st.heroes[0].shield, 30); // 20 + 10

  // Aegis Swap targeting mender explicitly
  assert.equal(battle.playCard(0, 'mender'), true);
  st = battle.getState();
  assert.equal(st.heroes[2].shield, 28);
  assert.equal(st.heroes[0].statuses.taunt, true);
});

test('new Striker cards: feint_step cleanses exposed + shields; exploit_mark doubles base dmg on debuffed boss', () => {
  const battle = createBattle({ seed: 102 });
  const snap = battle.snapshot();
  snap.energy = 3;
  snap.boss.armor = 0;
  snap.boss.hp = 135;
  snap.heroes[1].statuses.exposed = true;
  snap.hand = [
    { ...CARD_MAP.feint_step },
    { ...CARD_MAP.exploit_mark },
    { ...CARD_MAP.exploit_mark },
  ];
  battle.restore(snap);

  // Feint Step: 20 dmg, cleanses striker exposed (+1 debuffsCleansed), +12 shield
  assert.equal(battle.playCard(0), true);
  let st = battle.getState();
  assert.equal(st.boss.hp, 135 - 20);
  assert.equal(st.heroes[1].statuses.exposed, false);
  assert.equal(st.heroes[1].shield, 12);
  assert.equal(st.metrics.debuffsCleansed, 1);

  // Exploit Mark without boss debuff: 18 dmg
  assert.equal(battle.playCard(0), true);
  st = battle.getState();
  assert.equal(st.boss.hp, 135 - 20 - 18);

  // Apply poison to boss -> Exploit Mark deals 36 base dmg
  const snap2 = battle.snapshot();
  snap2.boss.statuses.poison = true;
  battle.restore(snap2);

  assert.equal(battle.playCard(0), true);
  st = battle.getState();
  assert.equal(st.boss.hp, 135 - 20 - 18 - 36);
});

test('new Mender cards: sunlit_ward heals + shields party; clarity_draught cleanses, empowers, and draws 1', () => {
  const battle = createBattle({ seed: 103 });
  const snap = battle.snapshot();
  snap.energy = 3;
  snap.heroes[0].hp = 90;
  snap.heroes[1].hp = 50;
  snap.heroes[1].statuses.poison = true;
  snap.heroes[2].hp = 70;
  snap.hand = [
    { ...CARD_MAP.sunlit_ward },
    { ...CARD_MAP.clarity_draught },
  ];
  snap.drawPile = [{ ...CARD_MAP.shatter_strike }];
  battle.restore(snap);

  // Sunlit Ward: +16 HP and +10 Shield to all 3 living allies
  assert.equal(battle.playCard(0), true);
  let st = battle.getState();
  assert.deepEqual(
    st.heroes.map((h) => h.hp),
    [106, 66, 86]
  );
  assert.deepEqual(
    st.heroes.map((h) => h.shield),
    [10, 10, 10]
  );

  // Clarity Draught (no explicit target -> picks debuffed Striker): cleanses poison, empowers, draws 1
  assert.equal(battle.playCard(0), true);
  st = battle.getState();
  assert.equal(st.heroes[1].statuses.poison, false);
  assert.equal(st.heroes[1].statuses.empowered, true);
  assert.equal(st.metrics.debuffsCleansed, 1);
  assert.equal(st.hand.length, 1);
  assert.equal(st.hand[0].id, 'shatter_strike');
});

test('previewCard returns accurate read-only estimates and never mutates battle state', () => {
  const battle = createBattle({ seed: 104 });
  const snap = battle.snapshot();
  snap.energy = 3;
  snap.boss.armor = 10;
  snap.boss.statuses.vulnerable = true;
  snap.boss.intent = {
    id: 'boar_charge',
    kind: 'heavy',
    damage: 30,
    debuff: null,
    targetHeroId: 'striker',
  };
  snap.heroes[0].statuses.empowered = true; // warden empowered
  snap.heroes[0].shield = 20;
  snap.heroes[1].hp = 50;
  snap.heroes[1].statuses.exposed = true;
  snap.hand = [
    { ...CARD_MAP.auro_counter },
    { ...CARD_MAP.bulwark_bash },
    { ...CARD_MAP.shatter_strike },
    { ...CARD_MAP.exploit_mark },
    { ...CARD_MAP.meadow_balm },
    { ...CARD_MAP.tactical_focus },
    { ...CARD_MAP.clarity_draught },
  ];
  battle.restore(snap);

  const beforeState = battle.getState();
  const beforeSnap = battle.snapshot();

  // Auro Counter: (30 + 15 empowered) * 1.5 vulnerable = 68
  const pCounter = battle.previewCard(0);
  assert.equal(pCounter.reflectEstimate, 68);
  assert.equal(pCounter.damage, 0);

  // Bulwark Bash: (16 + 10 shield bonus + 15 empowered) * 1.5 = 62, minus 10 armor = 52
  const pBash = battle.previewCard(1);
  assert.equal(pBash.damage, 52);
  assert.equal(pBash.shield, 10);

  // Shatter Strike: breaks armor, 24 * 1.5 = 36
  const pShatter = battle.previewCard(2);
  assert.equal(pShatter.breaksArmor, true);
  assert.equal(pShatter.damage, 36);

  // Exploit Mark: boss is vulnerable -> 36 * 1.5 = 54, minus 10 armor = 44
  const pExploit = battle.previewCard(3);
  assert.equal(pExploit.damage, 44);

  // Meadow Balm: heals striker +32, cleanses 1
  const pBalm = battle.previewCard(4);
  assert.equal(pBalm.heal, 32);
  assert.equal(pBalm.cleanses, 1);

  // Tactical Focus: +2 energy
  const pFocus = battle.previewCard(5);
  assert.equal(pFocus.energyGain, 2);

  // Clarity Draught: cleanses 1, draws 1
  const pClarity = battle.previewCard(6);
  assert.equal(pClarity.cleanses, 1);
  assert.equal(pClarity.draws, 1);

  // Verify ZERO mutation
  assert.deepEqual(battle.getState(), beforeState);
  assert.deepEqual(battle.snapshot(), beforeSnap);
});

test('dead hero cards are excluded from getLegalActions and rejected by playCard', () => {
  const battle = createBattle({ seed: 77 });
  const snap = battle.snapshot();

  const striker = snap.heroes.find((h) => h.id === 'striker');
  striker.hp = 0;
  striker.alive = false;

  snap.energy = 3;
  snap.hand = [
    { ...CARD_MAP.reckless_cleave },
    { ...CARD_MAP.shatter_strike },
    { ...CARD_MAP.armillary_guard },
  ];
  battle.restore(snap);

  const legal = battle.getLegalActions();
  const playIds = legal.filter((a) => a.type === 'play').map((a) => a.id);

  assert.deepEqual(playIds, ['play-2']);
  assert.equal(battle.playCard(0), false);
  assert.equal(battle.playCard(1), false);
  assert.equal(battle.playCard(2), true);
});

test('energy enforcement rejects unaffordable cards and resets energy to 3 each turn', () => {
  const battle = createBattle({ seed: 99 });
  const snap = battle.snapshot();
  snap.energy = 1;
  snap.hand = [
    { ...CARD_MAP.reckless_cleave },
    { ...CARD_MAP.auro_counter },
    { ...CARD_MAP.shatter_strike },
  ];
  battle.restore(snap);

  assert.equal(battle.playCard(0), false);
  assert.equal(battle.playCard(1), false);
  assert.equal(battle.playCard(2), true);
  assert.equal(battle.getState().energy, 0);

  assert.equal(battle.getState().boss.armor, 0);
  assert.equal(battle.getState().boss.statuses.vulnerable, true);
  assert.equal(battle.getState().metrics.armorBroken, 1);

  battle.endTurn();
  assert.equal(battle.getState().energy, 3);
});

test('coop mode: personal hands/energy/decks, targeted buffs/draws, and setHeroReady auto-resolves turn', () => {
  const battle = createBattle({ seed: 303, mode: 'coop' });
  let st = battle.getState();

  assert.equal(st.mode, 'coop');
  assert.equal(st.turnPhase, 'party_act');
  assert.equal(st.hand.length, 0);
  for (const h of st.heroes) {
    assert.equal(h.energy, 2);
    assert.equal(h.maxEnergy, 2);
    assert.equal(h.hand.length, 3);
    assert.equal(h.deckCount, 5);
    assert.equal(h.discardCount, 0);
    assert.equal(h.ready, false);
    assert.ok(h.hand.every((c) => c.heroId === h.id));
  }

  // Inject known cards for deterministic coop card checks
  const snap = battle.snapshot();
  snap.heroes[2].hand = [
    { ...CARD_MAP.tactical_focus },
    { ...CARD_MAP.clarity_draught },
  ];
  snap.heroes[1].hand = [{ ...CARD_MAP.shatter_strike }];
  snap.heroes[1].drawPile.push({ ...CARD_MAP.exploit_mark });
  battle.restore(snap);

  // Mender plays Tactical Focus targeting Striker -> Striker gets +2 energy (2 -> 4) & empowered; Mender energy 2 -> 1
  assert.equal(battle.playCard(0, 'striker', 'mender'), true);
  st = battle.getState();
  assert.equal(st.heroes[2].energy, 1);
  assert.equal(st.heroes[1].energy, 4);
  assert.equal(st.heroes[1].statuses.empowered, true);
  assert.equal(st.heroes[0].statuses.empowered, false);

  // Mender plays Clarity Draught targeting Striker -> Striker draws 1 card into Striker's hand
  assert.equal(battle.playCard(0, 'striker', 'mender'), true);
  st = battle.getState();
  assert.equal(st.heroes[2].energy, 0);
  assert.equal(st.heroes[1].hand.length, 2);
  assert.equal(st.heroes[1].hand[1].id, 'exploit_mark');

  // Playing without valid seatHeroId is rejected
  assert.equal(battle.playCard(0, null, 'unknown'), false);

  // Striker plays Shatter Strike from Striker's personal hand
  assert.equal(battle.playCard(0, null, 'striker'), true);
  st = battle.getState();
  assert.equal(st.heroes[1].energy, 3);
  assert.equal(st.boss.armor, 0);

  // Ready flow: warden ready -> not resolved; striker ready -> not resolved; mender ready -> resolves turn!
  assert.deepEqual(battle.setHeroReady('warden', true), { ok: true, resolved: false });
  assert.deepEqual(battle.setHeroReady('striker', true), { ok: true, resolved: false });
  assert.equal(battle.getState().turn, 1);

  assert.deepEqual(battle.setHeroReady('mender', true), { ok: true, resolved: true });
  st = battle.getState();
  assert.equal(st.turn, 2);
  for (const h of st.heroes) {
    if (h.alive) {
      assert.equal(h.energy, 2);
      assert.equal(h.hand.length, 3);
      assert.equal(h.ready, false);
    }
  }
});

test('vs_boss mode: telegraphed boss_plan -> party_act flow, target validation, and guard/heavy cooldowns', () => {
  const battle = createBattle({ seed: 404, mode: 'vs_boss' });
  let st = battle.getState();

  assert.equal(st.mode, 'vs_boss');
  assert.equal(st.turnPhase, 'boss_plan');
  assert.equal(st.boss.intent, null);
  assert.equal(st.boss.availableIntents.length, 4);
  assert.ok(st.boss.availableIntents.every((i) => i.cooldown === false));

  // Party cannot act during boss_plan
  assert.equal(battle.playCard(0), false);
  assert.equal(battle.endTurn(), false);

  // Targeted heavy intent without targetHeroId is rejected
  assert.equal(battle.commitBossIntent('boar_charge', null), false);
  assert.equal(battle.commitBossIntent('boar_charge', 'nonexistent'), false);

  // Valid commit switches to party_act
  assert.equal(battle.commitBossIntent('boar_charge', 'striker'), true);
  st = battle.getState();
  assert.equal(st.turnPhase, 'party_act');
  assert.equal(st.boss.intent.id, 'boar_charge');
  assert.equal(st.boss.intent.targetHeroId, 'striker');

  // Cannot commit again during party_act
  assert.equal(battle.commitBossIntent('tusk_gore', 'warden'), false);

  // End party turn -> resolves boss_charge on striker (85 - 30 = 55) and returns to boss_plan
  assert.equal(battle.endTurn(), true);
  st = battle.getState();
  assert.equal(st.turn, 2);
  assert.equal(st.turnPhase, 'boss_plan');
  assert.equal(st.boss.intent, null);
  assert.equal(st.heroes[1].hp, 55);

  // boar_charge (heavy) is now on cooldown!
  const chargeAvail = st.boss.availableIntents.find((i) => i.id === 'boar_charge');
  assert.equal(chargeAvail.cooldown, true);
  assert.equal(battle.commitBossIntent('boar_charge', 'warden'), false);

  // Guard intent (moss_shell) needs no target and succeeds
  assert.equal(battle.commitBossIntent('moss_shell'), true);
  assert.equal(battle.endTurn(), true);
  st = battle.getState();
  assert.equal(st.turn, 3);
  assert.equal(st.turnPhase, 'boss_plan');

  // Now moss_shell is on cooldown, and boar_charge is off cooldown
  assert.equal(
    st.boss.availableIntents.find((i) => i.id === 'moss_shell').cooldown,
    true
  );
  assert.equal(
    st.boss.availableIntents.find((i) => i.id === 'boar_charge').cooldown,
    false
  );
  assert.equal(battle.commitBossIntent('moss_shell'), false);
  assert.equal(battle.commitBossIntent('boar_charge', 'warden'), true);
});

test('getAvailableBossIntents marks only consecutive guard or heavy intents on cooldown', () => {
  const enc = ENCOUNTERS[0];
  const afterHeavy = getAvailableBossIntents(enc, 'boar_charge');
  assert.equal(afterHeavy.find((i) => i.id === 'boar_charge').cooldown, true);
  assert.equal(afterHeavy.find((i) => i.id === 'tusk_gore').cooldown, false);

  const afterAttack = getAvailableBossIntents(enc, 'tusk_gore');
  assert.ok(afterAttack.every((i) => i.cooldown === false));

  const afterGuard = getAvailableBossIntents(enc, 'moss_shell');
  assert.equal(afterGuard.find((i) => i.id === 'moss_shell').cooldown, true);
});

test('deterministic seed replay produces identical states across runs', () => {
  const runA = createBattle({ seed: 1337 });
  const runB = createBattle({ seed: 1337 });

  for (let t = 0; t < 8; t++) {
    assert.deepEqual(runA.getState(), runB.getState());
    playGreedyTurn(runA);
    playGreedyTurn(runB);
  }
  assert.deepEqual(runA.getState(), runB.getState());
});

test('snapshot and restore are bit-for-bit lossless across solo, coop, and vs_boss modes', () => {
  // 1. Solo mode
  {
    const battle = createBattle({ seed: 555, mode: 'solo' });
    playGreedyTurn(battle);
    playGreedyTurn(battle);
    const saved = battle.snapshot();
    const stateAtSave = battle.getState();

    for (let i = 0; i < 3; i++) playGreedyTurn(battle);
    const branch1Final = battle.getState();

    assert.equal(battle.restore(saved), true);
    assert.deepEqual(battle.getState(), stateAtSave);

    for (let i = 0; i < 3; i++) playGreedyTurn(battle);
    assert.deepEqual(battle.getState(), branch1Final);
  }

  // 2. Co-op mode
  {
    const battle = createBattle({ seed: 666, mode: 'coop' });
    battle.playCard(0, null, 'warden');
    battle.setHeroReady('warden', true);
    const saved = battle.snapshot();
    const stateAtSave = battle.getState();

    battle.setHeroReady('striker', true);
    battle.setHeroReady('mender', true);
    battle.playCard(0, null, 'striker');
    const branch1Final = battle.getState();

    assert.equal(battle.restore(saved), true);
    assert.deepEqual(battle.getState(), stateAtSave);

    battle.setHeroReady('striker', true);
    battle.setHeroReady('mender', true);
    battle.playCard(0, null, 'striker');
    assert.deepEqual(battle.getState(), branch1Final);
  }

  // 3. vs_boss mode
  {
    const battle = createBattle({ seed: 777, mode: 'vs_boss' });
    battle.commitBossIntent('boar_charge', 'warden');
    const saved = battle.snapshot();
    const stateAtSave = battle.getState();

    battle.endTurn();
    battle.commitBossIntent('tusk_gore', 'striker');
    battle.endTurn();
    const branch1Final = battle.getState();

    assert.equal(battle.restore(saved), true);
    assert.deepEqual(battle.getState(), stateAtSave);

    battle.endTurn();
    battle.commitBossIntent('tusk_gore', 'striker');
    battle.endTurn();
    assert.deepEqual(battle.getState(), branch1Final);
  }
});

test('win condition triggers after defeating all 3 encounters', () => {
  const battle = createBattle({ seed: 2026 });

  for (let t = 0; t < 80 && battle.getState().status === 'playing'; t++) {
    playGreedyTurn(battle);
  }

  const finalState = battle.getState();
  assert.equal(finalState.status, 'won');
  assert.equal(finalState.encounterIndex, 2);
  assert.equal(finalState.boss.hp, 0);
  assert.deepEqual(battle.getLegalActions(), []);
  assert.equal(battle.endTurn(), false);
});

test('lose condition triggers when all 3 heroes are wiped', () => {
  const battle = createBattle({ seed: 1989 });

  for (let t = 0; t < 80 && battle.getState().status === 'playing'; t++) {
    battle.endTurn();
  }

  const finalState = battle.getState();
  assert.equal(finalState.status, 'lost');
  assert.ok(finalState.heroes.every((h) => !h.alive && h.hp === 0));
  assert.deepEqual(battle.getLegalActions(), []);
  assert.equal(battle.playCard(0), false);
  assert.equal(battle.endTurn(), false);
});
