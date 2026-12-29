import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const CLIP_SUFFIXES = Object.freeze({
  idle: ['man_idle', 'man_standing'],
  walk: ['man_walk'],
  run: ['man_run'],
  jump: ['man_jump'],
  runningJump: ['man_runningjump']
});

function findAuthoredClip(clips, suffixes) {
  return clips.find(clip => {
    const name = clip.name.toLowerCase().split('|').pop();
    return suffixes.some(suffix => name === suffix);
  });
}

function materialSlot(name = '') {
  const key = name.toLowerCase();
  if (key.includes('shirt')) return 'shirt';
  if (key.includes('pants')) return 'pants';
  if (key.includes('shoes')) return 'shoes';
  if (key.includes('socks')) return 'socks';
  if (key.includes('hair')) return 'hair';
  if (key.includes('skin')) return 'skin';
  if (key.includes('eyes')) return 'eyes';
  return null;
}

export function loadRealAvatar(THREE, playerGroup, { onLoad = () => {}, onError = () => {} } = {}) {
  const loader = new GLTFLoader();
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let loaded = false;
  const bonesByName = new Map();
  const materialsBySlot = new Map();
  const modelUrl = new URL('../assets/characters/quaternius-man.glb', import.meta.url).href;

  loader.load(modelUrl, gltf => {
    const model = gltf.scene;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const targetHeight = 1.78;
    const scale = size.y > 0 ? targetHeight / size.y : 1;

    const normalizedRoot = new THREE.Group();
    normalizedRoot.name = 'QuaterniusManRoot';
    normalizedRoot.scale.setScalar(scale);
    // Quaternius' GLB faces +Z; Horizonte uses -Z as the character's forward axis.
    // Rotate only the imported model so the procedural fallback keeps its own -Z facing.
    normalizedRoot.rotation.y = Math.PI;
    normalizedRoot.position.y = -bounds.min.y * scale;
    normalizedRoot.add(model);

    model.traverse(object => {
      if (object.isBone) bonesByName.set(object.name.toLowerCase(), object);
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      object.frustumCulled = true;

      const wasArray = Array.isArray(object.material);
      const clonedMaterials = (wasArray ? object.material : [object.material]).map(material => {
        const instance = material.clone();
        instance.needsUpdate = true;
        const slot = materialSlot(instance.name);
        if (slot) {
          if (!materialsBySlot.has(slot)) materialsBySlot.set(slot, []);
          materialsBySlot.get(slot).push(instance);
        }
        return instance;
      });
      object.material = wasArray ? clonedMaterials : clonedMaterials[0];
    });

    playerGroup.clear();
    playerGroup.add(normalizedRoot);

    mixer = new THREE.AnimationMixer(model);
    const definitions = Object.fromEntries(
      Object.entries(CLIP_SUFFIXES).map(([state, suffixes]) => [
        state,
        findAuthoredClip(gltf.animations, suffixes)
      ])
    );

    for (const [state, clip] of Object.entries(definitions)) {
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      if (state === 'jump' || state === 'runningJump') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      actions[state] = action;
    }

    loaded = true;
    setState('idle');
    onLoad({
      height: targetHeight,
      animationCount: gltf.animations.length,
      availableAnimations: Object.keys(actions),
      materialSlots: [...materialsBySlot.keys()],
      boneCount: bonesByName.size
    });
  }, undefined, error => {
    onError(error);
  });

  function setState(state, { movementSpeed = 0, jumpDuration = 0 } = {}) {
    if (!loaded) return;
    const actionName = state === 'runningJump' && !actions.runningJump ? 'jump' : state;
    const nextAction = actions[actionName] || actions.idle || Object.values(actions)[0];
    if (!nextAction || nextAction === activeAction) return;

    if (activeAction) activeAction.fadeOut(0.12);
    nextAction.reset();

    if (state === 'jump' || state === 'runningJump') {
      const duration = Math.max(0.1, jumpDuration || 0.82);
      nextAction.setEffectiveTimeScale(nextAction.getClip().duration / duration);
    } else if (state === 'walk') {
      // The authored walk clip is deliberately looped faster to match the
      // current world-space travel speed and reduce foot sliding.
      nextAction.setEffectiveTimeScale(THREE.MathUtils.clamp((movementSpeed / 5.1) * 1.9, 1.6, 2.25));
    } else if (state === 'run') {
      nextAction.setEffectiveTimeScale(THREE.MathUtils.clamp((movementSpeed / 9.2) * 2.0, 1.7, 2.35));
    } else {
      nextAction.setEffectiveTimeScale(1);
    }

    nextAction.fadeIn(0.12).play();
    activeAction = nextAction;
  }

  function setColors(colors = {}) {
    for (const [slot, value] of Object.entries(colors)) {
      const materials = materialsBySlot.get(slot);
      if (!materials || typeof value !== 'string') continue;
      materials.forEach(material => {
        material.color.set(value);
        material.needsUpdate = true;
      });
    }
  }

  function attachAccessory(object, boneName = 'Head') {
    const bone = bonesByName.get(String(boneName).toLowerCase());
    if (!bone || !object?.isObject3D) return false;
    bone.add(object);
    return true;
  }

  return {
    get loaded() { return loaded; },
    setState,
    setColors,
    attachAccessory,
    getCustomizationInfo() {
      return {
        colorSlots: [...materialsBySlot.keys()],
        attachmentBones: [...bonesByName.keys()]
      };
    },
    update(deltaSeconds) {
      if (mixer) mixer.update(deltaSeconds);
    }
  };
}
