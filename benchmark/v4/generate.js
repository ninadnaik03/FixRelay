import { families, categoryNames, mechanisms, primaryTopology, rng, shuffle } from './families.js';
import { shiftedTopology, propagateShift, shiftedReading } from './shift.js';

const ports=['frontend','ledger','router','worker','identity','catalog','provider','storage','proxy','sync','index','broker','media','api','cache'];
const shiftedPorts=['arch','loom','opal','tidal','flint','spire','beacon','tidbit','dune','drift','silo','ridge','kestrel','forge','rill'];
const modes=['log','trace','metric','deploy','configuration','baseline'];
const choose=(random, values)=>values[Math.floor(random()*values.length)];
const clock = (date, second) => new Date(date + Math.round(second * 1000)).toISOString();

function propagate(edges,roots,f,severity){
  const paths=new Map(roots.map((root,i)=>[root.site,{time:i*80,level:severity*(1-i*.2)}]));
  const loss={rpc:.83,async:.60,hedge:.49,backup:.38,quorum:.50,retry:1.04,bridge:.79};
  for(let hop=0;hop<5;hop++)for(const [from,to,channel,lag] of edges){
    const seen=paths.get(to);
    if(!seen||roots.some((root)=>root.site===from))continue;
    const level=Math.min(1.5,seen.level*(loss[channel]+(f.propagation==='retry'?.09:0)));
    const time=seen.time+lag+hop*(f.response+4);
    if(level>.17&&(!paths.has(from)||paths.get(from).time>time))paths.set(from,{time,level});
  }
  return paths;
}

export function familyStructure(f){
  return { template:f.template, width:f.width, kind:f.kind, secondary:f.secondary, regime:f.group, response:f.response,
    propagation:f.propagation, duration:f.sampled, trigger:f.trigger,
    edges:(f.split==='challenge'?shiftedTopology:primaryTopology)(f) };
}

function catalog(services, f, n) {
  const random=rng(28169+f.id*5197+n*8303);
  const all=services.flatMap((service,site)=>categoryNames.map((category)=>({service,site,category})));
  const want=6+(n*5+f.id*3)%15;
  const picked=shuffle(all,random).slice(0,want);
  return {all,hypotheses:picked.map((entry,index)=>({ ...entry,id:'H'+(index+1),
    text:entry.category+' fault on '+entry.service,supportingEvidenceIds:[],contradictingEvidenceIds:[] }))};
}

function selectFaults(group,kind,secondary,menu,random) {
  const absent=group==='missing-cause'||random()<.09;
  const membership=new Set(menu.hypotheses.map((h)=>h.service+'/'+h.category));
  const inventory=absent?menu.all.filter((h)=>!membership.has(h.service+'/'+h.category)):menu.hypotheses;
  const pool=inventory.filter((h)=>h.category===kind&&(group!=='cascade'||h.site>=2));
  const first=choose(random,pool.length?pool:inventory);
  const another=inventory.filter((h)=>h.site!==first.site);
  const matching=another.filter((h)=>h.category===secondary);
  return {absent,roots:group==='simultaneous'&&another.length?[first,choose(random,matching.length?matching:another)]:[first]};
}

function recordBuilder(f,services,environment,origin,random) {
  let next=0;
  const offsets=services.map(()=>Math.round((random()-.5)*(f.split==='challenge'?184000:78000)));
  return (site,type,seconds,payload,source)=>{
    const id='E'+(++next), clockOffsetMs=offsets[site];
    const time=clock(origin,seconds+clockOffsetMs/1000);
    return {id,service:services[site],environment,type,source,observationKey:source+':'+id,observedAt:time,eventTime:time,
      ingestedAt:clock(origin,seconds+4+random()*(f.group==='delayed'?490:50)),clockOffsetMs,clockUncertaintyMs:2800+f.response*3400,
      provenance:'v4 simulated instrumentation',payload};
  };
}

