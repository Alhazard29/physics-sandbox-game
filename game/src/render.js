// Rendering: every pixel is drawn on one canvas — sky, hills, ground, bodies with
// wood/metal texture, the toolbar, the HUD and the screens. No images, no fonts
// loaded from anywhere: only system fonts and canvas shapes.
import { boxCorners } from './shapes.js';
import { TOOLS, TOOL_LABELS } from './input.js';

/** Toolbar geometry, shared with the input hit-testing in game.js. */
export function layoutUI() {
  const tools = [];
  let x = 12;
  for (const tool of TOOLS) {
    tools.push({ tool, x, y: 8, w: 88, h: 44 });
    x += 94;
  }
  const gravity = { x: 772, y: 8, w: 108, h: 44 };
  const sound = { x: 888, y: 8, w: 42, h: 44 };
  const help = { x: 938, y: 8, w: 42, h: 44 };
  const modes = [];
  const modeNames = ['free', 'topple', 'bridge'];
  let mx = 12;
  for (const mode of modeNames) {
    modes.push({ mode, x: mx, y: 62, w: 168, h: 30 });
    mx += 176;
  }
  const action = { x: 1060, y: 62, w: 208, h: 30 };
  return { tools, gravity, sound, help, modes, action };
}

const MODE_LABELS = { free: 'Free Play', topple: 'Topple the Tower', bridge: 'Bridge the Gap' };

