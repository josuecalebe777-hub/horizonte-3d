import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMovementVector, moveWithAxisSliding, facingYawForMovement } from '../src/movement.mjs';

const bindings = {
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD'
};
const keySet = (...codes) => new Set(codes);
const near = (actual, expected, epsilon = 1e-9) => {
  assert.ok(Math.abs(actual - expected) <= epsilon, `expected ${actual} to be near ${expected}`);
};
const diagonal = Math.SQRT1_2;

const cases = [
  ['W', ['KeyW'], 0, -1],
  ['A', ['KeyA'], -1, 0],
  ['S', ['KeyS'], 0, 1],
  ['D', ['KeyD'], 1, 0],
  ['W+A', ['KeyW', 'KeyA'], -diagonal, -diagonal],
  ['W+S (opostos)', ['KeyW', 'KeyS'], 0, 0],
  ['W+D', ['KeyW', 'KeyD'], diagonal, -diagonal],
  ['A+S', ['KeyA', 'KeyS'], -diagonal, diagonal],
  ['A+D (opostos)', ['KeyA', 'KeyD'], 0, 0],
  ['S+D', ['KeyS', 'KeyD'], diagonal, diagonal]
];

for (const [label, codes, expectedX, expectedZ] of cases) {
  test(`movimento ${label}`, () => {
    const vector = calculateMovementVector(keySet(...codes), bindings, 0);
    near(vector.x, expectedX);
    near(vector.z, expectedZ);
    assert.equal(vector.active, expectedX !== 0 || expectedZ !== 0);
    if (vector.active) near(Math.hypot(vector.x, vector.z), 1);
  });
}

test('movimento acompanha a rotação da câmera', () => {
  const vector = calculateMovementVector(keySet('KeyW'), bindings, Math.PI / 2);
  near(vector.x, 1);
  near(vector.z, 0);
});

test('diagonal desliza pelo eixo livre quando o outro está bloqueado', () => {
  const result = moveWithAxisSliding(
    { x: 0, z: 0 },
    { x: diagonal, z: -diagonal, active: true },
    2,
    (x, z) => x > 0.5
  );
  near(result.x, 0);
  near(result.z, -diagonal * 2);
  assert.equal(result.moved, true);
});

test('movimento para quando os dois eixos estão bloqueados', () => {
  const result = moveWithAxisSliding(
    { x: 0, z: 0 },
    { x: diagonal, z: diagonal, active: true },
    2,
    () => true
  );
  assert.deepEqual(result, { x: 0, z: 0, dx: 0, dz: 0, moved: false });
});

test('o corpo aponta na mesma direção em que o personagem se desloca', () => {
  const directions = [
    [-1, 0], // A: esquerda
    [1, 0],  // D: direita
    [0, -1], // W: frente
    [0, 1],  // S: trás
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1]
  ];

  for (const [dx, dz] of directions) {
    const yaw = facingYawForMovement(dx, dz);
    // Um modelo Three.js com frente local em -Z aponta para (-sin(yaw), -cos(yaw)).
    const facingX = -Math.sin(yaw);
    const facingZ = -Math.cos(yaw);
    const length = Math.hypot(dx, dz);
    near(facingX, dx / length);
    near(facingZ, dz / length);
  }
});

test('não altera a orientação quando não há deslocamento', () => {
  assert.equal(facingYawForMovement(0, 0), null);
});
