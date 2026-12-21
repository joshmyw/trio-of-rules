// Painterly textured-wash Canvas 2D battle scene for Trio of Rules.
// Uses real illustrated RGBA PNG sprites generated via Nano Banana + non-blocking RPG VFX
// (Keith Burgun Ch. 4 p. 107: asynchronous animations never block player input).

import { t, formatIntent, getLocale } from './i18n.js';

const INK = '#2b2025';
const CREAM = '#fff6e4';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

const SPRITE_SOURCES = {
  backdrop: 'assets/sprites/backdrop-meadow.png',
  warden: 'assets/sprites/hero-warden.png',
  striker: 'assets/sprites/hero-striker.png',
  mender: 'assets/sprites/hero-mender.png',
  mossback_boar: 'assets/sprites/boss-boar.png',
  thorn_stag: 'assets/sprites/boss-stag.png',
  omega_bear: 'assets/sprites/boss-bear.png',
};

export function createScene(canvas) {
  const ctx = canvas.getContext('2d');
  let rafId = null;
  let lastTs = 0;
  let elapsed = 0;
  let paused = false;
  let currentState = null;
  let width = 960;
  let height = 520;
  let dpr = 1;

  // Non-blocking animation actors & RPG VFX queues
  const floaters = [];
  const particles = [];
  const shockwaves = [];
  const slashes = [];
  const pings = [];
  let targetHighlight = { active: false, selectedHeroId: null };
  let intentBubbleRect = null;
  let hoveringIntent = false;

  if (canvas && typeof canvas.addEventListener === 'function') {
    canvas.addEventListener('pointermove', (e) => {
      if (!intentBubbleRect) {
        hoveringIntent = false;
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const pad = 6;
      const inside =
        cx >= intentBubbleRect.x - pad &&
        cx <= intentBubbleRect.x + intentBubbleRect.w + pad &&
        cy >= intentBubbleRect.y - pad &&
        cy <= intentBubbleRect.y + intentBubbleRect.h + pad;
      hoveringIntent = inside;
      if (!targetHighlight.active) {
        canvas.style.cursor = inside ? 'pointer' : '';
      }
    });
    canvas.addEventListener('pointerleave', () => {
      hoveringIntent = false;
      if (!targetHighlight.active && canvas.style) {
        canvas.style.cursor = '';
      }
    });
  }
  const anims = {
    warden: { lunge: 0, flash: 0, healGlow: 0, shake: 0, recoil: 0 },
    striker: { lunge: 0, flash: 0, healGlow: 0, shake: 0, recoil: 0 },
    mender: { lunge: 0, flash: 0, healGlow: 0, shake: 0, recoil: 0 },
    boss: { lunge: 0, flash: 0, healGlow: 0, shake: 0, recoil: 0 },
  };

  // Ambient sunlit pollen motes drifting across the meadow
  const motes = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 73) % 100) / 100,
    y: ((i * 41 + 13) % 88) / 100,
    r: 1.8 + (i % 3) * 1.1,
    speed: 0.007 + (i % 4) * 0.0035,
    phase: i * 1.37,
  }));

  // Preload all 7 illustrated sprites
  const sprites = {};
  if (typeof Image !== 'undefined') {
    for (const [key, src] of Object.entries(SPRITE_SOURCES)) {
      const img = new Image();
      img.onload = () => {
        sprites[key] = img;
      };
      img.src = src;
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextW = Math.max(320, Math.round(rect.width || canvas.clientWidth || 960));
    const nextH = Math.max(240, Math.round(rect.height || canvas.clientHeight || 520));
    const nextDpr = Math.min(2.5, (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1);
    if (nextW === width && nextH === height && nextDpr === dpr) return;
    width = nextW;
    height = nextH;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  function getLayout() {
    const phone = width < 640;
    const scale = clamp(Math.min(width / 960, height / 490), phone ? 0.56 : 0.72, 1.25);
    if (phone) {
      return {
        phone: true,
        scale,
        heroes: {
          warden: { x: width * 0.22, y: height * 0.56 },
          striker: { x: width * 0.44, y: height * 0.59 },
          mender: { x: width * 0.63, y: height * 0.62 },
        },
        boss: { x: width * 0.72, y: height * 0.38 },
      };
    }
    // 3/4 diagonal road composition sitting cleanly above the bottom card dock
    return {
      phone: false,
      scale,
      heroes: {
        warden: { x: width * 0.22, y: height * 0.59 },
        striker: { x: width * 0.37, y: height * 0.63 },
        mender: { x: width * 0.52, y: height * 0.65 },
      },
      boss: { x: width * 0.74, y: height * 0.44 },
    };
  }

  function actorPos(id) {
    const layout = getLayout();
    if (id === 'boss') return layout.boss;
    return layout.heroes[id] || layout.heroes.warden;
  }

  function spawnParticles(x, y, color, count = 12, rise = false) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (i % 2) * 0.25;
      const spd = rise ? 18 + (i % 4) * 14 : 52 + (i % 4) * 28;
      particles.push({
        x: x + (rise ? ((i % 5) - 2) * 14 : 0),
        y: y + (rise ? 10 : 0),
        vx: rise ? Math.cos(ang) * 16 : Math.cos(ang) * spd,
        vy: rise ? -42 - (i % 4) * 20 : Math.sin(ang) * spd - 26,
        r: 2.6 + (i % 3) * 1.5,
        color,
        life: 0.6 + (i % 3) * 0.14,
        maxLife: 0.85,
      });
    }
  }

  function spawnFloater(targetId, text, color, scale = 1) {
    const pos = actorPos(targetId);
    const jitter = ((floaters.length % 3) - 1) * 22;
    floaters.push({
      x: pos.x + jitter,
      y: pos.y - (targetId === 'boss' ? 115 : 88),
      text,
      color,
      scale,
      life: 1.25,
      maxLife: 1.25,
    });
  }

  function pushEvents(events = []) {
    if (!Array.isArray(events) || !events.length) return;
    const locale = getLocale();
    for (const ev of events) {
      const target = ev.target || 'boss';
      const actor = ev.heroId && anims[ev.heroId] ? anims[ev.heroId] : null;
      const targetAnim = anims[target] || null;
      const pos = actorPos(target);

      switch (ev.kind) {
        case 'damage': {
          if (actor && target === 'boss') actor.lunge = 1;
          if (target !== 'boss') anims.boss.lunge = 1;
          if (targetAnim) {
            targetAnim.flash = 1;
            targetAnim.shake = 1;
            targetAnim.recoil = 1;
          }
          if (target === 'boss') {
            slashes.push({ x: pos.x, y: pos.y - 68, life: 0.32, maxLife: 0.32, color: '#fff3d1' });
          }
          spawnFloater(target, `-${ev.amount ?? 0}`, target === 'boss' ? '#e54337' : '#d62839', 1.22);
          spawnParticles(pos.x, pos.y - 54, target === 'boss' ? '#ff9f43' : '#e54337', 14);
          break;
        }
        case 'counter': {
          anims.warden.lunge = 0.85;
          anims.boss.flash = 1;
          anims.boss.shake = 1;
          anims.boss.recoil = 1;
          const wPos = actorPos('warden');
          shockwaves.push({ x: wPos.x, y: wPos.y - 52, r: 24, maxR: 155, color: '#f3c653', life: 0.58, maxLife: 0.58 });
          shockwaves.push({ x: pos.x, y: pos.y - 65, r: 16, maxR: 120, color: '#ffe58f', life: 0.45, maxLife: 0.45 });
          spawnFloater('boss', t('fx_reflect', { n: ev.amount ?? 0 }, locale), '#e09f1f', 1.32);
          spawnParticles(pos.x, pos.y - 60, '#f4c95d', 18);
          break;
        }
        case 'break': {
          if (actor) actor.lunge = 1;
          anims.boss.flash = 1;
          anims.boss.shake = 1;
          anims.boss.recoil = 1;
          shockwaves.push({ x: pos.x, y: pos.y - 62, r: 18, maxR: 130, color: '#7fa8d4', life: 0.5, maxLife: 0.5 });
          spawnFloater('boss', t('fx_break', {}, locale), '#3c6e9c', 1.2);
          spawnParticles(pos.x, pos.y - 62, '#a7c7e7', 16);
          break;
        }
        case 'heal': {
          if (targetAnim) targetAnim.healGlow = 1;
          spawnFloater(target, `+${ev.amount ?? 0}`, '#28944f', 1.18);
          spawnParticles(pos.x, pos.y - 36, '#58d68d', 14, true);
          break;
        }
        case 'shield': {
          if (targetAnim) targetAnim.healGlow = 0.85;
          shockwaves.push({ x: pos.x, y: pos.y - 48, r: 14, maxR: 82, color: '#4c9be8', life: 0.45, maxLife: 0.45 });
          spawnFloater(target, t('fx_guard', { n: ev.amount ?? 0 }, locale), '#2b6cb0', 1.05);
          spawnParticles(pos.x, pos.y - 46, '#74b9ff', 10, true);
          break;
        }
        case 'protect': {
          if (targetAnim) targetAnim.healGlow = 0.9;
          shockwaves.push({ x: pos.x, y: pos.y - 48, r: 16, maxR: 92, color: '#5db7ff', life: 0.5, maxLife: 0.5 });
          shockwaves.push({ x: pos.x, y: pos.y - 48, r: 10, maxR: 68, color: '#f5c84c', life: 0.42, maxLife: 0.42 });
          if (ev.amount > 0) {
            spawnFloater(target, t('fx_guard', { n: ev.amount }, locale), '#2b6cb0', 1.1);
          }
          spawnParticles(pos.x, pos.y - 46, '#82ccff', 12, true);
          spawnParticles(pos.x, pos.y - 42, '#f5d26b', 6, true);
          break;
        }
        case 'cleanse': {
          if (targetAnim) targetAnim.healGlow = 1;
          shockwaves.push({ x: pos.x, y: pos.y - 46, r: 14, maxR: 88, color: '#45d9a8', life: 0.48, maxLife: 0.48 });
          spawnFloater(target, t('fx_cleanse', {}, locale), '#1e9e75', 1.12);
          spawnParticles(pos.x, pos.y - 38, '#7ef2cc', 14, true);
          break;
        }
        case 'buff': {
          if (targetAnim) targetAnim.healGlow = 0.9;
          const label = ev.amount > 0 ? t('fx_energy', { n: ev.amount }, locale) : t('fx_empower', {}, locale);
          spawnFloater(target === 'boss' ? 'mender' : target, label, '#9b59b6', 1.1);
          spawnParticles(pos.x, pos.y - 44, '#d2a8ff', 12, true);
          break;
        }
        case 'debuff': {
          const debuffName = ev.debuff ? t(`status_${ev.debuff}`, {}, locale) : t('status_exposed', {}, locale);
          spawnFloater(target, t('fx_debuff', { debuff: debuffName }, locale), '#8e44ad', 1.05);
          spawnParticles(pos.x, pos.y - 52, '#a569bd', 10);
          break;
        }
        default:
          break;
      }
    }
  }

  function setState(state) {
    currentState = state;
  }

  function setPaused(next) {
    paused = Boolean(next);
  }

  function setTargetHighlight(active, selectedHeroId = null) {
    targetHighlight = {
      active: Boolean(active),
      selectedHeroId: selectedHeroId || null,
    };
  }

  function pushPing(heroId, text) {
    const cleanText = String(text || '').trim();
    if (!heroId || !cleanText) return;
    for (let i = pings.length - 1; i >= 0; i--) {
      if (pings[i].heroId === heroId) {
        pings.splice(i, 1);
      }
    }
    pings.push({
      heroId,
      text: cleanText,
      life: 2.2,
      maxLife: 2.2,
    });
  }

  function pickHeroAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((clientX - rect.left) / rect.width) * width;
    const y = ((clientY - rect.top) / rect.height) * height;
    const layout = getLayout();
    const scale = layout.scale;
    const targetH = 148 * scale;
    // Check front-to-back so closer hero wins on minor overlap
    const order = ['mender', 'striker', 'warden'];
    for (const id of order) {
      const pos = layout.heroes[id];
      if (!pos) continue;
      const img = sprites[id];
      const drawW = img && img.height ? (img.width / img.height) * targetH : 116 * scale;
      const halfW = Math.max(48 * scale, drawW * 0.55);
      const top = pos.y - targetH + 4 * scale;
      const bottom = pos.y + 28 * scale;
      if (x >= pos.x - halfW && x <= pos.x + halfW && y >= top && y <= bottom) {
        return id;
      }
    }
    return null;
  }

  function drawBackground(tSec) {
    const bg = sprites.backdrop;
    if (bg) {
      // Cover-fit the 16:9 hand-painted meadow & cobblestone road
      const scale = Math.max(width / bg.width, height / bg.height);
      const dw = bg.width * scale;
      const dh = bg.height * scale;
      const dx = (width - dw) / 2;
      const dy = (height - dh) / 2;
      ctx.drawImage(bg, dx, dy, dw, dh);

      // Subtle animated warm sunlight dappled sheen
      const pulse = 0.09 + 0.04 * Math.sin(tSec * 1.1);
      const sunGrad = ctx.createRadialGradient(width * 0.65, height * 0.16, 20, width * 0.65, height * 0.16, width * 0.55);
      sunGrad.addColorStop(0, `rgba(255, 248, 214, ${pulse.toFixed(3)})`);
      sunGrad.addColorStop(1, 'rgba(255, 248, 214, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, width, height);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#c6dca0');
      grad.addColorStop(1, '#79a867');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Soft floating sunlit pollen motes
    ctx.save();
    for (const m of motes) {
      const mx = ((m.x + tSec * m.speed) % 1) * width;
      const my = m.y * height + Math.sin(tSec * 1.6 + m.phase) * 9;
      ctx.fillStyle = 'rgba(255, 250, 224, 0.58)';
      ctx.beginPath();
      ctx.arc(mx, my, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStatusBadges(x, y, statuses, shield, armor) {
    const badges = [];
    if (statuses?.counter) badges.push({ icon: '↺', bg: '#e6b84c', fg: '#2b2025' });
    if (statuses?.taunt || shield > 0) badges.push({ icon: `🛡${shield > 0 ? shield : ''}`, bg: '#2b6cb0', fg: '#fff' });
    if (armor > 0) badges.push({ icon: `⛨${armor}`, bg: '#4e6378', fg: '#fff' });
    if (statuses?.empowered) badges.push({ icon: '✦', bg: '#8e44ad', fg: '#fff' });
    if (statuses?.exposed) badges.push({ icon: '!', bg: '#c0392b', fg: '#fff' });
    if (statuses?.vulnerable) badges.push({ icon: '⬇', bg: '#b8422b', fg: '#fff' });
    if (statuses?.poison) badges.push({ icon: '☠', bg: '#4f7a38', fg: '#fff' });
    if (!badges.length) return;

    ctx.save();
    ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const gap = 4;
    const widths = badges.map((b) => Math.max(22, ctx.measureText(b.icon).width + 10));
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (badges.length - 1);
    let cx = x - totalW / 2;
    for (let i = 0; i < badges.length; i++) {
      const bw = widths[i];
      const bh = 20;
      roundRectPath(ctx, cx, y, bw, bh, 6);
      ctx.fillStyle = badges[i].bg;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = badges[i].fg;
      ctx.textAlign = 'center';
      ctx.fillText(badges[i].icon, cx + bw / 2, y + bh / 2 + 0.5);
      cx += bw + gap;
    }
    ctx.restore();
  }

  function drawHealthPlate(x, y, name, hp, maxHp, isBoss, statuses, shield = 0, armor = 0) {
    const barW = isBoss ? 148 : 108;
    const barH = isBoss ? 14 : 11;
    const bx = x - barW / 2;
    const by = y + 8;

    ctx.save();
    // Crisp dark text halo for high contrast on grass/road
    ctx.font = isBoss ? '700 14px "Sarabun", system-ui, sans-serif' : '700 13px "Sarabun", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(26, 20, 18, 0.85)';
    ctx.strokeText(name, x, by - 3);
    ctx.fillStyle = '#fff9ec';
    ctx.fillText(name, x, by - 3);

    // Plate background
    roundRectPath(ctx, bx - 2, by - 2, barW + 4, barH + 4, 6);
    ctx.fillStyle = 'rgba(30, 22, 24, 0.86)';
    ctx.fill();

    // HP fill
    const ratio = clamp(hp / Math.max(1, maxHp), 0, 1);
    if (ratio > 0) {
      roundRectPath(ctx, bx, by, Math.max(4, barW * ratio), barH, 4);
      const hpGrad = ctx.createLinearGradient(bx, by, bx, by + barH);
      if (isBoss) {
        hpGrad.addColorStop(0, '#f06449');
        hpGrad.addColorStop(1, '#b82d25');
      } else {
        hpGrad.addColorStop(0, '#58c973');
        hpGrad.addColorStop(1, '#278245');
      }
      ctx.fillStyle = hpGrad;
      ctx.fill();
    }

    // Shield overlay bar
    if (shield > 0) {
      const sRatio = clamp(shield / Math.max(1, maxHp), 0, 1);
      roundRectPath(ctx, bx, by, barW * sRatio, 4, 2);
      ctx.fillStyle = '#6ec1ff';
      ctx.fill();
    }

    // HP numeric readout
    ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(20, 15, 16, 0.9)';
    ctx.lineWidth = 2.8;
    const hpText = `${Math.max(0, Math.round(hp))}/${maxHp}`;
    ctx.strokeText(hpText, x, by + barH / 2 + 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hpText, x, by + barH / 2 + 0.5);
    ctx.restore();

    drawStatusBadges(x, by + barH + 5, statuses, shield, armor);
  }

  function easeOutCubic(v) {
    const c = clamp(v, 0, 1);
    return 1 - Math.pow(1 - c, 3);
  }

  function drawTaperedInkArc(sx, sy, cx, cy, ex, ey, startHalfW, endHalfW, color) {
    const steps = 18;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const inv = 1 - u;
      const x = inv * inv * sx + 2 * inv * u * cx + u * u * ex;
      const y = inv * inv * sy + 2 * inv * u * cy + u * u * ey;
      const dx = 2 * inv * (cx - sx) + 2 * u * (ex - cx);
      const dy = 2 * inv * (cy - sy) + 2 * u * (ey - cy);
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      // Smooth calligraphic taper: slightly swells at 20%, thins gracefully toward tip
      const swell = Math.sin(u * Math.PI) * 0.35;
      const hw = startHalfW * (1 - u) + endHalfW * u + swell * startHalfW;
      leftPts.push([x + nx * hw, y + ny * hw]);
      rightPts.push([x - nx * hw, y - ny * hw]);
    }
    ctx.beginPath();
    ctx.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i < leftPts.length; i++) {
      ctx.lineTo(leftPts[i][0], leftPts[i][1]);
    }
    for (let i = rightPts.length - 1; i >= 0; i--) {
      ctx.lineTo(rightPts[i][0], rightPts[i][1]);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();

    // Soft ink-drop tip
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(1.8, endHalfW * 1.4), 0, Math.PI * 2);
    ctx.fill();
  }

  function resolveEffectiveTargetHero(state, intent) {
    const living = (state?.heroes || []).filter((h) => h.alive);
    if (!living.length || !intent || !intent.targetHeroId) return null;
    const warden = living.find((h) => h.id === 'warden');
    const targetId = warden && warden.statuses?.taunt ? 'warden' : intent.targetHeroId;
    return living.find((h) => h.id === targetId) || living[0];
  }

  function drawBossTargetIndicators(state, layout) {
    // Only reveal the painterly ink trajectory when hovering the Boss Intent Bubble
    if (!hoveringIntent) return;
    const intent = state?.boss?.intent;
    if (!intent || intent.kind === 'guard') return;
    const isOffensive =
      intent.kind === 'attack' ||
      intent.kind === 'heavy' ||
      intent.kind === 'debuff' ||
      intent.kind === 'aoe' ||
      (intent.damage ?? 0) > 0;
    if (!isOffensive) return;

    const living = (state.heroes || []).filter((h) => h.alive);
    if (!living.length) return;

    const scale = layout.scale;
    const warden = living.find((h) => h.id === 'warden');
    const wardenCounter = Boolean(warden && warden.statuses?.counter);
    const inkColor = wardenCounter
      ? 'rgba(184, 134, 40, 0.78)'
      : 'rgba(125, 35, 28, 0.72)';
    const washColor = wardenCounter
      ? 'rgba(218, 168, 62, 0.24)'
      : 'rgba(148, 42, 34, 0.22)';

    const startX = layout.boss.x - 40 * scale;
    const startY = layout.boss.y - 96 * scale;

    ctx.save();
    const targets =
      intent.kind === 'aoe'
        ? living
        : [resolveEffectiveTargetHero(state, intent)].filter(Boolean);

    for (const targetHero of targets) {
      const targetPos = layout.heroes[targetHero.id];
      if (!targetPos) continue;
      const endX = targetPos.x + 8 * scale;
      const endY = targetPos.y - 68 * scale;
      const ctrlX = (startX + endX) / 2 - 12 * scale;
      const ctrlY = Math.min(startY, endY) - 52 * scale;

      // Grounded ink shadow wash at target's feet
      ctx.fillStyle = washColor;
      ctx.beginPath();
      ctx.ellipse(targetPos.x, targetPos.y + 3, 46 * scale, 14 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Painterly tapered calligraphic ink brush stroke (no dashes, no neon)
      drawTaperedInkArc(
        startX,
        startY,
        ctrlX,
        ctrlY,
        endX,
        endY,
        3.2 * scale,
        1.1 * scale,
        inkColor
      );
    }
    ctx.restore();
  }

  function drawHero(hero, pos, scale, tSec) {
    const a = anims[hero.id] || { lunge: 0, flash: 0, healGlow: 0, shake: 0, recoil: 0 };
    const bob = hero.alive ? Math.sin(tSec * 2.8 + pos.x * 0.02) * 3.5 : 0;
    const squash = hero.alive ? 1 + Math.sin(tSec * 2.8 + pos.x * 0.02) * 0.025 : 1;
    const lungeAmt = easeOutCubic(a.lunge);
    const recoilAmt = easeOutCubic(a.recoil || 0);
    const lungeX = lungeAmt * 38 * scale - recoilAmt * 16 * scale;
    const lungeY = -lungeAmt * 14 * scale - recoilAmt * 4 * scale;
    const shakeX = a.shake > 0 ? Math.sin(tSec * 55) * 6 * a.shake : 0;
    const hx = pos.x + lungeX + shakeX;
    const hy = pos.y + lungeY;

    ctx.save();
    // Soft grounded contact shadow
    ctx.fillStyle = 'rgba(28, 26, 20, 0.34)';
    ctx.beginPath();
    ctx.ellipse(hx, pos.y + 2, 42 * scale, 13 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gentle golden highlight ring when player is choosing an ally target
    if (hero.alive && targetHighlight.active) {
      const isSelected = targetHighlight.selectedHeroId === hero.id;
      const pulse = 0.5 + 0.5 * Math.sin(tSec * 5.2);
      ctx.save();
      ctx.strokeStyle = isSelected
        ? `rgba(255, 224, 102, ${(0.88 + pulse * 0.12).toFixed(3)})`
        : `rgba(245, 200, 76, ${(0.52 + pulse * 0.32).toFixed(3)})`;
      ctx.lineWidth = (isSelected ? 4.5 : 3) * scale;
      ctx.beginPath();
      ctx.ellipse(
        pos.x,
        pos.y + 2,
        (54 + pulse * 5) * scale,
        (19 + pulse * 2) * scale,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      if (isSelected) {
        ctx.fillStyle = 'rgba(255, 224, 102, 0.18)';
        ctx.fill();
      }
      ctx.restore();
    }

    // Active Auro Counter golden rotating halo / Guard blue ring under Warden
    if (hero.alive && hero.statuses?.counter) {
      ctx.save();
      ctx.translate(hx, pos.y - 46 * scale);
      ctx.rotate(tSec * 2.2);
      ctx.strokeStyle = '#f5c84c';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([12, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 62 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (hero.alive && (hero.statuses?.taunt || hero.shield > 0)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(78, 165, 255, 0.78)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(hx, pos.y + 2, 52 * scale, 18 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (a.healGlow > 0) {
      const glow = ctx.createRadialGradient(hx, hy - 48 * scale, 8, hx, hy - 48 * scale, 72 * scale);
      glow.addColorStop(0, `rgba(98, 224, 138, ${(0.55 * a.healGlow).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(98, 224, 138, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(hx, hy - 48 * scale, 72 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    const img = sprites[hero.id];
    const targetH = 148 * scale;
    if (img) {
      const drawW = (img.width / img.height) * targetH;
      const drawH = targetH * squash;
      ctx.save();
      if (!hero.alive) {
        ctx.filter = 'grayscale(100%) brightness(65%)';
        ctx.globalAlpha = 0.6;
      } else if (a.flash > 0.2) {
        ctx.filter = `brightness(${Math.round(100 + a.flash * 95)}%)`;
      }
      ctx.drawImage(img, hx - drawW / 2, hy - drawH + 10 * scale + bob, drawW, drawH);
      ctx.restore();
    }

    ctx.restore();

    const locale = getLocale();
    drawHealthPlate(
      pos.x,
      pos.y + 6,
      t(`hero_${hero.id}_name`, {}, locale),
      hero.hp,
      hero.maxHp,
      false,
      hero.statuses,
      hero.shield,
      0
    );
  }

  function drawIntentBubble(x, y, intent, state) {
    if (!intent) {
      intentBubbleRect = null;
      return;
    }
    const locale = getLocale();
    let label = formatIntent(intent, locale);
    const targetHero = intent.kind !== 'aoe' && intent.kind !== 'guard'
      ? resolveEffectiveTargetHero(state, intent)
      : null;
    if (targetHero) {
      label = `${label} → ${t(`hero_${targetHero.id}_name`, {}, locale)}`;
    }
    const isDanger = intent.kind === 'heavy' || intent.kind === 'aoe' || intent.kind === 'debuff';

    ctx.save();
    ctx.font = '700 13px "Sarabun", system-ui, sans-serif';
    const textW = ctx.measureText(label).width;
    const bw = Math.max(96, textW + 24);
    const bh = 30;
    const bx = x - bw / 2;
    const by = y - bh;
    intentBubbleRect = { x: bx, y: by, w: bw, h: bh + 7 };

    roundRectPath(ctx, bx, by, bw, bh, 10);
    ctx.fillStyle = hoveringIntent ? '#fff8e6' : isDanger ? '#fff0eb' : CREAM;
    ctx.fill();
    ctx.strokeStyle = hoveringIntent ? '#b58428' : isDanger ? '#b83227' : INK;
    ctx.lineWidth = hoveringIntent ? 2.6 : 2.2;
    ctx.stroke();

    // Pointer triangle
    ctx.beginPath();
    ctx.moveTo(x - 6, by + bh);
    ctx.lineTo(x + 6, by + bh);
    ctx.lineTo(x, by + bh + 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isDanger ? '#8f1d14' : INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, by + bh / 2 + 0.5);
    ctx.restore();
  }

  function drawBoss(boss, pos, scale, tSec) {
    const a = anims.boss;
    const bob = Math.sin(tSec * 2.1) * 4.5;
    const squash = 1 + Math.sin(tSec * 2.1) * 0.022;
    const lungeAmt = easeOutCubic(a.lunge);
    const recoilAmt = easeOutCubic(a.recoil || 0);
    const lungeX = -lungeAmt * 46 * scale + recoilAmt * 18 * scale;
    const lungeY = lungeAmt * 18 * scale - recoilAmt * 4 * scale;
    const shakeX = a.shake > 0 ? Math.sin(tSec * 60) * 8 * a.shake : 0;
    const bx = pos.x + lungeX + shakeX;
    const by = pos.y + lungeY;

    ctx.save();
    // Soft grounded shadow
    ctx.fillStyle = 'rgba(28, 26, 20, 0.36)';
    ctx.beginPath();
    ctx.ellipse(bx, pos.y + 4, 72 * scale, 20 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    const img = sprites[boss.id] || sprites.omega_bear;
    const targetH = (boss.id === 'omega_bear' ? 235 : 210) * scale;
    if (img) {
      const drawW = (img.width / img.height) * targetH;
      const drawH = targetH * squash;
      ctx.save();
      if (a.flash > 0.15) {
        ctx.filter = `brightness(${Math.round(100 + a.flash * 110)}%)`;
      }
      ctx.drawImage(img, bx - drawW / 2, by - drawH + 16 * scale + bob, drawW, drawH);
      ctx.restore();
    }
    ctx.restore();

    drawIntentBubble(bx, by - targetH + 4 * scale + bob, boss.intent, currentState);

    const locale = getLocale();
    drawHealthPlate(
      pos.x,
      pos.y + 8,
      t(`boss_${boss.id}_name`, {}, locale),
      boss.hp,
      boss.maxHp,
      true,
      boss.statuses,
      0,
      boss.armor
    );
  }

  function updateAndDrawFx(dt) {
    // Decay actor anims
    for (const a of Object.values(anims)) {
      a.lunge = Math.max(0, a.lunge - dt * 3.4);
      a.flash = Math.max(0, a.flash - dt * 3.8);
      a.healGlow = Math.max(0, a.healGlow - dt * 2.2);
      a.shake = Math.max(0, a.shake - dt * 4.5);
      a.recoil = Math.max(0, (a.recoil || 0) - dt * 3.8);
    }

    // Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        shockwaves.splice(i, 1);
        continue;
      }
      const p = 1 - sw.life / sw.maxLife;
      const r = sw.r + (sw.maxR - sw.r) * p;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 4 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Sweeping sword slash arcs
    for (let i = slashes.length - 1; i >= 0; i--) {
      const sl = slashes[i];
      sl.life -= dt;
      if (sl.life <= 0) {
        slashes.splice(i, 1);
        continue;
      }
      const p = 1 - sl.life / sl.maxLife;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = sl.color;
      ctx.lineWidth = 7 * (1 - p) + 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sl.x, sl.y, 58, -Math.PI * 0.75 + p * 0.4, Math.PI * 0.15 + p * 0.4);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 90 * dt;
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating RPG damage / heal / reflect numbers
    for (let i = floaters.length - 1; i >= 0; i--) {
      const fl = floaters[i];
      fl.life -= dt;
      if (fl.life <= 0) {
        floaters.splice(i, 1);
        continue;
      }
      const p = 1 - fl.life / fl.maxLife;
      const fy = fl.y - p * 46;
      const pop = p < 0.16 ? 0.8 + (p / 0.16) * 0.35 : 1.15 - p * 0.15;
      ctx.save();
      ctx.globalAlpha = p > 0.72 ? (1 - p) / 0.28 : 1;
      ctx.font = `900 ${Math.round(22 * fl.scale * pop)}px "JetBrains Mono", "Sarabun", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#24181c';
      ctx.strokeText(fl.text, fl.x, fy);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fy);
      ctx.restore();
    }
    // Tactical ping bubbles floating above heroes
    const layout = getLayout();
    for (let i = pings.length - 1; i >= 0; i--) {
      const pg = pings[i];
      pg.life -= dt;
      if (pg.life <= 0) {
        pings.splice(i, 1);
        continue;
      }
      const pos = actorPos(pg.heroId);
      const p = 1 - pg.life / pg.maxLife;
      const alpha = p < 0.1 ? p / 0.1 : p > 0.8 ? (1 - p) / 0.2 : 1;
      const floatY = pos.y - 154 * layout.scale - easeOutCubic(Math.min(1, p * 3)) * 10;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.font = '700 13px "Sarabun", system-ui, sans-serif';
      const tw = ctx.measureText(pg.text).width;
      const pw = Math.max(64, tw + 22);
      const ph = 28;
      const px = pos.x - pw / 2;
      const py = floatY - ph;

      roundRectPath(ctx, px, py, pw, ph, 14);
      ctx.fillStyle = '#fff5d6';
      ctx.fill();
      ctx.strokeStyle = '#c88c1e';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pos.x - 5, py + ph);
      ctx.lineTo(pos.x + 5, py + ph);
      ctx.lineTo(pos.x, py + ph + 6);
      ctx.closePath();
      ctx.fillStyle = '#fff5d6';
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pg.text, pos.x, py + ph / 2 + 0.5);
      ctx.restore();
    }
  }

  function renderFrame(ts) {
    resize();
    if (!lastTs) lastTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    const dt = paused ? 0 : rawDt;
    elapsed += dt;

    ctx.save();
    ctx.scale(dpr, dpr);

    drawBackground(elapsed);

    const layout = getLayout();
    const state = currentState;
    if (state) {
      if (state.boss) {
        drawBoss(state.boss, layout.boss, layout.scale, elapsed);
      }
      const order = ['warden', 'striker', 'mender'];
      for (const id of order) {
        const hero = state.heroes?.find((h) => h.id === id);
        if (hero) {
          drawHero(hero, layout.heroes[id], layout.scale, elapsed);
        }
      }
      drawBossTargetIndicators(state, layout);
    }

    updateAndDrawFx(dt);
    ctx.restore();

    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(renderFrame) : null;
  }

  function start() {
    if (rafId !== null) return;
    lastTs = 0;
    rafId = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(renderFrame) : null;
  }

  function stop() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  return {
    start,
    stop,
    resize,
    setState,
    setPaused,
    pushEvents,
    pickHeroAt,
    setTargetHighlight,
    pushPing,
  };
}
