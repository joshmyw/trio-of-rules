// Bilingual EN / TH dictionary and i18n helper for Trio of Rules.

export const SUPPORTED_LOCALES = ['en', 'th'];

export const DICTIONARIES = {
  en: {
    title: 'Trio of Rules',
    subtitle: 'Three fixed heroes. One reading of intent.',
    tagline: 'Outread randomized boss intents with Warden Counter, Striker Break, and Mender Cleanse — zero grinding.',
    rulesShort: 'Warden reflects attacks with Auro Counter · Striker shatters armor · Mender heals & cleanses debuffs. Fixed stats across all 3 bosses.',
    start: 'Start Battle',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Title',
    restart: 'Play Again',
    endTurn: 'End Turn',
    wait: 'Inspect',
    soundOn: 'Sound: On',
    soundOff: 'Sound: Off',
    langToggle: 'ภาษาไทย',
    pausedTitle: 'Battle Paused',
    pausedNote: 'Read the boss intent and plan your next turn when ready.',
    turnLabel: 'Turn {n}',
    encounterLabel: 'Boss {n}/{total}',
    energyLabel: 'Energy {n}/{max}',
    deckLabel: 'Deck {n}',
    discardLabel: 'Discard {n}',
    hpLabel: '{hp}/{max}',
    armorLabel: 'Armor {n}',
    shieldLabel: 'Shield {n}',
    costLabel: '{n} Energy',

    hero_warden_name: 'Warden',
    hero_warden_role: 'Armillary Tank',
    hero_striker_name: 'Striker',
    hero_striker_role: 'Blade Breaker',
    hero_mender_name: 'Mender',
    hero_mender_role: 'Meadow Healer',

    card_auro_counter_name: 'Auro Counter',
    card_auro_counter_desc: 'Reflect next boss hit & debuff back at boss (0 dmg taken).',
    card_armillary_guard_name: 'Armillary Guard',
    card_armillary_guard_desc: 'Taunt boss & grant +24 Shield to all living allies.',
    card_bulwark_bash_name: 'Bulwark Bash',
    card_bulwark_bash_desc: 'Deal 16 dmg (+50% of Warden Shield), then gain +10 Shield.',
    card_aegis_swap_name: 'Aegis Swap',
    card_aegis_swap_desc: 'Grant +28 Shield to a chosen ally & Warden gains Taunt.',
    card_reckless_cleave_name: 'Reckless Cleave',
    card_reckless_cleave_desc: 'Deal 46 dmg to boss. Striker becomes Exposed (+50% dmg taken).',
    card_shatter_strike_name: 'Shatter Strike',
    card_shatter_strike_desc: 'Deal 24 dmg, strip all boss Armor & inflict Vulnerable.',
    card_feint_step_name: 'Feint Step',
    card_feint_step_desc: 'Deal 20 dmg, cleanse Striker’s Exposed & gain +12 Shield.',
    card_exploit_mark_name: 'Exploit Mark',
    card_exploit_mark_desc: 'Deal 18 dmg (36 dmg if boss is Vulnerable, Poisoned, or Exposed).',
    card_meadow_balm_name: 'Meadow Balm',
    card_meadow_balm_desc: 'Heal lowest ally +32 HP & cleanse all party debuffs.',
    card_tactical_focus_name: 'Tactical Focus',
    card_tactical_focus_desc: 'Gain +2 Energy & Empower (+15 dmg/reflect) next Strike or Counter.',
    card_sunlit_ward_name: 'Sunlit Ward',
    card_sunlit_ward_desc: 'Heal all living allies +16 HP & grant +10 Shield to all.',
    card_clarity_draught_name: 'Clarity Draught',
    card_clarity_draught_desc: 'Cleanse a chosen ally, Empower them & draw 1 card.',

    boss_mossback_boar_name: 'Mossback Boar',
    boss_mossback_boar_sub: 'Beat 1 · Teach Contextual Counter',
    boss_thorn_stag_name: 'Thorn-Hex Stag',
    boss_thorn_stag_sub: 'Beat 2 · Expand Cleanse & Break',
    boss_omega_bear_name: 'Omega Briar Bear',
    boss_omega_bear_sub: 'Beat 3 · Test Full Party Synergy',

    intent_attack: 'Strike {dmg}',
    intent_heavy: 'Heavy Slam {dmg}',
    intent_debuff: 'Hex {dmg} + {debuff}',
    intent_aoe: 'Sweep All {dmg}',
    intent_guard: 'Fortify +{armor} Armor',
    intent_unknown: 'Telegraph {dmg}',

    status_counter: 'Counter',
    status_taunt: 'Taunt',
    status_exposed: 'Exposed',
    status_poison: 'Poison',
    status_empowered: 'Empowered',
    status_vulnerable: 'Vulnerable',
    status_armor: 'Armor',
    status_shield: 'Shield',
    status_ko: 'KO',

    fx_reflect: 'REFLECT {n}!',
    fx_break: 'ARMOR BROKEN!',
    fx_cleanse: 'CLEANSED!',
    fx_guard: 'GUARD +{n}',
    fx_empower: 'EMPOWERED!',
    fx_energy: '+{n} ENERGY',
    fx_debuff: '{debuff}!',

    toast_ready: 'Study the boss intent above, then play cards.',
    toast_card_played: '{hero} played {card}.',
    toast_counter_reflect: 'Auro Counter reflected {dmg} dmg back onto the boss!',
    toast_armor_broken: 'Shatter Strike broke the boss armor!',
    toast_boss_cleared: 'Boss defeated! Living heroes recover to full HP (fixed stats).',
    toast_cannot_play: 'Not enough energy or hero is down.',
    toast_wait: 'Observed {boss} intent: {intent}.',
    toast_end_turn: 'Boss acts! New hand drawn.',

    end_won_title: 'Victory on the Forest Road',
    end_lost_title: 'Party Overwhelmed',
    end_won_note: 'Keith Burgun Ch. 2 & 4: You won with fixed stats by reading randomized intents, reflecting pressure with Counter, breaking armor, and cleansing debuffs.',
    end_lost_note: 'Keith Burgun Ch. 2 & 4: When a hero falls, their cards lock out. Protect Striker after Reckless Cleave and time Warden’s Auro Counter.',
    metric_counters: 'Counters Reflected',
    metric_armor: 'Armor Broken',
    metric_cleansed: 'Debuffs Cleansed',
    metric_turns: 'Turns',
    metric_damage: 'Total Damage',
    metric_cards: 'Cards Played',
    history_title: 'Last 5 Runs',
    history_empty: 'No completed runs yet.',
    history_row: '{outcome} · Boss {boss}/3 · {turns}T · {counters} Reflects',
    outcome_won: 'WIN',
    outcome_lost: 'LOSS',
    goal_opening: 'Goal: Defeat all 3 bosses by reading boss intent — play your opening card below.',
    goal_after_opening: 'Goal: Coordinate your remaining cards or press End Turn to resolve the boss intent.',
    prompt_first_card: 'Play opening card',

    multiplayer: 'Multiplayer',
    lobby_title: 'Multiplayer Room',
    lobby_subtitle: 'Team up in 2–3P Co-op or challenge a player-controlled Boss.',
    lobby_create_coop: 'Create Co-op Room',
    lobby_create_vs_boss: 'Create Party vs Boss',
    lobby_join: 'Join Room',
    lobby_code_placeholder: 'Enter room code',
    lobby_room_code: 'Room Code',
    lobby_copy_code: 'Copy Code',
    lobby_copied: 'Copied!',
    lobby_mode_coop: 'Co-op Party (2–3P)',
    lobby_mode_vs_boss: 'Party vs Boss (2P)',
    lobby_seats_title: 'Claim Seats',
    lobby_seat_party: 'Party (3 Heroes)',
    lobby_seat_boss: 'Boss Tactician',
    lobby_seat_open: 'Open',
    lobby_seat_you: 'You',
    lobby_seat_taken: 'Taken',
    lobby_start_match: 'Start Match',
    lobby_leave: 'Leave Room',
    lobby_offline_note: 'Start the multiplayer server to host or join live rooms.',
    lobby_waiting_host: 'Waiting for host to start the match…',
    lobby_connected: 'Connected',
    lobby_disconnected: 'Disconnected',

    target_prompt: 'Choose an ally target for {card}',
    target_cancel: 'Cancel',
    preview_dmg: 'Est. {n} dmg',
    preview_reflect: 'Reflects ~{n} dmg',
    preview_shield: '+{n} Shield',
    preview_heal: '+{n} HP',
    preview_break: 'Breaks Armor',
    boss_plan_title: 'Boss Planning Phase',
    boss_plan_note: 'Choose your telegraphed boss intent and target for this turn.',
    boss_plan_waiting: 'Boss is choosing its next intent…',
    boss_plan_target: 'Target Hero',
    boss_plan_commit: 'Lock Intent',
    boss_plan_cooldown: 'On Cooldown',
    coop_ready: 'Ready',
    coop_unready: 'Cancel Ready',
    coop_waiting_allies: 'Waiting for allies to ready up…',
    coop_your_hero: 'Your Hero',
    ping_counter: 'Counter!',
    ping_break: 'Break Armor!',
    ping_heal: 'Need Heal!',
    ping_ready: 'Ready!',

    mp_paused_title: 'Match Paused',
    mp_paused_player_left: '{name} disconnected. Match paused.',
    mp_host_takeover: 'Take Over Hero & Resume',
    mp_host_dissolve: 'Dissolve Room',
    mp_waiting_host_decision: 'Waiting for host to resume or dissolve the room…',
    mp_room_closed_title: 'Room Dissolved',
    mp_closed_host_left: 'Host {name} left — the room has been dissolved.',
    mp_closed_opponent_left: '{name} left the match — the room has been dissolved.',
    mp_closed_host_dissolved: 'The host dissolved the room.',
    mp_return_title: 'Return to Title',
    mp_toast_player_left_lobby: '{name} left the lobby.',
  },
  th: {
    title: 'ไตรกฎแห่งสนามรบ',
    subtitle: 'สามผู้กล้าค่าพลังคงที่ หนึ่งการอ่านเจตนาบอส',
    tagline: 'อ่านเจตนาบอสที่สุ่มใหม่ทุกเทิร์น ใช้เคาน์เตอร์ของวอร์เดน ทลายเกราะด้วยสไตรเกอร์ และล้างคำสาปด้วยเมนเดอร์ โดยไม่ต้องฟาร์มเลเวล',
    rulesShort: 'วอร์เดนสะท้อนดาเมจและดีบัฟด้วย Auro Counter · สไตรเกอร์ทลายเกราะ · เมนเดอร์ฮีลและล้างดีบัฟ · ค่าพลังคงที่ตลอด 3 บอส',
    start: 'เริ่มการต่อสู้',
    pause: 'หยุดพัก',
    resume: 'เล่นต่อ',
    reset: 'หน้าแรก',
    restart: 'เล่นอีกครั้ง',
    endTurn: 'จบเทิร์น',
    wait: 'สำรวจบอส',
    soundOn: 'เสียง: เปิด',
    soundOff: 'เสียง: ปิด',
    langToggle: 'English',
    pausedTitle: 'พักการต่อสู้ชั่วคราว',
    pausedNote: 'อ่านเจตนาบอสและวางแผนคอมโบการ์ดสำหรับเทิร์นถัดไป',
    turnLabel: 'เทิร์น {n}',
    encounterLabel: 'บอส {n}/{total}',
    energyLabel: 'พลังงาน {n}/{max}',
    deckLabel: 'กองจั่ว {n}',
    discardLabel: 'กองทิ้ง {n}',
    hpLabel: '{hp}/{max}',
    armorLabel: 'เกราะ {n}',
    shieldLabel: 'โล่ {n}',
    costLabel: '{n} พลังงาน',

    hero_warden_name: 'วอร์เดน',
    hero_warden_role: 'ผู้พิทักษ์วงแหวนดารา',
    hero_striker_name: 'สไตรเกอร์',
    hero_striker_role: 'นักดาบทลายเกราะ',
    hero_mender_name: 'เมนเดอร์',
    hero_mender_role: 'ผู้เยียวยาทุ่งหญ้า',

    card_auro_counter_name: 'ออโร เคาน์เตอร์',
    card_auro_counter_desc: 'สะท้อนดาเมจและดีบัฟครั้งถัดไปกลับใส่บอส (ไม่เสีย HP)',
    card_armillary_guard_name: 'วงแหวนคุ้มกัน',
    card_armillary_guard_desc: 'ยั่วยุบอสและมอบโล่ +24 ให้เพื่อนร่วมทีมทุกคนที่ยังมีชีวิต',
    card_bulwark_bash_name: 'กระแทกโล่ปราการ',
    card_bulwark_bash_desc: 'โจมตี 16 ดาเมจ (+50% ของโล่วอร์เดน) แล้วได้รับโล่ +10',
    card_aegis_swap_name: 'สลับโล่เอจิส',
    card_aegis_swap_desc: 'มอบโล่ +28 ให้เพื่อนที่เลือก และวอร์เดนติดสถานะยั่วยุ',
    card_reckless_cleave_name: 'ฟันสะบั้นเสี่ยงตาย',
    card_reckless_cleave_desc: 'โจมตี 46 ดาเมจ แต่สไตรเกอร์ติดสถานะเปิดช่อง (โดนแรงขึ้น 50%)',
    card_shatter_strike_name: 'ดาบทลายเกราะ',
    card_shatter_strike_desc: 'โจมตี 24 ดาเมจ ลบเกราะบอสทั้งหมดและทำให้บอสเปราะบาง',
    card_feint_step_name: 'ก้าวหลอกล่อ',
    card_feint_step_desc: 'โจมตี 20 ดาเมจ ล้างสถานะเปิดช่องของสไตรเกอร์ และได้รับโล่ +12',
    card_exploit_mark_name: 'จู่โจมจุดอ่อน',
    card_exploit_mark_desc: 'โจมตี 18 ดาเมจ (เพิ่มเป็น 36 หากบอสเปราะบาง ติดพิษ หรือเปิดช่อง)',
    card_meadow_balm_name: 'โอสถทุ่งหญ้า',
    card_meadow_balm_desc: 'ฮีลเพื่อนที่เลือดน้อยสุด +32 HP และล้างดีบัฟทั้งปาร์ตี้',
    card_tactical_focus_name: 'สมาธิยุทธวิธี',
    card_tactical_focus_desc: 'ฟื้น +2 พลังงาน และเสริมพลัง (+15 ดาเมจ/สะท้อน) ครั้งถัดไป',
    card_sunlit_ward_name: 'ม่านแสงตะวัน',
    card_sunlit_ward_desc: 'ฮีลเพื่อนที่ยังมีชีวิตทุกคน +16 HP และมอบโล่ +10 ให้ทุกคน',
    card_clarity_draught_name: 'โอสถกระจ่างจิต',
    card_clarity_draught_desc: 'ล้างดีบัฟเพื่อนที่เลือก เสริมพลังให้เป้าหมาย และจั่วการ์ด 1 ใบ',

    boss_mossback_boar_name: 'หมูป่าหลังมอส',
    boss_mossback_boar_sub: 'ด่าน 1 · เรียนรู้การใช้เคาน์เตอร์ตามสถานการณ์',
    boss_thorn_stag_name: 'กวางเขาหนามคำสาป',
    boss_thorn_stag_sub: 'ด่าน 2 · ขยายกลยุทธ์ล้างดีบัฟและทลายเกราะ',
    boss_omega_bear_name: 'หมีหนามโอเมก้า',
    boss_omega_bear_sub: 'ด่าน 3 · ทดสอบการประสานงานทั้ง 3 บทบาท',

    intent_attack: 'โจมตี {dmg}',
    intent_heavy: 'ทุบหนัก {dmg}',
    intent_debuff: 'คำสาป {dmg} + {debuff}',
    intent_aoe: 'กวาดหมู่ {dmg}',
    intent_guard: 'ตั้งเกราะ +{armor}',
    intent_unknown: 'เตรียมโจมตี {dmg}',

    status_counter: 'เคาน์เตอร์',
    status_taunt: 'ยั่วยุ',
    status_exposed: 'เปิดช่อง',
    status_poison: 'ติดพิษ',
    status_empowered: 'เสริมพลัง',
    status_vulnerable: 'เปราะบาง',
    status_armor: 'เกราะ',
    status_shield: 'โล่',
    status_ko: 'หมดสติ',

    fx_reflect: 'สะท้อน {n}!',
    fx_break: 'เกราะแตก!',
    fx_cleanse: 'ล้างดีบัฟ!',
    fx_guard: 'โล่ +{n}',
    fx_empower: 'เสริมพลัง!',
    fx_energy: '+{n} พลังงาน',
    fx_debuff: '{debuff}!',

    toast_ready: 'ดูเจตนาบอสด้านบนแล้วเลือกเล่นการ์ด',
    toast_card_played: '{hero} ใช้การ์ด {card}',
    toast_counter_reflect: 'ออโร เคาน์เตอร์ สะท้อน {dmg} ดาเมจกลับใส่บอส!',
    toast_armor_broken: 'ดาบทลายเกราะ ทำลายเกราะบอสสำเร็จ!',
    toast_boss_cleared: 'ปราบบอสสำเร็จ! ผู้กล้าที่รอดฟื้นเลือดเต็ม (ค่าพลังคงที่)',
    toast_cannot_play: 'พลังงานไม่พอ หรือผู้กล้าเจ้าของการ์ดหมดสติ',
    toast_wait: 'สำรวจเจตนา {boss}: {intent}',
    toast_end_turn: 'บอสออกแอ็กชัน! จั่วการ์ดชุดใหม่แล้ว',

    end_won_title: 'ชัยชนะบนเส้นทางป่า',
    end_lost_title: 'ปาร์ตี้พ่ายแพ้',
    end_won_note: 'ทฤษฎี Keith Burgun บทที่ 2 และ 4: คุณชนะด้วยค่าพลังคงที่ผ่านการอ่านเจตนาสุ่ม สะท้อนแรงกดดันด้วยเคาน์เตอร์ ทลายเกราะ และล้างดีบัฟ',
    end_lost_note: 'ทฤษฎี Keith Burgun บทที่ 2 และ 4: เมื่อผู้กล้าล้ม การ์ดของเขาจะเล่นไม่ได้ ปกป้องสไตรเกอร์หลังใช้ฟันสะบั้นและจับจังหวะเคาน์เตอร์',
    metric_counters: 'สะท้อนสำเร็จ',
    metric_armor: 'ทลายเกราะ',
    metric_cleansed: 'ล้างดีบัฟ',
    metric_turns: 'จำนวนเทิร์น',
    metric_damage: 'ดาเมจรวม',
    metric_cards: 'การ์ดที่ใช้',
    history_title: 'ประวัติ 5 รอบล่าสุด',
    history_empty: 'ยังไม่มีประวัติการเล่น',
    history_row: '{outcome} · บอส {boss}/3 · {turns} เทิร์น · สะท้อน {counters}',
    outcome_won: 'ชนะ',
    outcome_lost: 'แพ้',
    goal_opening: 'เป้าหมาย: ปราบบอสทั้ง 3 ด่านด้วยการอ่านเจตนาบอส — เริ่มเล่นการ์ดเปิดฉากด้านล่าง',
    goal_after_opening: 'เป้าหมาย: ประสานการ์ดที่เหลือหรือกดจบเทิร์นเพื่อรับมือเจตนาของบอส',
    prompt_first_card: 'เล่นการ์ดเปิดฉาก',

    multiplayer: 'ผู้เล่นหลายคน',
    lobby_title: 'ห้องเล่นหลายคน',
    lobby_subtitle: 'ร่วมทีม Co-op 2–3 คน หรือท้าดวลบอสที่ผู้เล่นอีกฝั่งควบคุม',
    lobby_create_coop: 'สร้างห้อง Co-op',
    lobby_create_vs_boss: 'สร้างห้องปาร์ตี้ปะทะบอส',
    lobby_join: 'เข้าร่วมห้อง',
    lobby_code_placeholder: 'กรอกรหัสห้อง',
    lobby_room_code: 'รหัสห้อง',
    lobby_copy_code: 'คัดลอกรหัส',
    lobby_copied: 'คัดลอกแล้ว!',
    lobby_mode_coop: 'ปาร์ตี้ Co-op (2–3 คน)',
    lobby_mode_vs_boss: 'ปาร์ตี้ปะทะบอส (2 คน)',
    lobby_seats_title: 'เลือกตำแหน่ง',
    lobby_seat_party: 'ฝั่งปาร์ตี้ (3 ผู้กล้า)',
    lobby_seat_boss: 'ผู้ควบคุมบอส',
    lobby_seat_open: 'ว่าง',
    lobby_seat_you: 'คุณ',
    lobby_seat_taken: 'มีผู้เล่นแล้ว',
    lobby_start_match: 'เริ่มแมตช์',
    lobby_leave: 'ออกจากห้อง',
    lobby_offline_note: 'เปิดเซิร์ฟเวอร์ผู้เล่นหลายคนเพื่อสร้างหรือเข้าร่วมห้องออนไลน์',
    lobby_waiting_host: 'รอหัวหน้าห้องกดเริ่มแมตช์…',
    lobby_connected: 'เชื่อมต่อแล้ว',
    lobby_disconnected: 'ขาดการเชื่อมต่อ',

    target_prompt: 'เลือกเพื่อนร่วมทีมเป้าหมายสำหรับ {card}',
    target_cancel: 'ยกเลิก',
    preview_dmg: 'คาดว่า {n} ดาเมจ',
    preview_reflect: 'สะท้อน ~{n} ดาเมจ',
    preview_shield: 'โล่ +{n}',
    preview_heal: 'ฮีล +{n} HP',
    preview_break: 'ทลายเกราะ',
    boss_plan_title: 'ช่วงวางแผนของบอส',
    boss_plan_note: 'เลือกเจตนาบอสและเป้าหมายที่จะประกาศให้ปาร์ตี้เห็นในเทิร์นนี้',
    boss_plan_waiting: 'บอสกำลังเลือกเจตนาสำหรับเทิร์นนี้…',
    boss_plan_target: 'ผู้กล้าเป้าหมาย',
    boss_plan_commit: 'ยืนยันเจตนา',
    boss_plan_cooldown: 'ติดคูลดาวน์',
    coop_ready: 'พร้อมแล้ว',
    coop_unready: 'ยกเลิกพร้อม',
    coop_waiting_allies: 'รอเพื่อนร่วมทีมกดพร้อม…',
    coop_your_hero: 'ผู้กล้าของคุณ',
    ping_counter: 'เคาน์เตอร์!',
    ping_break: 'ทลายเกราะ!',
    ping_heal: 'ขอฮีล!',
    ping_ready: 'พร้อม!',

    mp_paused_title: 'พักแมตช์ชั่วคราว',
    mp_paused_player_left: '{name} หลุดการเชื่อมต่อ ระบบพักเกมไว้ชั่วคราว',
    mp_host_takeover: 'รับช่วงคุมฮีโร่แทนและเล่นต่อ',
    mp_host_dissolve: 'ยุบห้อง',
    mp_waiting_host_decision: 'รอหัวหน้าห้องเลือกว่าจะเล่นต่อหรือยุบห้อง…',
    mp_room_closed_title: 'ห้องถูกยุบแล้ว',
    mp_closed_host_left: 'หัวหน้าห้อง {name} ออกจากห้อง — ห้องถูกยุบแล้ว',
    mp_closed_opponent_left: '{name} ออกจากแมตช์ — ห้องถูกยุบแล้ว',
    mp_closed_host_dissolved: 'หัวหน้าห้องสั่งยุบห้องแล้ว',
    mp_return_title: 'กลับหน้าแรก',
    mp_toast_player_left_lobby: '{name} ออกจากห้องรอแล้ว',
  },
};