function recovery(f,random,record,origin,item,latent){
  const duration=2700+f.response*290+f.sampled*47;
  const windows=[[-4800,-570],[430,1840],[2340,2340+duration]], names=['baseline','degraded','post'];
  const metricCount=f.trigger===0?3:2;
  for(let metric=0;metric<metricCount;metric++){
    const name=['error percent','tail latency','queue depth'][metric], unit=['%','ms','count'][metric], scale=[1,85,13][metric];
    const ids=[];
    for(const [window,[start,end]] of windows.entries()){
      const count=latent==='inconclusive'&&window===2&&metric===1?1: (window===2?9:6)+f.sampled%5+metric;
      for(let i=0;i<count;i++){
        const fraction=i/Math.max(count-1,1);
        const spacing=(fraction**(f.split==='challenge'?0.75+f.response*.23:0.9+f.trigger*.15));
        let target=window===0?.85:window===1?3.6:1.06;
        if(window===2&&latent==='fail')target=3.89;
        if(window===2&&latent==='partial'&&metric===1)target=fraction>(f.group==='relapse'?.68:.53)?3.62:1.24;
        if(window===2&&latent==='pass'&&f.response===4)target+=.8*(1-fraction)**2;
        const z=f.split==='challenge'?shiftedReading(random,target,window,fraction):target+(random()+random()+random()-1.5)*(.32+f.trigger*.07);
        const entry=record(0,'metric',start+(end-start)*spacing+(random()-.5)*35,
          {name,unit,value:z*scale,window:names[window],channel:'recovery'},'monitor-'+metric);
        item.evidence.push(entry);
        ids.push(entry.id);
      }
    }
    item.recovery.push({id:'R'+metric,service:item.service,environment:item.environment,metric:name,unit,direction:'below',threshold:2.1*scale,
      baselineWindow:names[0],beforeWindow:names[1],afterWindow:names[2],incidentTime:clock(origin,0),fixTime:clock(origin,2080),
      evidenceIds:ids,windowBounds:Object.fromEntries(names.map((name,i)=>[name,[clock(origin,windows[i][0]-110),clock(origin,windows[i][1]+120)]]))});
  }
}

const selectFields=(source, keys)=>Object.fromEntries(keys.filter((k)=>Object.hasOwn(source,k)).map((k)=>[k,source[k]]));
export function project(item){
  const p=['message','incidentSignal','mode','status','severity','polarity','trust','independenceKey','signalFamily','peerService','value','baseline','unit','name','window','channel','healthCheck'];
  return { title:item.title,service:item.service,environment:item.environment,synthetic:item.synthetic,deployments:[],
    hypotheses:item.hypotheses.map((h)=>selectFields(h,['id','text','service','category','supportingEvidenceIds','contradictingEvidenceIds'])),
    evidence:item.evidence.map((e)=>({...selectFields(e,['id','type','service','environment','observedAt','eventTime','ingestedAt','clockOffsetMs','clockUncertaintyMs','observationKey','source','provenance']),payload:selectFields(e.payload,p)})),
    recovery:item.recovery.map((r)=>selectFields(r,['id','service','environment','metric','unit','direction','threshold','baselineWindow','beforeWindow','afterWindow','incidentTime','fixTime','evidenceIds','windowBounds'])) };
}

