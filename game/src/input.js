// Jembatan Runtuh — input: one manager that turns mouse, touch and
// keyboard events into game actions (select tool, drag a part, erase, test,
// drive). Pointer coordinates are converted into the 1280x720 field space,
// so placement is exact at any window size.
import { TOOL_KEYS } from './builder.js';

export function createInput(canvas, game) {
  const input = {
    keys: new Set(),
    pointer: { x: 0, y: 0, down: false },
    drive: 0,
  };

  function toField(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const p = toField(event);
    input.pointer = { ...p, down: true };
    game.onPointerDown(p.x, p.y, event.button);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event);
    input.pointer = { ...p, down: input.pointer.down };
    game.onPointerMove(p.x, p.y);
  });
  window.addEventListener('pointerup', (event) => {
    const p = toField(event);
    input.pointer.down = false;
    game.onPointerUp(p.x, p.y);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    const tool = TOOL_KEYS[event.key];
    if (tool) game.selectTool(tool);
    if (event.code === 'Space') { event.preventDefault(); game.toggleTest(); }
    if (event.code === 'KeyQ') game.doQuake();
    if (event.code === 'KeyR') game.doClear();
    if (event.code === 'KeyM') game.toggleMute();
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      game.selectChallenge(Number(event.key) - 1);
    }
    updateDrive();
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
    updateDrive();
  });

  function updateDrive() {
    input.drive = (input.keys.has('ArrowRight') || input.keys.has('KeyD') ? 1 : 0)
      - (input.keys.has('ArrowLeft') || input.keys.has('KeyA') ? 1 : 0);
    game.drive = input.drive;
  }

  return input;
}