const STORAGE_KEY = 'trio-of-rules:locale';
let currentLocale = 'en';

export function detectInitialLocale() {
  try {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const q = params.get('lang');
      if (q && SUPPORTED_LOCALES.includes(q)) return q;
      const saved = window.localStorage?.getItem(STORAGE_KEY);
      if (saved && SUPPORTED_LOCALES.includes(saved)) return saved;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  return 'en';
}

currentLocale = detectInitialLocale();

export function getLocale() {
  return currentLocale;
}

export function setLocale(locale) {
  if (!SUPPORTED_LOCALES.includes(locale)) return currentLocale;
  currentLocale = locale;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage?.setItem(STORAGE_KEY, locale);
      if (document?.documentElement) {
        document.documentElement.lang = locale;
      }
    }
  } catch {
    // Ignore storage access errors.
  }
  return currentLocale;
}

export function toggleLocale() {
  return setLocale(currentLocale === 'en' ? 'th' : 'en');
}

export function t(key, vars = {}, locale = currentLocale) {
  const dict = DICTIONARIES[locale] || DICTIONARIES.en;
  const fallback = DICTIONARIES.en[key] ?? key;
  const template = dict[key] ?? fallback;
  return String(template).replace(/\{(\w+)\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`
  );
}

export function formatIntent(intent, locale = currentLocale) {
  if (!intent) return '';
  const dmg = intent.damage ?? 0;
  const armor = intent.armorGain ?? intent.armor ?? 20;
  const debuffKey = intent.debuff ? `status_${intent.debuff}` : '';
  const debuff = debuffKey ? t(debuffKey, {}, locale) : '';
  if (intent.kind === 'guard') {
    return t('intent_guard', { armor }, locale);
  }
  if (intent.kind === 'debuff' && debuff) {
    return t('intent_debuff', { dmg, debuff }, locale);
  }
  if (intent.kind === 'heavy') {
    return t('intent_heavy', { dmg }, locale);
  }
  if (intent.kind === 'aoe') {
    return t('intent_aoe', { dmg }, locale);
  }
  if (intent.kind === 'attack') {
    return t('intent_attack', { dmg }, locale);
  }
  return t('intent_unknown', { dmg }, locale);
}