export function generate(f,index) {
  const random=rng(454003+f.id*6947+index*572087);
  const shift=f.split==='challenge';
  const origin=Date.UTC(2025,4,8)+(f.id*20+index)*5400000;
  const names=shuffle((shift?shiftedPorts:ports).slice(0,f.width),rng(4647+f.id*1381));
  const environment=shift?'edge-grid':['canary','production','batch'][f.trigger];
  const menu=catalog(names,f,index);
  const {absent,roots}=selectFaults(f.group,f.kind,f.secondary,menu,random);
  const links=(shift?shiftedTopology:primaryTopology)(f);
  const wave=(shift?propagateShift:propagate)(links,roots,f,.67+random()*.72);
  const record=recordBuilder(f,names,environment,origin,random);
  const evidence=[],support=[],actions=[],hidden={};
  const censored=f.group==='insufficient'||random()<(shift?.075:.05);
  const start=wave.get(0);
  evidence.push(record(0,'metric',start?.time??150,{name:'requests failed',unit:'%',window:'impact',baseline:1,value:5+random()*5,mode:'impact'},'sli'));
  for(const [caller,callee,type,lag] of links){
    if(random()<(shift?.31:.16))continue;
    const hit=wave.get(callee);
    evidence.push(record(caller,'trace',hit?.time??-90,{mode:'path',peerService:names[callee],status:hit?'error':'ok',message:type+' call sample'},'edge traces'));
    if(hit&&random()<.34)evidence.push(record(caller,'metric',hit.time+lag,{name:'latency',window:'impact',unit:'ms',value:200+random()*90,baseline:45,mode:'impact'},'arrival monitor'));
  }
  const makeReading=(site,kind,step,positive,noise=0)=>{
    const channel=['log','trace','metric','deploy','log','metric'][step%6];
    const trust=random()<(noise+(shift?.22:.13))?'relay':'primary';
    const infer=positive?(random()>(shift?.31:.22)?kind:undefined):kind;
    const text=choose(random,mechanisms[kind]);
    return record(site,channel,-210+step*46+random()*160,
      {mode:'local',...(infer&&{incidentSignal:infer}),message:positive?text:'Comparable local probe remained normal',
        status:positive?'error':'ok',...(!positive&&{polarity:'normal'}),trust,
        independenceKey:site+':instrument-'+step%6,signalFamily:step===1?'span':step===2?'telemetry':step===3?'change':step===4?'control-plane':'runtime'},
    'observer-'+step%6);
  };
  const used=new Set(roots.map((root)=>root.site));
  for(const root of roots){
    const n=censored?0:index%(shift?3:5)===0?1:2+f.response%3;
    for(let i=0;i<n;i++){
      const e=makeReading(root.site,root.category,i,true);
      evidence.push(e);
      support.push(e.id);
    }
    if(f.group==='contradictory'||random()<.11)evidence.push(makeReading(root.site,root.category,7,false));
  }
  const rivals=shuffle(menu.hypotheses.filter((h)=>!used.has(h.site)),random).slice(0,1+f.trigger);
  for(const [i,rival] of rivals.entries()){
    if(random()<(shift?.13:.25))continue;
    const e=makeReading(rival.site,rival.category,i%3,true,shift?.31:.53);
    evidence.push(e);
    if(random()<.34)evidence.push(makeReading(rival.site,rival.category,i+5,false));
    if(random()<.24)evidence.push({...e,id:e.id+'-relay',source:'forwarded alerts'});
  }
  if(f.group==='correlation'||random()<.7){
    const site=Math.floor(random()*names.length);
    evidence.push(record(site,'deploy',-40,{mode:'context',message:'Routine release deployed',status:'ok'},'release registry'));
  }
  const selectedSites=shuffle(names.map((_,i)=>i),random).slice(0,5);
  for(const site of selectedSites)for(const [m,mode] of modes.entries()){
    const id='A'+site+'-'+m, cost=[2,4,3,1,2,3][m]+site%2;
    actions.push({id,service:names[site],mode,cost,sourceClass:['runtime','span','telemetry','change','control-plane','baseline'][m]});
    const fault=roots.find((root)=>root.site===site);
    const compatible=fault&&(m<3||m===3&&fault.category==='deployment'||m===4&&fault.category==='configuration');
    if(compatible&&random()>(shift?.29:.18)) hidden[id]=[makeReading(site,fault.category,m,true)];
    else {
      const type=mode==='configuration'?'log':mode==='baseline'?'metric':mode;
      hidden[id]=[record(site,type,35+random()*120,{mode:'context',message:'Measurement within expected range',status:'ok'},'manual '+mode)];
    }
  }
  for(const hypothesis of menu.hypotheses){
    hypothesis.supportingEvidenceIds=evidence.filter((e)=>e.service===hypothesis.service&&e.payload.incidentSignal===hypothesis.category&&e.payload.status==='error'&&random()>.44).map((e)=>e.id);
    hypothesis.contradictingEvidenceIds=evidence.filter((e)=>e.service===hypothesis.service&&e.payload.incidentSignal===hypothesis.category&&e.payload.polarity==='normal'&&random()>.46).map((e)=>e.id);
  }
  if(index%6===0&&evidence[1])menu.hypotheses[0].supportingEvidenceIds.push(evidence[1].id);
  const latent=['partial','relapse'].includes(f.group)?choose(random,['partial','partial','inconclusive','fail']):
    choose(random,['pass','pass','pass','partial','fail','inconclusive']);
  const item={title:'Service degradation',service:names[0],environment,synthetic:true,deployments:[],hypotheses:menu.hypotheses,evidence,recovery:[]};
  recovery(f,random,record,origin,item,latent);
  return {id:'V'+(f.id*20+index),family:f.id,cohort:f.cohort,group:f.group,split:f.split,item:project(item),actions,hidden,
    label:{ roots:menu.hypotheses.filter((h)=>roots.some((root)=>h.service===root.service&&h.category===root.category)).map((h)=>h.id),
      absent,censored,support,recovery:latent }};
}

export function* cases(split,{offset=0,limit=Infinity}={}){
  let examined=0, emitted=0;
  for(const family of families())if(family.split===split)for(let index=0;index<20;index++){
    if(examined++<offset)continue;
    if(emitted++>=limit)return;
    yield generate(family,index);
  }
}
