import { makeAutomotivePaintMaterial } from './materials.js';

// Original procedural city asset library for Horizonte 3D.
// Buildings and vehicles are composed as complete authored meshes rather than primitive block placeholders.

function addMesh(THREE, parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.scale.set(...scale);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function roundedFootprint(THREE, width, depth, radius = 0.42) {
  const w = width / 2, d = depth / 2;
  const r = Math.min(radius, width * 0.12, depth * 0.12);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  shape.closePath();
  return shape;
}

const facadeMapCache = new WeakMap();

function getFacadeSurfaceMaps(THREE) {
  if (facadeMapCache.has(THREE)) return facadeMapCache.get(THREE);
  const size = 128;
  const color = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  const hash = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + 19.19) * 43758.5453;
    return n - Math.floor(n);
  };
  const noise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const broad = noise(x / 18, y / 18);
    const grain = noise(x / 3.2, y / 3.2);
    const fine = hash(x, y);
    height[i] = broad * 0.52 + grain * 0.34 + fine * 0.14;
    const variation = 0.91 + broad * 0.075 + grain * 0.035 + (fine - 0.5) * 0.018;
    const p = i * 4;
    const linear = v => Math.round(Math.pow(Math.max(0, Math.min(1, v)), 1 / 2.2) * 255);
    color[p] = linear(0.76 * variation);
    color[p + 1] = linear(0.73 * variation);
    color[p + 2] = linear(0.68 * variation);
    color[p + 3] = 255;
    const rough = Math.round((0.86 + grain * 0.1) * 255);
    roughness[p] = roughness[p + 1] = roughness[p + 2] = rough;
    roughness[p + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const left = height[y * size + ((x + size - 1) % size)];
    const right = height[y * size + ((x + 1) % size)];
    const up = height[((y + size - 1) % size) * size + x];
    const down = height[((y + 1) % size) * size + x];
    let nx = (left - right) * 0.42, ny = (up - down) * 0.42, nz = 1;
    const inv = 1 / Math.hypot(nx, ny, nz);
    nx *= inv; ny *= inv; nz *= inv;
    const p = (y * size + x) * 4;
    normal[p] = Math.round((nx * 0.5 + 0.5) * 255);
    normal[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    normal[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    normal[p + 3] = 255;
  }
  const make = (data, colorSpace) => {
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    if (colorSpace) texture.colorSpace = colorSpace;
    texture.needsUpdate = true;
    return texture;
  };
  const maps = {
    map: make(color, THREE.SRGBColorSpace),
    normalMap: make(normal),
    roughnessMap: make(roughness)
  };
  facadeMapCache.set(THREE, maps);
  return maps;
}

function makeRoundedPanelGeometry(THREE, width, height, depth = 0.055) {
  const radius = Math.min(0.12, width * 0.16, height * 0.16);
  const w = width / 2, h = height / 2, r = radius;
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelSegments: 2,
    bevelSize: 0.018, bevelThickness: 0.018, curveSegments: 5
  });
}

function makeRoofSlope(THREE, points, material, parent) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.computeVertexNormals();
  const roof = addMesh(THREE, parent, geometry, material);
  roof.castShadow = true;
  return roof;
}

