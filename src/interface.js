export function createInterface({ renderer, player, worldSize = 460 }) {
  const mapPanel = document.querySelector('#map-panel');
  const settingsPanel = document.querySelector('#settings-panel');
  const helpPanel = document.querySelector('#help-panel');
  const mapCanvas = document.querySelector('#mini-map');
  const mapCtx = mapCanvas.getContext('2d');
  const buttons = {
    map: document.querySelector('#btn-map'),
    settings: document.querySelector('#btn-settings'),
    help: document.querySelector('#btn-help'),
    close: [...document.querySelectorAll('[data-close-panel]')]
  };

  function closePanels() {
    [mapPanel, settingsPanel, helpPanel].forEach(panel => panel.classList.remove('open'));
    Object.values(buttons).filter(button => button instanceof HTMLElement && button.dataset.panel).forEach(button => button.setAttribute('aria-expanded', 'false'));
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

  document.querySelector('#quality').addEventListener('change', event => {
    const quality = event.target.value;
    const ratio = quality === 'low' ? 0.85 : quality === 'high' ? 1.25 : 1;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratio));
    renderer.shadowMap.enabled = quality !== 'low';
    renderer.shadowMap.type = THREE_SHADOW_TYPE;
    renderer.shadowMap.needsUpdate = true;
    document.querySelector('#quality-note').textContent =
      quality === 'low' ? 'Prioriza desempenho e reduz sombras.' :
      quality === 'high' ? 'Maior qualidade visual; pode reduzir FPS.' :
      'Equilíbrio recomendado para começar.';
  });

  function drawMap() {
    const w = mapCanvas.width, h = mapCanvas.height;
    const ctx = mapCtx;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#17262b';
    ctx.fillRect(0, 0, w, h);

    const scale = Math.min(w, h) / worldSize;
    const px = x => w / 2 + x * scale;
    const pz = z => h / 2 + z * scale;
    const mallDistrict = { minX: -153, maxX: -17, minZ: -153, maxZ: -17 };

    // Coastline and broad city structure.
    ctx.fillStyle = '#397f91';
    ctx.fillRect(0, 0, w, pz(-200));
    ctx.fillStyle = '#d8c59e';
    ctx.fillRect(0, pz(-185), w, Math.max(3, 7 * scale));

    ctx.fillStyle = '#263a39';
    ctx.fillRect(px(-153), pz(-153), (mallDistrict.maxX - mallDistrict.minX) * scale, (mallDistrict.maxZ - mallDistrict.minZ) * scale);

    // Main avenues.
    ctx.strokeStyle = '#65757a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(px(0), 0); ctx.lineTo(px(0), h);
    ctx.moveTo(0, pz(0)); ctx.lineTo(w, pz(0));
    ctx.stroke();

    // Neighborhood streets follow the same 34 m grid as the 3D world.
    ctx.strokeStyle = '#879496';
    ctx.lineWidth = 3;
    for (let line = -153; line <= 153; line += 34) {
      ctx.beginPath();
      if (line > mallDistrict.minX && line < mallDistrict.maxX) {
        ctx.moveTo(px(line), pz(-220)); ctx.lineTo(px(line), pz(-153));
        ctx.moveTo(px(line), pz(-17)); ctx.lineTo(px(line), pz(220));
      } else {
        ctx.moveTo(px(line), pz(-220)); ctx.lineTo(px(line), pz(220));
      }
      if (line > mallDistrict.minZ && line < mallDistrict.maxZ) {
        ctx.moveTo(px(-220), pz(line)); ctx.lineTo(px(-153), pz(line));
        ctx.moveTo(px(-17), pz(line)); ctx.lineTo(px(220), pz(line));
      } else {
        ctx.moveTo(px(-220), pz(line)); ctx.lineTo(px(220), pz(line));
      }
      ctx.stroke();
    }

    // Reserved shopping superblock, parking and its main building.
    ctx.fillStyle = '#263a39';
    ctx.fillRect(px(-153), pz(-153), (mallDistrict.maxX - mallDistrict.minX) * scale, (mallDistrict.maxZ - mallDistrict.minZ) * scale);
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

    // Park grove and stadium landmarks.
    ctx.fillStyle = '#365b48';
    ctx.fillRect(px(96), pz(-90), 72 * scale, 76 * scale);
    ctx.fillStyle = '#c77868';
    ctx.beginPath();
    ctx.ellipse(px(105), pz(60), 25 * scale, 18 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Small labels keep the schematic useful without pretending it is survey-grade cartography.
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#f0e4c8';
    ctx.fillText('SHOPPING CENTRAL', px(-112), pz(-37));
    ctx.fillStyle = '#d4eadb';
    ctx.fillText('PARQUE', px(98), pz(-96));
    ctx.fillStyle = '#f0c2ad';
    ctx.fillText('ARENA', px(95), pz(89));
    ctx.fillStyle = '#d6e7ed';
    ctx.fillText('LITORAL', px(6), pz(-204));

    // Viaduct corridor.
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
    marker(-74, -65, '#f2c879', 5);
    marker(105, 60, '#e58b75', 5);
    marker(player.position.x, player.position.z, '#b9f3d2', 5);
    ctx.strokeStyle = '#b9f3d2';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(px(player.position.x), pz(player.position.z), 9, 0, Math.PI * 2);
    ctx.stroke();
  }

  function update() {
    if (mapPanel.classList.contains('open')) drawMap();
  }
  return { update, close: closePanels };
}

const THREE_SHADOW_TYPE = 2;
