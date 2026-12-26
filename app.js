'use strict';
(() => {
  const el=id=>document.getElementById(id);
  const surface=el('planet'), ctx=surface.getContext('2d');
  const dialog=document.querySelector('dialog'), stars=el('stars');
  const seed=el('seed'), water=el('water'), angle=el('angle'), sun=el('sun');
  const palettes=Object.keys(Orbit.presets);
  const pad=x=>x.toString(16).padStart(8,'0').toUpperCase();
  const levelNames={lagoon:'Sea level',ember:'Lava level',iris:'Band color',polar:'Ice coverage',dune:'Sand depth'};
  let model, palette, longitude, last=0, frozen=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let drag, notice, job, timer, pending=false, saving=false;
  const settings=()=>({palette,water:+water.value,sun:+sun.value,
    clouds:el('clouds').checked,rings:el('rings').checked,pixel:el('pixel').checked});
  const name=()=>seed.value.trim()||'Nacre';
  const picture=(m,s,phase,clear,n)=>new ImageData(Orbit.frame(m,s,phase,clear,n),n,n);
  const resolution=s=>s.pixel?Orbit.size:576;

  function message(text) {
    clearTimeout(notice);
    el('status').hidden=false;
    el('status').textContent=text;
    notice=setTimeout(()=>{el('status').hidden=true;},3100);
  }
  function buttons(){
    el('sheet').disabled=el('save').disabled=pending||saving;
    el('copy').disabled=pending;
  }
  function slider(input) {
    input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
  }
  function recipe() {
    const s=settings();
    return '#'+new URLSearchParams({seed:name(),palette:s.palette,water:s.water,
      clouds:+s.clouds,rings:+s.rings,sun:s.sun,pixel:+s.pixel,angle:+longitude.toFixed(3)%360}).toString();
  }
  function draw() {
    if(!model)return;
    const s=settings(),n=resolution(s);
    if(surface.width!==n)surface.width=surface.height=n;
    ctx.putImageData(picture(model,s,longitude/360,true,n),0,0);
    angle.value=Math.floor(longitude);
    slider(angle);
    el('deg').textContent=Math.floor(longitude)+'°';
  }
  function drawSky() {
    if(!model)return;
    const k=Math.min(1.5,1600/Math.max(1,stars.clientWidth));
    const w=stars.width=Math.max(1,Math.round(stars.clientWidth*k));
    const h=stars.height=Math.max(1,Math.round(stars.clientHeight*k));
    stars.getContext('2d').putImageData(new ImageData(Orbit.sky(model,w,h),w,h),0,0);
  }
  function refresh() {
    el('level').textContent=water.value+'%';
    el('levelLabel').textContent=levelNames[palette];
    el('selected').textContent=palette;
    el('sunValue').textContent=sun.value+'°';
    slider(water);slider(sun);
    for(const button of el('palettes').children)button.setAttribute('aria-pressed',String(button.title===palette));
    surface.classList.toggle('plain',!el('rings').checked);
    surface.classList.toggle('pixel',el('pixel').checked);
    surface.setAttribute('aria-label',name()+', '+palette+'. Drag to rotate or use the arrow keys.');
    draw();
  }

  // Быстрый предварительный кадр показываем сразу. Атлас полной детализации
  // готовит фоновый поток из того же файла, включая запуск из локального HTML.
  function updateWorld() {
    clearTimeout(timer);
    job?.terminate();
    const text=name();
    el('title').textContent=el('title').title=text;
    el('number').textContent=pad(Orbit.seedNumber(text));
    pending=true;buttons();
    model=Orbit.world(text,{preview:true});
    refresh();
    drawSky();
    const final=Orbit.world(text);
    function finish(fields) {
      job?.terminate();job=null;
      final.fields=fields;
      model=final;
      refresh();
      pending=false;buttons();
    }
    let url;
    try {
      const code=createOrbit.toString()+'\nself.onmessage=e=>{const f=createOrbit().terrain(e.data.name,e.data.w);self.postMessage(f,Object.values(f).map(a=>a.buffer))}';
      url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      const active=job=new Worker(url);
      active.onmessage=e=>{if(job===active)finish(e.data);};
      active.onerror=e=>{e.preventDefault();if(job===active)finish(null);};
      active.postMessage({name:text,w:final.w});
    } catch { finish(null); }
    finally { if(url)URL.revokeObjectURL(url); }
  }
  function read() {
    el('status').hidden=true;
    const params=new URLSearchParams(location.hash.slice(1));
    seed.value=(params.get('seed')||'Nacre').slice(0,64);
    palette=palettes.includes(params.get('palette'))?params.get('palette'):'lagoon';
    water.value=params.get('water')||'51';
    sun.value=params.get('sun')||'67';
    el('clouds').checked=params.get('clouds')!=='0';
    el('rings').checked=params.get('rings')!=='0';
    el('pixel').checked=params.get('pixel')==='1';
    longitude=Math.min(359.999,Math.max(0,parseFloat(params.get('angle'))||0));
    if(params.has('angle'))paused(true);
    updateWorld();
  }
  function paused(value) {
    frozen=value;
    el('play').classList.toggle('playing',!value);
    el('play').setAttribute('aria-label',value?'Play rotation':'Pause rotation');
    last=0;
  }
  function tick(t) {
    if(!frozen&&!document.hidden&&t-last>=40) {
      longitude=(longitude+(last?Math.min(t-last,240)*.012:0))%360;
      last=t;
      draw();
    }
    requestAnimationFrame(tick);
  }
  function shuffle() {
    const pick=a=>a[Math.floor(Math.random()*a.length)];
    seed.value=pick(['Astra','Myro','Vela','Nox','Kora','Yan','Orr','Sona','Rin','Neva'])+'-'+(10+Math.floor(Math.random()*990));
    palette=pick(palettes);
    water.value=42+Math.floor(Math.random()*18);
    el('rings').checked=Math.random()>.37;
    longitude=0;
    updateWorld();
  }

  // Миниатюры используют те же материалы и свет, что и крупный план.
  const sample=Orbit.world('Nacre',{preview:true});
  for(const key of palettes) {
    const button=document.createElement('button');
    button.title=key;button.setAttribute('aria-label',key);
    const icon=document.createElement('canvas');
    icon.width=icon.height=96;
    icon.getContext('2d').putImageData(picture(sample,{palette:key,water:51,clouds:true,rings:false,sun:43},0,true,96),0,0);
    button.append(icon);button.onclick=()=>{palette=key;refresh();};
    el('palettes').append(button);
  }

  // Конфигурация и атлас принадлежат конкретному экспорту. Перемена настроек
  // во время подготовки листа не подменит кадры новой планетой.
  async function save(sheet) {
    if(saving||pending)return;
    const current={...model}, config=settings(), clear=el('clear').checked;
    const id=pad(Orbit.seedNumber(name())),phase=longitude/360;
    const out=document.createElement('canvas'),s=Orbit.size;
    out.width=s*6;out.height=s*(sheet?4:6);
    const g=out.getContext('2d');
    saving=true;buttons();
    try {
      if(sheet) {
        for(let i=0;i<24;i++) {
          g.putImageData(picture(current,config,(phase+i/24)%1,clear,s),i%6*s,Math.floor(i/6)*s);
          if(i%4===3) {
            message('Rendering '+(i+1)+' / 24');
            await new Promise(resolve=>requestAnimationFrame(resolve));
          }
        }
      } else {
        const temp=document.createElement('canvas'),n=resolution(config);
        temp.width=temp.height=n;
        temp.getContext('2d').putImageData(picture(current,config,phase,clear,n),0,0);
        g.imageSmoothingEnabled=false;
        g.drawImage(temp,0,0,out.width,out.height);
      }
      const blob=await new Promise(resolve=>out.toBlob(resolve));
      if(!blob)throw new Error('Empty image');
      const link=document.createElement('a');
      link.download='orbit-'+id+(sheet?'-sheet':'')+'.png';
      link.href=URL.createObjectURL(blob);link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      message(sheet?'24 frames · 192 × 192 px each':'PNG ready');
    }catch{message('Export failed. Try another browser.');}
    finally{saving=false;buttons();}
  }
  seed.oninput=()=>{
    clearTimeout(timer);job?.terminate();job=null;pending=true;buttons();
    timer=setTimeout(updateWorld,205);
  };
  angle.oninput=()=>{paused(true);longitude=+angle.value;draw();};
  function turn(x){paused(true);longitude=((x%360)+360)%360;draw();}
  surface.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    surface.setPointerCapture(e.pointerId);
    paused(true);drag={x:e.clientX,lon:longitude};
  };
  surface.onpointermove=e=>{if(drag&&e.isPrimary)turn(drag.lon-(e.clientX-drag.x)*185/surface.clientWidth);};
  surface.onlostpointercapture=()=>{drag=null;};
  surface.onkeydown=e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();turn(longitude+(e.key==='ArrowLeft'?-5:5));
    }
    if(e.key===' '){e.preventDefault();paused(!frozen);}
  };
  water.oninput=sun.oninput=el('pixel').onchange=el('rings').onchange=el('clouds').onchange=refresh;
  el('play').onclick=()=>paused(!frozen);
  el('random').onclick=shuffle;
  el('sheet').onclick=()=>save(true);
  el('save').onclick=()=>save(false);
  el('copy').onclick=async()=>{
    const value=recipe();
    try {
      await navigator.clipboard.writeText(value);
      message('Recipe copied. Paste after the page address.');
    }catch{
      el('recipe').value=value;dialog.showModal();el('recipe').select();
    }
  };
  paused(frozen);
  window.addEventListener('hashchange',read);
  new ResizeObserver(drawSky).observe(stars);
  read();requestAnimationFrame(tick);
})();
