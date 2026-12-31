// main.js — the match itself: ends, the hammer, turn order, aiming, sweeping,
// scoring and the rival's deliveries. Physics lives in physics.js, the rival's
// brain in ai.js, the drawing in render.js and the sounds in audio.js.

import {
  SHEET, makeStone, launchStone, stepStones, simulateShot, scoreHouse,
  speedForDistance, applyHogRule, anyMoving, stoneSpeed, clamp,
} from './physics.js';
import { planRivalShot, DIFFICULTIES } from './ai.js';
import { drawGame, deckButtons, titleButtons, TEAM_STYLE } from './render.js';
import { SoundBank } from './audio.js';

const STONES_PER_END = 8;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const sound = new SoundBank();

const state = {
  phase: 'title', // title | aim | aiAim | rolling | endSummary | matchEnd
  time: 0,
  stones: [],
  end: 1,
  totalEnds: 4,
  scores: { you: [], rival: [] },
  totals: { you: 0, rival: 0 },
  hammer: 'you',
  nextHammer: 'you',
  turn: 'rival',
  thrown: { you: 0, rival: 0 },
  aimY: SHEET.centreY - 32,
  speed: speedForDistance(SHEET.houseX - SHEET.deliveryX),
  curl: 1,
  shotKind: 'draw',
  previewPath: [],
  previewRest: null,
  shotStoneId: null,
  message: '',
  messageUntil: 0,
  endHeadline: '',
  endDetail: '',
  matchHeadline: '',
  matchDetail: '',
  difficulty: 'club',
  difficultyLabel: DIFFICULTIES.club.label,
  mouse: { x: 640, y: 360, down: false },
  brush: { x: 640, y: 360, angle: 0, visible: false, active: false },
  brushTrail: [],
  showHelp: false,
  aiTimer: 0,
  aiPlan: null,
  sweepHeld: false,
};

function announce(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.time + seconds;
  statusLine.textContent = text;
}

function otherTeam(team) {
  return team === 'you' ? 'rival' : 'you';
}

function startMatch() {
  state.end = 1;
  state.scores = { you: [], rival: [] };
  state.totals = { you: 0, rival: 0 };
  state.hammer = 'you'; // you hold last stone in the first end
  startEnd();
  announce('End 1 — you hold the hammer. Rival throws first.', 3.4);
}

function startEnd() {
  state.stones = [];
  state.thrown = { you: 0, rival: 0 };
  state.brushTrail = [];
  state.shotStoneId = null;
  state.turn = otherTeam(state.hammer); // without the hammer, you throw first
  beginTurn();
}

function beginTurn() {
  state.shotKind = 'draw';
  state.curl = 1;
  state.aimY = SHEET.centreY - 32;
  state.speed = speedForDistance(SHEET.houseX - SHEET.deliveryX);
  if (state.turn === 'you') {
    state.phase = 'aim';
    refreshPreview();
  } else {
    state.phase = 'aiAim';
    state.aiTimer = 1.15;
    const stonesLeft = STONES_PER_END - state.thrown.rival;
    state.aiPlan = planRivalShot(state.stones, 'rival', stonesLeft, state.hammer, state.difficulty);
    // Show the rival's broom and line while it settles over the hack.
    state.aimY = state.aiPlan.aimY;
    state.speed = state.aiPlan.speed;
    state.curl = state.aiPlan.curl;
    state.shotKind = state.aiPlan.kind === 'peel' ? 'takeout' : state.aiPlan.kind;
    refreshPreview();
    announce(`Rival skip calls the ${state.aiPlan.kind}…`, 1.6);
  }
}

function refreshPreview() {
  const preview = simulateShot(state.stones, state.turn, state.aimY, state.speed, state.curl, true);
  state.previewPath = preview.path;
  state.previewRest = preview.delivered;
}

