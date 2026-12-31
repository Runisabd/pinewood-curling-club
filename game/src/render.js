// render.js — draws the whole lodge: the pebbled sheet from above, the house,
// both teams' stones, the brush and its swept trail, and the scoreboard with
// the end, the hammer and the score. Everything is canvas shapes; no images.

import { SHEET, clamp } from './physics.js';

export const TEAM_STYLE = {
  you: { name: 'YOU', sub: 'Crimson', main: '#c62f24', dark: '#8e1d15', light: '#f0766a' },
  rival: { name: 'RIVAL', sub: 'Teal', main: '#0e7c86', dark: '#09555e', light: '#45b8c4' },
};

const INK = '#f4ead8';
const GOLD = '#e8b34b';

// Deterministic pebble speckle so the ice looks the same on every frame.
const PEBBLES = [];
{
  let seed = 987654321;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 320; i++) {
    PEBBLES.push({
      x: SHEET.iceLeft + rand() * (SHEET.iceRight - SHEET.iceLeft),
      y: SHEET.iceTop + rand() * (SHEET.iceBottom - SHEET.iceTop),
      r: 0.8 + rand() * 1.7,
      a: 0.04 + rand() * 0.09,
    });
  }
}

export function drawGame(ctx, state) {
  drawLodge(ctx, state.time);
  drawSheet(ctx);
  drawBrushTrail(ctx, state);
  if (state.phase === 'aim' || state.phase === 'aiAim') drawAimPreview(ctx, state);
  for (const stone of state.stones) if (!stone.out) drawStone(ctx, stone, state);
  if (state.phase === 'aim' || state.phase === 'aiAim') drawDeliveryStone(ctx, state);
  drawBrush(ctx, state);
  drawScoreboard(ctx, state);
  drawControlDeck(ctx, state);
  if (state.message && state.phase !== 'title') drawMessage(ctx, state);
  if (state.phase === 'title') drawTitle(ctx, state);
  if (state.phase === 'endSummary') drawEndSummary(ctx, state);
  if (state.phase === 'matchEnd') drawMatchEnd(ctx, state);
  if (state.showHelp) drawHelp(ctx);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLodge(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, SHEET.height);
  grad.addColorStop(0, '#241a12');
  grad.addColorStop(0.5, '#33241a');
  grad.addColorStop(1, '#1d140e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SHEET.width, SHEET.height);
  // Floorboards.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  for (let y = 36; y < SHEET.height; y += 36) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SHEET.width, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,214,150,0.05)';
  for (let y = 38; y < SHEET.height; y += 36) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SHEET.width, y); ctx.stroke();
  }
  // Lantern glow in the corners, breathing very slightly.
  for (const [x, y] of [[17, 17], [1263, 17], [17, 703], [1263, 703]]) {
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 130);
    const flicker = 0.16 + Math.sin(time * 2.1 + x) * 0.02;
    glow.addColorStop(0, `rgba(255,190,90,${flicker + 0.12})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 130, y - 130, 260, 260);
    ctx.fillStyle = '#ffca7a';
    ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 8, y - 11, 16, 22);
  }
}

function drawSheet(ctx) {
  const { iceLeft: L, iceRight: R, iceTop: T, iceBottom: B } = SHEET;
  // Wooden boards around the ice.
  ctx.fillStyle = '#5a3d24';
  roundRect(ctx, L - 16, T - 16, R - L + 32, B - T + 32, 22); ctx.fill();
  ctx.fillStyle = '#6f4c2c';
  roundRect(ctx, L - 10, T - 10, R - L + 20, B - T + 20, 18); ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  roundRect(ctx, L - 10, T - 10, R - L + 20, B - T + 20, 18); ctx.stroke();

  const ice = ctx.createLinearGradient(0, T, 0, B);
  ice.addColorStop(0, '#eef6fa');
  ice.addColorStop(0.55, '#dcecf4');
  ice.addColorStop(1, '#cfe3ee');
  ctx.fillStyle = ice;
  roundRect(ctx, L, T, R - L, B - T, 12); ctx.fill();

  ctx.save();
  roundRect(ctx, L, T, R - L, B - T, 12); ctx.clip();
  // Pebble: the frozen droplets a real stone rides on.
  for (const p of PEBBLES) {
    ctx.fillStyle = `rgba(120,160,190,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // Faint skate arcs.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(320 + i * 130, 180 + (i % 3) * 180, 90 + i * 14, 0.4, 2.2);
    ctx.stroke();
  }
  drawHouse(ctx);
  // Centre line and the lines that govern play.
  ctx.strokeStyle = 'rgba(70,110,140,0.4)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 9]);
  ctx.beginPath(); ctx.moveTo(L + 8, SHEET.centreY); ctx.lineTo(R - 8, SHEET.centreY); ctx.stroke();
  ctx.setLineDash([]);
  line(ctx, SHEET.hogX, T + 6, SHEET.hogX, B - 6, '#c62f24', 7); // hog line
  line(ctx, SHEET.houseX, T + 6, SHEET.houseX, B - 6, 'rgba(70,110,140,0.55)', 3); // tee line
  line(ctx, SHEET.backX, T + 6, SHEET.backX, B - 6, 'rgba(70,110,140,0.55)', 3); // back line
  label(ctx, 'HOG LINE', SHEET.hogX, T + 24, '#a5281e');
  label(ctx, 'TEE', SHEET.houseX, T + 24, '#3d647e');
  label(ctx, 'BACK', SHEET.backX, T + 24, '#3d647e');
  // The hack: two footholds the delivery pushes from.
  ctx.fillStyle = '#33424e';
  roundRect(ctx, SHEET.hackX - 26, SHEET.centreY - 34, 34, 13, 5); ctx.fill();
  roundRect(ctx, SHEET.hackX - 26, SHEET.centreY + 21, 34, 13, 5); ctx.fill();
  label(ctx, 'HACK', SHEET.hackX - 8, SHEET.centreY - 48, '#3d647e');
  ctx.restore();
}

