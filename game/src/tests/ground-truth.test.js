import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, ENCOUNTERS, createBattle, getAvailableBossIntents } from '../engine/battle.js';

function totalHeroHp(state) {
  return state.heroes.reduce((sum, h) => sum + h.hp, 0);
}

/**
 * Ground-Truth Test (a):
 * Proves that removing Warden's Counter reflection significantly increases
 * party damage taken on heavy and debuff boss turns.
 */
test('ground-truth (a): removing Warden Counter reflection significantly increases party damage taken on heavy/debuff boss turns', () => {
  const scenarios = [
    {
      encounterIndex: 0,
      boss: {
        id: 'mossback_boar',
        hp: 135,
        maxHp: 135,
        armor: 12,
        statuses: { vulnerable: false, poison: false, exposed: false },
        intent: {
          id: 'boar_charge',
          kind: 'heavy',
          damage: 30,
          debuff: null,
          targetHeroId: 'striker',
        },
      },
    },
    {
      encounterIndex: 1,
      boss: {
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
          targetHeroId: 'mender',
        },
      },
    },
    {
      encounterIndex: 2,
      boss: {
        id: 'omega_bear',
        hp: 210,
        maxHp: 210,
        armor: 20,
        statuses: { vulnerable: false, poison: false, exposed: false },
        intent: {
          id: 'heavy_slam',
          kind: 'heavy',
          damage: 38,
          debuff: null,
          targetHeroId: 'warden',
        },
      },
    },
    {
      encounterIndex: 2,
      boss: {
        id: 'omega_bear',
        hp: 210,
        maxHp: 210,
        armor: 20,
        statuses: { vulnerable: false, poison: false, exposed: false },
        intent: {
          id: 'briar_roar',
          kind: 'debuff',
          damage: 22,
          debuff: 'exposed',
          targetHeroId: 'striker',
        },
      },
    },
  ];

  let damageWithCounter = 0;
  let damageWithoutCounter = 0;

  for (let i = 0; i < scenarios.length; i++) {
    const scenario = scenarios[i];
    const seed = 1000 + i;

    const withCounter = createBattle({ seed, disableCounterReflect: false });
    const withoutCounter = createBattle({ seed, disableCounterReflect: true });

    for (const engine of [withCounter, withoutCounter]) {
      const snap = engine.snapshot();
      snap.encounterIndex = scenario.encounterIndex;
      snap.boss = structuredClone(scenario.boss);
      snap.energy = 3;
      snap.hand = [
        { id: 'auro_counter', heroId: 'warden', cost: 2, type: 'counter', power: 0 },
      ];
      engine.restore(snap);

      const hpBefore = totalHeroHp(engine.getState());
      assert.equal(engine.playCard(0), true);
      assert.equal(engine.endTurn(), true);
      const hpAfter = totalHeroHp(engine.getState());
      const taken = hpBefore - hpAfter;

      if (engine === withCounter) {
        damageWithCounter += taken;
      } else {
        damageWithoutCounter += taken;
      }
    }
  }

  assert.equal(damageWithCounter, 0, 'Auro Counter should prevent party damage on heavy/debuff turns');
  assert.ok(
    damageWithoutCounter >= 100,
    `Removing Counter reflection should significantly increase party damage (got ${damageWithoutCounter})`
  );
  assert.ok(
    damageWithoutCounter > damageWithCounter + 80,
    'Counter ablation delta must be large and unambiguous'
  );
});

/**
 * Ground-Truth Test (b):
 * Proves that randomized boss intents vary across seeds (preventing memorization).
 */
test('ground-truth (b): randomized boss intents vary across seeds to prevent memorization', () => {
  const openingIntents = new Set();
  const intentSequences = new Set();

  for (let seed = 1; seed <= 30; seed++) {
    const battle = createBattle({ seed });
    const seq = [];
    for (let turn = 0; turn < 4; turn++) {
      const st = battle.getState();
      if (st.status !== 'playing') break;
      const intentKey = `${st.boss.intent.id}:${st.boss.intent.targetHeroId ?? 'none'}`;
      if (turn === 0) openingIntents.add(st.boss.intent.id);
      seq.push(intentKey);
      battle.endTurn();
    }
    intentSequences.add(seq.join('->'));
  }

  assert.ok(
    openingIntents.size >= 3,
    `Expected at least 3 distinct opening boss intents across seeds, got ${openingIntents.size}`
  );
  assert.ok(
    intentSequences.size >= 15,
    `Expected high sequence diversity across 30 seeds, got ${intentSequences.size}`
  );
});

/**
 * Ground-Truth Test (c):
 * Proves Keith Burgun's interdependent role separation holds across all 12 cards
 * (Mender deals 0 direct damage) and vs_boss cooldowns prevent infinite guard/heavy spam.
 */
test('ground-truth (c): Mender has 0 direct ATK across all 12 cards and vs_boss prevents guard/heavy spam', () => {
  const menderCards = CARDS.filter((c) => c.heroId === 'mender');
  assert.equal(menderCards.length, 4);

  // Play every Mender card in isolation and verify boss HP never drops
  for (const card of menderCards) {
    const battle = createBattle({ seed: 9001 });
    const snap = battle.snapshot();
    snap.energy = 3;
    snap.hand = [{ ...card }];
    snap.boss.armor = 0;
    battle.restore(snap);

    const bossHpBefore = battle.getState().boss.hp;
    assert.equal(battle.playCard(0), true);
    assert.equal(
      battle.getState().boss.hp,
      bossHpBefore,
      `Mender card ${card.id} must never deal direct damage`
    );
  }

  // Verify every encounter's guard & heavy intents go on cooldown when repeated
  for (const encounter of ENCOUNTERS) {
    for (const intent of encounter.intents) {
      const available = getAvailableBossIntents(encounter, intent.id);
      const same = available.find((i) => i.id === intent.id);
      const expectedCooldown = intent.kind === 'guard' || intent.kind === 'heavy';
      assert.equal(
        same.cooldown,
        expectedCooldown,
        `${encounter.id}.${intent.id} (${intent.kind}) cooldown mismatch`
      );
    }
  }
});
