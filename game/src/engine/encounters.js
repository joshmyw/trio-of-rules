/**
 * Three progressive randomized boss encounters (zero memorization).
 */
export const ENCOUNTERS = Object.freeze([
  Object.freeze({
    id: 'mossback_boar',
    maxHp: 135,
    baseArmor: 12,
    intents: Object.freeze([
      Object.freeze({
        id: 'boar_charge',
        kind: 'heavy',
        damage: 30,
        debuff: null,
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'tusk_gore',
        kind: 'attack',
        damage: 20,
        debuff: null,
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'moss_shell',
        kind: 'guard',
        damage: 0,
        debuff: null,
        armorGain: 16,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'bramble_rush',
        kind: 'aoe',
        damage: 14,
        debuff: null,
        armorGain: 0,
        healAmount: 0,
      }),
    ]),
  }),
  Object.freeze({
    id: 'thorn_stag',
    maxHp: 165,
    baseArmor: 16,
    intents: Object.freeze([
      Object.freeze({
        id: 'thorn_hex',
        kind: 'debuff',
        damage: 20,
        debuff: 'poison',
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'antler_skew',
        kind: 'heavy',
        damage: 34,
        debuff: null,
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'briar_burst',
        kind: 'aoe',
        damage: 16,
        debuff: 'poison',
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'bark_ward',
        kind: 'guard',
        damage: 0,
        debuff: null,
        armorGain: 20,
        healAmount: 10,
      }),
    ]),
  }),
  Object.freeze({
    id: 'omega_bear',
    maxHp: 210,
    baseArmor: 20,
    intents: Object.freeze([
      Object.freeze({
        id: 'heavy_slam',
        kind: 'heavy',
        damage: 38,
        debuff: null,
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'briar_roar',
        kind: 'debuff',
        damage: 22,
        debuff: 'exposed',
        armorGain: 0,
        healAmount: 0,
      }),
      Object.freeze({
        id: 'honey_ward',
        kind: 'guard',
        damage: 0,
        debuff: null,
        armorGain: 24,
        healAmount: 14,
      }),
      Object.freeze({
        id: 'sweeping_paw',
        kind: 'aoe',
        damage: 20,
        debuff: null,
        armorGain: 0,
        healAmount: 0,
      }),
    ]),
  }),
]);

/**
 * Deterministically rolls the boss's next telegraphed intent.
 */
export function rollBossIntent(encounter, prng, livingHeroes, lastIntentId = null) {
  const pool = encounter.intents;
  // Avoid repeating a guard intent twice in a row so battles keep tempo.
  const candidates =
    lastIntentId && pool.length > 1
      ? pool.filter((item) => !(item.kind === 'guard' && item.id === lastIntentId))
      : pool;

  const chosen = prng.pick(candidates.length > 0 ? candidates : pool);

  let targetHeroId = null;
  if (
    chosen.kind === 'attack' ||
    chosen.kind === 'heavy' ||
    chosen.kind === 'debuff'
  ) {
    const target = prng.pick(livingHeroes);
    targetHeroId = target ? target.id : null;
  }

  return {
    id: chosen.id,
    kind: chosen.kind,
    damage: chosen.damage,
    debuff: chosen.debuff,
    targetHeroId,
  };
}

export function getIntentTemplate(encounterIndex, intentId) {
  const encounter = ENCOUNTERS[encounterIndex];
  if (!encounter) return null;
  return encounter.intents.find((item) => item.id === intentId) || null;
}

/**
 * Returns the encounter's boss intents annotated with a `cooldown` flag.
 * `guard` and `heavy` intents cannot be repeated on consecutive turns.
 */
export function getAvailableBossIntents(encounter, lastIntentId = null) {
  if (!encounter || !Array.isArray(encounter.intents)) return [];
  return encounter.intents.map((intent) => ({
    ...intent,
    cooldown:
      Boolean(lastIntentId) &&
      lastIntentId === intent.id &&
      (intent.kind === 'guard' || intent.kind === 'heavy'),
  }));
}
