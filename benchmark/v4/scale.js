import { performance } from 'node:perf_hooks';
import { cpus,platform,release,totalmem } from 'node:os';
import { writeFileSync } from 'node:fs';
import { openDiagnosis as pr5 } from './pr5/open-set.js';
import { evidenceGraph as previousGraph } from './pr5/graph.js';
import { aggregateRecovery as previousRecovery } from './pr5/recovery.js';
import { diagnose } from '../../server/src/domain/intelligence.js';
import { evidenceGraph } from '../../server/src/domain/graph.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { buildHandoff } from '../../server/src/domain/handoff.js';

export function workload(n){
  const clock=(seconds)=>new Date(Date.UTC(2026,0,5)+seconds*1000).toISOString();
  const scope={service:'checkout',environment:'scale'};
  const e=(id,type,time,payload,service='checkout')=>({...scope,service,id,type,observedAt:clock(time),eventTime:clock(time),source:'monitor',
    observationKey:id,provenance:'v4 scale fixture',payload});
  const evidence=Array.from({length:n-27},(_,i)=>{
    const time=20+i*5;
    if(i%70===0)return e('E'+i,'deploy',time,{message:'release marker'});
    if(i%8===0)return e('E'+i,'trace',time,{mode:'path',peerService:'ledger',status:'error'});
    if(i%11===0)return e('E'+i,'log',time,{mode:'local',incidentSignal:'database',message:'transaction lock wait',
      trust:'primary',status:'error',independenceKey:'pool-'+(i%4)},'ledger');
    return e('E'+i,'metric',time,{name:'errors',unit:'%',window:'impact',value:4+i%3,baseline:1});
  });
  const recovery=[];const windows=['baseline','impact','post'],ranges=[[-3600,-400],[300,1800],[2300,4850]];
  const samples=windows.flatMap((window,phase)=>Array.from({length:9},(_,i)=>
    e('M'+phase+'-'+i,'metric',ranges[phase][0]+(ranges[phase][1]-ranges[phase][0])*i/8,
      {name:'latency',unit:'ms',value:phase===1?300:90,window,channel:'recovery'})));
  evidence.push(...samples);
  recovery.push({...scope,id:'r',metric:'latency',threshold:150,unit:'ms',direction:'below',beforeWindow:'impact',afterWindow:'post',baselineWindow:'baseline',
    incidentTime:clock(0),fixTime:clock(2050),evidenceIds:samples.map((x)=>x.id),windowBounds:Object.fromEntries(windows.map((w,i)=>[w,ranges[i].map(clock)]))});
  return {...scope,title:'Equivalent scale workload',synthetic:true,deployments:[],hypotheses:Array.from({length:10},(_,i)=>({
    id:'H'+i,service:i%2?'ledger':'checkout',category:['database','deployment','configuration','capacity','external'][i%5],
    text:'Hypothesis '+i,supportingEvidenceIds:[],contradictingEvidenceIds:[]})),evidence,recovery};
}

const p=(samples,value)=>samples.toSorted((a,b)=>a-b)[Math.ceil(samples.length*value)-1];
if(process.argv[1]?.replaceAll('\\','/').endsWith('/v4/scale.js')){
  const previous=process.argv[2]==='pr5';
  const mode=previous?'pr5':'revised';
  const rank=previous?pr5:diagnose,graph=previous?previousGraph:evidenceGraph;
  const assess=previous?(x)=>previousRecovery(x,{sparse:true}):(x)=>aggregateRecovery(x,{sparse:true,adaptive:true});
  const stages={ranking:rank,graph,recovery:assess,handoff:(item)=>buildHandoff(item,{ranking:rank(item),recovery:assess(item)})};
  const rows=[];
  for(const n of [100,1000,5000,10000,25000]){
    const item=workload(n),repeats=n===25000?9:16;
    for(const [stage,run] of Object.entries(stages)){
      for(let i=0;i<3;i++)run(item);
      const ms=[],heap=[];
      for(let j=0;j<repeats;j++){
        globalThis.gc?.();
        const prior=process.memoryUsage().heapUsed,start=performance.now();
        const result=run(item);
        ms.push(performance.now()-start);
        heap.push(Math.max(0,process.memoryUsage().heapUsed-prior));
        if(!result)throw new Error('No benchmark output');
      }
      rows.push({n,stage,repeats,p50:p(ms,.5),p95:p(ms,.95),p99:p(ms,.99),
        throughput:repeats*1000/ms.reduce((a,b)=>a+b,0),heapP95:p(heap,.95),rss:process.memoryUsage().rss});
    }
  }
  const location=new URL('./results/scale-'+mode,import.meta.url);
  writeFileSync(new URL(location.href+'.json'),JSON.stringify({mode,hardware:{node:process.version,cpu:cpus()[0]?.model,logical:cpus().length,
    platform:platform(),release:release(),memory:totalmem()},rows},null,2)+'\n');
  writeFileSync(new URL(location.href+'.csv'),Object.keys(rows[0]).join(',')+'\n'+rows.map((row)=>Object.values(row).join(',')).join('\n')+'\n');
  console.table(rows.filter((row)=>row.n===25000));
}
