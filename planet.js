'use strict';

// Каждая точка на диске получает координату на сфере. Поворот меняет долготу,
// а не положение плоской текстуры, поэтому на обратной стороне нет шва.
const Orbit = (() => {
  const size = 192;
  const presets = {
    lagoon: ['#0c174a','#154395','#197fc0','#5bced6','#f6df99','#95d879','#339b72','#196364','#fdfbe6','#9cfff2'],
    ember:  ['#461638','#ae2943','#fa6238','#ffc361','#ffe5aa','#e78a61','#ad5061','#603360','#ffeac6','#ffac75'],
    iris:   ['#25144c','#492989','#7848c8','#a08cff','#ffdeab','#f899c2','#c956a2','#693675','#fff1d2','#ebbbff'],
    polar:  ['#112050','#234782','#4689b4','#73cee4','#c9fbfa','#a8d7f0','#7e94d6','#54589c','#fefff8','#b4eaff'],
    dune:   ['#27253f','#5b3551','#a85156','#e58b60','#fde3a4','#efbb75','#cb7757','#844055','#fff4d9','#ffc377']
  };

  function seedNumber(text) {
    let n = 2166136261;
    for (const letter of text.normalize('NFC')) n = Math.imul(n ^ letter.codePointAt(0),16777619);
    return n >>> 0;
  }
  function random(n) {
    return () => (n = (Math.imul(n,1664525) + 1013904223) >>> 0) / 4294967296;
  }

  // Короткая периодическая решетка шума. Таблица зависит только от заданного слова.
  function noiseSource(roll) {
    const values = Float32Array.from({length:32768},roll);
    const get = (a,b,c) => values[(a&31) + ((b&31)<<5) + ((c&31)<<10)];
    const mix = (a,b,t) => a+(b-a)*t;
    const ease = t => t*t*(3-2*t);
    return (x,y,z) => {
      const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
      const u=ease(x-i), v=ease(y-j), w=ease(z-k);
      const plane = q => mix(
        mix(get(i,j,q),get(i+1,j,q),u),
        mix(get(i,j+1,q),get(i+1,j+1,q),u),v);
      return mix(plane(k),plane(k+1),w);
    };
  }
  function world(name) {
    const roll = random(seedNumber(name)), noise = noiseSource(roll);
    const stars = Array.from({length:178}, () =>
      [Math.floor(roll()*size),Math.floor(roll()*size),roll()]);
    const tilt = -0.5 + roll()*0.22, ca = Math.cos(tilt), sa = Math.sin(tilt);
    const pixels = [], ring = [];
    for (let j=0; j<size; j++) for (let i=0; i<size; i++) {
      const u=(i-95.5)/52, v=(j-95.5)/52;
      const x=u*ca+v*sa, y=v*ca-u*sa;
      const p=(j*size+i)*4;
      const d = Math.hypot(u,v);
      const r = Math.hypot(x,y*4.45);
      if (r>1.17 && r<1.86 && (y>0 || d>1.025)) {
        const band = Math.floor((r-1.17)*54);
        if (![1,2,4,5,6,16,17,18,19,21,30,31,34,35].includes(band)) {
          const shadow = x>0 && y<0 && x<1.43;
          ring.push([p, shadow ? 0.28 : 0.56+0.35*Math.cos(band*0.9), band]);
        }
      }
      if (d>1.026) continue;
      const z = Math.sqrt(Math.max(0,1-d*d));
      const light = -u*0.69-v*0.44+z*0.57;
      pixels.push({p,x,y,z,d,light});
    }
    return {noise, stars, pixels, ring};
  }

  function rgb(hex) {
    return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  }
  function frame(model, settings, phase=0, clear=false) {
    const colors = (presets[settings.palette] || presets.lagoon).map(rgb);
    const data = new Uint8ClampedArray(size*size*4);
    const put = (p,c,brightness=1,alpha=255) => {
      data[p]=c[0]*brightness;
      data[p+1]=c[1]*brightness;
      data[p+2]=c[2]*brightness;
      data[p+3]=alpha;
    };
    if (!clear) {
      const night=[12,13,28], star=[246,228,205];
      for (let p=0; p<data.length; p+=4) put(p,night);
      for (const [x,y,a] of model.stars) {
        const p=(y*size+x)*4;
        put(p,star,0.22+0.65*a);
        if (a>0.975 && x>0 && x<size-1 && y>0 && y<size-1) {
          for (const offset of [-4,4,-size*4,size*4]) put(p+offset,colors[9],0.5);
        }
      }
    }
    const angle=(phase%1)*Math.PI*2;
    const ca=Math.cos(angle), sa=Math.sin(angle), noise=model.noise;
    const sea=settings.water / 100;
    for (const {p,x,y,z,d,light} of model.pixels) {
      if (d>1) {
        put(p,colors[9],light>0?0.98:0.44);
        continue;
      }
      const a = (x*ca-z*sa)*2.65, b=y*2.65, c=(z*ca+x*sa)*2.65;
      const h = noise(a,b,c)*0.55 + noise(2*a,2*b,2*c)*0.25 +
                noise(4*a,4*b,4*c)*0.14 + noise(9*a,9*b,9*c)*0.06;
      const depth = h-sea;
      let layer = depth < -0.16 ? 0 : depth < -0.09 ? 1 : depth < -0.04 ? 2 :
                  depth < 0 ? 3 : depth < 0.024 ? 4 : depth < 0.098 ? 5 :
                  depth < 0.16 ? 6 : depth < 0.235 ? 7 : 8;
      if (Math.abs(y)+h*0.27>1.034) layer=8;
      if (settings.clouds && noise(a+10,b*2+9,c)*0.75 + noise(a*3,b*6,c*3)*0.25>0.701) layer=8;
      const shade = light > 0.74 ? 1.09 : light > 0.45 ? 0.96 :
                    light > 0.13 ? 0.79 : light > -0.12 ? 0.56 : 0.36;
      put(p,colors[layer],shade);
      if (d>0.966 && light>0) put(p,colors[9],0.98);
    }
    if (settings.rings) {
      for (const [p,power,band] of model.ring) {
        put(p, band%4===0 ? colors[4] : colors[9],power+0.15);
      }
    }
    return data;
  }

  return {size, world, frame, presets, seedNumber, random};
})();
if (typeof module !== 'undefined') module.exports = Orbit;