function deliver(team, aimY, speed, curl) {
  const stone = makeStone(team, SHEET.deliveryX, SHEET.centreY);
  state.stones.push(stone);
  launchStone(stone, aimY, speed, curl);
  state.thrown[team]++;
  state.shotStoneId = stone.id;
  state.phase = 'rolling';
  state.previewPath = [];
  sound.release();
}

function finishDelivery() {
  const delivered = state.stones.find((s) => s.id === state.shotStoneId);
  if (delivered && applyHogRule(state.stones, delivered)) {
    announce('Hogged! Short of the hog line untouched — stone removed.', 3);
  }
  state.shotStoneId = null;
  sound.setSlide(0);
  sound.setSweep(0);
  state.brush.active = false;

  if (state.thrown.you >= STONES_PER_END && state.thrown.rival >= STONES_PER_END) {
    finishEnd();
    return;
  }
  state.turn = otherTeam(state.turn);
  beginTurn();
  if (state.turn === 'you') {
    const stonesLeft = STONES_PER_END - state.thrown.you;
    announce(stonesLeft === 1 && state.hammer === 'you'
      ? 'Last stone — the hammer is yours. Make it count.'
      : `Your stone ${state.thrown.you + 1} of 8.`, 2.2);
  }
}

function finishEnd() {
  const result = scoreHouse(state.stones);
  const youPoints = result.team === 'you' ? result.points : 0;
  const rivalPoints = result.team === 'rival' ? result.points : 0;
  state.scores.you[state.end - 1] = youPoints;
  state.scores.rival[state.end - 1] = rivalPoints;
  state.totals.you += youPoints;
  state.totals.rival += rivalPoints;

  if (result.team === null) {
    state.endHeadline = 'A blank end';
    state.endDetail = 'No stone in the house. The hammer stays where it is.';
    state.nextHammer = state.hammer;
  } else {
    const scorer = TEAM_STYLE[result.team].name;
    const steal = result.team !== state.hammer;
    state.endHeadline = `${scorer} score${result.team === 'you' ? '' : 's'} ${result.points}`;
    state.endDetail = steal
      ? `A steal — ${scorer} scored without the hammer.`
      : result.points >= 3
        ? 'A big end, built stone by stone.'
        : 'The hammer did its work.';
    state.nextHammer = otherTeam(result.team);
  }
  sound.chime(result.team === 'you');
  state.phase = 'endSummary';
  announce(state.endHeadline, 4);
}

function advanceFromSummary() {
  if (state.end >= state.totalEnds) {
    if (state.totals.you === state.totals.rival) {
      state.totalEnds++; // an extra end, hammer to whoever held it
      state.end++;
      state.hammer = state.nextHammer;
      startEnd();
      announce('Tied match — an extra end decides it.', 3.4);
      return;
    }
    state.matchHeadline = state.totals.you > state.totals.rival ? 'You take the match' : 'The rival takes it';
    state.matchDetail = state.totals.you > state.totals.rival
      ? 'Good curling. The lodge bell rings for the Crimson rink.'
      : 'Good curling. Shake hands and sweep the sheet for a rematch.';
    state.phase = 'matchEnd';
    sound.chime(state.totals.you > state.totals.rival);
    return;
  }
  state.end++;
  state.hammer = state.nextHammer;
  startEnd();
  announce(`End ${state.end} — hammer to ${TEAM_STYLE[state.hammer].name}.`, 3);
}

function setShotKind(kind) {
  state.shotKind = kind;
  if (kind === 'draw') {
    state.speed = speedForDistance(SHEET.houseX - SHEET.deliveryX);
    state.aimY = SHEET.centreY - state.curl * 32;
  } else if (kind === 'guard') {
    state.speed = speedForDistance(800 - SHEET.deliveryX);
    state.aimY = SHEET.centreY - state.curl * 24;
  } else if (kind === 'takeout') {
    state.speed = 545;
    const target = state.stones
      .filter((s) => !s.out && s.team === 'rival' && s.x > SHEET.hogX - 220)
      .sort((a, b) => Math.hypot(a.x - SHEET.houseX, a.y - SHEET.houseY)
        - Math.hypot(b.x - SHEET.houseX, b.y - SHEET.houseY))[0];
    state.aimY = (target ? target.y : SHEET.centreY) - state.curl * 22;
  }
  refreshPreview();
  sound.click();
}

