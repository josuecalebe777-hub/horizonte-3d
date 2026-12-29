// Procedural articulated character for Horizonte 3D.
// This original procedural human mesh is the active player base; all facial details face local -Z.
export function createPlayerCharacter(THREE) {
  const group = new THREE.Group();
  group.name = 'PlayerCharacter';

  const skin = new THREE.MeshStandardMaterial({ color: 0xb98261, roughness: 0.76 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x2f6670, roughness: 0.82 });
  const shirtTrim = new THREE.MeshStandardMaterial({ color: 0x9dcac0, roughness: 0.7 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x26343d, roughness: 0.9 });
  const shoe = new THREE.MeshStandardMaterial({ color: 0x18232a, roughness: 0.86 });
  const sole = new THREE.MeshStandardMaterial({ color: 0xd2d6d0, roughness: 0.92 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x30251f, roughness: 0.9 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf4f0e7, roughness: 0.32 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x69452f, roughness: 0.3 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x171719, roughness: 0.25 });
  const detail = new THREE.MeshStandardMaterial({ color: 0x53352b, roughness: 0.82 });

  function addMesh(parent, geometry, material, position, scale = null) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function taperedLimb(parent, topRadius, bottomRadius, length, material, yOffset) {
    const pivot = new THREE.Group();
    pivot.position.y = yOffset;
    parent.add(pivot);
    const limb = addMesh(
      pivot,
      new THREE.CylinderGeometry(topRadius, bottomRadius, length, 10, 1, false),
      material,
      [0, -length * 0.5, 0]
    );
    return { pivot, limb };
  }

  // Slightly shaped torso instead of a single capsule.
  const bodyRig = new THREE.Group();
  group.add(bodyRig);
  const torsoProfile = [
    new THREE.Vector2(0.14, 0.00),
    new THREE.Vector2(0.19, 0.07),
    new THREE.Vector2(0.205, 0.22),
    new THREE.Vector2(0.245, 0.43),
    new THREE.Vector2(0.29, 0.66),
    new THREE.Vector2(0.285, 0.79),
    new THREE.Vector2(0.19, 0.91),
    new THREE.Vector2(0.115, 0.94)
  ];
  const torso = addMesh(
    bodyRig,
    new THREE.LatheGeometry(torsoProfile, 18),
    shirt,
    [0, 0.97, 0]
  );
  torso.geometry.computeVertexNormals();

  // Waist, shirt hem, collar, and small front pocket create readable clothing layers.
  addMesh(bodyRig, new THREE.CylinderGeometry(0.195, 0.19, 0.18, 16), trousers, [0, 0.98, 0]);
  const hem = addMesh(bodyRig, new THREE.TorusGeometry(0.195, 0.012, 6, 24), shirtTrim, [0, 1.08, 0]);
  hem.rotation.x = Math.PI / 2;
  const collar = addMesh(bodyRig, new THREE.TorusGeometry(0.105, 0.018, 6, 18), shirtTrim, [0, 1.91, 0]);
  collar.rotation.x = Math.PI / 2;
  addMesh(bodyRig, new THREE.BoxGeometry(0.085, 0.11, 0.012), shirtTrim, [0.12, 1.59, -0.246], [1, 1, 0.45]);

  // Neck and head are aligned to the avatar's forward axis (-Z).
  addMesh(bodyRig, new THREE.CylinderGeometry(0.075, 0.085, 0.19, 12), skin, [0, 1.91, 0]);
  const head = new THREE.Group();
  head.position.set(0, 2.17, -0.005);
  bodyRig.add(head);
  addMesh(head, new THREE.SphereGeometry(1, 24, 18), skin, [0, 0, 0], [0.225, 0.29, 0.205]);
  addMesh(head, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hair, [0, 0.105, 0.012], [0.235, 0.19, 0.22]);
  addMesh(head, new THREE.SphereGeometry(1, 16, 12), hair, [0, 0.01, 0.13], [0.205, 0.22, 0.105]);

  for (const side of [-1, 1]) {
    addMesh(head, new THREE.SphereGeometry(1, 12, 10), skin, [side * 0.222, -0.005, 0], [0.045, 0.07, 0.055]);
    addMesh(head, new THREE.SphereGeometry(1, 12, 10), eyeWhite, [side * 0.082, 0.045, -0.178], [0.041, 0.05, 0.025]);
    addMesh(head, new THREE.SphereGeometry(1, 12, 10), iris, [side * 0.082, 0.044, -0.2], [0.021, 0.028, 0.012]);
    addMesh(head, new THREE.SphereGeometry(1, 10, 8), pupil, [side * 0.082, 0.044, -0.209], [0.011, 0.018, 0.007]);
    addMesh(head, new THREE.BoxGeometry(0.075, 0.013, 0.018), hair, [side * 0.082, 0.108, -0.18], [1, 1, 0.55]);
    addMesh(head, new THREE.SphereGeometry(1, 10, 8), hair, [side * 0.19, 0.045, -0.055], [0.045, 0.095, 0.065]);
  }
  addMesh(head, new THREE.SphereGeometry(1, 12, 8), skin, [0, -0.035, -0.216], [0.035, 0.045, 0.04]);
  addMesh(head, new THREE.BoxGeometry(0.065, 0.009, 0.008), detail, [0, -0.145, -0.202]);

  // Shoulder groups and two-part arms keep elbows moving independently.
  const arms = [];
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.31, 1.77, 0.015);
    bodyRig.add(shoulder);
    addMesh(shoulder, new THREE.SphereGeometry(1, 12, 10), shirt, [0, -0.045, 0], [0.115, 0.13, 0.115]);
    const upper = taperedLimb(shoulder, 0.105, 0.082, 0.34, shirt, -0.08);
    addMesh(shoulder, new THREE.SphereGeometry(1, 10, 8), skin, [0, -0.39, 0], [0.082, 0.082, 0.082]);
    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.37, 0);
    shoulder.add(forearmPivot);
    const forearm = addMesh(forearmPivot, new THREE.CylinderGeometry(0.07, 0.055, 0.31, 10), skin, [0, -0.145, 0]);
    const hand = addMesh(forearmPivot, new THREE.SphereGeometry(1, 12, 10), skin, [0, -0.34, -0.005], [0.065, 0.09, 0.055]);
    arms.push({ shoulder, upper, forearmPivot, forearm, hand, side });
  }

  // Articulated trousers, knees, shins and shoes.
  const legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.115, 0.99, 0);
    group.add(hip);
    const upper = taperedLimb(hip, 0.12, 0.095, 0.47, trousers, 0);
    addMesh(hip, new THREE.SphereGeometry(1, 12, 10), trousers, [0, -0.46, 0], [0.095, 0.095, 0.095]);
    const knee = new THREE.Group();
    knee.position.set(0, -0.47, 0);
    hip.add(knee);
    const lower = addMesh(knee, new THREE.CylinderGeometry(0.082, 0.07, 0.4, 10), trousers, [0, -0.2, 0]);
    const ankle = addMesh(knee, new THREE.SphereGeometry(1, 10, 8), trousers, [0, -0.405, 0], [0.073, 0.07, 0.073]);
    const foot = new THREE.Group();
    foot.position.set(0, -0.43, -0.025);
    knee.add(foot);
    addMesh(foot, new THREE.BoxGeometry(0.18, 0.115, 0.31), shoe, [0, -0.025, -0.04]);
    addMesh(foot, new THREE.BoxGeometry(0.185, 0.025, 0.315), sole, [0, -0.083, -0.04]);
    legs.push({ hip, knee, foot, side, upper, lower, ankle });
  }

  // Subtle seams and trouser pockets are small geometry, not texture labels.
  for (const side of [-1, 1]) {
    addMesh(group, new THREE.BoxGeometry(0.018, 0.35, 0.012), shirtTrim, [side * 0.17, 0.52, -0.204]);
    addMesh(group, new THREE.BoxGeometry(0.09, 0.075, 0.012), trousers, [side * 0.13, 0.82, -0.188]);
  }

  function updateAnimation({ state = 'idle', distanceTravelled = 0, time = 0 } = {}) {
    const isWalking = state === 'walk';
    const isRunning = state === 'run';
    const isJumping = state === 'jump' || state === 'runningJump';
    const isMoving = isWalking || isRunning;

    if (isJumping) {
      bodyRig.position.y = 0.025 + Math.sin(time * 7) * 0.008;
      bodyRig.rotation.z = Math.sin(time * 4) * 0.018;
      head.rotation.set(-0.06, Math.sin(time * 2.5) * 0.025, 0);

      arms.forEach(({ shoulder, forearmPivot, side }) => {
        shoulder.rotation.set(0.78, 0, side * 0.1);
        forearmPivot.rotation.set(-0.38, 0, 0);
      });
      legs.forEach(({ hip, knee, foot, side }) => {
        hip.rotation.set(side < 0 ? -0.24 : 0.34, 0, 0);
        knee.rotation.set(0.58, 0, 0);
        foot.rotation.set(-0.22, 0, 0);
      });
      return;
    }

    bodyRig.rotation.set(0, 0, 0);
    if (!isMoving) {
      // Light breathing pose; all limb joints return to a neutral stance.
      bodyRig.position.y = 0.004 + Math.sin(time * 1.8) * 0.006;
      bodyRig.rotation.z = Math.sin(time * 0.9) * 0.006;
      head.rotation.set(0, Math.sin(time * 0.65) * 0.018, 0);
      arms.forEach(({ shoulder, forearmPivot, side }) => {
        shoulder.rotation.set(0, 0, side * 0.025);
        forearmPivot.rotation.set(0, 0, 0);
      });
      legs.forEach(({ hip, knee, foot }) => {
        hip.rotation.set(0, 0, 0);
        knee.rotation.set(0, 0, 0);
        foot.rotation.set(0, 0, 0);
      });
      return;
    }

    const phase = distanceTravelled * (isRunning ? 7.4 : 6.4);
    const legAmplitude = isRunning ? 0.58 : 0.42;
    const armAmplitude = isRunning ? 0.48 : 0.27;
    bodyRig.position.y = Math.abs(Math.sin(phase * 2)) * (isRunning ? 0.034 : 0.022);
    bodyRig.rotation.z = Math.sin(phase) * (isRunning ? 0.025 : 0.012);
    head.rotation.set(Math.sin(phase * 2) * 0.018, 0, 0);

    legs.forEach(({ hip, knee, foot, side }) => {
      const swing = Math.sin(phase + (side < 0 ? 0 : Math.PI));
      hip.rotation.set(swing * legAmplitude, 0, 0);
      knee.rotation.set(Math.max(0, -swing) * (isRunning ? 0.78 : 0.58), 0, 0);
      foot.rotation.set(-knee.rotation.x * 0.45, 0, 0);
    });
    arms.forEach(({ shoulder, forearmPivot, side }) => {
      const swing = Math.sin(phase + (side < 0 ? Math.PI : 0));
      shoulder.rotation.set(swing * armAmplitude, 0, side * 0.035);
      forearmPivot.rotation.set(Math.max(0, -swing) * 0.22, 0, 0);
    });
  }

  function updateWalk(distanceTravelled, moving) {
    updateAnimation({ state: moving ? 'walk' : 'idle', distanceTravelled });
  }

  return { group, updateWalk, updateAnimation };
}
