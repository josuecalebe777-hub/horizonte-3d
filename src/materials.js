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


function smoothStep(edge0, edge1, value) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

/**
 * Builds a seamless asphalt texture set. It deliberately separates:
 * - albedo: aggregate, tire polishing, dark repaired cracks and damp patches;
 * - normal: shallow aggregate relief and fine fissures;
 * - roughness: rough dry asphalt versus smoother wet/tire-polished areas.
 *
 * The generator is pure so its output can be tested without a WebGL context.
 */
export function buildAsphaltMaps({ size = 256, seed = 12, wetness = 0.24 } = {}) {
  if (!Number.isInteger(size) || size < 32 || size > 1024) {
    throw new RangeError('Asphalt texture size must be an integer between 32 and 1024.');
  }
  wetness = clamp01(wetness);
  const albedo = new Uint8Array(size * size * 4);
  const roughness = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const heightMap = new Float32Array(size * size);
  const wetMask = new Float32Array(size * size);
  const color = { r: 0.028, g: 0.034, b: 0.040 };

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const i = y * size + x;
      const macro = fractalNoise(u * 7.0, v * 7.0, seed);
      const aggregate = fractalNoise(u * 46.0, v * 46.0, seed + 19);
      const grain = hash2(x, y, seed + 83) - 0.5;
      const micro = hash2(x * 3, y * 3, seed + 151) - 0.5;

      // Fine tire-polished lanes run continuously along the road's V axis.
      const leftTrack = Math.exp(-Math.pow((u - 0.285) / 0.042, 2));
      const rightTrack = Math.exp(-Math.pow((u - 0.715) / 0.042, 2));
      const tirePolish = Math.min(1, (leftTrack + rightTrack) * 0.72);

      // Soft, irregular damp islands are generated at a lower frequency.
      const dampNoise = fractalNoise(u * 9.0, v * 6.0, seed + 47);
      const dampIsland = smoothStep(0.57, 0.83, dampNoise) * wetness;
      const damp = clamp01(dampIsland + tirePolish * wetness * 0.22);
      wetMask[i] = damp;

      // Dark micro-fissures sit in the valleys of the aggregate field.
      const crackField = fractalNoise(u * 21.0, v * 24.0, seed + 61);
      const crack = Math.pow(clamp01((Math.abs(crackField - 0.5) - 0.385) / 0.115), 5.0);
      heightMap[i] = macro * 0.15 + aggregate * 0.19 + grain * 0.075 + micro * 0.025 - crack * 0.045;

      const aggregateShade = 0.82 + macro * 0.22 + aggregate * 0.28 + grain * 0.14 + micro * 0.04;
      const shade = aggregateShade - crack * 0.42 - damp * 0.34 - tirePolish * 0.065;
      const p = i * 4;
      albedo[p] = linearToSrgb(clamp01(color.r * shade)) * 255;
      albedo[p + 1] = linearToSrgb(clamp01(color.g * shade)) * 255;
      albedo[p + 2] = linearToSrgb(clamp01(color.b * shade)) * 255;
      albedo[p + 3] = 255;

      // Wetness reduces roughness strongly; polished wheel paths sit between wet and dry.
      const roughValue = clamp01(0.96 - damp * 0.80 - tirePolish * 0.12 + (aggregate - 0.5) * 0.08);
      const roughByte = Math.round(roughValue * 255);
      roughness[p] = roughness[p + 1] = roughness[p + 2] = roughByte;
      roughness[p + 3] = 255;
    }
  }

  // Height-derived tangent-space normals, using wrapped samples for seamless tiling.
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const left = heightMap[y * size + ((x + size - 1) % size)];
      const right = heightMap[y * size + ((x + 1) % size)];
      const up = heightMap[((y + size - 1) % size) * size + x];
      const down = heightMap[((y + 1) % size) * size + x];
      let nx = (left - right) * 8.5;
      let ny = (up - down) * 8.5;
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

  return { size, albedo, roughness, normal, wetMask };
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
