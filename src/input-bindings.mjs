// Canonical keyboard bindings and migration of saved layouts.
export const DEFAULT_BINDINGS = Object.freeze({
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space'
});

const ACTIONS = Object.keys(DEFAULT_BINDINGS);
const VALID_CODE = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Space)$/;

export function normalizeBindings(savedBindings) {
  const codes = ACTIONS.map(action => savedBindings?.[action]);
  if (!codes.every(code => typeof code === 'string' && VALID_CODE.test(code)) ||
      new Set(codes).size !== ACTIONS.length) {
    return { ...DEFAULT_BINDINGS };
  }

  const normalized = Object.fromEntries(ACTIONS.map((action, index) => [action, codes[index]]));

  // Earlier saved data may contain the horizontal pair reversed.
  if (normalized.left === 'KeyD' && normalized.right === 'KeyA') {
    normalized.left = 'KeyA';
    normalized.right = 'KeyD';
  }

  return normalized;
}