function addWindow(THREE, parent, x, y, z, width, height, facing, materials, balcony = false) {
  const frame = new THREE.Group();
  frame.position.set(x, y, z);
  frame.rotation.y = facing === 'back' ? Math.PI : 0;
  parent.add(frame);
  const w = width, h = height;
  addMesh(THREE, frame, makeRoundedPanelGeometry(THREE, w, h, 0.075), materials.recess, [0, 0, -0.025]);
  addMesh(THREE, frame, makeRoundedPanelGeometry(THREE, w - 0.16, h - 0.16, 0.035), materials.glass, [0, 0, 0.04]);
  const trim = 0.075;
  addMesh(THREE, frame, new THREE.BoxGeometry(w + 0.12, trim, 0.12), materials.trim, [0, h / 2 + 0.015, 0.075]);
  addMesh(THREE, frame, new THREE.BoxGeometry(w + 0.12, trim, 0.12), materials.trim, [0, -h / 2 - 0.015, 0.075]);
  addMesh(THREE, frame, new THREE.BoxGeometry(trim, h + 0.12, 0.12), materials.trim, [-w / 2 - 0.015, 0, 0.075]);
  addMesh(THREE, frame, new THREE.BoxGeometry(trim, h + 0.12, 0.12), materials.trim, [w / 2 + 0.015, 0, 0.075]);
  addMesh(THREE, frame, new THREE.BoxGeometry(0.035, h - 0.12, 0.045), materials.trim, [0, 0, 0.095]);
  addMesh(THREE, frame, new THREE.BoxGeometry(w - 0.12, 0.035, 0.045), materials.trim, [0, 0, 0.095]);
  addMesh(THREE, frame, new THREE.BoxGeometry(w + 0.34, 0.12, 0.24), materials.concrete, [0, -h / 2 - 0.13, 0.13]);
  if (balcony) {
    addMesh(THREE, frame, new THREE.BoxGeometry(w + 0.5, 0.12, 0.82), materials.concrete, [0, -h / 2 - 0.36, 0.44]);
    addMesh(THREE, frame, new THREE.BoxGeometry(w + 0.5, 0.055, 0.055), materials.metal, [0, -h / 2 + 0.12, 0.80]);
    addMesh(THREE, frame, new THREE.BoxGeometry(w + 0.5, 0.055, 0.055), materials.metal, [0, -h / 2 - 0.27, 0.80]);
    for (let bx = -w / 2 + 0.12; bx <= w / 2; bx += 0.28) {
      addMesh(THREE, frame, new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), materials.metal, [bx, -h / 2 - 0.075, 0.80]);
    }
  }
  return frame;
}

function addDoorAndGarage(THREE, parent, width, depth, materials, variant) {
  const front = depth / 2 + 0.08;
  const doorX = width * 0.24;
  const door = new THREE.Group();
  door.position.set(doorX, 1.12, front);
  parent.add(door);
  addMesh(THREE, door, new THREE.BoxGeometry(1.0, 2.25, 0.12), materials.dark, [0, 0, 0]);
  addMesh(THREE, door, new THREE.BoxGeometry(0.82, 2.08, 0.045), materials.wood, [0, 0, 0.075]);
  addMesh(THREE, door, new THREE.BoxGeometry(0.12, 0.12, 0.06), materials.metal, [0.30, 0, 0.12]);
  for (let y = -0.78; y <= 0.8; y += 0.38) {
    addMesh(THREE, door, new THREE.BoxGeometry(0.68, 0.025, 0.025), materials.trim, [0, y, 0.11]);
  }
  const garageWidth = Math.max(1.7, width * 0.34);
  const garageX = -width * 0.25;
  const garage = new THREE.Group();
  garage.position.set(garageX, 1.12, front);
  parent.add(garage);
  addMesh(THREE, garage, new THREE.BoxGeometry(garageWidth + 0.2, 2.38, 0.14), materials.dark);
  addMesh(THREE, garage, new THREE.BoxGeometry(garageWidth, 2.22, 0.06), materials.garage);
  for (let y = -0.91; y <= 0.91; y += 0.19) {
    addMesh(THREE, garage, new THREE.BoxGeometry(garageWidth - 0.12, 0.035, 0.045), materials.metal, [0, y, 0.06]);
  }
  addMesh(THREE, parent, new THREE.BoxGeometry(garageWidth + 0.55, 0.18, 0.46), materials.concrete, [garageX, 2.43, front - 0.02]);
  addMesh(THREE, parent, new THREE.BoxGeometry(0.26, 0.24, 0.18), materials.emissive, [doorX + 0.68, 2.42, front + 0.03]);
  if (variant % 3 === 0) {
    // A shallow entrance canopy with two slender columns gives the facade a porch.
    addMesh(THREE, parent, new THREE.BoxGeometry(2.5, 0.16, 1.15), materials.roof, [doorX, 2.48, front + 0.42]);
    for (const dx of [-1.02, 1.02]) {
      addMesh(THREE, parent, new THREE.CylinderGeometry(0.075, 0.09, 2.35, 10), materials.trim, [doorX + dx, 1.18, front + 0.78]);
    }
  }
}

