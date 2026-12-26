'use strict';
(() => {
  const el = id => document.getElementById(id);
  const surface = el('planet'), ctx = surface.getContext('2d');
  const dialog = document.querySelector('dialog');
  const size = Orbit.size;
  const seed = el('seed'), water = el('water'), angle = el('angle');
  const palettes = Object.keys(Orbit.presets);
  const pad = p => p.toString(16).padStart(8,'0').toUpperCase();
  let model, palette, longitude, last = 0, pending, frozen = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const settings = () => ({palette, water:Number(water.value), clouds:el('clouds').checked, rings:el('rings').checked});
  const name = () => seed.value.trim() || 'Nacre';
  const picture = (m, config, phase, transparent) => new ImageData(Orbit.frame(m, config, phase, transparent),size,size);

  function recipe() {
    const s = settings();
    return '#' + new URLSearchParams({seed:name(),palette:s.palette,water:s.water,
      clouds:+s.clouds,rings:+s.rings,angle:Math.floor(longitude)}).toString();
  }
  function draw() {
    ctx.putImageData(picture(model, settings(), longitude/360, false),0,0);
    angle.value = Math.floor(longitude);
    el('deg').textContent = Math.floor(longitude)+'°';
  }
  function updateWorld() {
    const text = name();
    el('title').textContent = text;
    el('number').textContent = pad(Orbit.seedNumber(text));
    surface.setAttribute('aria-label', text + ', ' + palette + ' planet');
    model = Orbit.world(text);
    draw();
  }
  function refresh() {
    el('level').textContent = water.value + '%';
    el('selected').textContent = palette;
    for (const button of el('palettes').children) {
      button.setAttribute('aria-pressed',String(button.title===palette));
    }
    surface.setAttribute('aria-label',name()+', '+palette+' planet');
    draw();
  }
  function read() {
    const params = new URLSearchParams(location.hash.slice(1));
    seed.value = (params.get('seed') || 'Nacre').slice(0,64);
    palette = palettes.includes(params.get('palette')) ? params.get('palette') : 'lagoon';
    water.value = params.get('water') || '51';
    el('clouds').checked = params.get('clouds') !== '0';
    el('rings').checked = params.get('rings') !== '0';
    longitude = Math.min(359, Math.max(0, parseInt(params.get('angle'),10) || 0));
    if (params.has('angle')) paused(true);
    updateWorld();
    refresh();
  }
  function paused(value) {
    frozen = value;
    el('play').textContent = frozen ? '▶' : 'Ⅱ';
    el('play').setAttribute('aria-label', frozen ? 'Play rotation' : 'Pause rotation');
    last = 0;
  }
  function tick(t) {
    if (!frozen && t-last>=80) {
      longitude = (longitude + (last ? Math.min(t-last,240) * 0.012 : 0)) % 360;
      last = t;
      draw();
    }
    requestAnimationFrame(tick);
  }
  function shuffle() {
    const pick = a => a[Math.floor(Math.random()*a.length)];
    seed.value = pick(['Astra','Myro','Vela','Nox','Kora','Yan','Orr','Sona','Rin','Neva']) + '-' +
                 (10 + Math.floor(Math.random()*990));
    palette = pick(palettes);
    water.value = 42 + Math.floor(Math.random()*18);
    el('rings').checked = Math.random() > 0.37;
    longitude = 0;
    updateWorld(); refresh();
  }
  for (const key of palettes) {
    const button = document.createElement('button');
    const colors = Orbit.presets[key];
    button.title = key;
    button.setAttribute('aria-label',key);
    button.style.background = 'linear-gradient(125deg,'+colors[1]+' 32%,'+colors[3]+' 32% 65%,'+colors[5]+' 65%)';
    button.onclick = () => { palette = key; refresh(); };
    el('palettes').append(button);
  }

  // Фиксируем настройки в начале экспорта. Редактирование не меняет готовящиеся кадры.
  async function save(sheet) {
    const current = model, config = settings(), clear = el('clear').checked;
    const id = pad(Orbit.seedNumber(name())), phase = longitude/360;
    const out = document.createElement('canvas');
    out.width = size*6; out.height = size*(sheet ? 4 : 6);
    const g = out.getContext('2d');
    el('sheet').disabled = el('save').disabled = true;
    try {
      if (sheet) {
        for (let i=0; i<24; i++) {
          g.putImageData(picture(current,config,(phase+i/24)%1,clear), i%6*size, Math.floor(i/6)*size);
          if (i%4 === 3) {
            el('status').textContent = 'Rendering ' + (i+1) + ' / 24';
            await new Promise(resolve=>requestAnimationFrame(resolve));
          }
        }
      } else {
        const temp = document.createElement('canvas');
        temp.width = temp.height = size;
        temp.getContext('2d').putImageData(picture(current,config,phase,clear),0,0);
        g.imageSmoothingEnabled=false;
        g.drawImage(temp,0,0,out.width,out.height);
      }
      const blob = await new Promise(resolve=>out.toBlob(resolve));
      if (!blob) throw new Error('Empty image');
      const link = document.createElement('a');
      link.download = 'orbit-' + id + (sheet ? '-sheet' : '') + '.png';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      el('status').textContent = sheet ? '6 x 4 frames, 192 x 192 px each.' : 'PNG ready.';
    } catch {
      el('status').textContent = 'Export failed. Try another browser.';
    } finally { el('sheet').disabled = el('save').disabled = false; }
  }

  seed.oninput = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(updateWorld);
  };
  angle.oninput = () => { paused(true); longitude = Number(angle.value); draw(); };
  water.oninput = el('rings').onchange = el('clouds').onchange = refresh;
  el('play').onclick = () => paused(!frozen);
  el('random').onclick = shuffle;
  el('sheet').onclick = () => save(true);
  el('save').onclick = () => save(false);
  el('copy').onclick = async () => {
    const value = recipe();
    try {
      await navigator.clipboard.writeText(value);
      el('status').textContent = 'Recipe copied. Paste after the page address.';
    } catch {
      el('recipe').value = value;
      dialog.showModal();
      el('recipe').select();
    }
  };
  paused(frozen);
  window.addEventListener('hashchange',read);
  read();
  requestAnimationFrame(tick);
})();
