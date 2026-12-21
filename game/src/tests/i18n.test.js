import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { DICTIONARIES, SUPPORTED_LOCALES, t, setLocale, getLocale, formatIntent } from '../ui/i18n.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const enJsonPath = resolve(__dirname, '../../i18n/en.json');
const thJsonPath = resolve(__dirname, '../../i18n/th.json');

function extractPlaceholders(str) {
  return [...str.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

test('EN and TH dictionaries have 100% key parity and non-empty strings', () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['en', 'th']);
  const enKeys = Object.keys(DICTIONARIES.en).sort();
  const thKeys = Object.keys(DICTIONARIES.th).sort();
  assert.deepEqual(thKeys, enKeys, 'TH dictionary keys must exactly match EN dictionary keys');
  assert.ok(enKeys.length >= 60, `Expected comprehensive dictionary, got ${enKeys.length} keys`);

  for (const key of enKeys) {
    assert.equal(typeof DICTIONARIES.en[key], 'string', `en.${key} must be a string`);
    assert.equal(typeof DICTIONARIES.th[key], 'string', `th.${key} must be a string`);
    assert.ok(DICTIONARIES.en[key].trim().length > 0, `en.${key} must be non-empty`);
    assert.ok(DICTIONARIES.th[key].trim().length > 0, `th.${key} must be non-empty`);

    const enVars = extractPlaceholders(DICTIONARIES.en[key]);
    const thVars = extractPlaceholders(DICTIONARIES.th[key]);
    assert.deepEqual(thVars, enVars, `Placeholder mismatch for key "${key}"`);
  }
});

test('game/i18n/en.json and game/i18n/th.json match DICTIONARIES 100%', () => {
  const enJson = JSON.parse(readFileSync(enJsonPath, 'utf8'));
  const thJson = JSON.parse(readFileSync(thJsonPath, 'utf8'));

  assert.deepEqual(Object.keys(enJson).sort(), Object.keys(DICTIONARIES.en).sort());
  assert.deepEqual(Object.keys(thJson).sort(), Object.keys(DICTIONARIES.th).sort());
  assert.deepEqual(enJson, DICTIONARIES.en);
  assert.deepEqual(thJson, DICTIONARIES.th);
});

test('t() interpolates variables and switches locales cleanly', () => {
  setLocale('en');
  assert.equal(getLocale(), 'en');
  assert.equal(t('energyLabel', { n: 2, max: 3 }), 'Energy 2/3');
  assert.equal(formatIntent({ kind: 'heavy', damage: 38 }), 'Heavy Slam 38');

  setLocale('th');
  assert.equal(getLocale(), 'th');
  assert.equal(t('energyLabel', { n: 2, max: 3 }), 'พลังงาน 2/3');
  assert.equal(formatIntent({ kind: 'debuff', damage: 22, debuff: 'exposed' }), 'คำสาป 22 + เปิดช่อง');

  setLocale('en');
});

test('all 6 new cards, multiplayer lobby, targeting, previews, and pings exist in EN and TH', () => {
  const requiredKeys = [
    'card_bulwark_bash_name', 'card_bulwark_bash_desc',
    'card_aegis_swap_name', 'card_aegis_swap_desc',
    'card_feint_step_name', 'card_feint_step_desc',
    'card_exploit_mark_name', 'card_exploit_mark_desc',
    'card_sunlit_ward_name', 'card_sunlit_ward_desc',
    'card_clarity_draught_name', 'card_clarity_draught_desc',
    'multiplayer', 'lobby_title', 'lobby_subtitle', 'lobby_create_coop', 'lobby_create_vs_boss',
    'lobby_join', 'lobby_code_placeholder', 'lobby_room_code', 'lobby_copy_code', 'lobby_copied',
    'lobby_mode_coop', 'lobby_mode_vs_boss', 'lobby_seats_title', 'lobby_seat_party', 'lobby_seat_boss',
    'lobby_seat_open', 'lobby_seat_you', 'lobby_seat_taken', 'lobby_start_match', 'lobby_leave',
    'lobby_offline_note', 'lobby_waiting_host', 'lobby_connected', 'lobby_disconnected',
    'target_prompt', 'target_cancel',
    'preview_dmg', 'preview_reflect', 'preview_shield', 'preview_heal', 'preview_break',
    'boss_plan_title', 'boss_plan_note', 'boss_plan_waiting', 'boss_plan_target', 'boss_plan_commit', 'boss_plan_cooldown',
    'coop_ready', 'coop_unready', 'coop_waiting_allies', 'coop_your_hero',
    'ping_counter', 'ping_break', 'ping_heal', 'ping_ready',
  ];
  for (const key of requiredKeys) {
    assert.ok(key in DICTIONARIES.en, `Missing EN key: ${key}`);
    assert.ok(key in DICTIONARIES.th, `Missing TH key: ${key}`);
  }
  assert.equal(t('target_prompt', { card: 'Aegis Swap' }, 'en'), 'Choose an ally target for Aegis Swap');
  assert.equal(t('preview_dmg', { n: 36 }, 'en'), 'Est. 36 dmg');
  assert.equal(t('preview_reflect', { n: 28 }, 'en'), 'Reflects ~28 dmg');
  assert.equal(t('preview_shield', { n: 24 }, 'en'), '+24 Shield');
  assert.equal(t('preview_heal', { n: 32 }, 'en'), '+32 HP');
  assert.equal(t('preview_break', {}, 'en'), 'Breaks Armor');
});