/** Is the brush close enough ahead of the stone to be sweeping it? */
function sweepingNow() {
  if (state.phase !== 'rolling' || state.turn !== 'you') return false;
  const stone = state.stones.find((s) => s.id === state.shotStoneId);
  if (!stone || !stone.moving) return false;
  if (!state.mouse.down && !state.sweepHeld) return false;
  const ahead = state.brush.x - stone.x;
  return ahead > -30 && ahead < 190 && Math.abs(state.brush.y - stone.y) < 95;
}

function update(dt) {
  state.time += dt;
  if (state.message && state.time > state.messageUntil) state.message = '';

  // Brush trail fades like a swept path cooling back over.
  for (const mark of state.brushTrail) mark.life -= dt * 0.16;
  state.brushTrail = state.brushTrail.filter((m) => m.life > 0);

  if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) {
      const plan = state.aiPlan;
      deliver('rival', plan.aimY, plan.speed, plan.curl);
    }
    return;
  }

  if (state.phase !== 'rolling') {
    sound.setSlide(0);
    sound.setSweep(0);
    state.brush.active = false;
    state.brush.visible = false;
    state.brush.x = state.mouse.x;
    state.brush.y = state.mouse.y;
    return;
  }

  const stone = state.stones.find((s) => s.id === state.shotStoneId);
  let sweptId = null;

  if (state.turn === 'you') {
    state.brush.visible = true;
    state.brush.x = state.mouse.x;
    state.brush.y = state.mouse.y;
    state.brush.angle = stone ? Math.atan2(stone.vy, stone.vx) : 0;
    state.brush.active = sweepingNow();
    if (state.brush.active && stone) sweptId = stone.id;
  } else if (stone && stone.moving) {
    // The rival's sweepers work when the stone looks light, and ease off
    // when it is heavy — you can watch them judge the weight.
    const distToHouse = SHEET.houseX - stone.x;
    const needed = speedForDistance(Math.max(0, distToHouse));
    const light = stoneSpeed(stone) < needed * 1.02 && state.aiPlan.kind !== 'takeout';
    state.brush.visible = true;
    state.brush.active = light && stone.x > SHEET.deliveryX + 120;
    state.brush.x = stone.x + 52;
    state.brush.y = stone.y + Math.sin(state.time * 18) * 16;
    state.brush.angle = Math.atan2(stone.vy, stone.vx);
    if (state.brush.active) sweptId = stone.id;
  }

  if (state.brush.active) {
    state.brushTrail.push({
      x: state.brush.x, y: state.brush.y,
      angle: state.brush.angle + Math.PI / 2, life: 1,
    });
    if (state.brushTrail.length > 220) state.brushTrail.splice(0, state.brushTrail.length - 220);
  }

  const events = [];
  const steps = 3;
  for (let i = 0; i < steps; i++) stepStones(state.stones, dt / steps, sweptId, events);
  for (const event of events) {
    if (event.type === 'clack') sound.clack(event.strength);
  }

  const fastest = Math.max(0, ...state.stones.filter((s) => !s.out).map(stoneSpeed));
  sound.setSlide(fastest / 900);
  sound.setSweep(state.brush.active ? 0.22 : 0);

  if (!anyMoving(state.stones)) finishDelivery();
}

// ---- input: keyboard and mouse, both first-class ----

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * SHEET.width,
    y: ((event.clientY - rect.top) / rect.height) * SHEET.height,
  };
}

function hitButton(buttons, point) {
  return buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w
    && point.y >= b.y && point.y <= b.y + b.h);
}

