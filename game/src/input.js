// Input: mouse and keyboard, mapped into world coordinates, plus the toolbar
// hit-testing. The toolbar is drawn on the canvas, so clicks are tested against
// the same rectangles the renderer draws.
import { clamp } from './vec.js';

export const TOOLS = ['grab', 'ball', 'crate', 'plank', 'wheel', 'bomb', 'wind', 'erase'];

export const TOOL_LABELS = {
  grab: 'Grab',
  ball: 'Ball',
  crate: 'Crate',
  plank: 'Plank',
  wheel: 'Wheel',
  bomb: 'Bomb',
  wind: 'Wind',
  erase: 'Erase',
};

export const TOOL_KEYS = {
  Digit1: 'grab',
  Digit2: 'ball',
  Digit3: 'crate',
  Digit4: 'plank',
  Digit5: 'wheel',
  Digit6: 'bomb',
  Digit7: 'wind',
  Digit8: 'erase',
};

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.mouse = { x: 0, y: 0, down: false, worldX: 0, worldY: 0 };
    this.dragBody = null;
    this.dragOffset = { x: 0, y: 0 };
    this.keys = new Set();
    this.attach();
  }

  /** Canvas CSS pixel -> world coordinates (the canvas is scaled to fit). */
  toWorld(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 800 / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  attach() {
    const c = this.canvas;
    c.addEventListener('mousemove', (e) => {
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this.mouse.worldX = p.x;
      this.mouse.worldY = p.y;
      this.game.onHover(p.x, p.y);
    });
    c.addEventListener('mousedown', (e) => {
      this.game.sound.ensure();
      const p = this.toWorld(e.clientX, e.clientY);
      this.mouse.down = true;
      this.mouse.worldX = p.x;
      this.mouse.worldY = p.y;
      this.game.onPress(p.x, p.y, e.button);
    });
    window.addEventListener('mouseup', (e) => {
      if (!this.mouse.down) return;
      this.mouse.down = false;
      const p = this.toWorld(e.clientX, e.clientY);
      this.game.onRelease(p.x, p.y);
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.game.onKey(e.code, e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Spring the dragged body toward the mouse each physics step. */
  applyDrag(world, dt) {
    if (!this.dragBody) return;
    const body = this.dragBody;
    if (body.static) {
      this.dragBody = null;
      return;
    }
    const targetX = this.mouse.worldX - this.dragOffset.x;
    const targetY = this.mouse.worldY - this.dragOffset.y;
    const k = 0.055;
    const damp = 0.86;
    body.vx = (body.vx + (targetX - body.x) * k * 60 * dt) * damp;
    body.vy = (body.vy + (targetY - body.y) * k * 60 * dt) * damp;
    body.av *= 0.9;
    world.wake(body);
  }
}

/** Pick the topmost dynamic body whose shape contains (x, y). */
export function pickBody(world, x, y) {
  let best = null;
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static) continue;
    if (b.kind === 'circle' || b.kind === 'wheel') {
      const dx = x - b.x;
      const dy = y - b.y;
      if (dx * dx + dy * dy <= b.r * b.r) {
        best = b;
        break;
      }
    } else {
      const c = Math.cos(-b.angle);
      const s = Math.sin(-b.angle);
      const dx = x - b.x;
      const dy = y - b.y;
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) {
        best = b;
        break;
      }
    }
  }
  return best;
}

export function clampToWorld(x, y) {
  return { x: clamp(x, 20, 1260), y: clamp(y, 80, 730) };
}
