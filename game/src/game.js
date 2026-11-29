// Game: the state machine, the modes, the scoring and the main loop.
// Modes: free play, "Topple the Tower" and "Bridge the Gap". The physics world
// lives in physics.js; this file decides what the player can do with it.
import { World, WORLD_W, GROUND_Y } from './physics.js';
import { makeBox, makeCircle, makePlank, makeWheel } from './shapes.js';
import { setupFreePlay, setupTopple, setupBridge } from './levels.js';
import { SoundBank } from './audio.js';
import { Input, TOOLS, TOOL_KEYS, pickBody, clampToWorld } from './input.js';
import { drawSky, drawBody, drawStatic, drawParticles, drawToolbar, drawOverlay, layoutUI, pointInRect } from './render.js';

const BALL_COLORS = ['#e2574c', '#4a90d9', '#7bc96f', '#e8a33d', '#9b59b6'];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sound = new SoundBank();
    this.world = new World();
    this.input = new Input(canvas, this);
    this.mode = 'free';
    this.state = 'title'; // title | playing | paused | help | complete | failed
    this.prevState = 'playing';
    this.tool = 'grab';
    this.score = 0;
    this.particles = [];
    this.time = 0;
    this.shake = 0;
    this.ballsLeft = 5;
    this.ballsFired = 0;
    this.topple = null;
    this.bridge = null;
    this.bridgeState = 'building';
    this.bridgeParts = 0;
    this.planksLeft = 8;
    this.cratesLeft = 6;
    this.cart = null;
    this.cartTimer = 0;
    this.overlayButtons = [];
    this.lastImpactSound = 0;
    this.setupMode('free');
    this.loop = this.loop.bind(this);
    this.lastT = 0;
    this.acc = 0;
  }

  setupMode(mode) {
    this.mode = mode;
    this.world = new World();
    this.particles = [];
    this.score = 0;
    this.ballsLeft = 5;
    this.ballsFired = 0;
    this.bridgeState = 'building';
    this.bridgeParts = 0;
    this.planksLeft = 8;
    this.cratesLeft = 6;
    this.cart = null;
    this.topple = null;
    this.bridge = null;
    if (mode === 'free') setupFreePlay(this.world);
    else if (mode === 'topple') this.topple = setupTopple(this.world);
    else if (mode === 'bridge') this.bridge = setupBridge(this.world);
  }

  start() {
    // The title screen shows first; a click or Enter moves to 'playing'.
    this.sound.ensure();
    requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------ input

  onHover(x, y) {
    // The cursor is a hand over the toolbar; the canvas cursor is set by CSS.
    void x;
    void y;
  }

  onPress(x, y, button) {
    this.sound.ensure();
    if (this.state === 'title' || this.state === 'complete' || this.state === 'failed' || this.state === 'help') {
      for (const btn of this.overlayButtons) {
        if (pointInRect(x, y, btn)) {
          this.overlayAction(btn.label);
          return;
        }
      }
      if (this.state === 'title') this.state = 'playing';
      return;
    }
    if (this.state === 'paused') {
      this.state = 'playing';
      return;
    }
    if (this.state !== 'playing') return;

    const layout = layoutUI();
    for (const btn of layout.tools) {
      if (pointInRect(x, y, btn)) {
        this.tool = btn.tool;
        this.sound.click();
        return;
      }
    }
    if (pointInRect(x, y, layout.gravity)) {
      const mode = this.world.cycleGravity();
      this.sound.click();
      this.addToast(`Gravity: ${mode}`);
      return;
    }
    if (pointInRect(x, y, layout.sound)) {
      this.sound.setMuted(!this.sound.muted);
      this.sound.click();
      return;
    }
    if (pointInRect(x, y, layout.help)) {
      this.prevState = 'playing';
      this.state = 'help';
      return;
    }
    for (const tab of layout.modes) {
      if (pointInRect(x, y, tab)) {
        this.setupMode(tab.mode);
        this.sound.click();
        return;
      }
    }
    if (this.mode !== 'free' && pointInRect(x, y, layout.action)) {
      if (this.mode === 'topple') this.fireCannon();
      else this.rollCart();
      return;
    }
    if (y < 105) return; // The toolbar strip: no spawning here.

    const p = clampToWorld(x, y);
    if (this.tool === 'grab') {
      const body = pickBody(this.world, p.x, p.y);
      if (body) {
        this.input.dragBody = body;
        this.input.dragOffset = { x: p.x - body.x, y: p.y - body.y };
        this.world.wake(body);
      }
      return;
    }
    if (this.tool === 'bomb') {
      this.world.explode(p.x, p.y, 950);
      this.sound.explosion();
      this.spawnSparks(p.x, p.y, 26, '#ff9a3d');
      this.shake = 9;
      return;
    }
    if (this.tool === 'wind') {
      const dir = p.x < WORLD_W / 2 ? 1 : -1;
      this.world.gust(dir, 1.4);
      this.sound.whoosh();
      this.spawnWindStreaks(dir);
      return;
    }
    if (this.tool === 'erase') {
      const body = pickBody(this.world, p.x, p.y);
      if (body) {
        if (body.bridgePart) {
          this.bridgeParts--;
          if (body.kind === 'plank') this.planksLeft++;
          else this.cratesLeft++;
        }
        this.world.remove(body);
        this.sound.click();
        this.spawnPuff(p.x, p.y);
      }
      return;
    }
    this.spawnPart(this.tool, p.x, p.y);
  }

  onRelease() {
    this.input.dragBody = null;
  }

  onKey(code) {
    if (code === 'Enter') {
      if (this.state === 'title') this.state = 'playing';
      else if (this.state === 'complete' || this.state === 'failed') this.setupMode(this.mode);
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === 'playing') this.state = 'paused';
      else if (this.state === 'paused') this.state = 'playing';
      return;
    }
    if (this.state !== 'playing') return;
    if (TOOL_KEYS[code]) {
      this.tool = TOOL_KEYS[code];
      this.sound.click();
      return;
    }
    if (code === 'KeyG') {
      const mode = this.world.cycleGravity();
      this.addToast(`Gravity: ${mode}`);
      return;
    }
    if (code === 'KeyM') {
      this.sound.setMuted(!this.sound.muted);
      return;
    }
    if (code === 'KeyH') {
      this.prevState = 'playing';
      this.state = 'help';
      return;
    }
    if (code === 'KeyR') {
      this.setupMode(this.mode);
      this.sound.click();
      return;
    }
    if (code === 'KeyF') {
      if (this.mode === 'topple') this.fireCannon();
      else if (this.mode === 'bridge') this.rollCart();
    }
  }

  overlayAction(label) {
    this.sound.click();
    if (label === 'Start playing') this.state = 'playing';
    else if (label === 'How to play') {
      this.prevState = 'title';
      this.state = 'help';
    } else if (label === 'Back') {
      this.state = this.prevState === 'title' ? 'title' : 'playing';
    } else if (label === 'Play again') {
      this.setupMode(this.mode);
      this.state = 'playing';
    } else if (label === 'Free play') {
      this.setupMode('free');
      this.state = 'playing';
    } else if (label === 'Try again') {
      this.setupMode(this.mode);
      this.state = 'playing';
    }
  }

  // ------------------------------------------------------------ actions

  spawnPart(tool, x, y) {
    if (this.mode === 'bridge') {
      if (tool === 'plank' && this.planksLeft <= 0) {
        this.addToast('No planks left — erase one to get it back');
        this.sound.fail();
        return;
      }
      if (tool === 'crate' && this.cratesLeft <= 0) {
        this.addToast('No crates left — erase one to get it back');
        this.sound.fail();
        return;
      }
    }
    let body = null;
    const color = BALL_COLORS[Math.floor(Math.random() * BALL_COLORS.length)];
    if (tool === 'ball') body = makeCircle(x, y, 26, { color, restitution: 0.55 });
    else if (tool === 'crate') body = makeBox(x, y, 50, 50, { color: '#c98f4e' });
    else if (tool === 'plank') body = makePlank(x, y, 280, { color: '#d9a860' });
    else if (tool === 'wheel') body = makeWheel(x, y, 30, { color: '#8d99a6' });
    if (!body) return;
    if (this.mode === 'bridge' && (tool === 'plank' || tool === 'crate')) {
      body.bridgePart = true;
      this.bridgeParts++;
      if (tool === 'plank') this.planksLeft--;
      else this.cratesLeft--;
    }
    this.world.add(body);
    this.sound.pop();
    this.spawnPuff(x, y);
  }

  fireCannon() {
    if (this.mode !== 'topple' || this.ballsLeft <= 0 || this.state !== 'playing') return;
    this.ballsLeft--;
    this.ballsFired++;
    const c = this.topple.cannon;
    const ball = makeCircle(c.x, c.y, 24, { color: '#e2574c', restitution: 0.5 });
    // A high arc that lands on the wall's upper rows: a flat shot lands
    // short and rolls under the platform, and the wall is too stable for
    // a low hit to matter.
    ball.vx = 800 + Math.random() * 40;
    ball.vy = -850 - Math.random() * 40;
    this.world.add(ball);
    this.sound.launch();
    this.spawnPuff(c.x, c.y);
  }

  rollCart() {
    if (this.mode !== 'bridge' || this.bridgeState !== 'building' || this.state !== 'playing') return;
    this.bridgeState = 'rolling';
    this.cartTimer = 0;
    const s = this.bridge.cartStart;
    this.cart = makeCircle(s.x, s.y, 32, { color: '#3d4450', restitution: 0.15, friction: 0.2 });
    this.cart.vx = 400;
    this.world.add(this.cart);
    this.sound.launch();
  }

  addToast(text) {
    this.toast = { text, until: this.time + 2.2 };
  }

  // ------------------------------------------------------------ particles

  spawnPuff(x, y) {
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 20,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 60,
        vy: -Math.random() * 40,
        size: 3 + Math.random() * 4,
        color: '#ffffff',
        life: 0.5,
        maxLife: 0.5,
      });
    }
  }

  spawnSparks(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 320;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        size: 2 + Math.random() * 3,
        color,
        life: 0.7,
        maxLife: 0.7,
      });
    }
  }

  spawnWindStreaks(dir) {
    for (let i = 0; i < 24; i++) {
      this.particles.push({
        x: Math.random() * 1280,
        y: 120 + Math.random() * 560,
        vx: dir * (300 + Math.random() * 300),
        vy: 0,
        size: 2,
        color: '#ffffff',
        life: 0.9,
        maxLife: 0.9,
      });
    }
  }

  // ------------------------------------------------------------ challenges

  toppleDownCount() {
    if (!this.topple) return 0;
    const { x0, x1, topY } = this.topple.platform;
    let down = 0;
    for (const b of this.topple.tower) {
      // Down = off the platform, tipped over, or shoved well out of place.
      // "Off the platform" alone is too strict: a crate can be knocked flat
      // on the platform and still count as toppled.
      if (
        b.y > topY + 40 ||
        b.x < x0 - 30 ||
        b.x > x1 + 30 ||
        Math.abs(b.angle) > 0.6 ||
        Math.hypot(b.x - (b.ox ?? b.x), b.y - (b.oy ?? b.y)) > 45
      ) {
        down++;
      }
    }
    return down;
  }

  checkChallenges(dt) {
    if (this.mode === 'topple' && this.state === 'playing' && this.ballsFired > 0) {
      const down = this.toppleDownCount();
      if (down >= 9) {
        this.score = down * 100 + this.ballsLeft * 150;
        this.state = 'complete';
        this.sound.fanfare();
        this.spawnSparks(880, 500, 40, '#ffd94d');
        return;
      }
      if (this.ballsLeft === 0) {
        // Fail once every fired ball has come to rest (or left the scene).
        const moving = this.world.bodies.some(
          (b) => !b.static && !b.sleeping && Math.abs(b.vx) + Math.abs(b.vy) > 30 && b.y < 900,
        );
        if (!moving) {
          this.score = down * 100;
          this.state = 'failed';
          this.sound.fail();
        }
      }
    }
    if (this.mode === 'bridge' && this.bridgeState === 'rolling' && this.cart) {
      this.cartTimer += dt;
      const c = this.cart;
      if (c.x > 900 && c.y < 660) {
        this.bridgeState = 'won';
        this.score = Math.max(200, 1000 - this.bridgeParts * 60);
        this.state = 'complete';
        this.sound.fanfare();
        this.spawnSparks(c.x, c.y - 40, 40, '#ffd94d');
      } else if (c.y > 700 || this.cartTimer > 14) {
        this.bridgeState = 'failed';
        this.sound.fail();
      } else if (this.cartTimer > 2.5 && Math.abs(c.vx) < 6 && Math.abs(c.vy) < 6 && c.x < 850) {
        this.bridgeState = 'failed';
        this.sound.fail();
      }
      if (this.bridgeState === 'failed') {
        setTimeout(() => {
          if (this.cart) {
            this.world.remove(this.cart);
            this.cart = null;
          }
          this.bridgeState = 'building';
        }, 900);
        this.bridgeState = 'resetting';
      }
    }
  }

  // ------------------------------------------------------------ HUD text

  statusLine() {
    if (this.mode === 'free') return `Parts: ${this.world.dynamicCount()}  ·  Score ${this.score}`;
    if (this.mode === 'topple') {
      return `Toppled ${this.toppleDownCount()}/12  ·  Balls ${this.ballsLeft}  ·  Score ${this.score}`;
    }
    return `Planks ${this.planksLeft}/8  ·  Crates ${this.cratesLeft}/6  ·  Score ${this.score}`;
  }

  hintLine() {
    if (this.mode === 'free') return 'Drag parts · keys 1–8 pick a tool · G gravity · H help';
    if (this.mode === 'topple') return 'FIRE the cannon — knock 9 of 12 tower blocks down';
    if (this.mode === 'bridge') return 'Lay ONE plank across the gap on a pier of crates, then ROLL THE CART';
  }

  // ------------------------------------------------------------ loop

  loop(t) {
    const dt = 1 / 60;
    if (!this.lastT) this.lastT = t;
    let frame = Math.min(0.1, (t - this.lastT) / 1000);
    this.lastT = t;
    this.time += frame;
    if (this.state === 'playing' || this.state === 'title') {
      this.acc += frame;
      let steps = 0;
      while (this.acc >= dt && steps < 3) {
        this.input.applyDrag(this.world, dt);
        this.world.step(dt);
        this.acc -= dt;
        steps++;
      }
      if (steps === 3) this.acc = 0;
      this.checkChallenges(dt);
    }
    // Impacts -> sound + dust.
    const now = performance.now();
    for (const hit of this.world.impacts) {
      if (hit.strength > 0.35) {
        for (let i = 0; i < 3; i++) {
          this.particles.push({
            x: hit.x + (Math.random() - 0.5) * 24,
            y: hit.y - 4,
            vx: (Math.random() - 0.5) * 50,
            vy: -20 - Math.random() * 30,
            size: 2 + Math.random() * 3,
            color: '#d8c9ae',
            life: 0.45,
            maxLife: 0.45,
          });
        }
      }
      if (hit.strength > 0.25 && now - this.lastImpactSound > 90) {
        this.lastImpactSound = now;
        if (hit.strength > 0.55) this.sound.thud(hit.strength);
        else this.sound.clack(hit.strength);
        if (hit.strength > 0.8) this.shake = Math.max(this.shake, 4 * hit.strength);
      }
    }
    // Particles.
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    this.render();
    requestAnimationFrame(this.loop);
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    drawSky(ctx, this.time);
    for (const b of this.world.bodies) {
      if (b.static) drawStatic(ctx, b);
    }
    // Cannon in topple mode.
    if (this.mode === 'topple' && this.topple) {
      const c = this.topple.cannon;
      ctx.fillStyle = '#3d4450';
      ctx.beginPath();
      ctx.arc(c.x, c.y + 20, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(-0.42);
      ctx.fillStyle = '#5a6472';
      ctx.fillRect(0, -14, 64, 28);
      ctx.restore();
      ctx.fillStyle = '#e8a33d';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CANNON', c.x + 16, c.y + 52);
    }
    // Gap marker in bridge mode.
    if (this.mode === 'bridge' && this.bridge) {
      const g = this.bridge.gap;
      ctx.strokeStyle = 'rgba(194,57,43,0.7)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(g.x0, g.topY);
      ctx.lineTo(g.x1, g.topY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c0392b';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('THE GAP — build across!', (g.x0 + g.x1) / 2, g.topY - 60);
      ctx.fillStyle = '#2e7d32';
      ctx.fillText('★ TARGET', 1000, 520);
    }
    for (const b of this.world.bodies) {
      if (!b.static) drawBody(ctx, b);
    }
    drawParticles(ctx, this.particles);
    // Ghost preview of the part about to be placed.
    if (this.state === 'playing' && ['ball', 'crate', 'plank', 'wheel'].includes(this.tool)) {
      const p = clampToWorld(this.input.mouse.worldX, this.input.mouse.worldY);
      if (p.y > 110) {
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = '#2b2014';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        if (this.tool === 'ball') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
          ctx.stroke();
        } else if (this.tool === 'wheel') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
          ctx.stroke();
        } else if (this.tool === 'crate') {
          ctx.strokeRect(p.x - 25, p.y - 25, 50, 50);
        } else {
          ctx.strokeRect(p.x - 140, p.y - 7, 280, 14);
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
    drawToolbar(ctx, layoutUI(), this);
    // Toast.
    if (this.toast && this.time < this.toast.until) {
      ctx.fillStyle = 'rgba(43,32,20,0.9)';
      const w = ctx.measureText(this.toast.text).width + 36;
      ctx.beginPath();
      ctx.roundRect((1280 - w) / 2, 112, w, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.toast.text, 640, 134);
    }
    // Overlays.
    if (this.state === 'title') {
      this.overlayButtons = drawOverlay(
        ctx,
        'TOPPLEWORKS',
        [
          'A physics sandbox: stack it, roll it, blow it up — then rebuild it better.',
          'Drag parts around, spawn balls, crates, planks and wheels.',
          'Two challenges: Topple the Tower and Bridge the Gap.',
          'Mouse + keys 1–8 · G gravity · F fire / roll · H help · Esc pause',
        ],
        ['Start playing', 'How to play'],
      );
    } else if (this.state === 'help') {
      this.overlayButtons = drawOverlay(
        ctx,
        'HOW TO PLAY',
        [
          'Grab — drag any part around. Click a toolbar button or press 1–8.',
          'Ball / Crate / Plank / Wheel — click the ground to spawn that part.',
          'Bomb — click to explode. Wind — click a side to blow a gust.',
          'Erase — click a part to remove it. G cycles gravity, M mutes sound.',
          'Topple: fire the cannon (F) — knock 9 of 12 tower blocks down.',
          'Bridge: stack crates as a pier in the gap, lay one plank across it, then roll the cart over.',
        ],
        ['Back'],
      );
    } else if (this.state === 'paused') {
      this.overlayButtons = drawOverlay(ctx, 'PAUSED', ['Take a breath. The tower is not going anywhere.'], ['Start playing']);
    } else if (this.state === 'complete') {
      const lines =
        this.mode === 'topple'
          ? [`Tower toppled! ${this.toppleDownCount()} of 12 blocks down.`, `Score: ${this.score}`]
          : [`The cart made it across the gap!`, `Score: ${this.score} — built with ${this.bridgeParts} parts.`];
      this.overlayButtons = drawOverlay(ctx, 'CHALLENGE COMPLETE!', lines, ['Play again', 'Free play']);
    } else if (this.state === 'failed') {
      const lines =
        this.mode === 'topple'
          ? [`Out of cannonballs — only ${this.toppleDownCount()} of 12 blocks down.`, `Score: ${this.score}`]
          : ['The cart did not make it. Rebuild the bridge and try again.', `Parts placed: ${this.bridgeParts}`];
      this.overlayButtons = drawOverlay(ctx, 'SO CLOSE!', lines, ['Try again', 'Free play']);
    } else {
      this.overlayButtons = [];
    }
  }
}
