// ai.js — the rival skip. It plans the way a real skip does: it tries the
// shots the end calls for (draw to the button, guard the shot rock, take out
// the counter, freeze onto a stone) by simulating each one on the real
// physics, keeps the line that leaves the house best, then throws it with a
// human amount of error that shrinks as the difficulty rises.

import { SHEET, simulateShot, scoreHouse, speedForDistance, clamp } from './physics.js';

export const DIFFICULTIES = {
  rookie: { label: 'Rookie', aimError: 26, weightError: 17 },
  club: { label: 'Club', aimError: 13, weightError: 9 },
  pro: { label: 'Pro skip', aimError: 6, weightError: 4.5 },
};

/** How good the resting house is for `team`: points first, then proximity. */
export function evaluateHouse(stones, team) {
  const other = team === 'you' ? 'rival' : 'you';
  const scored = scoreHouse(stones);
  let value = 0;
  if (scored.team === team) value += scored.points * 120;
  if (scored.team === other) value -= scored.points * 120;

  const dist = (s) => Math.hypot(s.x - SHEET.houseX, s.y - SHEET.houseY);
  const live = stones.filter((s) => !s.out);
  const mine = live.filter((s) => s.team === team).map(dist).sort((a, b) => a - b);
  const theirs = live.filter((s) => s.team === other).map(dist).sort((a, b) => a - b);

  // Shot rock and second shot are worth real money in a close end.
  if (mine.length && (!theirs.length || mine[0] < theirs[0])) value += 46 - Math.min(46, mine[0] * 0.32);
  if (theirs.length && (!mine.length || theirs[0] < mine[0])) value -= 46 - Math.min(46, theirs[0] * 0.32);
  // Stones in the house are potential; guards in front of counters protect them.
  for (const s of live) {
    const d = dist(s);
    if (d <= SHEET.houseRadius + SHEET.stoneRadius) {
      value += (s.team === team ? 1 : -1) * (16 - d * 0.07);
    } else if (s.x > SHEET.hogX - 190 && s.x < SHEET.houseX - 60 && Math.abs(s.y - SHEET.centreY) < 120) {
      value += (s.team === team ? 1 : -1) * 5; // a guard on the centre line
    }
  }
  return value;
}

function candidateShots(stones, team, stonesLeft, hammer) {
  const shots = [];
  const drawSpeed = speedForDistance(SHEET.houseX - SHEET.deliveryX);
  const add = (kind, aimY, speed, curl) => shots.push({ kind, aimY, speed, curl });

  // Draws: to the button and to either side of it, both turns.
  for (const curl of [1, -1]) {
    for (const offset of [-52, -26, 0, 26, 52]) {
      add('draw', SHEET.centreY + offset - curl * 32, drawSpeed + (Math.abs(offset) > 40 ? 6 : 0), curl);
    }
    // Guards: centre and corner, stopping in front of the house.
    for (const guardY of [SHEET.centreY, SHEET.centreY - 86, SHEET.centreY + 86]) {
      add('guard', guardY - curl * 24, speedForDistance(800 - SHEET.deliveryX), curl);
    }
    // Come-around / freeze weight: a touch heavier than the draw.
    add('freeze', SHEET.centreY - curl * 40, drawSpeed + 26, curl);
  }

  // Takeouts and peel weight at every opposing stone that matters.
  const other = team === 'you' ? 'rival' : 'you';
  const targets = stones
    .filter((s) => !s.out && s.team === other && s.x > SHEET.hogX - 220)
    .sort((a, b) => Math.hypot(a.x - SHEET.houseX, a.y - SHEET.houseY) - Math.hypot(b.x - SHEET.houseX, b.y - SHEET.houseY))
    .slice(0, 4);
  for (const target of targets) {
    for (const curl of [1, -1]) {
      for (const speed of [478, 540, 606]) {
        // Aim a little against the bend so the stone arrives on the target.
        add('takeout', target.y - curl * 20, speed, curl);
        add('takeout', target.y - curl * 34, speed, curl);
      }
    }
  }

  // With the hammer and stones running out, blanking beats giving up a steal:
  // the peel through the house is on the table.
  if (hammer === team && stonesLeft <= 2) {
    add('peel', SHEET.centreY - 18, 620, 1);
    add('peel', SHEET.centreY + 18, 620, -1);
  }
  return shots;
}

/**
 * Pick the rival's delivery. Returns { kind, aimY, speed, curl } with the
 * difficulty's execution error already folded in.
 */
export function planRivalShot(stones, team, stonesLeft, hammer, difficulty, rng) {
  const random = rng || Math.random;
  let best = null;
  let bestValue = -Infinity;
  for (const shot of candidateShots(stones, team, stonesLeft, hammer)) {
    const result = simulateShot(stones, team, shot.aimY, shot.speed, shot.curl, false);
    let value = evaluateHouse(result.stones, team);
    // A delivered stone that removes itself (hogged or through) is a wasted turn.
    if (result.delivered.out) value -= 30;
    // Tiny preference for the shot the end asks for, to break near-ties in character.
    if (shot.kind === 'draw') value += 1.5;
    if (value > bestValue) {
      bestValue = value;
      best = shot;
    }
  }
  const err = DIFFICULTIES[difficulty] || DIFFICULTIES.club;
  const gauss = () => (random() + random() + random() - 1.5) / 1.5; // -1..1, centred
  return {
    kind: best.kind,
    aimY: clamp(best.aimY + gauss() * err.aimError, SHEET.iceTop + 30, SHEET.iceBottom - 30),
    speed: clamp(best.speed + gauss() * err.weightError, 250, 650),
    curl: best.curl,
  };
}
