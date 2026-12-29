// Camera-relative WASD movement helpers shared by the game and automated tests.
export function calculateMovementVector(pressedKeys, bindings, yaw = 0) {
  const forwardInput =
    Number(pressedKeys.has(bindings.forward)) -
    Number(pressedKeys.has(bindings.backward));
  const strafeInput =
    Number(pressedKeys.has(bindings.right)) -
    Number(pressedKeys.has(bindings.left));

  const inputLength = Math.hypot(forwardInput, strafeInput);
  if (inputLength === 0) return { x: 0, z: 0, active: false };

  const forward = forwardInput / inputLength;
  const strafe = strafeInput / inputLength;

  // The movement axes rotate with the camera yaw, not with the world axes.
  return {
    x: Math.sin(yaw) * forward + Math.cos(yaw) * strafe,
    z: -Math.cos(yaw) * forward + Math.sin(yaw) * strafe,
    active: true
  };
}

// The avatar's local forward direction is -Z in Three.js. Convert its
// actual world-space displacement into a yaw that makes its face point forward.
export function facingYawForMovement(dx, dz) {
  if (Math.hypot(dx, dz) <= 1e-8) return null;
  return Math.atan2(-dx, -dz);
}

// Resolve each axis separately so a wall blocks only the blocked component.
// This preserves natural sliding along corners instead of freezing diagonals.
export function moveWithAxisSliding(position, direction, distance, isBlocked, worldLimit = 218) {
  let x = position.x;
  let z = position.z;

  if (!direction.active || distance <= 0) {
    return { x, z, dx: 0, dz: 0, moved: false };
  }

  if (Math.abs(direction.x) > 1e-8) {
    const nextX = x + direction.x * distance;
    if (Math.abs(nextX) < worldLimit && !isBlocked(nextX, z)) x = nextX;
  }

  if (Math.abs(direction.z) > 1e-8) {
    const nextZ = z + direction.z * distance;
    if (Math.abs(nextZ) < worldLimit && !isBlocked(x, nextZ)) z = nextZ;
  }

  const dx = x - position.x;
  const dz = z - position.z;
  return { x, z, dx, dz, moved: Math.hypot(dx, dz) > 1e-8 };
}
