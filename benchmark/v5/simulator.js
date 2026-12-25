// One deterministic incident per (family, variation). Labels are returned separately.
export const splits = { development: 6250, validation: 2500, calibration: 2500, final: 5000, challenge: 6250, adversarial: 2500 };
export const variations = 20;
export const mechanisms = ['cpu saturation','memory leak','database contention','network loss','queue overload','cache failure','deployment regression','dependency timeout','certificate expiry','retry storm','storage exhaustion','dns failure'];
export function rng(seed) {
  let value = seed >>> 0 || 1;
  return () => { value ^= value << 13; value ^= value >>> 17; value ^= value << 5; return (value >>> 0) / 4294967296; };
}
const pick = (random, values) => values[Math.floor(random() * values.length)];
const noise = r => (r()+r()+r()+r()-2) * 1.73;
export function family(split, number) {
  const ordinal = Object.keys(splits).indexOf(split);
  if (ordinal < 0 || number < 0 || number >= splits[split]) throw Error('invalid family');
  const id = ordinal * 100000 + number, random = rng(261917 + id * 8317);
  const shifted = split === 'challenge' || split === 'adversarial';
  const n = number % 100 === 0 ? 100 + Math.floor(random()*101) : 5 + Math.floor(random()*(shifted ? 30 : 19));
  const type = shifted ? ['mesh','broker','ring'][number % 3] : ['tree','chain','fan','tier'][number % 4];
  const edges = [];
  for (let i=1; i<n; i++) {
    const parent = type === 'chain' || type === 'ring' ? i-1 : type === 'fan' ? 0 : type === 'tree' ? Math.floor((i-1)/2) : Math.floor(random()*i);
    edges.push([parent,i]);
    if ((shifted || type==='tier') && i>2 && random()<.35) edges.push([Math.floor(random()*i),i]);
  }
  if (type === 'ring') edges.push([n-1,0]);
  return { id, split, n, type, edges, mechanism: mechanisms[number % mechanisms.length], response: .35 + random()*.50, rate: .1 + random()*.65 };
}

