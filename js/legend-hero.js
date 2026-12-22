// ============================================================
// LEGENDA SPACE — ЧОЛОВІЧОК «ЛЕГЕНДА З КИЇВА»
// Точний порт персонажа гри IBONARIUM KYIV (репозиторій legend):
// 16-бітовий герой — оливкова куртка, джинси, черевики, рюкзак.
// Спрайти малюються на canvas тією ж функцією mkPlayerFrame,
// що й у legend (хелпери IB взято дослівно).
// ============================================================

/* ---- хелпери IB (дослівно з legend/palette.js) ---- */
import { snapInto } from './sprite-safe.js';

const IB = {};
IB.clamp=(v,a,b)=>v<a?a:(v>b?b:v);
IB.lerp=(a,b,t)=>a+(b-a)*t;
IB.M=Math;
IB.hsh=(x,y,s=0)=>{let h=(x*374761393+y*668265263+s*1274126177)|0;h=((h^(h>>13))*1274126177)|0;h=(h^(h>>>16))>>>0;return h/4294967296;};
IB.mk = (w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;c.g=g;return c;};
IB.P = (g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x|0,y|0,w|0,h|0);};
IB.O = (g,x,y,rx,ry,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill();};
IB.shade=(hex,f)=>{ // f>0 lighten, f<0 darken
  const n=parseInt(hex.slice(1),16),r=(n>>16)&255,g=(n>>8)&255,b=n&255;
  const t=f>0?255:0,p=IB.M.abs(f);
  const m=v=>IB.M.round(IB.lerp(v,t,p));
  return '#'+((IB.clamp(m(r),0,255)<<16)|(IB.clamp(m(g),0,255)<<8)|IB.clamp(m(b),0,255)).toString(16).padStart(6,'0');
};

/* ---- палітра (дослівно з legend/palette.js — потрібні кольори) ---- */
const P = {
  blk:'#000000', d01:'#0e0e12', d02:'#1a1a20', d03:'#282830',
  gr1:'#5e6472', gr2:'#82889a', gr3:'#9aa0ae', gr4:'#b8bcc6', gr5:'#d4d8de', wht:'#eceef0',
  sk1:'#f0a482', sk2:'#d88c66', sk3:'#b87050',
  g5:'#6a7c46', g6:'#7e8e54', ol1:'#4c5632', ol2:'#66723e',
  a2:'#44464e', a3:'#54565e',
  b1:'#3e3220', b2:'#6e5636', b3:'#8a6c44', b4:'#a68754',
  y3:'#d8a834', y4:'#f0bc42',
  m2:'#5c6068', m3:'#848892', m4:'#b4b8c0',
  rd3:'#cc6252',
};

/* ---- герой і NPC-палітри (дослівно з legend/sprites.js) ---- */
  const HERO_PAL={J:'#66723e',Jd:'#4c5632',Jl:'#7e8e54',B:'#2a3e5c',Bd:'#1f2e48',SK:'#f0a482',HR:'#3e3220',BP:'#6e5636',BPd:'#54402a'};
  const NPCPAL={
    trader:{J:'#a878e8',Jd:'#8a5ac4',Jl:'#c09af0',B:'#515566',Bd:'#3a3e4c',HR:'#38383d'},
    medic:{J:'#f4f4f8',Jd:'#c9d2e0',Jl:'#ffffff',B:'#3c6cb8',Bd:'#2a4a80',HR:'#b06041'},
    camp:{J:'#ff7e44',Jd:'#c95c30',Jl:'#ffa070',B:'#515566',Bd:'#3a3e4c',HR:'#4a3a24'},
    guard:{J:'#4a9a6e',Jd:'#3f7a58',Jl:'#6cc98e',B:'#38383d',Bd:'#2a2a30',HR:'#38383d'},
    trader2:{J:'#ffc044',Jd:'#c89428',Jl:'#ffd878',B:'#7a8a4a',Bd:'#5a6a3a',HR:'#38383d'},
    /* вцілілі герої (кричать HELP) — пошарпаний цивільний одяг */
    sv1:{J:'#8a6a52',Jd:'#6a4e3a',Jl:'#a88468',B:'#4a4438',Bd:'#36322a',HR:'#2e2a24'},
    sv2:{J:'#7a8ca0',Jd:'#5c6c80',Jl:'#98aabc',B:'#3e444e',Bd:'#2e323a',HR:'#5a3a22'},
    sv3:{J:'#a05a48',Jd:'#7e4438',Jl:'#bc7660',B:'#424a3e',Bd:'#323830',HR:'#38302a'},
    /* БАТЧ 38: нові NPC — геолог Василь (білий комбінезон) і грибник Макар (дощовик) */
    geolog:{J:'#d4d8e0',Jd:'#b0b6c4',Jl:'#eceef4',B:'#3c5a84',Bd:'#2a4a80',HR:'#6a7186'},
    gribnik:{J:'#4a7a3c',Jd:'#365c2c',Jl:'#669a54',B:'#3e3220',Bd:'#2e2618',HR:'#38302a'},
  };


