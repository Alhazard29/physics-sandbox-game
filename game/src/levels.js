// Level setups: the starting scene for each mode, built from static ground and
// a handful of dynamic bodies. Challenge rules live in game.js; this file only
// places the pieces.
import { makeBox, makeCircle, makePlank, makeWheel, makeStaticBox } from './shapes.js';
import { GROUND_Y, WORLD_W } from './physics.js';

const CRATE = '#c98f4e';
const CRATE_DARK = '#a86f35';
const PLANK_C = '#d9a860';
const BALL_C = '#e2574c';
const BALL_BLUE = '#4a90d9';
const STEEL = '#8d99a6';

export function baseStatics(world) {
  world.add(makeStaticBox(WORLD_W / 2, GROUND_Y + 30, WORLD_W + 80, 60, { color: '#6b4a2b', label: 'ground' }));
  world.add(makeStaticBox(-20, 400, 40, 800, { color: '#6b4a2b', label: 'wall' }));
  world.add(makeStaticBox(WORLD_W + 20, 400, 40, 800, { color: '#6b4a2b', label: 'wall' }));
}

/** Free play: a starter scene — a crate stack, a plank ramp, balls and a wheel. */
export function setupFreePlay(world) {
  baseStatics(world);
  // A small crate pyramid on the left.
  world.add(makeBox(300, GROUND_Y - 25, 50, 50, { color: CRATE }));
  world.add(makeBox(352, GROUND_Y - 25, 50, 50, { color: CRATE_DARK }));
  world.add(makeBox(326, GROUND_Y - 75, 50, 50, { color: CRATE }));
  world.add(makeBox(326, GROUND_Y - 125, 50, 50, { color: CRATE_DARK }));
  // A plank ramp leaning on the pyramid.
  world.add(makePlank(430, GROUND_Y - 90, 170, { angle: -0.5, color: PLANK_C }));
  // Balls and a wheel waiting to roll.
  world.add(makeCircle(560, GROUND_Y - 30, 28, { color: BALL_C, restitution: 0.5 }));
  world.add(makeCircle(620, GROUND_Y - 22, 20, { color: BALL_BLUE, restitution: 0.6 }));
  world.add(makeWheel(700, GROUND_Y - 32, 32, { color: STEEL }));
  world.add(makePlank(820, GROUND_Y - 8, 220, { angle: 0.06, color: PLANK_C }));
  world.add(makeBox(980, GROUND_Y - 25, 50, 50, { color: CRATE }));
  world.add(makeBox(1032, GROUND_Y - 25, 50, 50, { color: CRATE_DARK }));
  world.add(makeCircle(1100, GROUND_Y - 26, 26, { color: '#7bc96f', restitution: 0.55 }));
}

/**
 * Challenge 1 — Topple the Tower. A wall of 12 crates on a platform: 4
 * columns x 3 rows, crates exactly touching. A wall is what stands in this
 * engine — a brick-pattern pyramid and tall columns both shear apart on
 * their own within seconds (the solver's tiny asymmetries feed back through
 * seam contacts), while a 3-row wall is rock solid until the cannon hits it.
 * Returns { tower: [bodies], platform: {x0, x1, topY} }.
 */
export function setupTopple(world) {
  baseStatics(world);
  const platX = 880;
  const platW = 320;
  const platTop = 620;
  world.add(makeStaticBox(platX, platTop + 20, platW, 40, { color: '#7a5a35', label: 'platform' }));
  const tower = [];
  // Four independent columns (54px spacing = 4px gaps): a hit takes out
  // one column instead of shoving the whole wall as a unit, and the wall
  // still stands on its own (each column is a stable 3-high stack). No
  // side walls — they blocked the cannon balls before they reached the wall.
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const crate = makeBox(799 + c * 54, platTop - 25 - r * 50, 50, 50, {
        color: (r + c) % 2 === 0 ? CRATE : CRATE_DARK,
      });
      crate.ox = crate.x;
      crate.oy = crate.y;
      world.add(crate);
      tower.push(crate);
    }
  }
  return {
    tower,
    platform: { x0: platX - platW / 2, x1: platX + platW / 2, topY: platTop },
    cannon: { x: 90, y: GROUND_Y - 40 },
  };
}

/**
 * Challenge 2 — Bridge the Gap. Two cliffs with a 440px gap between them.
 * The player builds in the gap, then rolls the cart across.
 */
export function setupBridge(world) {
  baseStatics(world);
  // Two cliffs with a 240px gap between them (520..760). The gap is narrow
  // enough that ONE 280px plank spans it cliff to cliff, resting on a pier
  // of crates in the middle — a single span has no plank-to-plank joint,
  // and a joint is what kept breaking the cart's crossing (a gap swallows
  // it, an overlap interpenetrates and the solver tears the joint apart).
  // Cliff tops and the pier top are all flush at y=590.
  world.add(makeStaticBox(260, 665, 520, 150, { color: '#7a6a55', label: 'cliff' }));
  world.add(makeStaticBox(1020, 665, 520, 150, { color: '#7a6a55', label: 'cliff' }));
  // A couple of decorative crates on the far cliff.
  world.add(makeBox(1120, 565, 50, 50, { color: CRATE_DARK }));
  world.add(makeBox(1172, 565, 50, 50, { color: CRATE }));
  return {
    gap: { x0: 520, x1: 760, topY: 590 },
    cartStart: { x: 120, y: 550 },
    cartTarget: { x: 1000, y: 550 },
  };
}
