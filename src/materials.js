import { buildAsphaltMaps } from './asphalt-maps.mjs';

function hash2(x, y, seed) {
  const value = Math.sin((x + seed * 17.13) * 127.1 + (y - seed * 9.71) * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function smoothNoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  const top = a + (b - a) * u;
  const bottom = c + (d - c) * u;
  return top + (bottom - top) * v;
}

function fractalNoise(x, y, seed) {
  let value = 0;
  let amplitude = 0.58;
  let frequency = 1;
  let total = 0;
  for (let octave = 0; octave < 4; octave++) {
    value += smoothNoise(x * frequency, y * frequency, seed + octave * 13) * amplitude;
    total += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return value / total;
}

function linearToSrgb(value) {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function makeTexture(THREE, bytes, size, colorSpace = THREE.NoColorSpace) {
  const texture = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a lightweight procedural PBR surface (albedo, normal and roughness).
 * Textures are generated once on the CPU and uploaded as compact 128px maps.
 */
export function makeSurfaceMaterial(THREE, {
  baseColor = 0x858585,
  seed = 1,
  scale = 7,
  roughness = 0.88,
  metalness = 0,
  normalStrength = 3.0,
  repeat = [1, 1],
  colorVariation = 0.14
} = {}) {
  const size = 128;
  const color = new THREE.Color(baseColor);
  const albedo = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const n = fractalNoise((x / size) * scale, (y / size) * scale, seed);
      const grain = hash2(x, y, seed + 71) - 0.5;
      heights[i] = n * 0.82 + grain * 0.18;

      const shade = 1 - colorVariation * 0.5 + n * colorVariation + grain * 0.035;
      const p = i * 4;
      albedo[p] = linearToSrgb(color.r * shade) * 255;
      albedo[p + 1] = linearToSrgb(color.g * shade) * 255;
      albedo[p + 2] = linearToSrgb(color.b * shade) * 255;
      albedo[p + 3] = 255;

      const roughValue = Math.max(0, Math.min(255, (roughness + (n - 0.5) * 0.12) * 255));
      rough[p] = rough[p + 1] = rough[p + 2] = roughValue;
      rough[p + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = heights[y * size + ((x + size - 1) % size)];
      const right = heights[y * size + ((x + 1) % size)];
      const up = heights[((y + size - 1) % size) * size + x];
      const down = heights[((y + 1) % size) * size + x];

      let nx = (left - right) * normalStrength;
      let ny = (up - down) * normalStrength;
      let nz = 1;
      const invLength = 1 / Math.hypot(nx, ny, nz);
      nx *= invLength;
      ny *= invLength;
      nz *= invLength;

      const p = (y * size + x) * 4;
      normal[p] = (nx * 0.5 + 0.5) * 255;
      normal[p + 1] = (ny * 0.5 + 0.5) * 255;
      normal[p + 2] = (nz * 0.5 + 0.5) * 255;
      normal[p + 3] = 255;
    }
  }

  const map = makeTexture(THREE, albedo, size, THREE.SRGBColorSpace);
  const normalMap = makeTexture(THREE, normal, size);
  const roughnessMap = makeTexture(THREE, rough, size);
  for (const texture of [map, normalMap, roughnessMap]) texture.repeat.set(repeat[0], repeat[1]);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    normalMap,
    roughnessMap,
    roughness,
    metalness,
    normalScale: new THREE.Vector2(0.22, 0.22)
  });
  material.userData.proceduralSurface = true;
  return material;
}

export function tileMaterial(baseMaterial, width, length, tileSize = 8) {
  const material = baseMaterial.clone();
  for (const key of ['map', 'normalMap', 'roughnessMap']) {
    if (!material[key]) continue;
    material[key] = material[key].clone();
    material[key].repeat.set(Math.max(1, width / tileSize), Math.max(1, length / tileSize));
    material[key].needsUpdate = true;
  }
  return material;
}



export function makeAsphaltMaterial(THREE, { seed = 12, wetness = 0.24, repeat = [1, 1] } = {}) {
  const maps = buildAsphaltMaps({ size: 256, seed, wetness });
  const map = makeTexture(THREE, maps.albedo, maps.size, THREE.SRGBColorSpace);
  const normalMap = makeTexture(THREE, maps.normal, maps.size);
  const roughnessMap = makeTexture(THREE, maps.roughness, maps.size);
  for (const texture of [map, normalMap, roughnessMap]) texture.repeat.set(repeat[0], repeat[1]);

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    normalMap,
    roughnessMap,
    roughness: 0.94,
    metalness: 0.035,
    normalScale: new THREE.Vector2(0.62, 0.62)
  });
  material.userData.proceduralSurface = true;
  material.userData.surfaceType = 'asphalt';
  material.userData.wetness = wetness;
  return material;
}

const automotiveMapCache = new WeakMap();

function getAutomotiveMaps(THREE) {
  if (automotiveMapCache.has(THREE)) return automotiveMapCache.get(THREE);
  const size = 128;
  const heights = new Float32Array(size * size);
  const roughness = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const flake = hash2(x, y, 509);
      const brushed = smoothNoise(x / size * 13, y / size * 13, 523);
      heights[i] = (flake - 0.5) * 0.035 + (brushed - 0.5) * 0.012;
      const value = Math.round((0.20 + flake * 0.11 + brushed * 0.035) * 255);
      const p = i * 4;
      roughness[p] = roughness[p + 1] = roughness[p + 2] = value;
      roughness[p + 3] = 255;
    }
  }
  const normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = heights[y * size + ((x + size - 1) % size)];
      const right = heights[y * size + ((x + 1) % size)];
      const up = heights[((y + size - 1) % size) * size + x];
      const down = heights[((y + 1) % size) * size + x];
      let nx = (left - right) * 2.0;
      let ny = (up - down) * 2.0;
      let nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const p = (y * size + x) * 4;
      normal[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normal[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normal[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normal[p + 3] = 255;
    }
  }
  const maps = {
    normalMap: makeTexture(THREE, normal, size),
    roughnessMap: makeTexture(THREE, roughness, size)
  };
  maps.normalMap.repeat.set(3, 3);
  maps.roughnessMap.repeat.set(3, 3);
  automotiveMapCache.set(THREE, maps);
  return maps;
}

/** Automotive clear-coat paint with fine metallic flake and orange-peel micro-normal. */
export function makeAutomotivePaintMaterial(THREE, color = 0xb9c2c3) {
  const maps = getAutomotiveMaps(THREE);
  const material = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.68,
    roughness: 0.24,
    roughnessMap: maps.roughnessMap,
    normalMap: maps.normalMap,
    normalScale: new THREE.Vector2(0.10, 0.10),
    clearcoat: 1.0,
    clearcoatRoughness: 0.11,
    envMapIntensity: 1.18
  });
  material.userData.automotivePaint = true;
  return material;
}