/* ---- outlineStamp (дослівно з legend/sprites.js) ---- */
  function outlineStamp(c){
    const s=IB.mk(c.width,c.height),sg=s.g;
    sg.drawImage(c,0,0);
    sg.globalCompositeOperation='source-in';
    sg.fillStyle=P.d01;
    sg.fillRect(0,0,c.width,c.height);
    sg.globalCompositeOperation='source-over';
    const out=IB.mk(c.width,c.height),og=out.g;
    og.drawImage(s,-1,0);og.drawImage(s,1,0);og.drawImage(s,0,-1);og.drawImage(s,0,1);
    og.drawImage(c,0,0);
    return out;
  }


/* ---- mkPlayerFrame (дослівно з legend/sprites.js) ---- */
  function mkPlayerFrame(dir,ph,mode,pal){
    const c=IB.mk(64,64),g=c.g;const cx=32,cy=58;
    pal=pal||HERO_PAL;
    const J=pal.J,Jd=pal.Jd,Jl=pal.Jl,B=pal.B,Bd=pal.Bd,SK=pal.SK||P.sk1,HR=pal.HR||P.b1,BP=pal.BP||P.b2,BPd=pal.BPd||P.b1;
    /* людські пропорції, зріст 30px: ноги 10 + тулуб 11 + голова 7 + волосся 2 */
    const legH=10,torH=11;
    const legT=cy-legH,chest=legT-torH,headY=chest-7;
    const step=ph&3;
    const lift=2, bob=(step===1||step===3)?1:0;
    const bt=chest+bob;                     /* торс підіймається у кроці */
    /* ноги — джинси + черевики, крок у 4 фазах */
    if(dir==='side'){
      const str=step===1?-2:(step===3?2:0);
      IB.P(g,cx-3+str,legT,4,legH,Bd);
      IB.P(g,cx+1-str,legT,3,legH-(str?1:0),B);
      IB.P(g,cx-3+str,cy-2,4,2,P.d01);
      IB.P(g,cx+1-str,cy-2,3,2,P.d01);
    }else{
      IB.P(g,cx-4,legT+(step===1?lift:0),4,legH-(step===1?lift:0),B);
      IB.P(g,cx+1,legT+(step===3?lift:0),4,legH-(step===3?lift:0),Bd);
      IB.P(g,cx-4,cy-2,4,2,P.d01);IB.P(g,cx+1,cy-2,4,2,P.d01);
      IB.P(g,cx-4,cy-2,4,1,IB.shade(P.d01,0.35));IB.P(g,cx+1,cy-2,4,1,IB.shade(P.d01,0.35));
    }
    /* торс — оливкова куртка: тінь, блиск, блискавка, комір, потертості */
    IB.P(g,cx-5,bt,10,torH,J);
    IB.P(g,cx-5,bt,3,torH,Jd);
    IB.P(g,cx+2,bt+1,3,torH-2,Jl);
    IB.P(g,cx-1,bt,1,torH-1,Jd);
    IB.P(g,cx-5,bt,10,2,Jd);
    IB.P(g,cx-4,bt+8,3,1,P.b1);IB.P(g,cx+2,bt+6,2,1,P.b1);
    /* голова + волосся (на людину схожа: чіткі риси) */
    IB.O(g,cx,headY+3+bob,4,4,SK);
    IB.P(g,cx-4,headY-1+bob,9,3,HR);
    IB.P(g,cx-4,headY-1+bob,9,1,IB.shade(HR,0.22));
    IB.P(g,cx-4,headY+2+bob,1,3,HR);IB.P(g,cx+3,headY+2+bob,1,3,HR);
    if(dir==='front'){IB.P(g,cx-2,headY+3+bob,1,1,P.d02);IB.P(g,cx+2,headY+3+bob,1,1,P.d02);IB.P(g,cx-1,headY+6+bob,3,1,IB.shade(SK,-0.3));}
    if(dir==='side'){IB.P(g,cx+1,headY+3+bob,1,1,P.d02);IB.P(g,cx+3,headY+5+bob,1,1,IB.shade(SK,-0.35));IB.P(g,cx,headY+6+bob,3,1,IB.shade(SK,-0.3));}
    if(dir==='back'){IB.P(g,cx-4,headY+1+bob,9,5,HR);IB.P(g,cx-4,headY+1+bob,9,1,IB.shade(HR,-0.2));}
    /* рюкзак */
    if(dir==='back'){
      IB.P(g,cx-4,bt+1,9,9,BP);IB.P(g,cx-4,bt+1,9,2,BPd);IB.P(g,cx-2,bt+6,5,3,P.gr2);
    } else if(dir==='side'){
      IB.P(g,cx-7,bt+1,3,8,BP);IB.P(g,cx-7,bt+1,3,2,BPd);
      IB.P(g,cx-2,bt+1,1,8,BPd);IB.P(g,cx+2,bt+1,1,8,BPd);
    } else {
      IB.P(g,cx-3,bt+1,2,7,BPd);IB.P(g,cx+2,bt+1,2,7,BPd);
    }
    /* руки */
    if(mode==='attack'){
      IB.P(g,cx+3,bt+1,4,4,Jl);
      g.strokeStyle=P.m4;g.lineWidth=2;g.beginPath();
      g.moveTo(cx+6,bt+2);g.lineTo(cx+14,bt-5);g.stroke();
      IB.P(g,cx+12,bt-7,4,3,P.m4);
      IB.P(g,cx-7,bt+4,3,7,Jd);
    } else if(mode==='gun'){
      /* ВИНТОВКА: дерев'яний приклад біля плеча, довга стволина вперед, дві руки */
      IB.P(g,cx+2,bt+5,4,3,P.b3);
      IB.P(g,cx+5,bt+3,7,2,P.b2);
      IB.P(g,cx+11,bt+3,8,2,P.d01);
      IB.P(g,cx+18,bt+2,2,1,P.d02);
      IB.P(g,cx+8,bt+5,3,3,P.gr3);
      IB.P(g,cx+3,bt+2,4,3,Jl);
      IB.P(g,cx-7,bt+3,3,6,Jd);
    } else {
      const armSw=step===1?1:(step===3?-1:0);
      if(dir==='side'){
        IB.P(g,cx+3+armSw*2,bt+3,3,7,Jl);
        IB.O(g,cx+5+armSw*2,bt+10,1.5,1.5,SK);
        IB.P(g,cx-6,bt+3,3,7,Jd);
      } else {
        IB.P(g,cx-7,bt+2+IB.M.max(0,armSw),3,8-IB.M.max(0,armSw),Jd);
        IB.P(g,cx+5,bt+2+IB.M.max(0,-armSw),3,8-IB.M.max(0,-armSw),Jl);
        IB.O(g,cx-5,bt+10+IB.M.max(0,armSw),1.5,1.5,SK);
        IB.O(g,cx+7,bt+10+IB.M.max(0,-armSw),1.5,1.5,SK);
      }
    }
    return outlineStamp(c);
  }

