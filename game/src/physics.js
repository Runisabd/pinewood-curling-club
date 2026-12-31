// physics.js — the sheet, the stones, and how a delivered stone slides, curls,
// collides and comes to rest. Pure functions only: the renderer draws what this
// module computes, and the rival skip reuses simulateShot() to plan a delivery.

export const SHEET = {
  width: 1280,
  height: 720,
  iceLeft: 70,
  iceRight: 1210,
  iceTop: 118,
  iceBottom: 602,
  centreY: 360,
  houseX: 1035,
  houseY: 360,
  houseRadius: 118,
  hogX: 855,
  backX: 1153,
  hackX: 165,
  deliveryX: 190,
  stoneRadius: 17,
};

export const ICE_FRICTION = 78; // px/s^2 of sliding deceleration on pebbled ice
export const SWEPT_FRICTION = 0.52; // sweeping melts a film: far less drag
export const SWEPT_CURL = 0.4; // ...and the stone holds its line instead of bending
export const RESTITUTION = 0.92; // granite on granite is lively, not billiard-perfect
export const STOP_SPEED = 5;

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team, // 'you' | 'rival'
    x, y,
    vx: 0, vy: 0,
    spin: 0, // -1 bends up-screen, +1 bends down-screen, 0 barely turns
    angle: Math.random() * Math.PI * 2, // handle orientation, for the drawing
    moving: false,
    touched: false, // the delivered stone has met another stone (hog-line rule)
    out: false,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.out);
}

/** The launch speed that, unswept and unobstructed, stops after `distance` px. */
export function speedForDistance(distance) {
  return Math.sqrt(2 * ICE_FRICTION * Math.max(0, distance));
}

export function launchStone(stone, aimY, speed, curl) {
  const dx = SHEET.houseX - stone.x;
  const dy = aimY - stone.y;
  const len = Math.hypot(dx, dy);
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.spin = curl;
  stone.moving = true;
  stone.touched = false;
}

/**
 * Advance every stone by dt seconds. `sweptId` is the stone being swept right
 * now (or null); `events` collects collisions so the caller can play the clack.
 */
export function stepStones(stones, dt, sweptId, events) {
  for (const stone of stones) {
    if (stone.out || !stone.moving) continue;
    const speed = stoneSpeed(stone);
    if (speed <= STOP_SPEED) {
      stone.vx = 0; stone.vy = 0; stone.moving = false;
      continue;
    }
    const swept = stone.id === sweptId;
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;

    // Curl: the turning stone bites the pebble and bends sideways, gently at
    // delivery speed and ever harder as it slows — the last metres bend most.
    const bite = Math.min(2.1, Math.max(0.3, 230 / speed));
    const lateral = stone.spin * 5.6 * bite * (swept ? SWEPT_CURL : 1);
    stone.vx += -uy * lateral * dt;
    stone.vy += ux * lateral * dt;

    // Sliding friction, straight against the direction of travel.
    const drag = ICE_FRICTION * (swept ? SWEPT_FRICTION : 1) * dt;
    const newSpeed = Math.max(0, stoneSpeed(stone) - drag);
    const scale = newSpeed / stoneSpeed(stone);
    stone.vx *= scale;
    stone.vy *= scale;

    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * (0.6 + 26 / Math.max(40, speed));

    // Side boards: a stone that reaches them rattles back into play, slowed.
    const r = SHEET.stoneRadius;
    if (stone.y < SHEET.iceTop + r) {
      stone.y = SHEET.iceTop + r;
      stone.vy = Math.abs(stone.vy) * 0.42;
      stone.vx *= 0.82;
    } else if (stone.y > SHEET.iceBottom - r) {
      stone.y = SHEET.iceBottom - r;
      stone.vy = -Math.abs(stone.vy) * 0.42;
      stone.vx *= 0.82;
    }
    // Through the back of the house, or back past the hack: out of play.
    if (stone.x - r > SHEET.backX + 26 || stone.x + r < SHEET.iceLeft) {
      stone.out = true;
      stone.moving = false;
      stone.vx = 0; stone.vy = 0;
    }
  }
  resolveCollisions(stones, events);
}

/** Equal-mass elastic collisions with a little energy lost to the clack. */
export function resolveCollisions(stones, events) {
  const diameter = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.out) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= diameter) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap first so stones never fuse together.
      const overlap = (diameter - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const impulse = ((1 + RESTITUTION) / 2) * closing;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A struck stone picks up a whisper of the striker's turn.
      b.spin = clamp(b.spin + a.spin * 0.25, -1, 1);
      a.spin *= 0.72;
      a.touched = true;
      b.touched = true;
      if (stoneSpeed(a) > STOP_SPEED) a.moving = true;
      if (stoneSpeed(b) > STOP_SPEED) b.moving = true;
      if (events) events.push({ type: 'clack', strength: Math.min(1, closing / 380), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }
}

export function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

/**
 * Run one delivery to rest on a copy of the sheet. Returns the resting stones
 * plus the path the delivered stone took (for the aim preview's dotted line).
 */
export function simulateShot(stones, team, aimY, speed, curl, recordPath) {
  const sim = cloneStones(stones);
  const delivered = makeStone(team, SHEET.deliveryX, SHEET.centreY);
  sim.push(delivered);
  launchStone(delivered, aimY, speed, curl);
  const path = [];
  const dt = 1 / 120;
  for (let step = 0; step < 120 * 14 && anyMoving(sim); step++) {
    stepStones(sim, dt, null, null);
    if (recordPath && step % 7 === 0) path.push({ x: delivered.x, y: delivered.y });
  }
  applyHogRule(sim, delivered);
  return { stones: sim, delivered, path };
}

/** A delivered stone that stops short of the hog line untouched is removed. */
export function applyHogRule(stones, delivered) {
  if (delivered && !delivered.out && !delivered.touched && delivered.x < SHEET.hogX) {
    delivered.out = true;
    return true;
  }
  return false;
}

/**
 * Score the house as it lies: only the team with the stone nearest the button
 * counts, one point per stone nearer than the other team's best.
 */
export function scoreHouse(stones) {
  const inHouse = stones
    .filter((s) => !s.out)
    .map((s) => ({ team: s.team, dist: Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY) }))
    .filter((s) => s.dist <= SHEET.houseRadius + SHEET.stoneRadius)
    .sort((a, b) => a.dist - b.dist);
  if (inHouse.length === 0) return { team: null, points: 0, shotDist: Infinity };
  const winner = inHouse[0].team;
  let points = 0;
  for (const stone of inHouse) {
    if (stone.team !== winner) break;
    points++;
  }
  return { team: winner, points, shotDist: inHouse[0].dist };
}