canvas.addEventListener('pointermove', (event) => {
  const point = canvasPoint(event);
  state.mouse.x = point.x;
  state.mouse.y = point.y;
  if (state.phase === 'aim' && point.y > SHEET.iceTop && point.y < SHEET.iceBottom) {
    // The mouse holds the skip's broom on the tee line.
    state.aimY = clamp(point.y, SHEET.iceTop + 26, SHEET.iceBottom - 26);
    refreshPreview();
  }
});

canvas.addEventListener('pointerdown', (event) => {
  sound.unlock();
  const point = canvasPoint(event);
  state.mouse.x = point.x;
  state.mouse.y = point.y;
  state.mouse.down = true;

  if (state.phase === 'title') {
    const choice = hitButton(titleButtons(state), point);
    if (choice) {
      state.difficulty = choice.id;
      state.difficultyLabel = DIFFICULTIES[choice.id].label;
      sound.click();
      startMatch();
    }
    return;
  }
  if (state.phase === 'endSummary') { advanceFromSummary(); return; }
  if (state.phase === 'matchEnd') { state.phase = 'title'; return; }
  if (state.phase === 'aim') {
    const button = hitButton(deckButtons(state), point);
    if (button) {
      if (button.id === 'throw') deliver('you', state.aimY, state.speed, state.curl);
      else setShotKind(button.id);
    }
  }
});

window.addEventListener('pointerup', () => { state.mouse.down = false; });