function addFacadeDetails(THREE, parent, width, depth, height, floors, materials, variant) {
  const front = depth / 2;
  const floorHeight = height / floors;
  for (let floor = 0; floor < floors; floor++) {
    const y = 1.75 + floor * floorHeight;
    const balcony = floors > 1 && floor > 0 && (variant + floor) % 2 === 0;
    const count = width > 10 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * (width / (count + 0.55));
      addWindow(THREE, parent, x, y, front + 0.045, width > 10 ? 1.18 : 0.92, 1.35, 'front', materials, balcony && i === 1);
      addWindow(THREE, parent, x, y, -front - 0.045, width > 10 ? 1.08 : 0.82, 1.25, 'back', materials, false);
    }
    // A projecting continuous sill and thin floor cornice break up otherwise flat facades.
    addMesh(THREE, parent, new THREE.BoxGeometry(width + 0.24, 0.11, 0.18), materials.trim, [0, floor * floorHeight + 0.42, front + 0.10]);
    if (floors > 1 && floor > 0 && (variant + floor) % 3 === 0) {
      addMesh(THREE, parent, new THREE.BoxGeometry(width * 0.72, 0.14, 0.95), materials.concrete, [0, floor * floorHeight + 0.24, front + 0.46]);
      for (let x = -width * 0.34; x <= width * 0.35; x += 0.24) {
        addMesh(THREE, parent, new THREE.CylinderGeometry(0.018, 0.018, 0.52, 5), materials.metal, [x, floor * floorHeight + 0.50, front + 0.88]);
      }
    }
  }
  // Side windows, service doors and air-conditioning condensers make the models readable from oblique angles.
  for (const side of [-1, 1]) {
    const sideX = side * (width / 2 + 0.045);
    const sideWindowCount = Math.max(1, Math.floor(depth / 5));
    for (let floor = 0; floor < floors; floor++) {
      for (let i = 0; i < sideWindowCount; i++) {
        const z = (i - (sideWindowCount - 1) / 2) * (depth / (sideWindowCount + 0.3));
        const pane = addMesh(THREE, parent, new THREE.BoxGeometry(0.06, 1.12, 0.78), materials.glass, [sideX, 1.9 + floor * floorHeight, z]);
        pane.castShadow = false;
        addMesh(THREE, parent, new THREE.BoxGeometry(0.11, 1.28, 0.09), materials.trim, [sideX + side * 0.025, 1.9 + floor * floorHeight, z - 0.43]);
        addMesh(THREE, parent, new THREE.BoxGeometry(0.11, 1.28, 0.09), materials.trim, [sideX + side * 0.025, 1.9 + floor * floorHeight, z + 0.43]);
      }
    }
    for (let floor = 0; floor < floors; floor++) {
      const acY = 1.25 + floor * floorHeight;
      addMesh(THREE, parent, new THREE.BoxGeometry(0.52, 0.42, 0.72), materials.metal, [side * (width / 2 + 0.18), acY, -depth * 0.18]);
      addMesh(THREE, parent, new THREE.CylinderGeometry(0.12, 0.12, 0.045, 10), materials.dark, [side * (width / 2 + 0.46), acY, -depth * 0.18], [0, 0, Math.PI / 2]);
    }
  }
}

function addGableRoof(THREE, parent, width, depth, height, materials) {
  const overhang = 0.52;
  const rise = Math.min(2.1, Math.max(1.05, width * 0.16));
  const halfW = width / 2 + overhang;
  const halfD = depth / 2 + overhang;
  makeRoofSlope(THREE, [
    [-halfW, height, -halfD], [0, height + rise, -halfD],
    [0, height + rise, halfD], [-halfW, height, halfD]
  ], materials.roof, parent);
  makeRoofSlope(THREE, [
    [0, height + rise, -halfD], [halfW, height, -halfD],
    [halfW, height, halfD], [0, height + rise, halfD]
  ], materials.roof, parent);
  const ridge = new THREE.CylinderGeometry(0.09, 0.09, depth + 1.05, 10);
  addMesh(THREE, parent, ridge, materials.trim, [0, height + rise + 0.03, 0], [Math.PI / 2, 0, 0]);
  // Raised transverse seams emulate individual ceramic roof courses without hundreds of meshes.
  for (let row = -2; row <= 2; row++) {
    const z = row * (depth / 5);
    const seam = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-halfW, height + 0.08, z),
      new THREE.Vector3(-width * 0.25, height + rise * 0.55, z),
      new THREE.Vector3(0, height + rise + 0.04, z),
      new THREE.Vector3(width * 0.25, height + rise * 0.55, z),
      new THREE.Vector3(halfW, height + 0.08, z)
    ]);
    addMesh(THREE, parent, new THREE.TubeGeometry(seam, 18, 0.026, 5, false), materials.roofRidge);
  }
  for (const side of [-1, 1]) {
    addMesh(THREE, parent, new THREE.BoxGeometry(0.18, 0.25, depth + 1.0), materials.trim, [side * halfW, height - 0.05, 0]);
  }
  return rise;
}

