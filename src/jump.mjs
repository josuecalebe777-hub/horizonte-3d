// Deterministic vertical movement controller for keyboard jump.
export const DEFAULT_JUMP_SPEED = 7.5;
export const DEFAULT_JUMP_GRAVITY = 18.5;
export const DEFAULT_JUMP_DURATION = (2 * DEFAULT_JUMP_SPEED) / DEFAULT_JUMP_GRAVITY;

export function stepJump(state, jumpRequested, groundY, deltaSeconds, options = {}) {
  const jumpSpeed = Number.isFinite(options.jumpSpeed) ? options.jumpSpeed : DEFAULT_JUMP_SPEED;
  const gravity = Number.isFinite(options.gravity) ? options.gravity : DEFAULT_JUMP_GRAVITY;
  const dt = Math.max(0, Math.min(deltaSeconds, 0.05));
  let y = state.y;
  let velocity = state.velocity;
  let grounded = state.grounded;
  const started = Boolean(jumpRequested && grounded);

  if (started) {
    velocity = jumpSpeed;
    grounded = false;
  }

  if (!grounded) {
    velocity -= gravity * dt;
    y += velocity * dt;
    if (y <= groundY) {
      y = groundY;
      velocity = 0;
      grounded = true;
    }
  } else {
    y = groundY;
    velocity = 0;
  }

  return { y, velocity, grounded, started };
}
