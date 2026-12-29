import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BINDINGS, normalizeBindings } from '../src/input-bindings.mjs';

test('controles padrão usam WASD na orientação convencional', () => {
  assert.deepEqual(DEFAULT_BINDINGS, {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    sprint: 'ShiftLeft',
    jump: 'Space'
  });
});

test('corrige configurações antigas com A e D invertidos', () => {
  const saved = {
    forward: 'KeyW',
    backward: 'KeyS',
    left: 'KeyD',
    right: 'KeyA',
    sprint: 'ShiftLeft',
    jump: 'Space'
  };
  assert.deepEqual(normalizeBindings(saved), { ...DEFAULT_BINDINGS });
});

test('preserva teclas personalizadas que não estejam invertidas', () => {
  const saved = {
    forward: 'ArrowUp',
    backward: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    sprint: 'ShiftRight',
    jump: 'Space'
  };
  assert.deepEqual(normalizeBindings(saved), saved);
});

test('configurações inválidas ou duplicadas voltam ao padrão', () => {
  const saved = { ...DEFAULT_BINDINGS, right: 'KeyA' };
  assert.deepEqual(normalizeBindings(saved), { ...DEFAULT_BINDINGS });
});
