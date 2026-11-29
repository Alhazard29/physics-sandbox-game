// Bootstrap: size the canvas to the window, start the game, and expose a small
// test hook (window.toppleworks) that play-tests drive — the game itself never
// reads it.
import { Game } from './game.js';

const canvas = document.getElementById('game');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.style.width = `${Math.floor(1280 * scale)}px`;
  canvas.style.height = `${Math.floor(800 * scale)}px`;
}

window.addEventListener('resize', fitCanvas);
fitCanvas();

const game = new Game(canvas);
game.start();

window.toppleworks = {
  game,
  state() {
    return {
      state: game.state,
      mode: game.mode,
      tool: game.tool,
      score: game.score,
      bodies: game.world.bodies.length,
      dynamic: game.world.dynamicCount(),
      ballsLeft: game.ballsLeft,
      down: game.mode === 'topple' ? game.toppleDownCount() : 0,
      bridgeState: game.bridgeState,
      bridgeParts: game.bridgeParts,
      gravity: game.world.gravityMode,
    };
  },
  start() {
    game.state = 'playing';
  },
  setMode(mode) {
    game.setupMode(mode);
    game.state = 'playing';
  },
  setTool(tool) {
    game.tool = tool;
  },
  spawn(tool, x, y) {
    game.spawnPart(tool, x, y);
  },
  press(x, y, button = 0) {
    game.onPress(x, y, button);
  },
  release() {
    game.onRelease();
  },
  key(code) {
    game.onKey(code);
  },
  fire() {
    game.fireCannon();
  },
  roll() {
    game.rollCart();
  },
};