function line(ctx, x1, y1, x2, y2, colour, width) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

function label(ctx, text, x, y, colour) {
  ctx.fillStyle = colour;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

function drawHouse(ctx) {
  const { houseX: x, houseY: y } = SHEET;
  const rings = [
    [SHEET.houseRadius, '#2e6fb7'],
    [79, '#f4f8fb'],
    [40, '#c62f24'],
    [14, '#f4f8fb'],
  ];
  for (const [r, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30,60,90,0.35)';
  ctx.lineWidth = 2;
  for (const [r] of rings) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  // The button.
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
}

export function drawStone(ctx, stone, state) {
  const r = SHEET.stoneRadius;
  const style = TEAM_STYLE[stone.team];
  // Soft shadow, offset like the lanterns are up and to the left.
  ctx.fillStyle = 'rgba(25,45,65,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 4, stone.y + 6, r, r * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const body = ctx.createRadialGradient(stone.x - 6, stone.y - 7, 3, stone.x, stone.y, r);
  body.addColorStop(0, '#9aa4ab');
  body.addColorStop(0.7, '#6d777f');
  body.addColorStop(1, '#49525a');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,40,0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Granite speckle, fixed per stone so it turns with the rock.
  ctx.fillStyle = 'rgba(230,238,244,0.5)';
  for (let i = 0; i < 7; i++) {
    const a = stone.id * 1.7 + i * 0.9 + stone.angle;
    const d = 4 + ((stone.id * 7 + i * 5) % 10);
    ctx.beginPath();
    ctx.arc(stone.x + Math.cos(a) * d, stone.y + Math.sin(a) * d, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Coloured top and the handle the skip reads the turn from.
  ctx.fillStyle = style.main;
  ctx.beginPath(); ctx.arc(stone.x, stone.y, r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = style.light;
  ctx.beginPath(); ctx.arc(stone.x - 3, stone.y - 4, r * 0.34, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.angle);
  ctx.fillStyle = style.dark;
  roundRect(ctx, -r * 0.58, -3.4, r * 1.16, 6.8, 3.4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundRect(ctx, -r * 0.58, -3.4, r * 1.16, 2.4, 1.2); ctx.fill();
  ctx.restore();
  if (state && state.shotStoneId === stone.id && stone.moving) {
    ctx.strokeStyle = 'rgba(232,179,75,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 5, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawDeliveryStone(ctx, state) {
  const pulse = 1 + Math.sin(state.time * 4) * 0.06;
  ctx.save();
  ctx.translate(SHEET.deliveryX, SHEET.centreY);
  ctx.scale(pulse, pulse);
  ctx.translate(-SHEET.deliveryX, -SHEET.centreY);
  drawStone(ctx, {
    id: 999, team: state.turn, x: SHEET.deliveryX, y: SHEET.centreY,
    angle: state.curl > 0 ? 0.5 : -0.5, moving: false,
  }, null);
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,179,75,0.9)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(SHEET.deliveryX, SHEET.centreY, SHEET.stoneRadius + 8 + Math.sin(state.time * 4) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawAimPreview(ctx, state) {
  const path = state.previewPath || [];
  // The skip's broom: where you are aiming, on the tee line.
  const bx = SHEET.houseX;
  const by = state.aimY;
  ctx.strokeStyle = 'rgba(198,47,36,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(bx - 13, by); ctx.lineTo(bx + 13, by);
  ctx.moveTo(bx, by - 13); ctx.lineTo(bx, by + 13);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(bx, by, 17, 0, Math.PI * 2); ctx.stroke();
  // Dotted line of travel, bending with the chosen turn.
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    const fade = 1 - i / Math.max(1, path.length);
    ctx.fillStyle = `rgba(34,64,92,${0.14 + fade * 0.5})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.4 + fade * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.previewRest && !state.previewRest.out) {
    const rest = state.previewRest;
    ctx.strokeStyle = 'rgba(34,64,92,0.75)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(rest.x, rest.y, SHEET.stoneRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, 'RESTS HERE', rest.x, rest.y - SHEET.stoneRadius - 9, '#22405c');
  }
}

function drawBrushTrail(ctx, state) {
  for (const mark of state.brushTrail) {
    const alpha = clamp(mark.life, 0, 1) * 0.34;
    ctx.save();
    ctx.translate(mark.x, mark.y);
    ctx.rotate(mark.angle);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 30, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(170,205,230,${alpha * 0.8})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBrush(ctx, state) {
  const brush = state.brush;
  if (!brush.visible) return;
  const wobble = brush.active ? Math.sin(state.time * 26) * 7 : 0;
  ctx.save();
  ctx.translate(brush.x, brush.y + wobble * 0.4);
  ctx.rotate(brush.angle + wobble * 0.012);
  // Handle reaching back toward the sweeper.
  ctx.strokeStyle = '#7a4b26';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-74, -40); ctx.stroke();
  ctx.strokeStyle = '#96622f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-74, -40); ctx.stroke();
  // Brush head with bristles.
  ctx.fillStyle = brush.active ? '#c62f24' : '#8e4a3a';
  roundRect(ctx, -34, -11, 68, 22, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(40,20,10,0.6)';
  ctx.lineWidth = 1.6;
  for (let x = -30; x <= 30; x += 6) {
    ctx.beginPath(); ctx.moveTo(x, 8); ctx.lineTo(x + 2, 17); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(brush.active ? 'SWEEP!' : 'BRUSH', 0, 3.5);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(18,12,8,0.78)';
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.55)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function drawScoreboard(ctx, state) {
  // Club name, left.
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('Pinewood', 26, 42);
  ctx.fillStyle = INK;
  ctx.font = '700 25px Georgia, serif';
  ctx.fillText('Curling Club', 26, 70);
  ctx.fillStyle = 'rgba(244,234,216,0.66)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText(state.phase === 'title' ? 'Four ends · eight stones a side' : `End ${state.end} of ${state.totalEnds} · ${state.difficultyLabel} rival`, 26, 92);

  // The scoreboard proper: one column per end, hammer marked, totals last.
  const x = 330;
  const y = 12;
  const colW = 62;
  const cols = state.totalEnds + 1;
  panel(ctx, x, y, 134 + cols * colW + 14, 82);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let e = 1; e <= state.totalEnds; e++) {
    const cx = x + 134 + (e - 0.5) * colW;
    ctx.fillStyle = e === state.end ? GOLD : 'rgba(244,234,216,0.6)';
    ctx.fillText(`END ${e}`, cx, y + 20);
  }
  ctx.fillStyle = GOLD;
  ctx.fillText('TOTAL', x + 134 + (state.totalEnds + 0.5) * colW, y + 20);

  for (const [row, team] of [[0, 'you'], [1, 'rival']]) {
    const ry = y + 44 + row * 27;
    const style = TEAM_STYLE[team];
    ctx.fillStyle = style.main;
    ctx.beginPath(); ctx.arc(x + 22, ry - 5, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x + 22, ry - 5, 4, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(style.name, x + 38, ry);
    if (state.hammer === team) {
      // The hammer: last stone of the end, worth a point of advantage.
      const hx = x + 114;
      ctx.fillStyle = GOLD;
      roundRect(ctx, hx - 23, ry - 15, 46, 17, 8); ctx.fill();
      ctx.fillStyle = '#2a1c0d';
      ctx.font = '900 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HAMMER', hx + 0.5, ry - 3);
    }
    ctx.textAlign = 'center';
    ctx.font = '800 19px system-ui, sans-serif';
    for (let e = 1; e <= state.totalEnds; e++) {
      const cx = x + 134 + (e - 0.5) * colW;
      const value = state.scores[team][e - 1];
      ctx.fillStyle = value === undefined ? 'rgba(244,234,216,0.3)' : INK;
      ctx.fillText(value === undefined ? '·' : String(value), cx, ry);
    }
    ctx.fillStyle = GOLD;
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillText(String(state.totals[team]), x + 134 + (state.totalEnds + 0.5) * colW, ry);
  }

  // Right panel: whose stone, and how many each side has left.
  const rx = 884;
  panel(ctx, rx, 12, 370, 82);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244,234,216,0.65)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('ON THE HACK', rx + 18, 34);
  const turnStyle = TEAM_STYLE[state.turn];
  ctx.fillStyle = turnStyle.light;
  ctx.font = '900 21px system-ui, sans-serif';
  const onHack = state.phase === 'aim' || state.phase === 'aiAim' || state.phase === 'rolling';
  ctx.fillText(onHack ? `${turnStyle.name} · stone ${Math.min(8, state.thrown[state.turn] + (state.phase === 'rolling' ? 0 : 1))} of 8` : '—', rx + 18, 60);
  for (const [row, team] of [[0, 'you'], [1, 'rival']]) {
    const py = 40 + row * 26;
    ctx.fillStyle = TEAM_STYLE[team].main;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText(TEAM_STYLE[team].name, rx + 224, py + 4);
    for (let i = 0; i < 8; i++) {
      const px = rx + 276 + i * 10.5;
      ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      if (i < 8 - state.thrown[team]) {
        ctx.fillStyle = TEAM_STYLE[team].light;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(244,234,216,0.35)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
  }
}

export function weightName(speed) {
  if (speed < 330) return 'Guard weight';
  if (speed < 392) return 'Draw weight';
  if (speed < 452) return 'Control weight';
  if (speed < 580) return 'Takeout weight';
  return 'Peel weight';
}

function drawControlDeck(ctx, state) {
  panel(ctx, 16, 622, 1248, 86);
  // Weight meter with the landmarks a skip calls.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244,234,216,0.65)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('WEIGHT', 34, 646);
  ctx.fillStyle = GOLD;
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillText(weightName(state.speed), 300, 646);
  const mx = 34;
  const mw = 560;
  const my = 658;
  const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#45b8c4');
  grad.addColorStop(0.35, '#7fc46a');
  grad.addColorStop(0.65, '#e8b34b');
  grad.addColorStop(1, '#c62f24');
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, mx, my, mw, 18, 9); ctx.fill();
  const frac = clamp((state.speed - 250) / 400, 0, 1);
  ctx.fillStyle = grad;
  roundRect(ctx, mx, my, Math.max(18, mw * frac), 18, 9); ctx.fill();
  for (const [speed, text] of [[308, 'GUARD'], [363, 'DRAW'], [540, 'TAKEOUT']]) {
    const tx = mx + ((speed - 250) / 400) * mw;
    ctx.strokeStyle = 'rgba(20,14,8,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(tx, my - 4); ctx.lineTo(tx, my + 22); ctx.stroke();
    ctx.fillStyle = 'rgba(244,234,216,0.75)';
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, tx, my + 36);
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(mx + mw * frac, my - 9);
  ctx.lineTo(mx + mw * frac - 7, my - 19);
  ctx.lineTo(mx + mw * frac + 7, my - 19);
  ctx.closePath(); ctx.fill();

  // Curl indicator: which way the stone will bend.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244,234,216,0.65)';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillText('TURN  (Q / E)', 622, 646);
  ctx.fillStyle = INK;
  ctx.font = '900 18px system-ui, sans-serif';
  ctx.fillText(state.curl > 0 ? '↷ bends down' : '↶ bends up', 622, 674);
  ctx.fillStyle = 'rgba(244,234,216,0.6)';
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.fillText(state.phase === 'rolling' && state.turn === 'you'
    ? 'Hold mouse / Space to SWEEP'
    : 'Mouse aims · Space throws · H help', 622, 696);

  // Shot buttons and the big throw button.
  const buttons = deckButtons(state);
  for (const button of buttons) {
    const active = button.id === state.shotKind && button.id !== 'throw';
    const hover = state.mouse.x >= button.x && state.mouse.x <= button.x + button.w
      && state.mouse.y >= button.y && state.mouse.y <= button.y + button.h;
    ctx.fillStyle = button.id === 'throw'
      ? (state.phase === 'aim' ? GOLD : 'rgba(232,179,75,0.35)')
      : active ? 'rgba(198,47,36,0.9)' : hover ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.6)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, button.x, button.y, button.w, button.h, 11); ctx.stroke();
    ctx.fillStyle = button.id === 'throw' ? '#2a1c0d' : INK;
    ctx.font = button.id === 'throw' ? '900 19px system-ui, sans-serif' : '800 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + 5);
  }
}

export function deckButtons(state) {
  return [
    { id: 'draw', label: '1 DRAW', x: 852, y: 636, w: 92, h: 40 },
    { id: 'guard', label: '2 GUARD', x: 952, y: 636, w: 98, h: 40 },
    { id: 'takeout', label: '3 TAKEOUT', x: 1058, y: 636, w: 112, h: 40 },
    { id: 'throw', label: state.phase === 'aim' ? 'THROW  (Space)' : state.phase === 'rolling' ? 'STONE RUNNING…' : '—', x: 852, y: 680, w: 318, h: 26 },
  ];
}

function drawMessage(ctx, state) {
  ctx.font = '800 21px system-ui, sans-serif';
  const width = ctx.measureText(state.message).width + 44;
  const x = SHEET.width / 2 - width / 2;
  ctx.fillStyle = 'rgba(18,12,8,0.82)';
  roundRect(ctx, x, 128, width, 40, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.7)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, 128, width, 40, 20); ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.fillText(state.message, SHEET.width / 2, 155);
}

function overlayPanel(ctx, w, h) {
  ctx.fillStyle = 'rgba(10,7,5,0.55)';
  ctx.fillRect(0, 0, SHEET.width, SHEET.height);
  const x = (SHEET.width - w) / 2;
  const y = (SHEET.height - h) / 2;
  ctx.fillStyle = 'rgba(26,18,12,0.96)';
  roundRect(ctx, x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.2;
  roundRect(ctx, x, y, w, h, 20); ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, state) {
  const { x, y } = overlayPanel(ctx, 720, 430);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText('· EST. 1962 · PEBBLED ICE · LANTERN LIGHT ·', SHEET.width / 2, y + 46);
  ctx.fillStyle = INK;
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText('Pinewood Curling', SHEET.width / 2, y + 108);
  ctx.font = 'italic 700 30px Georgia, serif';
  ctx.fillStyle = '#f0c979';
  ctx.fillText('the roaring game, from above', SHEET.width / 2, y + 148);
  ctx.fillStyle = 'rgba(244,234,216,0.88)';
  ctx.font = '600 17px system-ui, sans-serif';
  const lines = [
    'Four ends, eight stones a side. Nearest the button scores;',
    'the hammer throws last. Draw, guard, freeze — or take them out.',
    '',
    'Mouse aims the broom · Up/Down sets the weight · Q/E chooses the turn',
    'Space throws · hold mouse in front of your stone to sweep it home',
  ];
  lines.forEach((text, i) => ctx.fillText(text, SHEET.width / 2, y + 192 + i * 27));
  // Difficulty choices.
  const choices = titleButtons(state);
  for (const button of choices) {
    const selected = button.id === state.difficulty;
    ctx.fillStyle = selected ? GOLD : 'rgba(255,255,255,0.1)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.7)';
    roundRect(ctx, button.x, button.y, button.w, button.h, 12); ctx.stroke();
    ctx.fillStyle = selected ? '#2a1c0d' : INK;
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + 30);
  }
  ctx.fillStyle = 'rgba(244,234,216,0.65)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('Click a rival, or press Enter to take the ice', SHEET.width / 2, y + 402);
  void x;
}

export function titleButtons(state) {
  const y = (SHEET.height - 430) / 2 + 322;
  return [
    { id: 'rookie', label: 'ROOKIE', x: SHEET.width / 2 - 252, y, w: 156, h: 46 },
    { id: 'club', label: 'CLUB', x: SHEET.width / 2 - 78, y, w: 156, h: 46 },
    { id: 'pro', label: 'PRO SKIP', x: SHEET.width / 2 + 96, y, w: 156, h: 46 },
  ];
}

function drawEndSummary(ctx, state) {
  const { y } = overlayPanel(ctx, 620, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText(`END ${state.end} COMPLETE`, SHEET.width / 2, y + 48);
  ctx.fillStyle = INK;
  ctx.font = '700 42px Georgia, serif';
  ctx.fillText(state.endHeadline, SHEET.width / 2, y + 100);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(244,234,216,0.88)';
  ctx.fillText(state.endDetail, SHEET.width / 2, y + 138);
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillStyle = TEAM_STYLE.you.light;
  ctx.fillText(`YOU ${state.totals.you}`, SHEET.width / 2 - 130, y + 196);
  ctx.fillStyle = 'rgba(244,234,216,0.6)';
  ctx.fillText('—', SHEET.width / 2, y + 196);
  ctx.fillStyle = TEAM_STYLE.rival.light;
  ctx.fillText(`${state.totals.rival} RIVAL`, SHEET.width / 2 + 130, y + 196);
  ctx.fillStyle = GOLD;
  ctx.font = '800 17px system-ui, sans-serif';
  const next = state.end >= state.totalEnds && state.totals.you !== state.totals.rival
    ? 'Press Enter for the final result'
    : `Hammer to ${TEAM_STYLE[state.nextHammer].name} · press Enter for end ${state.end + 1}`;
  ctx.fillText(next, SHEET.width / 2, y + 252);
  ctx.fillStyle = 'rgba(244,234,216,0.6)';
  ctx.font = '600 14px system-ui, sans-serif';
  ctx.fillText('The team that scores gives up the hammer; a blank end keeps it.', SHEET.width / 2, y + 284);
}

function drawMatchEnd(ctx, state) {
  const { y } = overlayPanel(ctx, 660, 360);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillText('THE MATCH IS DONE', SHEET.width / 2, y + 52);
  ctx.fillStyle = INK;
  ctx.font = '700 50px Georgia, serif';
  ctx.fillText(state.matchHeadline, SHEET.width / 2, y + 114);
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillStyle = TEAM_STYLE.you.light;
  ctx.fillText(`YOU ${state.totals.you}`, SHEET.width / 2 - 140, y + 178);
  ctx.fillStyle = 'rgba(244,234,216,0.6)';
  ctx.fillText('—', SHEET.width / 2, y + 178);
  ctx.fillStyle = TEAM_STYLE.rival.light;
  ctx.fillText(`${state.totals.rival} RIVAL`, SHEET.width / 2 + 140, y + 178);
  ctx.fillStyle = 'rgba(244,234,216,0.85)';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(state.matchDetail, SHEET.width / 2, y + 224);
  ctx.fillStyle = GOLD;
  ctx.font = '900 19px system-ui, sans-serif';
  ctx.fillText('Press Enter or click to play another match', SHEET.width / 2, y + 292);
}

function drawHelp(ctx) {
  const { y } = overlayPanel(ctx, 700, 470);
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = '700 34px Georgia, serif';
  ctx.fillText('How an end is played', SHEET.width / 2, y + 56);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(244,234,216,0.92)';
  ctx.font = '600 17px system-ui, sans-serif';
  const lines = [
    '· Eight stones each, thrown in turn. The hammer throws last.',
    '· Only the team nearest the button scores — one point for',
    '   every stone nearer than the other side’s best.',
    '· A stone that stops short of the hog line untouched is removed.',
    '· Through the back line is out. Side boards rattle stones back in.',
    '',
    'Mouse — aim the skip’s broom      ↑ ↓ / wheel — weight',
    'Q / E — turn (the bend)            1 / 2 / 3 — draw, guard, takeout',
    'Space / click THROW — deliver     Hold mouse — sweep your stone',
    'Sweeping straightens the line and carries the stone farther.',
    'M — mute        H — this card        R — restart the match',
  ];
  lines.forEach((text, i) => ctx.fillText(text, SHEET.width / 2 - 300, y + 104 + i * 30));
}