canvas.addEventListener('wheel', (event) => {
  if (state.phase !== 'aim') return;
  event.preventDefault();
  state.speed = clamp(state.speed - Math.sign(event.deltaY) * 6, 250, 650);
  refreshPreview();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  sound.unlock();
  const key = event.key.toLowerCase();
  if (key === 'm') { announce(sound.toggleMute() ? 'Sound off.' : 'Sound on.', 1.4); return; }
  if (key === 'h') { state.showHelp = !state.showHelp; return; }
  if (state.showHelp) { state.showHelp = false; return; }
  if (key === 'r' && state.phase !== 'title') { startMatch(); return; }

  if (state.phase === 'title') {
    if (key === 'enter' || key === ' ') { event.preventDefault(); startMatch(); }
    if (key === '1') state.difficulty = 'rookie';
    if (key === '2') state.difficulty = 'club';
    if (key === '3') state.difficulty = 'pro';
    state.difficultyLabel = DIFFICULTIES[state.difficulty].label;
    return;
  }
  if (state.phase === 'endSummary' && (key === 'enter' || key === ' ')) {
    event.preventDefault(); advanceFromSummary(); return;
  }
  if (state.phase === 'matchEnd' && (key === 'enter' || key === ' ')) {
    event.preventDefault(); state.phase = 'title'; return;
  }

  if (state.phase === 'rolling' && key === ' ') {
    event.preventDefault();
    state.sweepHeld = true;
    // Keyboard sweeping puts the brush right in front of the stone.
    const stone = state.stones.find((s) => s.id === state.shotStoneId);
    if (stone) { state.mouse.x = stone.x + 52; state.mouse.y = stone.y; }
    return;
  }

  if (state.phase !== 'aim') return;
  if (key === 'arrowup') { event.preventDefault(); state.speed = clamp(state.speed + 5, 250, 650); }
  else if (key === 'arrowdown') { event.preventDefault(); state.speed = clamp(state.speed - 5, 250, 650); }
  else if (key === 'arrowleft') { event.preventDefault(); state.aimY = clamp(state.aimY - 4, SHEET.iceTop + 26, SHEET.iceBottom - 26); }
  else if (key === 'arrowright') { event.preventDefault(); state.aimY = clamp(state.aimY + 4, SHEET.iceTop + 26, SHEET.iceBottom - 26); }
  else if (key === 'q') state.curl = -1;
  else if (key === 'e') state.curl = 1;
  else if (key === '1') { setShotKind('draw'); return; }
  else if (key === '2') { setShotKind('guard'); return; }
  else if (key === '3') { setShotKind('takeout'); return; }
  else if (key === ' ' || key === 'enter') {
    event.preventDefault();
    deliver('you', state.aimY, state.speed, state.curl);
    return;
  } else return;
  refreshPreview();
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') state.sweepHeld = false;
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / SHEET.width, window.innerHeight / SHEET.height);
  canvas.width = SHEET.width;
  canvas.height = SHEET.height;
  canvas.style.width = `${Math.floor(SHEET.width * scale)}px`;
  canvas.style.height = `${Math.floor(SHEET.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---- staged scenes for screenshots (?shot=cover|aim|end|title) ----
// Real game state, arranged mid-end, so the maker's screenshots show the
// sheet, both teams, the brush trail, the end, the hammer and the score.

function placeStone(team, x, y, angle) {
  const stone = makeStone(team, x, y);
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function stageScene(name) {
  state.end = 2;
  state.scores = { you: [2], rival: [0] };
  state.totals = { you: 2, rival: 0 };
  state.hammer = 'rival';
  state.thrown = { you: 5, rival: 5 };
  state.turn = 'you';
  state.difficulty = 'club';
  state.difficultyLabel = DIFFICULTIES.club.label;
  // A lived-in house: counters, a biter, guards on both sides.
  placeStone('you', 1018, 344, 0.7);
  placeStone('rival', 1052, 378, 2.1);
  placeStone('you', 1086, 322, 1.4);
  placeStone('rival', 982, 402, 0.2);
  placeStone('you', 795, 282, 2.8); // guard on the high side
  placeStone('rival', 858, 428, 1.1); // corner guard
  placeStone('rival', 1118, 402, 2.4);
  placeStone('you', 960, 300, 0.9);

  if (name === 'cover') {
    // Your draw is on its way and the sweepers are working it home.
    state.phase = 'rolling';
    state.thrown.you = 7; // the seventh stone is the one running
    const stone = placeStone('you', 688, 386, 0.5);
    stone.vx = 196; stone.vy = -14; stone.spin = 1; stone.moving = true;
    state.shotStoneId = stone.id;
    state.brush = { x: 748, y: 378, angle: -0.07, visible: true, active: true };
    state.mouse = { x: 748, y: 378, down: true };
    for (let i = 0; i < 26; i++) {
      state.brushTrail.push({
        x: 748 - i * 13, y: 378 + Math.sin(i * 0.9) * 15 + i * 0.7,
        angle: Math.PI / 2 + Math.sin(i * 0.9) * 0.5, life: 1 - i / 34,
      });
    }
    announce('Sweep! Hold the mouse in front of your stone — carry it to the button.', 999);
  } else if (name === 'aim') {
    state.phase = 'aim';
    state.curl = 1;
    state.speed = speedForDistance(SHEET.houseX - SHEET.deliveryX) + 8;
    state.aimY = SHEET.centreY - 34;
    state.mouse = { x: 640, y: 330, down: false };
    refreshPreview();
    announce('Your stone 6 of 8 — draw around the guard, hammer with the rival.', 999);
  } else if (name === 'end') {
    state.phase = 'endSummary';
    state.scores = { you: [2, 0], rival: [0, 1] };
    state.totals = { you: 2, rival: 1 };
    state.thrown = { you: 8, rival: 8 };
    state.endHeadline = 'RIVAL scores 1';
    state.endDetail = 'The hammer did its work.';
    state.nextHammer = 'you';
  } else {
    state.phase = 'title';
    state.end = 1;
    state.scores = { you: [], rival: [] };
    state.totals = { you: 0, rival: 0 };
    state.hammer = 'you';
    state.thrown = { you: 0, rival: 0 };
  }
}

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) stageScene(shot);
else stageScene('title');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  // In a staged screenshot scene the cover stone keeps gliding in slow motion
  // so the shot is a living frame, not a frozen diagram.
  update(shot ? dt * 0.12 : dt);
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