function addFlatRoof(THREE, parent, width, depth, height, materials, variant) {
  const wall = 0.52;
  addMesh(THREE, parent, new THREE.BoxGeometry(width + 0.5, 0.28, depth + 0.5), materials.roof, [0, height + 0.08, 0]);
  addMesh(THREE, parent, new THREE.BoxGeometry(width + 0.5, 0.62, 0.22), materials.trim, [0, height + 0.40, depth / 2]);
  addMesh(THREE, parent, new THREE.BoxGeometry(width + 0.5, 0.62, 0.22), materials.trim, [0, height + 0.40, -depth / 2]);
  addMesh(THREE, parent, new THREE.BoxGeometry(0.22, 0.62, depth), materials.trim, [width / 2, height + 0.40, 0]);
  addMesh(THREE, parent, new THREE.BoxGeometry(0.22, 0.62, depth), materials.trim, [-width / 2, height + 0.40, 0]);
  // Water tank, vent stacks and solar-heater details are common coastal-roof silhouettes.
  const tankX = variant % 2 ? width * 0.28 : -width * 0.28;
  addMesh(THREE, parent, new THREE.CylinderGeometry(0.52, 0.56, 1.48, 16), materials.tank, [tankX, height + 1.12, -depth * 0.18]);
  addMesh(THREE, parent, new THREE.CylinderGeometry(0.55, 0.55, 0.10, 16), materials.trim, [tankX, height + 1.90, -depth * 0.18]);
  for (let i = 0; i < 2; i++) {
    addMesh(THREE, parent, new THREE.CylinderGeometry(0.12, 0.14, 0.5, 8), materials.metal, [-width * 0.25 + i * 0.6, height + 0.44, depth * 0.18]);
  }
}

