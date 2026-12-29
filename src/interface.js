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
    ctx.fillStyle = '#17262b'; ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w, h) / worldSize;
    const px = x => w / 2 + x * scale;
    const pz = z => h / 2 + z * scale;
    ctx.strokeStyle = '#536268'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), h); ctx.moveTo(0, pz(0)); ctx.lineTo(w, pz(0)); ctx.stroke();
    ctx.strokeStyle = '#78888a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px(0), 0); ctx.lineTo(px(0), h); ctx.moveTo(0, pz(0)); ctx.lineTo(w, pz(0)); ctx.stroke();
    ctx.strokeStyle = '#a4b0ad'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px(40), pz(-52)); ctx.lineTo(px(40), pz(52)); ctx.stroke();
    ctx.fillStyle = '#b8a88f'; ctx.fillRect(px(-109), pz(-86), 70, 46);
    ctx.fillStyle = '#b6d8c4'; ctx.fillRect(px(82), pz(83), 46, 40);
    ctx.fillStyle = '#4a8c9a'; ctx.fillRect(0, 0, w, pz(-200));
    ctx.fillStyle = '#e7d5ad'; ctx.fillRect(0, pz(-185), w, 7);
    const marker = (x, z, color, radius = 4) => {
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px(x), pz(z), radius, 0, Math.PI * 2); ctx.fill();
    };
    marker(-74, -65, '#f2c879', 5); marker(105, 60, '#e58b75', 5);
    marker(player.position.x, player.position.z, '#b9f3d2', 5);
    ctx.strokeStyle = '#b9f3d2'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px(player.position.x), pz(player.position.z), 9, 0, Math.PI * 2); ctx.stroke();
  }

  function update() {
    if (mapPanel.classList.contains('open')) drawMap();
  }
  return { update, close: closePanels };
}

const THREE_SHADOW_TYPE = 2;
