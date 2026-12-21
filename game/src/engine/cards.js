/**
 * Fixed 3-Hero Party stats (Keith Burgun Ch. 2 p. 52 & Ch. 4 p. 111:
 * fixed stats without leveling or stat creep across encounters)
 * and 12 interdependent tactical skill cards (4 per hero).
 */
export const HEROES = Object.freeze([
  Object.freeze({ id: 'warden', maxHp: 120, role: 'tank' }),
  Object.freeze({ id: 'striker', maxHp: 85, role: 'dps' }),
  Object.freeze({ id: 'mender', maxHp: 95, role: 'healer' }),
]);

export const CARDS = Object.freeze([
  // Warden (Tank / Reflect / Protect)
  Object.freeze({
    id: 'auro_counter',
    heroId: 'warden',
    cost: 2,
    type: 'counter',
    power: 0,
  }),
  Object.freeze({
    id: 'armillary_guard',
    heroId: 'warden',
    cost: 1,
    type: 'guard',
    power: 24,
  }),
  Object.freeze({
    id: 'bulwark_bash',
    heroId: 'warden',
    cost: 1,
    type: 'attack',
    power: 16,
  }),
  Object.freeze({
    id: 'aegis_swap',
    heroId: 'warden',
    cost: 1,
    type: 'protect',
    power: 28,
    needsTarget: 'ally',
  }),

  // Striker (Burst / Break / Mobility)
  Object.freeze({
    id: 'reckless_cleave',
    heroId: 'striker',
    cost: 2,
    type: 'attack',
    power: 46,
  }),
  Object.freeze({
    id: 'shatter_strike',
    heroId: 'striker',
    cost: 1,
    type: 'break',
    power: 24,
  }),
  Object.freeze({
    id: 'feint_step',
    heroId: 'striker',
    cost: 1,
    type: 'attack',
    power: 20,
  }),
  Object.freeze({
    id: 'exploit_mark',
    heroId: 'striker',
    cost: 1,
    type: 'attack',
    power: 18,
  }),

  // Mender (Heal / Cleanse / Support — 0 direct ATK)
  Object.freeze({
    id: 'meadow_balm',
    heroId: 'mender',
    cost: 1,
    type: 'heal',
    power: 32,
    needsTarget: 'ally',
  }),
  Object.freeze({
    id: 'tactical_focus',
    heroId: 'mender',
    cost: 1,
    type: 'buff',
    power: 15,
    needsTarget: 'ally',
  }),
  Object.freeze({
    id: 'sunlit_ward',
    heroId: 'mender',
    cost: 1,
    type: 'heal',
    power: 16,
  }),
  Object.freeze({
    id: 'clarity_draught',
    heroId: 'mender',
    cost: 1,
    type: 'buff',
    power: 1,
    needsTarget: 'ally',
  }),
]);

export const CARD_MAP = Object.freeze(
  Object.fromEntries(CARDS.map((card) => [card.id, card]))
);

/**
 * Builds the fixed 12-card shared party deck (1 copy of each of the 12 cards).
 */
export function createStarterDeck() {
  return CARDS.map((card) => ({ ...card }));
}

/**
 * Builds a hero's personal 8-card Co-op deck (2 copies of each of that hero's 4 cards).
 */
export function createHeroDeck(heroId) {
  const deck = [];
  for (const card of CARDS) {
    if (card.heroId === heroId) {
      deck.push({ ...card });
      deck.push({ ...card });
    }
  }
  return deck;
}
