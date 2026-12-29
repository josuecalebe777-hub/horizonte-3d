// Explicit mapping between game input states and the authored Quaternius clips.
export function resolveAnimationState({ grounded, moving, sprinting, jumpStyle = 'walk' }) {
  if (!grounded) return jumpStyle === 'run' ? 'runningJump' : 'jump';
  if (!moving) return 'idle';
  return sprinting ? 'run' : 'walk';
}

export function jumpStyleAtTakeoff({ moving, sprinting }) {
  return moving && sprinting ? 'run' : 'walk';
}