export function drawSky(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, 800);
  grad.addColorStop(0, '#7ec8e3');
  grad.addColorStop(0.55, '#bfe6f2');
  grad.addColorStop(0.75, '#f6e8c8');
  grad.addColorStop(1, '#e8d5a8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 800);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 90, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 90, 64, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 290 + time * 12) % 1500) - 110;
    const cy = 70 + i * 34;
    cloud(ctx, cx, cy, 1 + (i % 2) * 0.3);
  }
  // Rolling hills.
  ctx.fillStyle = '#8fbf6f';
  ctx.beginPath();
  ctx.moveTo(0, 740);
  ctx.bezierCurveTo(220, 640, 420, 700, 640, 668);
  ctx.bezierCurveTo(880, 636, 1080, 700, 1280, 660);
  ctx.lineTo(1280, 740);
  ctx.lineTo(0, 740);
  ctx.fill();
  ctx.fillStyle = '#7aa85e';
  ctx.beginPath();
  ctx.moveTo(0, 740);
  ctx.bezierCurveTo(300, 690, 700, 720, 1280, 690);
  ctx.lineTo(1280, 740);
  ctx.lineTo(0, 740);
  ctx.fill();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 8 * s, 18 * s, 0, Math.PI * 2);
  ctx.arc(x + 48 * s, y, 20 * s, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  // Soft shadow on the ground.
  if (!b.static) {
    const groundGap = 740 - (b.y + (b.kind === 'circle' || b.kind === 'wheel' ? b.r : b.h / 2));
    if (groundGap < 160 && groundGap > -40) {
      const alpha = Math.max(0.05, 0.22 * (1 - Math.max(0, groundGap) / 160));
      ctx.fillStyle = `rgba(60,40,20,${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 740 - b.y + (b.kind === 'circle' || b.kind === 'wheel' ? b.r : b.h / 2) - 4, (b.w || b.r * 2) * 0.45, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.rotate(b.angle);
  if (b.kind === 'circle') {
    const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.1, 0, 0, b.r);
    grad.addColorStop(0, lighten(b.color, 0.45));
    grad.addColorStop(1, b.color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Highlight dot.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === 'wheel') {
    ctx.fillStyle = '#3d4450';
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d99a6';
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d4450';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * b.r * 0.68, Math.sin(a) * b.r * 0.68);
      ctx.stroke();
    }
    ctx.fillStyle = '#e2574c';
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.kind === 'plank') {
    ctx.fillStyle = b.color;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,20,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120,70,20,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-b.w / 2 + 8, -2);
    ctx.lineTo(b.w / 2 - 8, -2);
    ctx.moveTo(-b.w / 2 + 8, 3);
    ctx.lineTo(b.w / 2 - 8, 3);
    ctx.stroke();
    // End caps.
    ctx.fillStyle = 'rgba(120,70,20,0.5)';
    ctx.fillRect(-b.w / 2, -b.h / 2, 4, b.h);
    ctx.fillRect(b.w / 2 - 4, -b.h / 2, 4, b.h);
  } else {
    // Crate: wood box with cross braces and a nail in each corner.
    ctx.fillStyle = b.color;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.strokeStyle = 'rgba(90,50,15,0.6)';
    ctx.lineWidth = 3;
    ctx.strokeRect(-b.w / 2 + 1.5, -b.h / 2 + 1.5, b.w - 3, b.h - 3);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-b.w / 2 + 4, -b.h / 2 + 4);
    ctx.lineTo(b.w / 2 - 4, b.h / 2 - 4);
    ctx.moveTo(b.w / 2 - 4, -b.h / 2 + 4);
    ctx.lineTo(-b.w / 2 + 4, b.h / 2 - 4);
    ctx.stroke();
    ctx.fillStyle = 'rgba(60,35,10,0.7)';
    for (const [nx, ny] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.arc((nx * b.w) / 2 - nx * 6, (ny * b.h) / 2 - ny * 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawStatic(ctx, b) {
  ctx.save();
  if (b.label === 'ground' || b.label === 'wall') {
    ctx.fillStyle = '#6b4a2b';
    ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    ctx.fillStyle = '#5d3f24';
    for (let x = b.x - b.w / 2; x < b.x + b.w / 2; x += 46) {
      ctx.fillRect(x, b.y - b.h / 2, 2, b.h);
    }
    ctx.fillStyle = '#7fae5f';
    ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, 8);
  } else if (b.label === 'cliff') {
    ctx.fillStyle = '#8a7a63';
    ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    ctx.fillStyle = '#7fae5f';
    ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    for (let i = 0; i < 6; i++) {
      const rx = b.x - b.w / 2 + 30 + i * 64;
      ctx.fillRect(rx, b.y - b.h / 2 + 14, 8, b.h - 30);
    }
  } else {
    // Platform.
    ctx.fillStyle = '#7a5a35';
    ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    ctx.fillStyle = '#8d6a42';
    ctx.fillRect(b.x - b.w / 2, b.y - b.h / 2, b.w, 6);
    ctx.strokeStyle = 'rgba(60,35,10,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x - b.w / 2 + 1, b.y - b.h / 2 + 1, b.w - 2, b.h - 2);
  }
  ctx.restore();
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawToolbar(ctx, ui, game) {
  const layout = layoutUI();
  // Bar background.
  ctx.fillStyle = 'rgba(43,32,20,0.92)';
  ctx.fillRect(0, 0, 1280, 100);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 98, 1280, 2);
  // Tool buttons.
  for (const btn of layout.tools) {
    const active = game.tool === btn.tool;
    ctx.fillStyle = active ? '#e8a33d' : '#5a4632';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    ctx.fillStyle = active ? '#2b2014' : '#f5ead6';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TOOL_LABELS[btn.tool], btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
  }
  // Gravity button.
  ctx.fillStyle = '#4a6b8a';
  roundRect(ctx, layout.gravity.x, layout.gravity.y, layout.gravity.w, layout.gravity.h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#eaf3fb';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Gravity: ${game.world.gravityMode}`, layout.gravity.x + layout.gravity.w / 2, layout.gravity.y + 23);
  // Sound + help buttons.
  for (const [btn, label] of [[layout.sound, game.sound.muted ? 'Muted' : 'Sound'], [layout.help, '?']]) {
    ctx.fillStyle = '#5a4632';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#f5ead6';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(label, btn.x + btn.w / 2, btn.y + 23);
  }
  // Mode tabs.
  for (const tab of layout.modes) {
    const active = game.mode === tab.mode;
    ctx.fillStyle = active ? '#e8a33d' : '#3d2f22';
    roundRect(ctx, tab.x, tab.y, tab.w, tab.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd94d' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = active ? 2 : 1;
    ctx.stroke();
    ctx.fillStyle = active ? '#2b2014' : '#d8c9ae';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(MODE_LABELS[tab.mode], tab.x + tab.w / 2, tab.y + 16);
  }
  // Challenge action button.
  if (game.mode !== 'free') {
    const label = game.mode === 'topple' ? `FIRE!  (${game.ballsLeft} balls)` : game.bridgeState === 'rolling' ? 'Cart rolling…' : 'ROLL THE CART';
    const disabled = game.mode === 'topple' ? game.ballsLeft <= 0 : game.bridgeState === 'rolling';
    ctx.fillStyle = disabled ? '#6a6258' : '#c0392b';
    roundRect(ctx, layout.action.x, layout.action.y, layout.action.w, layout.action.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, layout.action.x + layout.action.w / 2, layout.action.y + 16);
  }
  // Score / status line, right side, below the toolbar (the toolbar's two
  // rows occupy the top ~90px; drawing here would sit on the buttons).
  // A dark pill behind the text: cream on sky blue is unreadable.
  ctx.font = 'bold 15px system-ui, sans-serif';
  const statusW = ctx.measureText(game.statusLine()).width;
  ctx.font = '13px system-ui, sans-serif';
  const hintW = ctx.measureText(game.hintLine()).width;
  const pillW = Math.max(statusW, hintW);
  ctx.fillStyle = 'rgba(20,14,8,0.55)';
  roundRect(ctx, 1268 - pillW - 16, 92, pillW + 32, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#f5ead6';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(game.statusLine(), 1268, 110);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#d8c9ae';
  ctx.fillText(game.hintLine(), 1268, 130);
}

export function drawOverlay(ctx, title, lines, buttons) {
  ctx.fillStyle = 'rgba(20,14,8,0.55)';
  ctx.fillRect(0, 0, 1280, 800);
  const w = 640;
  const h = 120 + lines.length * 30 + (buttons.length ? 70 : 0);
  const x = (1280 - w) / 2;
  const y = (800 - h) / 2;
  ctx.fillStyle = '#f7ecd4';
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = '#c98f4e';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#2b2014';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 640, y + 58);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = '#4a3a26';
  lines.forEach((line, i) => {
    ctx.fillText(line, 640, y + 100 + i * 30);
  });
  const btnRects = [];
  const bw = 200;
  const totalW = buttons.length * bw + (buttons.length - 1) * 20;
  let bx = 640 - totalW / 2;
  buttons.forEach((label) => {
    ctx.fillStyle = '#e8a33d';
    roundRect(ctx, bx, y + h - 58, bw, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#2b2014';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(label, bx + bw / 2, y + h - 30);
    btnRects.push({ label, x: bx, y: y + h - 58, w: bw, h: 44 });
    bx += bw + 20;
  });
  return btnRects;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function lighten(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 255 * amt);
  const g = Math.min(255, ((n >> 8) & 255) + 255 * amt);
  const b = Math.min(255, (n & 255) + 255 * amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}