export function createArchitecturalBuilding(THREE, {
  x, z, width, depth, height, variant = 0, groundY = 0,
  buildingMaterials = [], roofMaterial, windowMaterial
}) {
  const group = new THREE.Group();
  group.position.set(x, groundY, z);
  const floors = Math.max(1, Math.min(5, Math.round(height / 3.05)));
  const baseBodyMaterial = buildingMaterials[Math.abs(variant) % Math.max(1, buildingMaterials.length)] || new THREE.MeshStandardMaterial({ color: 0xc7bcae, roughness: 0.9 });
  const bodyMaterial = baseBodyMaterial.clone();
  const facadeMaps = getFacadeSurfaceMaps(THREE);
  bodyMaterial.map = facadeMaps.map;
  bodyMaterial.normalMap = facadeMaps.normalMap;
  bodyMaterial.roughnessMap = facadeMaps.roughnessMap;
  bodyMaterial.normalScale = new THREE.Vector2(0.22, 0.22);
  bodyMaterial.roughness = 0.88;
  bodyMaterial.needsUpdate = true;
  const materials = {
    body: bodyMaterial,
    trim: new THREE.MeshStandardMaterial({ color: variant % 2 ? 0xe1d7c7 : 0xf0e8dc, roughness: 0.78 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0xbab8ad, roughness: 0.94 }),
    recess: new THREE.MeshStandardMaterial({ color: 0x17262d, roughness: 0.7 }),
    glass: windowMaterial || new THREE.MeshPhysicalMaterial({ color: 0x3a6674, metalness: 0.12, roughness: 0.19, clearcoat: 0.75, transparent: false }),
    metal: new THREE.MeshStandardMaterial({ color: 0x48565a, metalness: 0.72, roughness: 0.42 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x222d31, roughness: 0.8 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x74513b, roughness: 0.74 }),
    garage: new THREE.MeshStandardMaterial({ color: 0x858b89, metalness: 0.35, roughness: 0.62 }),
    roof: roofMaterial || new THREE.MeshStandardMaterial({ color: 0x555b5a, roughness: 0.93 }),
    roofRidge: new THREE.MeshStandardMaterial({ color: 0x6d5140, roughness: 0.9 }),
    tank: new THREE.MeshStandardMaterial({ color: 0xb7c4c3, roughness: 0.72 }),
    emissive: new THREE.MeshStandardMaterial({ color: 0xffe4b8, emissive: 0xffc16d, emissiveIntensity: 0.45, roughness: 0.5 })
  };

  // Slightly chamfered footprint and bevelled edges replace the plain box silhouette.
  const shellGeometry = new THREE.ExtrudeGeometry(roundedFootprint(THREE, width, depth), {
    depth: height, bevelEnabled: true, bevelSegments: 3, steps: 1,
    bevelSize: Math.min(0.16, width * 0.025, depth * 0.025),
    bevelThickness: 0.09, curveSegments: 8
  });
  shellGeometry.rotateX(-Math.PI / 2);
  const shell = addMesh(THREE, group, shellGeometry, materials.body);
  shell.castShadow = true;
  addFacadeDetails(THREE, group, width, depth, height, floors, materials, variant);

  const front = depth / 2 + 0.08;
  if (height <= 8.7) {
    addDoorAndGarage(THREE, group, width, depth, materials, variant);
    addGableRoof(THREE, group, width, depth, height, materials);
  } else {
    addFlatRoof(THREE, group, width, depth, height, materials, variant);
    // Tall buildings receive a recessed commercial entrance and a shaded shopfront.
    const shop = new THREE.Group();
    shop.position.set(0, 1.15, front + 0.02);
    group.add(shop);
    addMesh(THREE, shop, new THREE.BoxGeometry(width * 0.58, 2.1, 0.12), materials.glass, [0, 0.02, 0]);
    addMesh(THREE, shop, new THREE.BoxGeometry(width * 0.62, 0.14, 0.42), materials.trim, [0, 1.17, 0.04]);
    addMesh(THREE, shop, new THREE.BoxGeometry(width * 0.66, 0.12, 0.52), materials.roof, [0, 1.27, 0.22]);
    for (const side of [-1, 1]) {
      addMesh(THREE, shop, new THREE.BoxGeometry(0.12, 2.15, 0.25), materials.trim, [side * width * 0.32, 0, 0.08]);
    }
  }

  // Exterior wall lights and planter details make low-rise homes look inhabited.
  for (const side of [-1, 1]) {
    addMesh(THREE, group, new THREE.BoxGeometry(0.16, 0.26, 0.13), materials.emissive, [side * width * 0.39, 2.0, front + 0.17]);
    if (height <= 8.7) {
      const planter = new THREE.Group();
      planter.position.set(side * width * 0.39, 0.18, front + 0.62);
      group.add(planter);
      addMesh(THREE, planter, new THREE.BoxGeometry(0.78, 0.34, 0.42), materials.concrete);
      for (let i = 0; i < 3; i++) {
        addMesh(THREE, planter, new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x426d4b : 0x527c52, roughness: 0.95 }), [(i - 1) * 0.2, 0.31, 0]);
      }
    }
  }
  return { group, blocker: shell, width, depth, height };
}

