import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function loadRealAvatar(THREE, playerGroup, { onLoad = () => {}, onError = () => {} } = {}) {
  const loader = new GLTFLoader();
  let mixer = null;
  let actions = {};
  let activeAction = null;
  let loaded = false;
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
    normalizedRoot.position.y = -bounds.min.y * scale;
    normalizedRoot.add(model);

    model.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      object.frustumCulled = true;
      if (Array.isArray(object.material)) {
        object.material.forEach(material => { material.needsUpdate = true; });
      } else if (object.material) {
        object.material.needsUpdate = true;
      }
    });

    playerGroup.clear();
    playerGroup.add(normalizedRoot);

    mixer = new THREE.AnimationMixer(model);
    const findClip = (...tokens) => gltf.animations.find(clip => {
      const name = clip.name.toLowerCase();
      return tokens.some(token => name.includes(token));
    });
    const definitions = {
      idle: findClip('man_idle', 'idle'),
      walk: findClip('man_walk', 'walk'),
      run: findClip('man_run', 'run'),
      jump: findClip('man_jump', 'jump'),
      runningJump: findClip('man_runningjump', 'runningjump')
    };

    for (const [name, clip] of Object.entries(definitions)) {
      if (!clip) continue;
      const action = mixer.clipAction(clip);
      if (name === 'jump' || name === 'runningJump') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      actions[name] = action;
    }

    loaded = true;
    setState('idle');
    onLoad({
      height: targetHeight,
      animationCount: gltf.animations.length,
      availableAnimations: Object.keys(actions)
    });
  }, undefined, error => {
    onError(error);
  });

  function setState(state) {
    if (!loaded) return;
    let actionName = state;
    if (state === 'runningJump' && !actions.runningJump) actionName = 'jump';
    const nextAction = actions[actionName] || actions.idle || Object.values(actions)[0];
    if (!nextAction || nextAction === activeAction) return;

    if (activeAction) activeAction.fadeOut(0.16);
    nextAction.reset().fadeIn(0.16).play();
    activeAction = nextAction;
  }

  return {
    get loaded() { return loaded; },
    setState,
    update(deltaSeconds) {
      if (mixer) mixer.update(deltaSeconds);
    }
  };
}
