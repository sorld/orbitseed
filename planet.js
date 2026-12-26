'use strict';

// Каждая точка на диске получает координату на сфере. Поворот меняет долготу,
// а не положение плоской текстуры, поэтому на обратной стороне нет шва.
function createOrbit() {
  const size = 192;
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

  const TAU = Math.PI*2;
  const palettes = {
    lagoon: ['#061937','#083467','#086494','#1297ae','#7de0ce','#f7ddb3','#a7bc6c','#497f57','#25615c','#a39a74','#fffae7'],
    ember:  ['#fff6bb','#ffd35d','#ff7933','#d33e20','#67313d','#261e31','#3f3448','#65505a','#896259','#472e40','#301c2c'],
    iris:   ['#321957','#5a3891','#976bc5','#d891ba','#f7a793','#ffe6cc','#d0bfee','#8767cc','#5443ac','#332f7d','#332044'],
    polar:  ['#0b2445','#134e76','#228fb2','#6eccdb','#b6edf7','#e7fcff','#b3dcf0','#7eafd7','#5c79ad','#bbcfe9','#f6fafd'],
    dune:   ['#3b1b38','#69314c','#943c42','#bc5540','#e59159','#f5c27b','#f4ac68','#d77542','#ad502f','#c67947','#ffe2a1']
  };
  const lighting = {
    lagoon:[[82,188,255],[234,252,255],[214,245,238]],
    ember:[[255,68,22],[255,195,120],[225,115,74]],
    iris:[[164,103,251],[255,200,248],[255,222,202]],
    polar:[[88,216,255],[215,254,255],[179,232,247]],
    dune:[[254,107,39],[255,213,124],[249,208,156]]
  };
  const presets = palettes;
  const W=768;
  const clamp = x => Math.min(1,Math.max(0,x));
  const split = x => x-Math.floor(x);
  const ramp = (a,b,x) => clamp((x-a)/(b-a));
  function gradient(stops) {
    const colors=stops.map(s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)));
    return Array.from({length:256},(_,i)=>{
      const x=i*(colors.length-1)/255,j=Math.floor(x);
      return colors[j].map((c,k)=>c+((colors[j+1]||colors[j])[k]-c)*split(x));
    });
  }
  const ramps=Object.fromEntries(Object.keys(presets).map(k=>[k,gradient(presets[k])]));

  // Бесшовный атлас в сферических координатах. Самые дорогие вычисления
  // выполняются один раз для каждой строки seed, а не для каждого кадра.
  function terrain(name, w) {
    const h=w/2, n=w*h;
    const elevation=new Float32Array(n), strata=new Float32Array(n), fractures=new Float32Array(n);
    const vapor=new Float32Array(n), detail=new Float32Array(n);
    const noise=noiseSource(random(seedNumber(name))), roll=random(seedNumber(name+'::storm'));
    const storms = Array.from({length:5}, (_,i)=>[i===0?-.3:roll()*2-1,i===0?-.14:roll()*.89-.48,i===0?.285:.08+.13*roll()]);
    const cs = [], sn = [];
    for(let i=0;i<w;i++){cs.push(Math.cos(TAU*i/w));sn.push(Math.sin(TAU*i/w));}
    for(let j=0;j<h;j++) {
      const t=((j+.5)/h-.5)*Math.PI, y=Math.sin(t), radial=Math.cos(t);
      for(let i=0;i<w;i++) {
        const index=j*w+i;
        const x=sn[i]*radial,z=cs[i]*radial;
        // Искажение материков не зависит от освещения, наклона и настроек экспорта.
        const m=noise(2.6*x,2.6*y,2.6*z)-.5;
        const k=noise(4*x-12,4*y+13,4*z+12)-.5;
        const a=x*2.35+k*.69+7, b=y*2.35+m*.78-3, c=z*2.35+k*.41+4;
        const e=noise(a,b,c)*.53+noise(2.18*a,2.18*b,2.18*c)*.24+
          noise(4.79*a,4.79*b,4.79*c)*.125+noise(9.4*a,9.4*b,9.4*c)*.064+
          noise(19.2*a,19.2*b,19.2*c)*.033+noise(41*a,41*b,41*c)*.02;
        const ridge=noise(a*3.2+m,b*3.2+k,c*3.2);
        const grit=noise(x*92,y*92,z*92);
        detail[index]=grit;
        elevation[index]=e+(grit-.5)*.021;
        fractures[index]=Math.min(Math.abs(e-.50)*4.3,Math.abs(ridge-.52)*2.1,Math.abs(noise(x*20+k,y*20+m,z*20)-.5)*4.6+.027);
        // Локальные вихри гнут полосы газового гиганта и слои облаков.
        let l=i/w, lat=y, core=0;
        for(let g=0;g<storms.length;g++){
          const storm=storms[g], dx=(split(l-storm[0]/TAU+.5)-.5)*TAU,dy=(lat-storm[1])*1.66;
          const d=(dx*dx+dy*dy)/(storm[2]*storm[2]);
          if(d>3.1)continue;
          const bend=4.8*(1-d/3.1)**3;
          lat=storm[1]+(dy*Math.cos(bend)-dx*Math.sin(bend))/1.66;
          core+=Math.max(0,1-d*2.45);
        }
        const u=lat+.054*m+.021*k+.017*(ridge-.5);
        strata[index]=.5+.182*Math.sin(u*19+.56)+.092*Math.cos(49*u)+.115*Math.sin(101*u+.1)
          +.061*Math.cos(266*u)+.05*noise(x*32,y*48,z*32)+.13*k+.24*core;
        vapor[index]=noise(a*2.2,b*2.8+lat*1.6,c*2.2+16)*.46+
          noise(x*14+k,lat*26+m*3,z*14)*.3+noise(x*30,lat*51+4*k,z*30)*.16+grit*.08;
      }
    }
    return {elevation,strata,fractures,vapor,detail};
  }
  function world(name, options={}) {
    name=String(name).normalize('NFC');
    const roll=random(seedNumber(name+'::axis'));
    const angle=-(.243+roll()*.299), opening=.249+roll()*.15;
    return {name,cos:Math.cos(angle),sin:Math.sin(angle),opening,up:Math.sqrt(1-opening**2),
      geometry:new Map(),w:options.preview?192:W};
  }

  // Цвет, рельеф, блики от воды, свет раскаленных трещин и облака записаны раздельно.
  function material(model,style,level) {
    const key=style+'/'+level;
    if(model.paint?.key===key)return model.paint;
    const w=model.w,h=w/2, n=w*h, sea=level/100, colors=ramps[style];
    const {elevation:E,detail,fractures:F,strata,vapor}=model.fields??=terrain(model.name,w);
    const land=new Uint8ClampedArray(n*3), spec=new Float32Array(n), lights=new Float32Array(n);
    const clouds=new Float32Array(n), emboss=new Float32Array(n);
    for(let j=0;j<h;j++){
      const lat=Math.abs(Math.sin(Math.PI*((j+.5)/h-.5)));
      for(let i=0;i<w;i++) {
        const k=j*w+i, e=E[k],d=e-sea, grain=detail[k]-.5, f=F[k];
        const slope=E[j*w+(i+w-1)%w]-E[j*w+(i+1)%w]+(j>0&&j<h-1?(E[k-w]-E[k+w])*.71:0);
        let shade=.5, crag=.6, cloud=1;
        switch(style) {
          case 'iris':
            shade=strata[k]+.72*(sea-.51)+grain*.045;
            crag=.048;cloud=.21;
            break;
          case 'ember': {
            const glow=clamp(1.09-f*14 - (d+.013)*6.8);
            shade=.54+(.54-e)*.75+.17*grain+.31*(strata[k]-.5);
            lights[k]=glow;
            cloud=.25;crag=1.38;
            break;
          }
          case 'polar':
            shade=.59 + (e-.51)*1.8 + (sea-.51)*1.05 + (strata[k]-.5)*.27 + grain*.056 - .38*clamp(1.12-f*18);
            spec[k]=.21; cloud=.56;crag=.88;
            break;
          case 'dune':
            shade=.53+1.39*d+.35*(strata[k]-.53)+.28*Math.sin(27*e+3.45*strata[k])+.085*grain;
            crag=1.17;cloud=.34;
            break;
          default: {
            if(d<0){
              shade=.055+.116*ramp(-.19,-.026,d)+.25*ramp(-.051,0,d)**2;
              spec[k]=1;
              crag=.055;
            }else{
              shade=.50+.14*ramp(0,.034,d)+.125*ramp(.043,.115,d)+.224*ramp(.11,.266,d)+grain*.06;
              crag=1.38;
              if(d<.071&&detail[k]>.799)lights[k]=.24+(detail[k]-.799)*3;
            }
            if(lat+e*.29>1.029){shade=.965+grain*.035;spec[k]=0;lights[k]=0;}
          }
        }
        const rgb=colors[Math.floor(clamp(shade)*255)];
        for(let b=0;b<3;b++)land[k*3+b]=rgb[b];
        emboss[k]=Math.max(-.43,Math.min(.52,(slope*5.1+grain*.083)*crag));
        clouds[k]=cloud*ramp(.562,.726,vapor[k])**1.18;
      }
    }
    return model.paint={key,land,spec,lights,clouds,emboss};
  }

  // Предрасчет сферической проекции и плоскости колец. На ближней дуге кольца
  // проходят перед диском, на дальней их закрывает само небесное тело.
  function geometry(m, n) {
    if(m.geometry.has(n))return m.geometry.get(n);
    const s=n*.277, body=[], rim=[], bands=[];
    const b=m.opening;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++) {
      const u=(i+.5-n*.5)/s,v=(j+.5-n*.5)/s;
      const x=u*m.cos+v*m.sin,y=v*m.cos-u*m.sin;
      const p=4*(j*n+i), d=Math.hypot(u,v);
      const r=Math.hypot(x,y/b);
      if(r>1.17&&r<1.764&&(y>0||d>1)) {
        // У дальнего края кольца несколько тонких полос могут попасть в один пиксель.
        // Усредняем плотность вдоль радиуса, оставляя резкий пиксельный режим.
        let a=ringStrength(r);
        if(n>size) {
          const footprint=Math.hypot(x,y/(b*b))/(r*s);
          for(let offset=1;offset<=3;offset++){
            a+=ringStrength(r+offset*footprint/7)+ringStrength(r-offset*footprint/7);
          }
          a/=7;
        }
        if(a>.003)bands.push({p,u,v,z:y*m.up/b,a,r});
      }
      if(d>1) {
        if(d<1.23)rim.push({p,u,v,alpha:Math.exp(-(d-1)*23),edge:Math.exp(-(d-1)*71)});
        continue;
      }
      const z=Math.sqrt(1-d*d);
      const lat=y*m.up-z*b;
      const col=split(Math.atan2(x,z*m.up+y*b)/TAU)*m.w;
      const row=Math.min(m.w/2-1,Math.floor((Math.asin(lat)/Math.PI+.5)*m.w/2));
      body.push({p,u,v,z,lat,col,row:row*m.w,edge:(1-z)**3.1});
    }
    const result={body,rim,bands};m.geometry.set(n,result);return result;
  }

  function ringStrength(r) {
    if(r<1.175||r>1.762)return 0;
    const fine=.86+.077*Math.cos(r*460)+.054*Math.sin(r*213)+.052*Math.cos(r*917);
    if(r<1.306)return fine*(.095 + .32*ramp(1.19,1.3,r));
    if(r<1.325)return .045;
    if(r<1.546) return fine*(.64+.32*ramp(1.32,1.545,r)+.109*Math.cos(167*r));
    if(r<1.58)return r>1.565?.19:.04;
    if(r<1.693)return fine*(.67+.12*Math.cos(r*91));
    if(r<1.704||r>1.744)return .065;
    return fine*.35;
  }

  // Полноэкранный фон и фон экспорта создаются из одной звездной карты.
  function sky(m,width,height=width) {
    const data=new Uint8ClampedArray(width*height*4);
    const roll=random(seedNumber(m.name+'/sky')), noise=noiseSource(roll);
    const max=Math.max(width,height),step=Math.max(1,Math.floor(max/480));
    for(let y=0;y<height;y+=step)for(let x=0;x<width;x+=step) {
      const a=(x-width*.5)/max, b=(y-height*.5)/max, line=b+a*.5+.025;
      const grain=noise(a*5,b*5,4.2)*.53+noise(a*17,b*17,4.2)*.25+noise(a*46,b*46,7.5)*.135+noise(a*84,b*84,3.8)*.085;
      const cloud=Math.max(0,grain-.358)**1.5*Math.exp(-line*line*20);
      const horizon=clamp(1-Math.hypot(a,b)*1.6);
      const r=6+cloud*(a<0?61:31)+horizon*3,g=9+cloud*53+horizon*5,blue=18+cloud*140+horizon*14;
      for(let j=y;j<Math.min(y+step,height);j++)for(let i=x;i<Math.min(x+step,width);i++) {
        const p=4*(j*width+i),grain=roll()*2;
        data[p]=r+grain; data[p+1]=g+grain;data[p+2]=blue+grain;data[p+3]=255;
      }
    }
    const stars=random(seedNumber(m.name+'-stars'));
    for(let i=0;i<Math.min(2400,max*2);i++) {
      const x=Math.floor(stars()*width), y=Math.floor(stars()*height), brightness=stars()**4;
      const size=brightness>.972 && max>420?3:brightness>.54?1:0;
      const scale=stars()>.51?[195,218,255]:[255,226,194];
      for(let dx=-size;dx<=size;dx++)for(let dy=-size;dy<=size;dy++){
        if(x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue;
        const p=((y+dy)*width+x+dx)*4;
        const power=(.123+.85*brightness)/(1+(dx*dx+dy*dy)*(size===3&&(!dx||!dy)?.87:3.3));
        for(let c=0;c<3;c++)data[p+c]+=scale[c]*power;
      }
    }
    return data;
  }

  function frame(m,settings,phase=0,clear=false,n=size) {
    const style=Object.hasOwn(presets,settings.palette)?settings.palette:'lagoon';
    const {land,spec,lights,clouds,emboss}=material(m,style,settings.water??51);
    const {body,rim,bands}=geometry(m,n),w=m.w;
    const [air,sun,ice]=lighting[style];
    const a=TAU*(settings.sun??67)/360, lx=-.829*Math.sin(a),ly=-.559*Math.sin(a),lz=Math.cos(a);
    const ln=(ly*m.cos-lx*m.sin)*m.up-lz*m.opening;
    if(!clear && m.sky?.length!==4*n*n)m.sky=sky(m,n);
    const data=clear ? new Uint8ClampedArray(n*n*4) : m.sky.slice();
    const offset=split(phase)*w;
    const hot=style==='ember', lightCast=settings.rings && Math.abs(ln)>.0001;
    const shine=1/Math.sqrt(2+2*lz);
    const nightColor=[2,4,12], cityLights=[255,171,74], mist=hot?[159,125,124]:[247,250,255];
    for(let i=0;i<body.length;i++) {
      const {p,u,v,z,lat,col,row,edge}=body[i];
      const position=col+offset;
      const column=Math.floor(position)%w;
      const index=row+column;
      const adjacent=column===w-1?row:index+1;
      const blend=n>size?split(position):0;
      const light=u*lx+v*ly+z*lz;
      let shadow=1;
      if(lightCast) {
        // Пересекаем луч к солнцу с экваториальной плоскостью кольца.
        const t=-lat/ln;
        if(t>0&&t<2.6)shadow-=.78*ringStrength(Math.sqrt(Math.max(0,1+t*t+2*t*light)));
      }
      const day=ramp(-.115,.23,light), lit=Math.sqrt(clamp((light+.08)*.97));
      const cloud=settings.clouds?clouds[index]:0;
      const blocked=settings.clouds ? clouds[row+(index-row+3)%w]*.43 : 0;
      const diffuse=(.047+day*(lit*.95+.115+emboss[index]))*shadow*(1-blocked);
      const glint=spec[index] * (Math.max(0,(light+z)*shine)**58)*shadow;
      const glow=(lights[index]+(lights[adjacent]-lights[index])*blend)*(hot?1:1-day);
      const scatter=(.07+.84*day)*edge;
      const rimLight=(1-z)**8*(.12+day*.92);
      const cloudLight=(.078+lit*1.05)*shadow;
      const dust=day*.23*(1-z);
      for(let c=0;c<3;c++) {
        const albedo=land[index*3+c];
        let v=(albedo+(land[adjacent*3+c]-albedo)*blend)*diffuse;
        v+=glint*(c===0?94:c===1?138:174);
        v+=glow*(hot?(c===0?281:c===1?62+153*glow:7+89*glow*glow):cityLights[c]);
        v=v*(1-cloud*.9)+cloud*cloudLight*mist[c];
        data[p+c]=v*(1-.63*scatter)+air[c]*(scatter+dust)+sun[c]*rimLight*.78+nightColor[c]*(1-day);
      }
      data[p+3]=255;
    }
    // Смешивание с корректным альфа-каналом для отдельного спрайта и его колец.
    function overlay(p,r,g,b,alpha){
      const old=data[p+3]/255*(1-alpha), next=alpha+old;
      if(next<=0)return;
      data[p]=(r*alpha+data[p]*old)/next;
      data[p+1]=(g*alpha+data[p+1]*old)/next;
      data[p+2]=(b*alpha+data[p+2]*old)/next;
      data[p+3]=255*next;
    }
    for(const {p,u,v,alpha,edge} of rim){
      const strength=clamp(u*lx+v*ly+.22);
      const opacity=clamp((alpha*.43+edge*.43)*(.062+strength));
      overlay(p,air[0]+edge*62,air[1]+edge*62,air[2]+edge*62,opacity);
    }
    if(settings.rings)for(const {p,u,v,z,a,r} of bands){
      const dot=u*lx+v*ly+z*lz;
      const penumbra=dot<0?ramp(.95,1.07,r*r-dot*dot):1;
      const strength=.15+(.46+.36*a+.24*Math.abs(ln))*penumbra;
      const t=ramp(1.21,1.64,r);
      const opacity=clamp(a*1.08);
      overlay(p,ice[0]*strength,ice[1]*strength*(1-.091*t),ice[2]*strength*(1-.16*t),opacity);
    }
    return data;
  }

  return {size, world, frame, presets, seedNumber, random, sky, terrain};
}
const Orbit = createOrbit();
if (typeof module !== 'undefined') module.exports = Orbit;
