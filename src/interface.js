const DEFAULT_BINDINGS = Object.freeze({
  forward: 'KeyW',
  backward: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  jump: 'Space'
});

const BINDING_LABELS = {
  forward: 'Avançar',
  backward: 'Recuar',
  left: 'Esquerda',
  right: 'Direita',
  sprint: 'Correr',
  jump: 'Pular'
};

function keyLabel(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const labels = {
    ShiftLeft: 'SHIFT ESQ.', ShiftRight: 'SHIFT DIR.',
    ControlLeft: 'CTRL ESQ.', ControlRight: 'CTRL DIR.',
    AltLeft: 'ALT ESQ.', AltRight: 'ALT DIR.',
    Space: 'ESPAÇO', ArrowUp: '↑', ArrowDown: '↓',
    ArrowLeft: '←', ArrowRight: '→'
  };
  return labels[code] || code;
}

export function createInterface({ renderer, player, onQualityChange = () => {}, worldSize = 460 }) {
  const mapPanel = document.querySelector('#map-panel');
  const settingsPanel = document.querySelector('#settings-panel');
  const helpPanel = document.querySelector('#help-panel');
  const mapCanvas = document.querySelector('#mini-map');
  const mapCtx = mapCanvas.getContext('2d');
  const mapZoomOut = document.querySelector('#map-zoom-out');
  const mapZoomIn = document.querySelector('#map-zoom-in');
  const mapCenterButton = document.querySelector('#map-center');
  const sensitivityInput = document.querySelector('#mouse-sensitivity');
  const sensitivityValue = document.querySelector('#mouse-sensitivity-value');
  const invertYInput = document.querySelector('#invert-mouse-y');
  const bindingStatus = document.querySelector('#binding-status');
  const buttons = {
    map: document.querySelector('#btn-map'),
    settings: document.querySelector('#btn-settings'),
    help: document.querySelector('#btn-help'),
    close: [...document.querySelectorAll('[data-close-panel]')]
  };

  let bindings = { ...DEFAULT_BINDINGS };
  let captureAction = null;
  let captureButton = null;
  let sensitivity = 1;
  let invertY = false;
  let mapZoom = 1;
  let mapCenterX = 0;
  let mapCenterZ = 0;

  try {
    const saved = JSON.parse(localStorage.getItem('horizonte-input-settings-v2') || 'null');
    if (saved && typeof saved === 'object') {
      if (saved.bindings && typeof saved.bindings === 'object') {
        const actions = Object.keys(DEFAULT_BINDINGS);
        const codes = actions.map(action => saved.bindings[action]);
        const validCode = code => typeof code === 'string' &&
          /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Space)$/.test(code);
        // Ignore stale or duplicated saved mappings instead of letting two
        // actions compete for the same physical key.
        if (codes.every(validCode) && new Set(codes).size === actions.length) {
          bindings = Object.fromEntries(actions.map((action, index) => [action, codes[index]]));
        }
      }
      if (Number.isFinite(saved.sensitivity)) sensitivity = Math.min(2, Math.max(0.5, saved.sensitivity));
      invertY = saved.invertY === true;
    }
  } catch {
    // Settings remain usable when browser storage is unavailable.
  }

  function saveSettings() {
    try {
      localStorage.setItem('horizonte-input-settings-v2', JSON.stringify({ bindings, sensitivity, invertY }));
    } catch {
      bindingStatus.textContent = 'Preferências ativas apenas nesta sessão.';
    }
  }

  function renderBindings() {
    for (const action of Object.keys(BINDING_LABELS)) {
      const button = document.querySelector(`[data-bind-key="${action}"]`);
      const helpLabel = document.querySelector(`#help-${action}`);
      if (button) button.textContent = keyLabel(bindings[action]);
      if (helpLabel) helpLabel.textContent = keyLabel(bindings[action]);
    }
  }

  function stopCapture(message = '') {
    captureAction = null;
    if (captureButton) {
      const action = captureButton.dataset.bindKey;
      captureButton.textContent = keyLabel(bindings[action]);
      captureButton.classList.remove('capturing');
      captureButton = null;
    }
    if (message) bindingStatus.textContent = message;
  }

  document.querySelectorAll('[data-bind-key]').forEach(button => {
    button.addEventListener('click', () => {
      stopCapture();
      captureAction = button.dataset.bindKey;
      captureButton = button;
      button.textContent = 'PRESSIONE…';
      button.classList.add('capturing');
      bindingStatus.textContent = `Escolha uma tecla para: ${BINDING_LABELS[captureAction].toLowerCase()}.`;
    });
  });

  document.addEventListener('keydown', event => {
    if (!captureAction) return;
    if (event.code === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      stopCapture('Alteração cancelada.');
      return;
    }
    const allowed = /^(Key[A-Z]|Digit[0-9]|Arrow(Up|Down|Left|Right)|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|Space)$/.test(event.code);
    if (!allowed) {
      event.preventDefault();
      event.stopImmediatePropagation();
      bindingStatus.textContent = 'Escolha uma letra, número, seta, modificador ou espaço.';
      return;
    }
    const conflict = Object.entries(bindings).find(([action, code]) => action !== captureAction && code === event.code);
    if (conflict) {
      event.preventDefault();
      event.stopImmediatePropagation();
      bindingStatus.textContent = `Essa tecla já está atribuída a “${BINDING_LABELS[conflict[0]]}”.`;
      return;
    }
    bindings[captureAction] = event.code;
    stopCapture(`${BINDING_LABELS[captureAction]} atualizado para ${keyLabel(event.code)}.`);
    renderBindings();
    saveSettings();
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);

  document.querySelector('#reset-bindings').addEventListener('click', () => {
    stopCapture();
    bindings = { ...DEFAULT_BINDINGS };
    renderBindings();
    saveSettings();
    bindingStatus.textContent = 'Controles padrão restaurados.';
  });

  sensitivityInput.value = String(sensitivity);
  invertYInput.checked = invertY;
  function renderSensitivity() {
    sensitivityValue.textContent = `${sensitivity.toFixed(1).replace('.', ',')}×`;
  }
  sensitivityInput.addEventListener('input', () => {
    sensitivity = Number(sensitivityInput.value);
    renderSensitivity();
    saveSettings();
  });
  invertYInput.addEventListener('change', () => {
    invertY = invertYInput.checked;
    saveSettings();
  });
  renderSensitivity();
  renderBindings();

  function closePanels() {
    [mapPanel, settingsPanel, helpPanel].forEach(panel => panel.classList.remove('open'));
    [buttons.map, buttons.settings, buttons.help].forEach(button => button.setAttribute('aria-expanded', 'false'));
    stopCapture();
  }
  function togglePanel(panel, button) {
    const shouldOpen = !panel.classList.contains('open');
    closePanels();
    if (shouldOpen) {
      panel.classList.add('open');
      button.setAttribute('aria-expanded', 'true');
    }
  }
  buttons.map.addEventListener('click', () => togglePanel(mapPanel, buttons.map));
  buttons.settings.addEventListener('click', () => togglePanel(settingsPanel, buttons.settings));
  buttons.help.addEventListener('click', () => togglePanel(helpPanel, buttons.help));
  buttons.close.forEach(button => button.addEventListener('click', closePanels));

  mapZoomOut.addEventListener('click', () => { mapZoom = Math.max(0.7, mapZoom - 0.2); drawMap(); });
  mapZoomIn.addEventListener('click', () => { mapZoom = Math.min(2.4, mapZoom + 0.2); drawMap(); });
  mapCenterButton.addEventListener('click', () => {
    mapCenterX = player.position.x;
    mapCenterZ = player.position.z;
    drawMap();
  });

  document.querySelector('#quality').addEventListener('change', event => {
    const quality = event.target.value;
    const ratios = { low: 0.8, medium: 1.0, high: 1.2 };
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratios[quality]));
    renderer.shadowMap.enabled = quality !== 'low';
    renderer.shadowMap.type = THREE_SHADOW_TYPE;
    renderer.shadowMap.needsUpdate = true;
    onQualityChange(quality);
    document.querySelector('#quality-note').textContent =
      quality === 'low' ? 'Prioriza desempenho, reduz a resolução e desativa sombras dinâmicas.' :
      quality === 'high' ? 'Bloom emissivo, maior resolução e sombras; exige mais da GPU.' :
      'Equilíbrio recomendado para começar.';
  });

  function drawMap() {
    const w = mapCanvas.width, h = mapCanvas.height;
    const ctx = mapCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#17262b';
    ctx.fillRect(0, 0, w, h);

    const scale = Math.min(w, h) / worldSize * mapZoom;
    const px = x => w / 2 + (x - mapCenterX) * scale;
    const pz = z => h / 2 + (z - mapCenterZ) * scale;
    const mallDistrict = { minX: -153, maxX: -17, minZ: -153, maxZ: -17 };
    const parkDistrict = { minX: 85, maxX: 153, minZ: -85, maxZ: -17 };
    const reservedDistricts = [mallDistrict, parkDistrict];

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.fillStyle = '#397f91';
    ctx.fillRect(0, 0, w, pz(-200));
    ctx.fillStyle = '#d8c59e';
    ctx.fillRect(0, pz(-185), w, Math.max(3, 7 * scale));
    ctx.fillStyle = '#263a39';
    ctx.fillRect(px(mallDistrict.minX), pz(mallDistrict.minZ),
      (mallDistrict.maxX - mallDistrict.minX) * scale, (mallDistrict.maxZ - mallDistrict.minZ) * scale);
    ctx.fillStyle = '#234233';
    ctx.fillRect(px(parkDistrict.minX), pz(parkDistrict.minZ),
      (parkDistrict.maxX - parkDistrict.minX) * scale, (parkDistrict.maxZ - parkDistrict.minZ) * scale);

    ctx.strokeStyle = '#65757a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(px(0), 0); ctx.lineTo(px(0), h);
    ctx.moveTo(0, pz(0)); ctx.lineTo(w, pz(0));
    ctx.stroke();

    ctx.strokeStyle = '#879496';
    ctx.lineWidth = 3;
    function splitMapSegments(blockedRanges) {
      let segments = [[-220, 220]];
      for (const [blockedStart, blockedEnd] of blockedRanges) {
        const next = [];
        for (const [start, end] of segments) {
          if (blockedEnd <= start || blockedStart >= end) {
            next.push([start, end]);
            continue;
          }
          if (blockedStart > start) next.push([start, Math.min(blockedStart, end)]);
          if (blockedEnd < end) next.push([Math.max(blockedEnd, start), end]);
        }
        segments = next;
      }
      return segments;
    }
    for (let line = -153; line <= 153; line += 34) {
      const verticalBlocked = reservedDistricts
        .filter(district => line > district.minX && line < district.maxX)
        .map(district => [district.minZ, district.maxZ]);
      const horizontalBlocked = reservedDistricts
        .filter(district => line > district.minZ && line < district.maxZ)
        .map(district => [district.minX, district.maxX]);
      ctx.beginPath();
      for (const [start, end] of splitMapSegments(verticalBlocked)) {
        ctx.moveTo(px(line), pz(start)); ctx.lineTo(px(line), pz(end));
      }
      for (const [start, end] of splitMapSegments(horizontalBlocked)) {
        ctx.moveTo(px(start), pz(line)); ctx.lineTo(px(end), pz(line));
      }
      ctx.stroke();
    }

    // Shopping lot and marked parking bays.
    ctx.fillStyle = '#414e50';
    ctx.fillRect(px(-119), pz(-134), 90 * scale, 42 * scale);
    ctx.strokeStyle = '#d9d1b9';
    ctx.lineWidth = 1;
    for (let x = -112; x <= -34; x += 8) {
      ctx.beginPath();
      ctx.moveTo(px(x), pz(-131)); ctx.lineTo(px(x), pz(-127));
      ctx.moveTo(px(x), pz(-121)); ctx.lineTo(px(x), pz(-117));
      ctx.stroke();
    }
    ctx.fillStyle = '#b9a88f';
    ctx.fillRect(px(-109), pz(-88), 70 * scale, 46 * scale);
    ctx.strokeStyle = '#e2d3b8';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(px(-109), pz(-88), 70 * scale, 46 * scale);

    ctx.fillStyle = '#365b48';
    ctx.fillRect(px(92), pz(-78), 54 * scale, 54 * scale);
    ctx.fillStyle = '#c77868';
    ctx.beginPath();
    ctx.ellipse(px(105), pz(60), 25 * scale, 18 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#f0e4c8';
    ctx.fillText('SHOPPING', px(-112), pz(-37));
    ctx.fillStyle = '#d4eadb';
    ctx.fillText('PARQUE', px(91), pz(-80));
    ctx.fillStyle = '#f0c2ad';
    ctx.fillText('ARENA', px(95), pz(89));
    ctx.fillStyle = '#d6e7ed';
    ctx.fillText('LITORAL', px(6), pz(-204));

    ctx.strokeStyle = '#b5c2bd';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px(40), pz(-52)); ctx.lineTo(px(40), pz(52));
    ctx.stroke();

    const marker = (x, z, color, radius = 4) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px(x), pz(z), radius, 0, Math.PI * 2);
      ctx.fill();
    };
    marker(105, 60, '#e58b75', 5);
    marker(player.position.x, player.position.z, '#b9f3d2', 5);
    ctx.save();
    ctx.translate(px(player.position.x), pz(player.position.z));
    ctx.rotate(-player.rotation.y);
    ctx.fillStyle = '#b9f3d2';
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.lineTo(6, 7); ctx.lineTo(0, 4); ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#b9f3d2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px(player.position.x), pz(player.position.z), 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function update() {
    if (mapPanel.classList.contains('open')) drawMap();
  }
  return {
    update,
    close: closePanels,
    getBindings: () => ({ ...bindings }),
    getInputOptions: () => ({ sensitivity, invertY })
  };
}

const THREE_SHADOW_TYPE = 2;