/* у legend цикл реєстрував спрайти у SPR — тут просто повертаємо кадри */

/* ---------------- генерація кадрів ---------------- */
function framesFor(pal, modes) {
  const dirs = [['F','front',false],['B','back',false],['R','side',false],['L','side',true]];
  const out = {};
  for (const [d, dir, flip] of dirs) {
    const f = [];
    for (let ph = 0; ph < 4; ph++) {
      let c = mkPlayerFrame(dir, ph, 'walk', pal);
      if (flip) c = flipC(c);
      f.push(c);
    }
    for (const mode of (modes || [])) {
      let c = mkPlayerFrame(dir, 0, mode, pal);
      if (flip) c = flipC(c);
      f.push(c);
    }
    // v20: знімки кадрів у ImageBitmap — спрайти героя не деградують
    // у «білі квадрати» за довгих сесій
    f.forEach((c, i) => snapInto(f, i, { pin: true }));   // v20d: набір незмінний — pin (LRU не висловлює)
    out[d] = f;
  }
  return out;
}
function flipC(c) {
  const o = IB.mk(c.width, c.height);
  o.g.save(); o.g.scale(-1, 1); o.g.drawImage(c, -c.width, 0); o.g.restore();
  return o;
}

/** Герой «Легенди з Києва»: 4 фази ходьби F/B/R/L (+attack, +gun як у legend). */
export function buildHeroFrames() {
  return framesFor(HERO_PAL, ['attack', 'gun']);
}

/** NPC у палітрах legend (торговка, медик, вартовий, табір…): 2 фази ходьби. */
export function buildNpcFrames() {
  const out = {};
  for (const role in NPCPAL) {
    const f = [];
    for (let ph = 0; ph < 2; ph++) f.push(mkPlayerFrame('front', ph, 'walk', NPCPAL[role]));
    // v20: знімки в ImageBitmap (та сама защита від «білих квадратів»)
    f.forEach((c, i) => snapInto(f, i, { pin: true }));   // v20d: набір незмінний — pin (LRU не висловлює)
    out[role] = f;
  }
  return out;
}
