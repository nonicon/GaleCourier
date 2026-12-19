// Keyboard and mouse input. Axes are smoothed so the aeroplane answers like a
// machine with mass, not a cursor. One-shot keys queue events for main to drain.

export function createInput(canvas) {
  const keys = new Set();
  const events = [];
  const mouse = { x: 0, y: 0, down: false, seen: false };
  const axes = { pitch: 0, roll: 0, rudder: 0, throttle: 0 };

  const HANDLED = new Set([
    "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space",
    "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE",
  ]);

  addEventListener("keydown", (e) => {
    if (HANDLED.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    events.push(e.code);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());

  canvas.addEventListener("pointermove", (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    mouse.seen = true;
  });
  canvas.addEventListener("pointerdown", (e) => {
    mouse.down = true;
    events.push("PointerDown");
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", () => { mouse.down = false; });
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    events.push(e.deltaY < 0 ? "WheelUp" : "WheelDown");
  }, { passive: false });

  // Read the current axes, easing toward the demanded values.
  function poll(dt) {
    let pitch = 0, roll = 0, rudder = 0, throttle = 0;
    if (keys.has("ArrowUp")) pitch += 1;    // pull back: nose up
    if (keys.has("ArrowDown")) pitch -= 1;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) roll -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) roll += 1;
    if (keys.has("KeyQ")) rudder -= 1;
    if (keys.has("KeyE")) rudder += 1;
    if (keys.has("ShiftLeft") || keys.has("ShiftRight")) throttle += 1;
    if (keys.has("ControlLeft") || keys.has("ControlRight")) throttle -= 1;
    if (keys.has("KeyW")) throttle += 1;
    if (keys.has("KeyS")) throttle -= 1;
    // Hold the mouse button to steer with the pointer: gentle, centred deadzone.
    if (mouse.down && mouse.seen) {
      const dead = (v) => Math.abs(v) < 0.08 ? 0 : v;
      roll += dead(mouse.x) * 1.1;
      pitch += dead(-mouse.y) * 0.9;
    }
    const ease = Math.min(1, dt * 7);
    axes.pitch += (pitch - axes.pitch) * ease;
    axes.roll += (roll - axes.roll) * ease;
    axes.rudder += (rudder - axes.rudder) * ease;
    axes.throttle = throttle; // throttle lever answers at once
    return axes;
  }

  function drainEvents() {
    return events.splice(0, events.length);
  }

  return { poll, drainEvents, keys };
}
