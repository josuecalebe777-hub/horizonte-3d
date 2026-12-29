import * as THREE from 'three';
import { createInterface } from './interface.js';
import { makeSurfaceMaterial, makeAsphaltMaterial, tileMaterial } from './materials.js';
import { calculateMovementVector, moveWithAxisSliding, facingYawForMovement } from './movement.mjs';
import { createPlayerCharacter } from './character.mjs';
import { stepJump } from './jump.mjs';
import { resolveAnimationState, jumpStyleAtTakeoff } from './animation-state.mjs';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createArchitecturalBuilding, createVehicle } from './city-assets.mjs';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const canvas = document.querySelector('#world');
const loading = document.querySelector('#loading');
const errorBox = document.querySelector('#error');
const status = document.querySelector('#status');
const welcome = document.querySelector('#welcome');
const startButton = document.querySelector('#start');
const controlsHint = document.querySelector('#controls');
const crosshair = document.querySelector('#crosshair');
let startupStage = 'carregando os módulos do jogo';

try {
  startupStage = 'criando o contexto WebGL2 e o renderer';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.0));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  startupStage = 'criando a cena 3D e o ambiente';
  const scene = new THREE.Scene();

  // Procedural equirectangular sky: used as both the visible backdrop and a
  // lightweight environment source for the PBR materials.
  function createSkyEnvironment() {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const ctx = skyCanvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, skyCanvas.height);
    gradient.addColorStop(0.0, '#4779a1');
    gradient.addColorStop(0.38, '#8eb6c7');
    gradient.addColorStop(0.58, '#d7c8ad');
    gradient.addColorStop(0.72, '#aebbb0');
    gradient.addColorStop(1.0, '#344b50');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, skyCanvas.width, skyCanvas.height);

    const sunGlow = ctx.createRadialGradient(730, 150, 3, 730, 150, 115);
    sunGlow.addColorStop(0, 'rgba(255, 232, 194, 0.62)');
    sunGlow.addColorStop(0.18, 'rgba(255, 220, 178, 0.22)');
    sunGlow.addColorStop(1, 'rgba(255, 220, 178, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(600, 25, 260, 260);

    // Subtle high-altitude haze bands avoid a completely flat sky.
    for (let i = 0; i < 7; i++) {
      const y = 95 + i * 27;
      const haze = ctx.createLinearGradient(0, y, 0, y + 20);
      haze.addColorStop(0, 'rgba(255,255,255,0)');
      haze.addColorStop(0.5, 'rgba(238,240,229,0.055)');
      haze.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, y, skyCanvas.width, 20);
    }

    const texture = new THREE.CanvasTexture(skyCanvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }
  const skyEnvironment = createSkyEnvironment();
  scene.background = skyEnvironment;
  scene.environment = skyEnvironment;
  scene.fog = new THREE.FogExp2(0xa4bec5, 0.0021);

  // Real CC0 1K HDRI: procedural sky remains as fallback while it loads.
  const hdriGenerator = new THREE.PMREMGenerator(renderer);
  hdriGenerator.compileEquirectangularShader();
  let hdriBackground = null;
  new RGBELoader()
    .setDataType(THREE.HalfFloatType)
    .load(
      'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloppenheim_05_puresky_1k.hdr',
      texture => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        const environment = hdriGenerator.fromEquirectangular(texture);
        scene.environment = environment.texture;
        scene.environmentIntensity = 0.85;
        scene.background = texture;
        hdriBackground = texture;
        hdriGenerator.dispose();
      },
      undefined,
      error => {
        console.warn('HDRI não carregado; mantendo o céu procedural.', error);
        hdriGenerator.dispose();
      }
    );

  const camera = new THREE.PerspectiveCamera(64, innerWidth / innerHeight, 0.1, 700);

  // Bloom is opt-in in the Quality preset so integrated GPUs are not forced
  // to run the extra post-processing passes in the default profile.
  startupStage = 'configurando o renderizador e os efeitos gráficos';
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const godRaysPass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uSunUv: { value: new THREE.Vector2(0.72, 0.22) },
      uIntensity: { value: 0 },
      uTint: { value: new THREE.Color(0xffd7a6) }
    },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse;
      uniform vec2 uSunUv;
      uniform float uIntensity;
      uniform vec3 uTint;
      varying vec2 vUv;
      void main() {
        vec4 base = texture2D(tDiffuse, vUv);
        vec2 stepUv = (uSunUv - vUv) * 0.018;
        vec2 sampleUv = vUv;
        float illumination = 0.0;
        float decay = 1.0;
        for (int i = 0; i < 12; i++) {
          sampleUv += stepUv;
          vec3 sampleColor = texture2D(tDiffuse, clamp(sampleUv, vec2(0.002), vec2(0.998))).rgb;
          float brightness = max(max(sampleColor.r, sampleColor.g), sampleColor.b);
          float sunMask = smoothstep(0.72, 1.0, brightness);
          illumination += sunMask * decay;
          decay *= 0.91;
        }
        base.rgb += uTint * (illumination / 12.0) * uIntensity;
        gl_FragColor = base;
      }`
  });
  composer.addPass(godRaysPass);
  const gtaoPass = new GTAOPass(scene, camera, innerWidth, innerHeight);
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.updateGtaoMaterial({ radius: 0.32, distanceExponent: 1.2, thickness: 0.08, scale: 1.0, samples: 8 });
  gtaoPass.blendIntensity = 0.9;
  composer.addPass(gtaoPass);
  const directionalBlurPass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uDirection: { value: new THREE.Vector2(0, 1) },
      uStrength: { value: 0 }
    },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse;
      uniform vec2 uDirection;
      uniform float uStrength;
      varying vec2 vUv;
      void main() {
        vec4 sum = vec4(0.0);
        for (int i = 0; i < 7; i++) {
          float t = (float(i) / 6.0 - 0.5);
          vec2 sampleUv = clamp(vUv + uDirection * uStrength * t, vec2(0.001), vec2(0.999));
          sum += texture2D(tDiffuse, sampleUv);
        }
        gl_FragColor = sum / 7.0;
      }`
  });
  composer.addPass(directionalBlurPass);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(innerWidth, innerHeight),
    0.28,
    0.38,
    0.82
  );
  bloomPass.strength = 0.12;
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
  let activeGraphicsQuality = 'medium';
  gtaoPass.blendIntensity = 0.42;
  
  scene.add(new THREE.HemisphereLight(0xdceeff, 0x59634f, 1.55));
  const sun = new THREE.DirectionalLight(0xffe4c5, 2.35);
  sun.position.set(-90, 130, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -145, right: 145, top: 145, bottom: -145, near: 1, far: 320 });
  sun.shadow.normalBias = 0.035;
  scene.add(sun);

  function hash(x, z) {
    const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function valueNoise(x, z) {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, u), THREE.MathUtils.lerp(c, d, u), v);
  }
  function distanceToStreet(value) {
    let distance = Math.abs(value);
    for (let line = -153; line <= 153; line += 34) {
      distance = Math.min(distance, Math.abs(value - line));
    }
    return distance;
  }
  function terrainHeight(x, z) {
    const relief = (valueNoise(x * 0.025, z * 0.025) - 0.5) * 4.0 +
                   (valueNoise(x * 0.085, z * 0.085) - 0.5) * 1.0;
    const roadMask = Math.min(distanceToStreet(x), distanceToStreet(z));
    const flatten = THREE.MathUtils.smoothstep(roadMask, 7.0, 14.5);
    const inMallPad = x > -153 && x < -17 && z > -153 && z < -17;
    const inParkPad = x > 85 && x < 153 && z > -85 && z < -17;
    const zoneFactor = inMallPad ? 0.025 : inParkPad ? 0.58 : 1;
    return relief * flatten * zoneFactor;
  }

  startupStage = 'gerando o terreno procedural';
  const terrainGeometry = new THREE.PlaneGeometry(460, 460, 150, 150);
  terrainGeometry.rotateX(-Math.PI / 2);
  const terrainPositions = terrainGeometry.attributes.position;
  for (let i = 0; i < terrainPositions.count; i++) {
    const x = terrainPositions.getX(i), z = terrainPositions.getZ(i);
    terrainPositions.setY(i, terrainHeight(x, z));
  }
  terrainGeometry.computeVertexNormals();

  const groundMaterial = makeSurfaceMaterial(THREE, {
    baseColor: 0x829477, seed: 4, scale: 9, roughness: 0.98,
    normalStrength: 2.0, repeat: [24, 24], colorVariation: 0.12
  });
  const terrain = new THREE.Mesh(terrainGeometry, groundMaterial);
  terrain.receiveShadow = true;
  scene.add(terrain);

  const roadMaterial = makeAsphaltMaterial(THREE, {
    seed: 12, wetness: 0.28, repeat: [1, 1]
  });
  const sidewalkMaterial = makeSurfaceMaterial(THREE, {
    baseColor: 0xa7a69e, seed: 27, scale: 10, roughness: 0.94,
    normalStrength: 2.4, colorVariation: 0.12
  });
  const markingMaterial = new THREE.MeshStandardMaterial({ color: 0xe5dbc0, roughness: 0.85 });
  function addRoad(x, z, width, length, rotation = 0) {
    const material = tileMaterial(roadMaterial, width, length, 8);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = rotation;
    mesh.position.set(x, 0.14, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  function addSidewalk(x, z, width, length) {
    const material = tileMaterial(sidewalkMaterial, width, length, 4);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, length), material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.10, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  addRoad(0, 0, 17, 440);
  addRoad(0, 0, 440, 17);

  // Reserved districts keep the shopping complex and public park clear.
  const mallDistrict = { minX: -153, maxX: -17, minZ: -153, maxZ: -17 };
  const parkDistrict = { minX: 85, maxX: 153, minZ: -85, maxZ: -17 };
  const reservedDistricts = [mallDistrict, parkDistrict];
  const gridLines = [];
  for (let line = -153; line <= 153; line += 34) gridLines.push(line);

  function splitStreetSegments(blockedRanges) {
    let segments = [[-220, 220]];
    for (const [blockedStart, blockedEnd] of blockedRanges) {
      const nextSegments = [];
      for (const [start, end] of segments) {
        if (blockedEnd <= start || blockedStart >= end) {
          nextSegments.push([start, end]);
          continue;
        }
        if (blockedStart > start) nextSegments.push([start, Math.min(blockedStart, end)]);
        if (blockedEnd < end) nextSegments.push([Math.max(blockedEnd, start), end]);
      }
      segments = nextSegments;
    }
    return segments
      .filter(([start, end]) => end - start > 2)
      .map(([start, end]) => ({ center: (start + end) / 2, length: end - start, start, end }));
  }
  function getVerticalStreetSegments(line) {
    const blocked = reservedDistricts
      .filter(district => line > district.minX && line < district.maxX)
      .map(district => [district.minZ, district.maxZ]);
    return splitStreetSegments(blocked);
  }
  function getHorizontalStreetSegments(line) {
    const blocked = reservedDistricts
      .filter(district => line > district.minZ && line < district.maxZ)
      .map(district => [district.minX, district.maxX]);
    return splitStreetSegments(blocked);
  }

  function addVerticalStreet(line) {
    for (const segment of getVerticalStreetSegments(line)) {
      addRoad(line, segment.center, 7.5, segment.length);
      addSidewalk(line - 5.1, segment.center, 2.3, segment.length);
      addSidewalk(line + 5.1, segment.center, 2.3, segment.length);
    }
  }
  function addHorizontalStreet(line) {
    for (const segment of getHorizontalStreetSegments(line)) {
      addRoad(segment.center, line, segment.length, 7.5);
      addSidewalk(segment.center, line - 5.1, segment.length, 2.3);
      addSidewalk(segment.center, line + 5.1, segment.length, 2.3);
    }
  }
  for (const line of gridLines) {
    addVerticalStreet(line);
    addHorizontalStreet(line);
  }

  startupStage = 'construindo as ruas, o asfalto e a reflexão da poça';
  // A single deliberately small planar reflector demonstrates the wet-road response
  // without turning the whole city into an expensive mirror.
  const roadPuddle = new Reflector(new THREE.CircleGeometry(1, 40), {
    clipBias: 0.002,
    textureWidth: 256,
    textureHeight: 256,
    color: 0x87989b
  });
  roadPuddle.rotation.x = -Math.PI / 2;
  roadPuddle.scale.set(1.22, 2.55, 1);
  roadPuddle.position.set(3.3, 0.166, -8.4);
  roadPuddle.renderOrder = 2;
  if (roadPuddle.material?.uniforms?.color?.value) {
    roadPuddle.material.uniforms.color.value.set(0x7a9298);
  }
  scene.add(roadPuddle);

  // Fully shaped streetlights: tapered steel pole, curved outreach arm, luminaire shell and diffuser.
  const lampPoleGeometry = new THREE.CylinderGeometry(0.075, 0.13, 4.8, 12);
  const lampBaseGeometry = new THREE.CylinderGeometry(0.20, 0.24, 0.22, 12);
  const lampArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.47, 0),
    new THREE.Vector3(0, 4.72, -0.48),
    new THREE.Vector3(0, 4.65, -1.05),
    new THREE.Vector3(0, 4.48, -1.38)
  ]);
  const lampArmGeometry = new THREE.TubeGeometry(lampArmCurve, 12, 0.055, 7, false);
  const lampBodyGeometry = new THREE.SphereGeometry(0.34, 12, 8);
  const lampDiffuserGeometry = new THREE.SphereGeometry(0.24, 12, 8);
  const lampPoleMaterial = new THREE.MeshStandardMaterial({ color: 0x465154, roughness: 0.62, metalness: 0.62 });
  const lampBaseMaterial = new THREE.MeshStandardMaterial({ color: 0x293338, roughness: 0.72, metalness: 0.68 });
  const lampBodyMaterial = new THREE.MeshStandardMaterial({ color: 0x323c40, roughness: 0.48, metalness: 0.58 });
  const lampDiffuserMaterial = new THREE.MeshStandardMaterial({ color: 0xffe8c4, emissive: 0xffbd72, emissiveIntensity: 1.05, roughness: 0.28 });
  const lampPositions = [];
  const addLamp = (x, z, rotation = 0) => lampPositions.push({ x, z, rotation });

  for (const line of gridLines) {
    const verticalSegments = getVerticalStreetSegments(line);
    const horizontalSegments = getHorizontalStreetSegments(line);
    for (const segment of verticalSegments) {
      let index = 0;
      for (let z = segment.start + 28; z < segment.end - 12; z += 76, index++) {
        const side = index % 2 === 0 ? 1 : -1;
        addLamp(line + side * 5.1, z, side > 0 ? 0 : Math.PI);
      }
    }
    for (const segment of horizontalSegments) {
      let index = 0;
      for (let x = segment.start + 28; x < segment.end - 12; x += 76, index++) {
        const side = index % 2 === 0 ? -1 : 1;
        addLamp(x, line + side * 5.1, side > 0 ? Math.PI / 2 : -Math.PI / 2);
      }
    }
  }

  if (lampPositions.length) {
    const poleBatch = new THREE.InstancedMesh(lampPoleGeometry, lampPoleMaterial, lampPositions.length);
    const baseBatch = new THREE.InstancedMesh(lampBaseGeometry, lampBaseMaterial, lampPositions.length);
    const armBatch = new THREE.InstancedMesh(lampArmGeometry, lampPoleMaterial, lampPositions.length);
    const bodyBatch = new THREE.InstancedMesh(lampBodyGeometry, lampBodyMaterial, lampPositions.length);
    const diffuserBatch = new THREE.InstancedMesh(lampDiffuserGeometry, lampDiffuserMaterial, lampPositions.length);
    const lampTransform = new THREE.Object3D();
    lampPositions.forEach((lamp, index) => {
      lampTransform.position.set(lamp.x, 2.4, lamp.z);
      lampTransform.rotation.set(0, lamp.rotation, 0);
      lampTransform.scale.set(1, 1, 1);
      lampTransform.updateMatrix();
      poleBatch.setMatrixAt(index, lampTransform.matrix);
      lampTransform.position.set(lamp.x, 0.12, lamp.z);
      lampTransform.updateMatrix();
      baseBatch.setMatrixAt(index, lampTransform.matrix);
      lampTransform.position.set(lamp.x, 0, lamp.z);
      lampTransform.updateMatrix();
      armBatch.setMatrixAt(index, lampTransform.matrix);
      lampTransform.position.set(lamp.x, 4.48, lamp.z);
      lampTransform.rotation.set(0, lamp.rotation, 0);
      lampTransform.scale.set(1.0, 0.36, 1.55);
      lampTransform.translateZ(-1.38);
      lampTransform.updateMatrix();
      bodyBatch.setMatrixAt(index, lampTransform.matrix);
      lampTransform.position.set(lamp.x, 4.33, lamp.z);
      lampTransform.rotation.set(0, lamp.rotation, 0);
      lampTransform.scale.set(1.05, 0.24, 1.55);
      lampTransform.translateZ(-1.38);
      lampTransform.updateMatrix();
      diffuserBatch.setMatrixAt(index, lampTransform.matrix);
    });
    for (const batch of [poleBatch, baseBatch, armBatch, bodyBatch, diffuserBatch]) {
      batch.instanceMatrix.needsUpdate = true;
      batch.castShadow = batch === poleBatch || batch === armBatch;
      batch.receiveShadow = true;
    }
    scene.add(poleBatch, baseBatch, armBatch, bodyBatch, diffuserBatch);
  }
  for (let n = -210; n <= 210; n += 18) {
    const dashA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 5), markingMaterial);
    dashA.position.set(0, 0.18, n);
    scene.add(dashA);
    const dashB = new THREE.Mesh(new THREE.BoxGeometry(5, 0.025, 0.16), markingMaterial);
    dashB.position.set(n, 0.18, 0);
    scene.add(dashB);
  }
  // One elevated avenue marks the first viaduct corridor.
  const viaduct = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.9, 104),
    new THREE.MeshStandardMaterial({ color: 0x657278, roughness: 0.82 })
  );
  viaduct.position.set(40, 5.1, 0);
  viaduct.castShadow = true;
  viaduct.receiveShadow = true;
  scene.add(viaduct);
  for (let z = -44; z <= 44; z += 22) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(1.5, 5, 1.5), new THREE.MeshStandardMaterial({ color: 0x9b9f9a, roughness: 0.9 }));
    support.position.set(40, 2.6, z);
    support.castShadow = true;
    scene.add(support);
  }

  startupStage = 'construindo os prédios e as fachadas';
  const palette = [0xc8bba8, 0xb6c5c4, 0xd4c9b7, 0x8e9e9a, 0xd2b99f, 0x9eafb9, 0xded8cc];
  const buildingMaterials = palette.map((color, index) => makeSurfaceMaterial(THREE, {
    baseColor: color, seed: 40 + index, scale: 5, roughness: 0.86,
    normalStrength: 1.7, repeat: [2, 2], colorVariation: 0.07
  }));
  const roofMaterial = makeSurfaceMaterial(THREE, {
    baseColor: 0x4d595a, seed: 83, scale: 11, roughness: 0.94,
    normalStrength: 2.2, colorVariation: 0.1
  });
  const windowMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x31505b, metalness: 0.18, roughness: 0.24, clearcoat: 0.35
  });
  const colliders = [];
  const cameraBlockers = [];
  const windowInstances = [];
  const windowFrameInstances = [];
  const facadeBandInstances = [];
  const windowGeometry = new THREE.BoxGeometry(2.0, 1.05, 0.08);
  function addBuilding(x, z, width, depth, height, variant = 0, includeCollider = true) {
    const base = terrainHeight(x, z);
    const distanceFromCenter = Math.hypot(x, z);
    if (distanceFromCenter < 90) {
      const asset = createArchitecturalBuilding(THREE, {
        x, z, width, depth, height, variant, groundY: base,
        buildingMaterials, roofMaterial, windowMaterial
      });
      scene.add(asset.group);
      cameraBlockers.push(asset.blocker);
      if (includeCollider) colliders.push({ x, z, halfX: width / 2 + 0.18, halfZ: depth / 2 + 0.18 });
      return asset.blocker;
    }

    // Distant silhouettes stay intentionally lean; detailed architecture is streamed into the near field.
    const material = buildingMaterials[Math.abs(variant) % buildingMaterials.length];
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    body.position.set(x, base + height / 2, z);
    body.castShadow = true;
    body.receiveShadow = true;
    scene.add(body);
    cameraBlockers.push(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.25, 0.3, depth + 0.25), roofMaterial);
    roof.position.set(x, base + height + 0.15, z);
    roof.castShadow = true;
    scene.add(roof);
    cameraBlockers.push(roof);
    if (includeCollider) colliders.push({ x, z, halfX: width / 2, halfZ: depth / 2 });
    return body;
  }

  // A repeatable lot grammar keeps each building inside its own block parcel.
  for (let bx = -4; bx <= 4; bx++) {
    for (let bz = -4; bz <= 4; bz++) {
      const blockX = bx * 34, blockZ = bz * 34;
      const reservedForSpecialDistrict = reservedDistricts.some(district =>
        blockX > district.minX && blockX < district.maxX &&
        blockZ > district.minZ && blockZ < district.maxZ
      );
      // The center rows are the two primary avenues (x=0 and z=0).
      // Do not generate building meshes or colliders on top of those roads.
      const mainAvenueCorridor = bx === 0 || bz === 0;
      const centralCivicCore = bx === 0 && bz === 0;
      if (mainAvenueCorridor || reservedForSpecialDistrict || centralCivicCore) continue;

      const pattern = Math.floor(hash(bx + 30, bz + 30) * 3);
      const lots = pattern === 0
        ? [{ x: 0, z: 0, width: 13.5, depth: 14.5 }]
        : pattern === 1
          ? [{ x: -7.2, z: 0, width: 8.4, depth: 11.5 }, { x: 7.2, z: 0, width: 8.4, depth: 11.5 }]
          : [
              { x: -9.0, z: 0, width: 7.2, depth: 10.2 },
              { x: 0, z: 0, width: 7.2, depth: 10.2 },
              { x: 9.0, z: 0, width: 7.2, depth: 10.2 }
            ];

      lots.forEach((lot, index) => {
        const variation = hash(bx * 11 + index, bz * 7 - index);
        const landmarkMidrise = pattern === 0 && variation > 0.76;
        const height = landmarkMidrise
          ? 13.5 + variation * 7.5
          : pattern === 0
            ? 5.8 + variation * 2.7
            : pattern === 1
              ? 5.0 + variation * 3.0
              : 4.2 + variation * 2.3;
        const slightSetback = (hash(bx + index * 3, bz - 9) - 0.5) * 1.2;
        addBuilding(blockX + lot.x + slightSetback, blockZ + lot.z, lot.width, lot.depth, height, bx + bz + index);
      });
    }
  }


  // Repeated facade windows are drawn in one instanced batch instead of thousands of meshes.
  if (windowInstances.length) {
    const windowBatch = new THREE.InstancedMesh(windowGeometry, windowMaterial, windowInstances.length);
    const windowTransform = new THREE.Object3D();
    windowInstances.forEach((item, index) => {
      windowTransform.position.set(item.x, item.y, item.z);
      windowTransform.rotation.set(0, item.ry, 0);
      windowTransform.updateMatrix();
      windowBatch.setMatrixAt(index, windowTransform.matrix);
    });
    windowBatch.count = windowInstances.length;
    windowBatch.instanceMatrix.needsUpdate = true;
    windowBatch.computeBoundingSphere();
    windowBatch.castShadow = false;
    windowBatch.receiveShadow = false;
    scene.add(windowBatch);
  }

  // Facade frames and projecting floor bands are instanced to add depth without
  // creating a separate draw call for every window or architectural detail.
  if (windowFrameInstances.length) {
    const frameGeometry = new THREE.BoxGeometry(2.2, 1.25, 0.11);
    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x58666a, roughness: 0.72 });
    const frames = new THREE.InstancedMesh(frameGeometry, frameMaterial, windowFrameInstances.length);
    const transform = new THREE.Object3D();
    windowFrameInstances.forEach((item, index) => {
      transform.position.set(item.x, item.y, item.z);
      transform.rotation.set(0, item.ry, 0);
      transform.updateMatrix();
      frames.setMatrixAt(index, transform.matrix);
    });
    frames.instanceMatrix.needsUpdate = true;
    frames.castShadow = false;
    scene.add(frames);
  }
  if (facadeBandInstances.length) {
    const bandGeometry = new THREE.BoxGeometry(1, 1, 1);
    const bandMaterial = new THREE.MeshStandardMaterial({ color: 0xd7d0c2, roughness: 0.78 });
    const bands = new THREE.InstancedMesh(bandGeometry, bandMaterial, facadeBandInstances.length);
    const transform = new THREE.Object3D();
    facadeBandInstances.forEach((item, index) => {
      transform.position.set(item.x, item.y, item.z);
      transform.scale.set(item.sx, item.sy, item.sz);
      transform.updateMatrix();
      bands.setMatrixAt(index, transform.matrix);
    });
    bands.instanceMatrix.needsUpdate = true;
    bands.castShadow = true;
    bands.receiveShadow = true;
    scene.add(bands);
  }

  startupStage = 'gerando os carros estacionados e o tráfego';
  // A mixed fleet gives the first neighbourhood a lived-in scale.
  const parkedVehicles = [];
  const parkedCarSpecs = [
    { x: 17, z: -126, rotation: 0, color: 0xd8d9d3, style: 'hatch' },
    { x: 17, z: -82, rotation: 0, color: 0x355b77, style: 'sedan' },
    { x: -17, z: -116, rotation: Math.PI, color: 0x9b3f34, style: 'hatch' },
    { x: -17, z: -68, rotation: Math.PI, color: 0x252c31, style: 'suv' },
    { x: 17, z: 78, rotation: 0, color: 0xb7b9b7, style: 'suv' },
    { x: -17, z: 122, rotation: Math.PI, color: 0x6b8d83, style: 'sedan' },
    { x: -112, z: 17, rotation: Math.PI / 2, color: 0xe0c9a2, style: 'hatch' },
    { x: -66, z: 17, rotation: Math.PI / 2, color: 0x4a5c87, style: 'sedan' },
    { x: 78, z: -17, rotation: -Math.PI / 2, color: 0x913e36, style: 'hatch' },
    { x: 126, z: -17, rotation: -Math.PI / 2, color: 0xd4d2c9, style: 'suv' }
  ];
  for (const spec of parkedCarSpecs) {
    const vehicle = createVehicle(THREE, { color: spec.color, style: spec.style });
    vehicle.group.position.set(spec.x, terrainHeight(spec.x, spec.z) + 0.08, spec.z);
    vehicle.group.rotation.y = spec.rotation;
    scene.add(vehicle.group);
    parkedVehicles.push({ ...spec, vehicle });
    colliders.push({ x: spec.x, z: spec.z, halfX: spec.rotation % Math.PI === 0 ? vehicle.halfWidth : vehicle.halfLength, halfZ: spec.rotation % Math.PI === 0 ? vehicle.halfLength : vehicle.halfWidth });
    cameraBlockers.push(vehicle.shell);
  }

  // A small amount of moving traffic keeps the main avenues from feeling like a static diorama.
  const trafficVehicles = [
    { x: -3.3, z: -104, direction: 1, speed: 3.5, color: 0xb6c0c4, style: 'sedan' },
    { x: 3.3, z: -32, direction: -1, speed: 4.0, color: 0x374d61, style: 'suv' },
    { x: -3.3, z: 62, direction: 1, speed: 3.0, color: 0x9a3c32, style: 'hatch' },
    { x: 3.3, z: 148, direction: -1, speed: 3.7, color: 0xd6d0c5, style: 'sedan' }
  ];
  for (const traffic of trafficVehicles) {
    traffic.vehicle = createVehicle(THREE, { color: traffic.color, style: traffic.style, headlightBeams: true });
    traffic.vehicle.group.position.set(traffic.x, terrainHeight(traffic.x, traffic.z) + 0.08, traffic.z);
    traffic.vehicle.group.rotation.y = traffic.direction > 0 ? Math.PI : 0;
    traffic.sprayTimer = 0;
    traffic.suspensionPhase = traffic.x * 0.17 + traffic.z * 0.013;
    scene.add(traffic.vehicle.group);
  }

  // Reusable wheel-spray particle pool: particles are emitted only as traffic crosses
  // the wet strip, with per-particle velocity, gravity, size and lifetime.
  const sprayCount = 180;
  const sprayPositions = new Float32Array(sprayCount * 3);
  const spraySizes = new Float32Array(sprayCount);
  const sprayAlphas = new Float32Array(sprayCount);
  const sprayParticles = Array.from({ length: sprayCount }, () => ({
    age: 99, life: 0, vx: 0, vy: 0, vz: 0
  }));
  const sprayGeometry = new THREE.BufferGeometry();
  sprayGeometry.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
  sprayGeometry.setAttribute('aSize', new THREE.BufferAttribute(spraySizes, 1));
  sprayGeometry.setAttribute('aAlpha', new THREE.BufferAttribute(sprayAlphas, 1));
  const sprayMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aSize; attribute float aAlpha; varying float vAlpha;
      void main() {
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (260.0 / max(1.0, -mvPosition.z));
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: `varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = 1.0 - smoothstep(0.12, 0.5, d);
        gl_FragColor = vec4(0.72, 0.87, 0.91, vAlpha * soft);
      }`
  });
  const wheelSpray = new THREE.Points(sprayGeometry, sprayMaterial);
  wheelSpray.frustumCulled = false;
  scene.add(wheelSpray);
  let sprayCursor = 0;
  function emitWheelSpray(x, z, direction) {
    for (const side of [-1, 1]) {
      const index = sprayCursor++ % sprayCount;
      const particle = sprayParticles[index];
      const offset = index * 3;
      sprayPositions[offset] = x + side * 0.79;
      sprayPositions[offset + 1] = 0.20 + Math.random() * 0.12;
      sprayPositions[offset + 2] = z - direction * (1.25 + Math.random() * 0.25);
      particle.age = 0;
      particle.life = 0.34 + Math.random() * 0.34;
      particle.vx = side * (0.35 + Math.random() * 0.95);
      particle.vy = 0.85 + Math.random() * 1.45;
      particle.vz = -direction * (0.65 + Math.random() * 1.1);
      spraySizes[index] = 0.06 + Math.random() * 0.11;
      sprayAlphas[index] = 0.78;
    }
  }
  function updateWheelSpray(dt) {
    for (let i = 0; i < sprayCount; i++) {
      const particle = sprayParticles[i];
      if (particle.age > particle.life) continue;
      particle.age += dt;
      const offset = i * 3;
      sprayPositions[offset] += particle.vx * dt;
      sprayPositions[offset + 1] += particle.vy * dt;
      sprayPositions[offset + 2] += particle.vz * dt;
      particle.vy -= 4.3 * dt;
      const fade = Math.max(0, 1 - particle.age / particle.life);
      sprayAlphas[i] = fade * 0.72;
      spraySizes[i] *= 1 + dt * 0.35;
    }
    sprayGeometry.attributes.position.needsUpdate = true;
    sprayGeometry.attributes.aAlpha.needsUpdate = true;
    sprayGeometry.attributes.aSize.needsUpdate = true;
  }

  startupStage = 'construindo o shopping e os pontos de referência';
  // Shopping Central: exterior three-floor massing, glazed bands and parking study.
  const mallX = -74, mallZ = -65, mallBase = terrainHeight(-74, -65);
  const mall = new THREE.Mesh(new THREE.BoxGeometry(70, 15, 46), new THREE.MeshStandardMaterial({ color: 0xbab8ae, roughness: 0.62 }));
  mall.position.set(mallX, mallBase + 7.5, mallZ);
  mall.castShadow = true;
  mall.receiveShadow = true;
  scene.add(mall);
  cameraBlockers.push(mall);
  colliders.push({ x: mallX, z: mallZ, halfX: 35, halfZ: 23 });

  const glassBandMaterial = new THREE.MeshPhysicalMaterial({ color: 0x8eafb7, metalness: 0.12, roughness: 0.2, clearcoat: 0.65 });
  for (let floor = 0; floor < 3; floor++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(70.5, 2.7, 46.5), glassBandMaterial);
    band.position.set(mallX, mallBase + 3.1 + floor * 4.6, mallZ);
    scene.add(band);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(72, 0.42, 48), new THREE.MeshStandardMaterial({ color: 0xd5d2c7, roughness: 0.75 }));
    slab.position.set(mallX, mallBase + 4.55 + floor * 4.6, mallZ);
    slab.castShadow = true;
    scene.add(slab);
  }
  const mallSign = new THREE.Mesh(new THREE.BoxGeometry(22, 1.6, 0.45), new THREE.MeshStandardMaterial({ color: 0xb5e6ce, emissive: 0x29553e, emissiveIntensity: 0.9 }));
  mallSign.position.set(mallX, mallBase + 12.2, mallZ + 23.35);
  scene.add(mallSign);
  const parking = new THREE.Mesh(new THREE.PlaneGeometry(90, 42), new THREE.MeshStandardMaterial({ color: 0x485255, roughness: 0.94 }));
  parking.rotation.x = -Math.PI / 2;
  parking.position.set(mallX, mallBase + 0.12, mallZ - 48);
  parking.receiveShadow = true;
  scene.add(parking);
  for (let x = mallX - 38; x <= mallX + 38; x += 8) {
    for (let z = mallZ - 64; z <= mallZ - 52; z += 5) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 3.5), markingMaterial);
      stripe.position.set(x, mallBase + 0.16, z);
      scene.add(stripe);
    }
  }

  // Stadium-inspired landmark and a green park zone with instanced trees.
  const stadiumBase = terrainHeight(105, 60);
  const stadium = new THREE.Mesh(
    new THREE.CylinderGeometry(22, 25, 9, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xc6c9c4, roughness: 0.72, side: THREE.DoubleSide })
  );
  stadium.scale.z = 0.72;
  stadium.position.set(105, stadiumBase + 4.5, 60);
  stadium.castShadow = true;
  scene.add(stadium);
  const field = new THREE.Mesh(new THREE.CircleGeometry(17, 48), new THREE.MeshStandardMaterial({ color: 0x63845c, roughness: 0.95 }));
  field.rotation.x = -Math.PI / 2;
  field.scale.set(1.25, 0.78, 1);
  field.position.set(105, stadiumBase + 0.1, 60);
  scene.add(field);


  // Two gently conforming pedestrian paths establish a simple park circulation loop.
  function addTerrainPath(centerX, centerZ, width, length) {
    const geometry = new THREE.PlaneGeometry(width, length, 2, 28);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const worldX = centerX + positions.getX(i);
      const worldZ = centerZ + positions.getZ(i);
      positions.setY(i, terrainHeight(worldX, worldZ) + 0.09);
    }
    geometry.computeVertexNormals();
    const material = tileMaterial(sidewalkMaterial, width, length, 4);
    const path = new THREE.Mesh(geometry, material);
    path.position.set(centerX, 0, centerZ);
    path.receiveShadow = true;
    scene.add(path);
  }
  addTerrainPath(119, -51, 2.8, 58);
  addTerrainPath(119, -51, 58, 2.8);

  const trunkGeometry = new THREE.CylinderGeometry(0.18, 0.25, 2.4, 7);
  const crownGeometry = new THREE.SphereGeometry(1.6, 10, 8);
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x66503b, roughness: 0.95 });
  const crownMaterial = new THREE.MeshStandardMaterial({ color: 0x496e4d, roughness: 0.95 });
  const treeCount = 170;
  const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeometry, crownMaterial, treeCount);
  const dummy = new THREE.Object3D();
  let treeIndex = 0;
  for (let i = 0; i < treeCount; i++) {
    const x = 119 + (hash(i, 19) - 0.5) * 54;
    const z = -51 + (hash(i, 83) - 0.5) * 54;
    if (Math.abs(x - 119) < 3.6 || Math.abs(z + 51) < 3.6) continue;
    const y = terrainHeight(x, z);
    dummy.position.set(x, y + 1.2, z);
    dummy.scale.setScalar(0.75 + hash(i, 5) * 0.65);
    dummy.updateMatrix();
    trunks.setMatrixAt(treeIndex, dummy.matrix);
    dummy.position.set(x, y + 3.0, z);
    dummy.scale.setScalar(0.85 + hash(i, 8) * 0.9);
    dummy.updateMatrix();
    crowns.setMatrixAt(treeIndex, dummy.matrix);
    treeIndex++;
    if (treeIndex >= treeCount) break;
  }
  trunks.count = treeIndex;
  crowns.count = treeIndex;
  trunks.castShadow = true;
  crowns.castShadow = true;
  scene.add(trunks, crowns);

  startupStage = 'instanciando árvores e vegetação';
  // Instanced tropical street trees fill the sidewalks around the first avenues.
  // The canopy is split into overlapping leaf masses to avoid the single-sphere look.
  const streetTreeSpots = [];
  for (const line of gridLines) {
    const verticalSegments = getVerticalStreetSegments(line);
    const horizontalSegments = getHorizontalStreetSegments(line);
    if (Math.abs(line) <= 119 && line !== 0) {
      for (const segment of verticalSegments) {
        for (let z = segment.start + 38; z < segment.end - 12; z += 56) {
          for (const side of [-1, 1]) {
            const x = line + side * 5.1;
            if (Math.hypot(x, z) > 145) continue;
            if (lampPositions.some(lamp => Math.abs(lamp.x - x) < 0.8 && Math.abs(lamp.z - z) < 4.0)) continue;
            streetTreeSpots.push({ x, z, scale: 0.78 + hash(line + side, z) * 0.48, seed: streetTreeSpots.length });
          }
        }
      }
      for (const segment of horizontalSegments) {
        for (let x = segment.start + 38; x < segment.end - 12; x += 56) {
          for (const side of [-1, 1]) {
            const z = line + side * 5.1;
            if (Math.hypot(x, z) > 145) continue;
            if (lampPositions.some(lamp => Math.abs(lamp.z - z) < 0.8 && Math.abs(lamp.x - x) < 4.0)) continue;
            streetTreeSpots.push({ x, z, scale: 0.78 + hash(x, line + side) * 0.48, seed: streetTreeSpots.length });
          }
        }
      }
    }
  }
  const streetTrunkGeometry = new THREE.CylinderGeometry(0.12, 0.19, 2.8, 9);
  const leafGeometryA = new THREE.SphereGeometry(1.0, 12, 9);
  const leafGeometryB = new THREE.SphereGeometry(0.82, 10, 8);
  const leafGeometryC = new THREE.SphereGeometry(0.68, 10, 8);
  const streetTrunkMaterial = new THREE.MeshStandardMaterial({ color: 0x72513b, roughness: 0.94 });
  const streetLeafMaterial = new THREE.MeshStandardMaterial({ color: 0x47724b, roughness: 0.96 });
  const streetTrunks = new THREE.InstancedMesh(streetTrunkGeometry, streetTrunkMaterial, streetTreeSpots.length);
  const streetLeavesA = new THREE.InstancedMesh(leafGeometryA, streetLeafMaterial, streetTreeSpots.length);
  const streetLeavesB = new THREE.InstancedMesh(leafGeometryB, streetLeafMaterial, streetTreeSpots.length);
  const streetLeavesC = new THREE.InstancedMesh(leafGeometryC, streetLeafMaterial, streetTreeSpots.length);
  const foliageDummy = new THREE.Object3D();
  streetTreeSpots.forEach((tree, index) => {
    const ground = terrainHeight(tree.x, tree.z);
    const scale = tree.scale;
    foliageDummy.position.set(tree.x, ground + 1.38 * scale, tree.z);
    foliageDummy.scale.set(scale, scale, scale);
    foliageDummy.updateMatrix();
    streetTrunks.setMatrixAt(index, foliageDummy.matrix);
    foliageDummy.position.set(tree.x, ground + 3.12 * scale, tree.z);
    foliageDummy.scale.set(1.15 * scale, 1.05 * scale, 1.10 * scale);
    foliageDummy.updateMatrix();
    streetLeavesA.setMatrixAt(index, foliageDummy.matrix);
    foliageDummy.position.set(tree.x - 0.62 * scale, ground + 2.85 * scale, tree.z + 0.20 * scale);
    foliageDummy.scale.set(0.78 * scale, 0.80 * scale, 0.82 * scale);
    foliageDummy.updateMatrix();
    streetLeavesB.setMatrixAt(index, foliageDummy.matrix);
    foliageDummy.position.set(tree.x + 0.58 * scale, ground + 2.92 * scale, tree.z - 0.20 * scale);
    foliageDummy.scale.set(0.72 * scale, 0.74 * scale, 0.76 * scale);
    foliageDummy.updateMatrix();
    streetLeavesC.setMatrixAt(index, foliageDummy.matrix);
    const leafColor = new THREE.Color().setHSL(0.27 + hash(tree.seed, 4) * 0.055, 0.30 + hash(tree.seed, 7) * 0.18, 0.26 + hash(tree.seed, 9) * 0.13);
    streetLeavesA.setColorAt(index, leafColor);
    streetLeavesB.setColorAt(index, leafColor.clone().multiplyScalar(0.88));
    streetLeavesC.setColorAt(index, leafColor.clone().multiplyScalar(1.08));
    colliders.push({ x: tree.x, z: tree.z, halfX: 0.34, halfZ: 0.34 });
  });
  for (const batch of [streetTrunks, streetLeavesA, streetLeavesB, streetLeavesC]) {
    batch.instanceMatrix.needsUpdate = true;
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    batch.castShadow = batch !== streetLeavesB && batch !== streetLeavesC;
    batch.receiveShadow = true;
  }
  if (streetTreeSpots.length) scene.add(streetTrunks, streetLeavesA, streetLeavesB, streetLeavesC);

  startupStage = 'criando a praia, o mar e os materiais costeiros';
  // Coastal materials and a subdivided water surface with gentle, animated wind waves.
  const sandMaterial = makeSurfaceMaterial(THREE, {
    baseColor: 0xd7c29a, seed: 91, scale: 8, roughness: 0.98,
    normalStrength: 1.2, repeat: [18, 4], colorVariation: 0.09
  });
  const sand = new THREE.Mesh(new THREE.PlaneGeometry(460, 30), sandMaterial);
  sand.rotation.x = -Math.PI / 2;
  sand.position.set(0, -0.7, -185);
  sand.receiveShadow = true;
  scene.add(sand);

  const seaGeometry = new THREE.PlaneGeometry(460, 100, 96, 32);
  seaGeometry.rotateX(-Math.PI / 2);
  const seaPositions = seaGeometry.attributes.position;
  const seaRestPositions = new Float32Array(seaPositions.array);
  const seaMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x4e9eae, roughness: 0.2, metalness: 0.06,
    clearcoat: 0.92, clearcoatRoughness: 0.16,
    envMapIntensity: 0.8
  });
  seaMaterial.onBeforeCompile = shader => {
    shader.uniforms.uOceanTime = { value: 0 };
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vOceanWorldPosition;'
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvOceanWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec3 vOceanWorldPosition;\nuniform float uOceanTime;'
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `float oceanFacing = max(dot(normalize(normal), normalize(vViewPosition)), 0.0);
       float oceanFresnel = pow(1.0 - oceanFacing, 3.0);
       float ripple = sin(vOceanWorldPosition.x * 0.11 + uOceanTime * 1.7) *
                      sin(vOceanWorldPosition.z * 0.19 - uOceanTime * 1.25);
       float crest = smoothstep(0.58, 0.92, ripple);
       float shoreWave = abs(vOceanWorldPosition.z + 200.0 +
                          sin(vOceanWorldPosition.x * 0.055 + uOceanTime * 0.8) * 0.72);
       float shoreFoam = 1.0 - smoothstep(0.18, 2.0, shoreWave);
       float sunGlitter = pow(max(0.0, ripple * 0.5 + 0.5), 12.0);
       gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.23, 0.46, 0.53), oceanFresnel * 0.28);
       gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.70, 0.84, 0.80), shoreFoam * 0.62);
       gl_FragColor.rgb += vec3(0.17, 0.22, 0.20) * (crest * 0.11 + sunGlitter * 0.075);
       #include <tonemapping_fragment>`
    );
    seaMaterial.userData.oceanUniforms = shader.uniforms;
  };
  seaMaterial.customProgramCacheKey = () => 'horizonte-ocean-fresnel-foam-v1';
  const sea = new THREE.Mesh(seaGeometry, seaMaterial);
  sea.position.set(0, -1.1, -250);
  sea.receiveShadow = true;
  scene.add(sea);

  // A restrained foam edge separates wet sand from the first water line.
  const shoreFoam = new THREE.Mesh(
    new THREE.PlaneGeometry(460, 1.1),
    new THREE.MeshBasicMaterial({ color: 0xc7e1d9, transparent: true, opacity: 0.34, depthWrite: false })
  );
  shoreFoam.rotation.x = -Math.PI / 2;
  shoreFoam.position.set(0, -0.93, -200.1);
  scene.add(shoreFoam);

  const duneMaterial = makeSurfaceMaterial(THREE, {
    baseColor: 0x718968, seed: 114, scale: 6, roughness: 0.98,
    normalStrength: 2.0, repeat: [4, 3], colorVariation: 0.13
  });
  const dune = new THREE.Mesh(new THREE.SphereGeometry(25, 48, 28), duneMaterial);
  dune.scale.set(1.35, 0.95, 0.7);
  dune.position.set(152, 7, -184);
  dune.castShadow = true;
  dune.receiveShadow = true;
  scene.add(dune);

  startupStage = 'criando o personagem do jogador';
  // Original in-project character is the active player model.
  // Its face, eyes and chest details point along local -Z, matching the movement yaw.
  // Keep external GLBs out of the player root until their forward axis is visually validated.
  const avatar = createPlayerCharacter(THREE);
  const player = avatar.group;
  player.scale.setScalar(0.72); // about 1.78 m tall at the current procedural proportions
  scene.add(player);
  status.textContent = 'PERSONAGEM ORIGINAL · RIG PROCEDURAL';
  // Spawn on the crossing of the two main avenues so every cardinal direction starts on a clear street.
  player.position.set(0, terrainHeight(0, 0), 0);
  startupStage = 'configurando a interface, controles e câmera';
  const gameInterface = createInterface({
    renderer,
    player,
    onQualityChange: quality => {
      activeGraphicsQuality = quality;
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(innerWidth, innerHeight);
      bloomPass.strength = quality === 'high' ? 0.32 : quality === 'medium' ? 0.12 : 0;
      godRaysPass.uniforms.uIntensity.value = quality === 'high' ? 0.065 : 0;
      for (const traffic of trafficVehicles) traffic.vehicle.volumetricBeams.visible = quality !== 'low';
      bloomPass.radius = quality === 'high' ? 0.42 : 0.25;
      gtaoPass.blendIntensity = quality === 'high' ? 0.86 : quality === 'medium' ? 0.42 : 0;
      directionalBlurPass.uniforms.uStrength.value = 0;
    }
  });

  const keys = new Set();
  let yaw = 0, pitch = 0.10, started = false, pointerLocked = false, walkTime = 0;
  let jumpQueued = false;
  let verticalVelocity = 0;
  let grounded = true;
  let avatarAnimationState = 'idle';
  let jumpAnimationStyle = 'walk';
  let cameraDistance = 6.2;
  const baseMouseSensitivity = 0.0009;
  const target = new THREE.Vector3(), desiredCamera = new THREE.Vector3();
  const cameraRaycaster = new THREE.Raycaster();
  const cameraDirection = new THREE.Vector3();
  const cameraOffset = new THREE.Vector3();

  function requestMouseLock() {
    if (!started || document.querySelector('.game-panel.open')) return;
    if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
  }
  startButton.addEventListener('click', () => {
    started = true;
    welcome.classList.add('hidden');
    requestMouseLock();
  });
  canvas.addEventListener('click', requestMouseLock);
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
    if (!pointerLocked) {
      keys.clear();
      jumpQueued = false;
    }
    if (started) {
      controlsHint.classList.toggle('visible', !pointerLocked);
      crosshair.classList.toggle('visible', pointerLocked);
      status.textContent = pointerLocked ? 'CÂMERA ATIVA · ESC LIBERA O MOUSE' : 'CURSOR LIVRE · CLIQUE NO MUNDO PARA VOLTAR';
    }
  });
  canvas.addEventListener('wheel', event => {
    if (!started || document.querySelector('.game-panel.open')) return;
    cameraDistance = THREE.MathUtils.clamp(cameraDistance + Math.sign(event.deltaY) * 0.45, 3.6, 10.5);
    event.preventDefault();
  }, { passive: false });
  // Pointer movement is handled independently from keyboard movement.
  // Pointer Events continue reporting relative motion while the canvas owns pointer lock.
  document.addEventListener('pointermove', event => {
    if (!pointerLocked || !started || document.querySelector('.game-panel.open')) return;
    const input = gameInterface.getInputOptions();
    const sensitivity = baseMouseSensitivity * input.sensitivity;
    yaw += event.movementX * sensitivity;
    const verticalDirection = input.invertY ? -1 : 1;
    pitch = THREE.MathUtils.clamp(
      pitch + event.movementY * sensitivity * verticalDirection,
      -0.42,
      0.68
    );
  });
  document.addEventListener('keydown', event => {
    if (event.code === 'Escape') {
      if (document.querySelector('.game-panel.open')) gameInterface.close();
      return;
    }
    if (!started || !pointerLocked || document.querySelector('.game-panel.open')) return;
    const bindings = gameInterface.getBindings();
    if (event.code === bindings.jump) {
      if (!event.repeat && grounded) jumpQueued = true;
      event.preventDefault();
      return;
    }
    if (Object.values(bindings).includes(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    }
  });
  document.addEventListener('keyup', event => {
    if (keys.delete(event.code)) event.preventDefault();
  });
  const clearPressedKeys = () => keys.clear();
  window.addEventListener('blur', clearPressedKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearPressedKeys();
  });
  document.addEventListener('pointerlockerror', () => {
    status.textContent = 'NÃO FOI POSSÍVEL ATIVAR O MOUSE';
    controlsHint.classList.add('visible');
  });
  document.addEventListener('contextmenu', event => event.preventDefault());
  function collides(x, z) {
    return colliders.some(c => Math.abs(x - c.x) < c.halfX + 0.62 && Math.abs(z - c.z) < c.halfZ + 0.62);
  }

  let lastTime = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - lastTime) / 1000, 0.04);
    lastTime = now;

    const waveTime = now * 0.00035;
    for (let i = 0; i < seaPositions.count; i++) {
      const index = i * 3;
      const x = seaRestPositions[index];
      const z = seaRestPositions[index + 2];
      const waveA = Math.sin(x * 0.026 + waveTime * 2.0) * 0.075;
      const waveB = Math.sin(z * 0.092 - waveTime * 1.35 + x * 0.009) * 0.035;
      const waveC = Math.sin((x + z) * 0.018 + waveTime * 0.8) * 0.025;
      seaPositions.array[index + 1] = seaRestPositions[index + 1] + waveA + waveB + waveC;
    }
    seaPositions.needsUpdate = true;
    seaGeometry.computeVertexNormals();
    shoreFoam.position.x = Math.sin(waveTime * 0.42) * 0.28;
    if (seaMaterial.userData.oceanUniforms?.uOceanTime) {
      seaMaterial.userData.oceanUniforms.uOceanTime.value = waveTime;
    }

    for (const traffic of trafficVehicles) {
      traffic.z += traffic.speed * traffic.direction * dt;
      if (traffic.z > 215) traffic.z = -215;
      if (traffic.z < -215) traffic.z = 215;
      const suspension = Math.sin(now * 0.006 + traffic.suspensionPhase) * 0.009;
      const targetY = terrainHeight(traffic.x, traffic.z) + 0.08 + suspension;
      traffic.vehicle.group.position.y = THREE.MathUtils.damp(traffic.vehicle.group.position.y, targetY, 13, dt);
      traffic.vehicle.group.position.x = THREE.MathUtils.damp(traffic.vehicle.group.position.x, traffic.x, 13, dt);
      const targetYaw = traffic.direction > 0 ? Math.PI : 0;
      traffic.vehicle.group.rotation.y = THREE.MathUtils.damp(traffic.vehicle.group.rotation.y, targetYaw, 10, dt);
      traffic.vehicle.group.rotation.z = Math.sin(now * 0.003 + traffic.suspensionPhase) * 0.0025;
      for (const wheel of traffic.vehicle.wheels) {
        wheel.rotation.x += dt * traffic.speed / 0.45 * (traffic.direction > 0 ? -1 : 1);
      }
      traffic.sprayTimer -= dt;
      if (Math.abs(traffic.z + 8.4) < 3.9 && traffic.sprayTimer <= 0) {
        emitWheelSpray(traffic.x, traffic.z, traffic.direction);
        traffic.sprayTimer = 0.045;
      }
    }
    updateWheelSpray(dt);

    let moving = false;
    let sprinting = false;
    const gameplayActive = started && !document.querySelector('.game-panel.open');

    if (gameplayActive) {
      if (pointerLocked) {
        const bindings = gameInterface.getBindings();
        const direction = calculateMovementVector(keys, bindings, yaw);
        sprinting = keys.has(bindings.sprint);
        const speed = sprinting ? 9.2 : 5.1;
        const movement = moveWithAxisSliding(
          player.position,
          direction,
          speed * dt,
          collides
        );
        moving = movement.moved;

        player.position.x = movement.x;
        player.position.z = movement.z;
        if (moving) {
          player.rotation.y = facingYawForMovement(movement.dx, movement.dz);
          walkTime += Math.hypot(movement.dx, movement.dz);
        }
      }

      // Jump physics runs even when no direction key is being held.
      const groundY = terrainHeight(player.position.x, player.position.z);
      const jumpStep = stepJump(
        { y: player.position.y, velocity: verticalVelocity, grounded },
        jumpQueued,
        groundY,
        dt
      );
      if (jumpStep.started) {
        // Choose the take-off animation from the buttons held at the instant of jump.
        jumpAnimationStyle = jumpStyleAtTakeoff({ moving, sprinting });
      }
      player.position.y = jumpStep.y;
      verticalVelocity = jumpStep.velocity;
      grounded = jumpStep.grounded;
      jumpQueued = false;

      const nextAnimationState = resolveAnimationState({
        grounded,
        moving,
        sprinting,
        jumpStyle: jumpAnimationStyle
      });
      avatarAnimationState = nextAnimationState;
      avatar.updateAnimation({
        state: avatarAnimationState,
        distanceTravelled: walkTime,
        time: now * 0.001
      });
    }

    target.set(player.position.x, player.position.y + 1.55, player.position.z);
    const distance = cameraDistance;
    const horizontal = Math.cos(pitch) * distance;
    desiredCamera.set(
      target.x - Math.sin(yaw) * horizontal,
      target.y + 1.65 + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * horizontal
    );

    // Keep the third-person camera outside walls and building volumes.
    cameraOffset.copy(desiredCamera).sub(target);
    const desiredDistance = cameraOffset.length();
    cameraDirection.copy(cameraOffset).normalize();
    cameraRaycaster.set(target, cameraDirection);
    cameraRaycaster.near = 0.25;
    cameraRaycaster.far = desiredDistance;
    const cameraHits = cameraRaycaster.intersectObjects(cameraBlockers, false);
    if (cameraHits.length) {
      const safeDistance = Math.max(1.45, cameraHits[0].distance - 0.35);
      desiredCamera.copy(target).addScaledVector(cameraDirection, safeDistance);
    }

    camera.position.lerp(desiredCamera, 1 - Math.exp(-15 * dt));
    camera.lookAt(target);
    gameInterface.update();
    // AO and a restrained emissive bloom are part of the balanced preset too.
    // Directional screen blur is reserved for the quality preset and only when a car is close.
    camera.updateMatrixWorld();
    const projectedSun = sun.position.clone().project(camera);
    const sunVisible = projectedSun.z > -1 && projectedSun.z < 1 &&
      Math.abs(projectedSun.x) < 1.2 && Math.abs(projectedSun.y) < 1.2;
    godRaysPass.uniforms.uSunUv.value.set(
      THREE.MathUtils.clamp(projectedSun.x * 0.5 + 0.5, 0, 1),
      THREE.MathUtils.clamp(projectedSun.y * 0.5 + 0.5, 0, 1)
    );
    godRaysPass.uniforms.uIntensity.value =
      activeGraphicsQuality === 'high' && sunVisible ? 0.065 : 0;
    let nearestTraffic = null;
    let nearestTrafficDistance = Infinity;
    for (const traffic of trafficVehicles) {
      const distance = player.position.distanceTo(traffic.vehicle.group.position);
      const screenPosition = traffic.vehicle.group.position.clone().project(camera);
      const visible = screenPosition.z > -1 && screenPosition.z < 1 &&
        Math.abs(screenPosition.x) < 1.15 && Math.abs(screenPosition.y) < 1.15;
      if (visible && distance < nearestTrafficDistance) {
        nearestTraffic = traffic;
        nearestTrafficDistance = distance;
      }
    }
    if (nearestTraffic && activeGraphicsQuality === 'high') {
      const viewVelocity = new THREE.Vector3(0, 0, nearestTraffic.direction)
        .transformDirection(camera.matrixWorldInverse);
      const length = Math.hypot(viewVelocity.x, viewVelocity.y) || 1;
      directionalBlurPass.uniforms.uDirection.value.set(viewVelocity.x / length, -viewVelocity.y / length);
      directionalBlurPass.uniforms.uStrength.value = THREE.MathUtils.clamp(nearestTraffic.speed * 0.00028, 0.0004, 0.0024);
    } else {
      directionalBlurPass.uniforms.uStrength.value = 0;
    }
    if (activeGraphicsQuality === 'low') renderer.render(scene, camera);
    else composer.render();
  }
  startupStage = 'preparando o primeiro quadro 3D';
  requestAnimationFrame(animate);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    gtaoPass.setSize(innerWidth, innerHeight);
  });
  status.textContent = 'MUNDO 3D CARREGADO';
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 700);
} catch (error) {
  console.error(error);
  loading.classList.add('done');
  errorBox.hidden = false;
  const message = error?.message || String(error);
  const stack = typeof error?.stack === 'string' ? error.stack.split('\\n').slice(0, 7).join('\\n') : '';
  errorBox.textContent = `Não foi possível iniciar o 3D.\\nEtapa: ${startupStage}\\nErro: ${message}${stack ? `\\n\\nDetalhes técnicos:\\n${stack}` : ''}`;
}