export function sampleLoftProfile(sections, longitudinalPosition) {
  if (!Array.isArray(sections) || sections.length < 2 || !Number.isFinite(longitudinalPosition)) {
    throw new TypeError('A loft profile needs at least two sections and a finite position.');
  }
  const position = THREElessClamp(longitudinalPosition, 0, sections.length - 1);
  // Clamp the segment index itself, not the floating-point position just below
  // the last section. Subtracting Number.EPSILON from 3 can still round to 3.
  const sectionIndex = Math.min(sections.length - 2, Math.floor(position));
  const t = position - sectionIndex;
  const interpolate = (p0, p1, p2, p3) => 0.5 * (
    2 * p1 + (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t
  );
  return Array.from({ length: 5 }, (_, field) => interpolate(
    sections[Math.max(0, sectionIndex - 1)][field],
    sections[sectionIndex][field],
    sections[sectionIndex + 1][field],
    sections[Math.min(sections.length - 1, sectionIndex + 2)][field]
  ));
}

function THREElessClamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function loftGeometry(THREE, sections) {
  // Smooth high-resolution longitudinal loft: authored profile stations become
  // evenly spaced cross-sections with a rounded 16-point perimeter.
  const ring = 16;
  const stepsPerSection = 8;
  const vertices = [];
  const indices = [];
  const uvs = [];
  const longitudinalSteps = (sections.length - 1) * stepsPerSection;

  for (let s = 0; s <= longitudinalSteps; s++) {
    const [z, profileWidth, base, shoulder, profileTop] =
      sampleLoftProfile(sections, s / stepsPerSection);
    const width = Math.max(0.01, profileWidth);
    const top = Math.max(shoulder + 0.02, profileTop);

    for (let i = 0; i < ring; i++) {
      const angle = -Math.PI * 2 * i / ring;
      const side = Math.sin(angle);
      const vertical = Math.cos(angle);
      const x = Math.sign(side) * Math.pow(Math.abs(side), 0.66) * width;
      let y = (base + top) * 0.5 + Math.sign(vertical) * Math.pow(Math.abs(vertical), 0.58) * (top - base) * 0.5;
      if (Math.abs(side) > 0.86) y = Math.min(y, shoulder + 0.045);
      vertices.push(x, y, z);
      uvs.push((x / 2.5) + 0.5, (z / 4.4) + 0.5);
    }

    if (s > 0) {
      const previous = (s - 1) * ring;
      const current = s * ring;
      for (let i = 0; i < ring; i++) {
        const next = (i + 1) % ring;
        indices.push(previous + i, current + next, current + i, previous + i, previous + next, current + next);
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function addPoly(THREE, parent, vertices, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setIndex(vertices.length === 4 ? [0, 2, 1, 0, 3, 2] : [0, 2, 1]);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.material = material;
  mesh.castShadow = false;
  parent.add(mesh);
  return mesh;
}

export function createVehicle(THREE, { color = 0xb9c2c3, style = 'sedan', headlightBeams = false } = {}) {
  const group = new THREE.Group();
  const heightScale = style === 'suv' ? 1.14 : style === 'hatch' ? 0.91 : 1;
  const widthScale = style === 'suv' ? 1.06 : style === 'hatch' ? 0.96 : 1;
  const paint = makeAutomotivePaintMaterial(THREE, color);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x1c343f, metalness: 0.16, roughness: 0.12, clearcoat: 1, transparent: false });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x171b1d, roughness: 0.92 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb5c0c1, metalness: 0.86, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x20282c, roughness: 0.66 });
  const headlamp = new THREE.MeshStandardMaterial({ color: 0xfff4d7, emissive: 0xffd88d, emissiveIntensity: 0.75, roughness: 0.24 });
  const taillamp = new THREE.MeshStandardMaterial({ color: 0x9b201e, emissive: 0x7b100c, emissiveIntensity: 0.5, roughness: 0.28 });
  const hull = addMesh(THREE, group, loftGeometry(THREE, [
    [-2.12, 0.72 * widthScale, 0.28, 0.70, 0.92],
    [-1.82, 0.88 * widthScale, 0.28, 0.91, 1.03],
    [-1.35, 0.91 * widthScale, 0.28, 0.94, 1.06],
    [0.92, 0.91 * widthScale, 0.28, 0.94, 1.06],
    [1.76, 0.84 * widthScale, 0.28, 0.87, 0.99],
    [2.10, 0.70 * widthScale, 0.30, 0.69, 0.84]
  ].map(([z, w, base, shoulder, top]) => [z, w, base, shoulder, top * heightScale])), paint);
  hull.material = paint;
  hull.castShadow = true;

  // Raised passenger cabin with sloping windscreen and rear glass, not a second rectangular box.
  const cabinSections = [
    [-1.37, 0.64 * widthScale, 0.99, 1.17, 1.49 * heightScale],
    [-0.92, 0.68 * widthScale, 1.00, 1.42, 1.66 * heightScale],
    [0.72, 0.68 * widthScale, 1.00, 1.42, 1.66 * heightScale],
    [1.36, 0.60 * widthScale, 0.96, 1.20, 1.48 * heightScale]
  ];
  addMesh(THREE, group, loftGeometry(THREE, cabinSections), paint);

  const sideGlassMaterial = glass.clone();
  for (const side of [-1, 1]) {
    const x = side * 0.685 * widthScale;
    addPoly(THREE, group, [
      [x, 1.18 * heightScale, -1.18], [x, 1.52 * heightScale, -0.82],
      [x, 1.52 * heightScale, -0.12], [x, 1.18 * heightScale, -0.12]
    ], sideGlassMaterial);
    addPoly(THREE, group, [
      [x, 1.18 * heightScale, 0.02], [x, 1.52 * heightScale, 0.02],
      [x, 1.52 * heightScale, 0.67], [x, 1.18 * heightScale, 1.19]
    ], sideGlassMaterial);
    addMesh(THREE, group, new THREE.BoxGeometry(0.055, 0.58, 0.045), chrome, [side * 0.704 * widthScale, 1.34 * heightScale, -0.05]);
    addMesh(THREE, group, new THREE.BoxGeometry(0.06, 0.54, 0.045), chrome, [side * 0.704 * widthScale, 1.32 * heightScale, 0.76]);
    addMesh(THREE, group, new THREE.BoxGeometry(0.22, 0.12, 0.26), dark, [side * 0.91 * widthScale, 1.18, -0.82]);
    addMesh(THREE, group, new THREE.BoxGeometry(0.10, 0.12, 0.08), chrome, [side * 0.98 * widthScale, 1.17, -0.82]);
    for (const z of [-0.78, 0.82]) {
      addMesh(THREE, group, new THREE.BoxGeometry(0.035, 0.50, 0.035), dark, [side * 0.91 * widthScale, 0.83, z]);
    }
    addMesh(THREE, group, new THREE.BoxGeometry(0.028, 0.44, 0.035), chrome, [side * 0.92 * widthScale, 0.83, 0.0]);
  }
  glass.side = THREE.DoubleSide;
  sideGlassMaterial.side = THREE.DoubleSide;
  const cabin = addPoly(THREE, group, [
    [-0.58 * widthScale, 1.13, -1.42], [0.58 * widthScale, 1.13, -1.42],
    [0.57 * widthScale, 1.52 * heightScale, -0.91], [-0.57 * widthScale, 1.52 * heightScale, -0.91]
  ], glass);
  cabin.castShadow = true;
  addPoly(THREE, group, [
    [-0.56 * widthScale, 1.13, 1.30], [0.56 * widthScale, 1.13, 1.30],
    [0.54 * widthScale, 1.46 * heightScale, 0.87], [-0.54 * widthScale, 1.46 * heightScale, 0.87]
  ], glass);

  // Front fascia, grille, license plates, glassy lamps and sculpted bumpers.
  addMesh(THREE, group, new THREE.BoxGeometry(0.86, 0.20, 0.10), dark, [0, 0.60, -2.09]);
  addMesh(THREE, group, new THREE.BoxGeometry(1.18, 0.13, 0.12), chrome, [0, 0.40, -2.08]);
  addMesh(THREE, group, new THREE.BoxGeometry(0.62, 0.10, 0.035), dark, [0, 0.42, -2.15]);
  addMesh(THREE, group, new THREE.BoxGeometry(0.30, 0.13, 0.07), chrome, [0, 0.48, -2.18]);
  addMesh(THREE, group, new THREE.BoxGeometry(0.32, 0.15, 0.08), dark, [0, 0.40, 2.08]);
  const volumetricBeams = new THREE.Group();
  group.add(volumetricBeams);
  if (headlightBeams) {
    const beamGeometry = new THREE.ConeGeometry(1.32, 7.2, 24, 1, true);
    const beamMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv;
        void main() {
          float edgeFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
          float lengthFade = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
          float beam = edgeFade * lengthFade * 0.062;
          gl_FragColor = vec4(1.0, 0.84, 0.57, beam);
        }`
    });
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(beamGeometry, beamMaterial);
      beam.position.set(side * 0.53, 0.75, -5.55);
      beam.rotation.x = Math.PI / 2;
      beam.renderOrder = 1;
      volumetricBeams.add(beam);

      const headlightSpot = new THREE.SpotLight(0xffe4bf, 1.7, 19, Math.PI / 8, 0.88, 1.8);
      headlightSpot.position.set(side * 0.53, 0.76, -2.05);
      headlightSpot.target.position.set(side * 0.55, 0.18, -15.5);
      headlightSpot.castShadow = false;
      group.add(headlightSpot, headlightSpot.target);
    }
  }
  for (const side of [-1, 1]) {
    addMesh(THREE, group, new THREE.SphereGeometry(0.18, 12, 8), headlamp, [side * 0.55, 0.77, -2.04], [0, 0, 0], [1.0, 0.62, 0.42]);
    addMesh(THREE, group, new THREE.SphereGeometry(0.17, 12, 8), taillamp, [side * 0.54, 0.73, 2.02], [0, 0, 0], [1.0, 0.78, 0.40]);
    addMesh(THREE, group, new THREE.BoxGeometry(0.10, 0.10, 0.045), chrome, [side * 0.51, 0.60, -2.10]);
    addMesh(THREE, group, new THREE.BoxGeometry(0.05, 0.06, 0.06), chrome, [side * 0.68, 0.97, -0.90]);
  }

  const wheelAssemblies = [];
  const wheel = new THREE.TorusGeometry(0.33, 0.12, 16, 36);
  const rim = new THREE.CylinderGeometry(0.235, 0.235, 0.105, 28);
  const hub = new THREE.CylinderGeometry(0.085, 0.085, 0.12, 18);
  const brakeDisc = new THREE.CylinderGeometry(0.255, 0.255, 0.055, 28);
  const spokeMaterial = new THREE.MeshStandardMaterial({ color: 0xc3cccd, metalness: 0.88, roughness: 0.2 });
  for (const side of [-1, 1]) {
    for (const z of [-1.30, 1.30]) {
      const wheelAssembly = new THREE.Group();
      wheelAssembly.position.set(side * 0.87 * widthScale, 0.43, z);
      group.add(wheelAssembly);
      addMesh(THREE, wheelAssembly, wheel, rubber, [0, 0, 0], [0, Math.PI / 2, 0]);
      addMesh(THREE, wheelAssembly, brakeDisc, dark, [side * -0.01, 0, 0], [0, 0, Math.PI / 2]);
      addMesh(THREE, wheelAssembly, rim, chrome, [side * 0.045, 0, 0], [0, 0, Math.PI / 2]);
      const spokeBatch = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.055, 0.27, 0.055), spokeMaterial, 10
      );
      const spokeTransform = new THREE.Object3D();
      for (let spoke = 0; spoke < 10; spoke++) {
        const angle = spoke * Math.PI * 2 / 10;
        spokeTransform.position.set(side * 0.082, Math.sin(angle) * 0.11, Math.cos(angle) * 0.11);
        spokeTransform.rotation.set(angle, 0, 0);
        spokeTransform.updateMatrix();
        spokeBatch.setMatrixAt(spoke, spokeTransform.matrix);
      }
      spokeBatch.instanceMatrix.needsUpdate = true;
      wheelAssembly.add(spokeBatch);
      addMesh(THREE, wheelAssembly, hub, dark, [side * 0.125, 0, 0], [0, 0, Math.PI / 2]);
      wheelAssemblies.push(wheelAssembly);

      // Painted fender lip follows the upper wheel arc.
      const archPoints = [];
      for (let i = 0; i <= 12; i++) {
        const angle = Math.PI * (0.08 + 0.84 * i / 12);
        archPoints.push(new THREE.Vector3(
          side * (0.87 * widthScale + 0.015),
          0.43 + Math.sin(angle) * 0.42,
          z + Math.cos(angle) * 0.42
        ));
      }
      const arch = new THREE.CatmullRomCurve3(archPoints);
      addMesh(THREE, group, new THREE.TubeGeometry(arch, 24, 0.035, 6, false), dark);
    }
  }

  // Subtle shoulder lines, door shut-lines, handles and side skirts catch the grazing light.
  for (const side of [-1, 1]) {
    for (const z of [-0.68, 0.80]) {
      addMesh(THREE, group, new THREE.BoxGeometry(0.025, 0.018, 1.18), chrome, [side * 0.918 * widthScale, 0.95, z]);
    }
    addMesh(THREE, group, new THREE.BoxGeometry(0.10, 0.055, 0.26), chrome, [side * 0.925 * widthScale, 0.92, 0.10]);
    addMesh(THREE, group, new THREE.BoxGeometry(0.12, 0.12, 3.0), dark, [side * 0.88 * widthScale, 0.32, 0]);
  }
  addMesh(THREE, group, new THREE.BoxGeometry(1.15, 0.055, 0.04), chrome, [0, 1.02, 0.05]);
  // A discreet rear deck lip and lower diffuser give the sports-sedan silhouette a finished tail.
  addMesh(THREE, group, new THREE.BoxGeometry(1.25, 0.10, 0.28), paint, [0, 0.89, 1.82]);
  addMesh(THREE, group, new THREE.BoxGeometry(1.18, 0.12, 0.14), dark, [0, 0.32, 2.02]);
  return { group, shell: hull, wheels: wheelAssemblies, volumetricBeams, halfWidth: 1.08 * widthScale, halfLength: 2.18 };
}
