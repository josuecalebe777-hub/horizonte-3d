import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAnimationState, jumpStyleAtTakeoff } from '../src/animation-state.mjs';

test('sem tecla de movimento, o boneco usa Idle', () => {
  assert.equal(resolveAnimationState({ grounded: true, moving: false, sprinting: false }), 'idle');
});
test('WASD sem Shift usa Walk, inclusive nas diagonais', () => {
  for (const moving of [true]) {
    assert.equal(resolveAnimationState({ grounded: true, moving, sprinting: false }), 'walk');
  }
});
test('WASD com Shift usa Run', () => {
  assert.equal(resolveAnimationState({ grounded: true, moving: true, sprinting: true }), 'run');
});
test('pular parado ou caminhando usa Jump', () => {
  assert.equal(jumpStyleAtTakeoff({ moving: false, sprinting: false }), 'walk');
  assert.equal(jumpStyleAtTakeoff({ moving: true, sprinting: false }), 'walk');
  assert.equal(resolveAnimationState({ grounded: false, moving: true, sprinting: false, jumpStyle: 'walk' }), 'jump');
});
test('pular enquanto corre usa RunningJump', () => {
  assert.equal(jumpStyleAtTakeoff({ moving: true, sprinting: true }), 'run');
  assert.equal(resolveAnimationState({ grounded: false, moving: true, sprinting: true, jumpStyle: 'run' }), 'runningJump');
});
test('o tipo de salto não muda no ar se o jogador soltar Shift ou WASD', () => {
  assert.equal(resolveAnimationState({ grounded: false, moving: false, sprinting: false, jumpStyle: 'run' }), 'runningJump');
  assert.equal(resolveAnimationState({ grounded: false, moving: true, sprinting: true, jumpStyle: 'walk' }), 'jump');
});
test('ao aterrissar, a animação retorna ao estado da movimentação', () => {
  assert.equal(resolveAnimationState({ grounded: true, moving: false, sprinting: false, jumpStyle: 'run' }), 'idle');
  assert.equal(resolveAnimationState({ grounded: true, moving: true, sprinting: false, jumpStyle: 'run' }), 'walk');
  assert.equal(resolveAnimationState({ grounded: true, moving: true, sprinting: true, jumpStyle: 'walk' }), 'run');
});