export function incident(f, variation) {
  const r = rng((f.id * 104729 + variation * 65537 + 827921) >>> 0);
  const shifted = f.split === 'challenge' || f.split === 'adversarial';
  const adversarial = f.split === 'adversarial';
  const root = Math.floor(r()*f.n), simultaneous = r()<.18;
  const roots = simultaneous ? [root, (root+1+Math.floor(r()*(f.n-1)))%f.n] : [root];
  const omitted = r() < .115, censored = r() < .075;
  const categories = ['single','simultaneous','omitted','censored'];
  const category = categories[censored?3:omitted?2:simultaneous?1:0];
  const states = Array.from({length:f.n},()=>({lag:99,level:0,root:false}));
  for (const id of roots) states[id]={lag:Math.floor(r()*2),level: 2.7+r()*4.5,root:true};
  for(let pass=0;pass<Math.min(8,f.n);pass++) for(const [a,b] of f.edges) {
    const source=states[b], dest=states[a];
    if(dest.root||source.level<.45)continue;
    const level=source.level*(f.response + (shifted?.12:0));
    const lag=source.lag+1+Math.floor(r()*3);
    if(lag<dest.lag&&lag<12)states[a]={lag,level,root:false};
  }
  const direct = new Set(), hidden = [], services=[];
  for(let i=0;i<f.n;i++){
    const s=states[i], distractor=r()<(adversarial?.26:shifted?.14:.08);
    const falseLevel=distractor?1.1+r()*4.2:0, falseLag=Math.floor(r()*9);
    const signals=[];
    const channelCount=3+Number(f.n<40&&r()<.40);
    const channelNames=['metric','log','trace','metric'];
    const primary=(mechanisms.indexOf(f.mechanism)+i)%channelCount;
    for(let c=0;c<channelCount;c++){
      const id='s'+i+'-c'+c, center=10+r()*90, scale=.5+r()*4;
      const kind=channelNames[c], direction=r()<.12?-1:1;
      const sensitivity=c===primary?1.15:.35+r()*.48;
      const local=s.root?sensitivity*s.level:s.level*(c===0||c===2?.8:.42);
      const amplitude=local*(censored&&s.root?.1:1);
      const noiseLevel=shifted?1.25:1;
      const pre=Array.from({length:8},(_,t)=>center+scale*(noise(r)*noiseLevel+(shifted?.18*t:0)));
      const post=Array.from({length:12},(_,t)=>{
        const impact=t>=s.lag?amplitude*(shifted?Math.min(1,.35+(t-s.lag)*.28):1):0;
        const confound=t>=falseLag?falseLevel*(c===0?1:.45):0;
        return r()<(adversarial?.20:shifted?.09:.025)?null:center+scale*(noise(r)*noiseLevel+direction*(impact+confound)+(shifted?.12*t:0));
      });
      if(s.root&&c===primary&&!censored)direct.add(id);
      const signal={id,kind,pre,post};
      if(r()<(shifted?.20:.12))hidden.push({service:'s'+i,signal,cost:kind==='trace'?3:kind==='log'?2:1});
      else signals.push(signal);
    }
    services.push({id:'s'+i,signals});
  }
  const rootIds=roots.map(x=>'s'+x);
  const withheld=new Set(omitted?[rootIds[0]]:[]);
  const decoys=services.map(s=>s.id).filter(id=>!rootIds.includes(id));
  const excludedCount=Math.min(decoys.length,Math.max(1,Math.floor(f.n*(.16+r()*.18))));
  while(withheld.size<excludedCount&&decoys.length){const at=Math.floor(r()*decoys.length);withheld.add(decoys.splice(at,1)[0]);}
  const candidates=services.map(s=>s.id).filter(id=>!withheld.has(id));
  const recovery=pick(r,['pass','fail','partial','relapse','inconclusive']);
  const recoveryChannels=Array.from({length:3},(_,c)=>{
    const pre=Array.from({length:8},()=>1+noise(r)*.12);
    const post=Array.from({length:16},(_,t)=>{
      const bad=recovery==='fail'||recovery==='partial'&&c===1||recovery==='relapse'&&t>=10;
      return (bad?3.2:1.12)+noise(r)*.22+(shifted?.1*Math.sin(t):0);
    });
    return {pre,post:recovery==='inconclusive'&&c===1?post.map(()=>null):post};
  });
  return { input:{services,edges:f.edges.map(([a,b])=>['s'+a,'s'+b]),candidates}, hidden,
    recoveryInput:recoveryChannels, label:{roots:rootIds,omitted,censored,category,recovery:recovery==='relapse'?'partial':recovery,direct:[...direct]}, id:f.id*20+variation, family:f.id };
}

export function* cases(split, start=0, end=splits[split]) {
  for(let i=start;i<end;i++){const f=family(split,i);for(let v=0;v<variations;v++)yield incident(f,v);}
}
export function recoveryDecision(channels, dropout, seed, jitter=0) {
  const r=rng(seed), states=[];
  for(const channel of channels){
    const pre=channel.pre.filter(x=>Number.isFinite(x)&&r()>=dropout);
    const post=channel.post.map((value,t)=>({value,t:t+(r()-.5)*jitter})).filter(p=>Number.isFinite(p.value)&&r()>=dropout).sort((a,b)=>a.t-b.t);
    if(pre.length<3||post.length<5||!post.some(p=>p.t>=11)){states.push('unknown');continue;}
    const baseline=pre.reduce((s,x)=>s+x,0)/pre.length;
    const degraded=post.filter(x=>x.value>baseline*1.7).length;
    const late=post.filter(x=>x.t>=9);
    states.push(degraded===0?'pass':degraded/post.length>.8?'fail':late.some(x=>x.value>baseline*1.7)?'partial':'partial');
  }
  return states.includes('unknown')?'inconclusive':states.every(s=>s==='pass')?'pass':states.every(s=>s==='fail')?'fail':'partial';
}
