import { parentPort,workerData } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { cases,recoveryDecision } from './simulator.js';
import { profiles,rankProfiles,defaultWeights } from '../../server/src/domain/diagnosis-v5.js';
import { empty,scoreRow,recoveryClasses,sigmoid } from './metrics.js';
const {split,start,end,mode,config}=workerData;
const metrics={v5:empty(),anomaly:empty(),temporal:empty(),fixed:empty()};
const stats=[{sum:Array(6).fill(0),sq:Array(6).fill(0),n:0},{sum:Array(6).fill(0),sq:Array(6).fill(0),n:0}];
const calibration=Array.from({length:100},()=>[0,0]);
const families={};
const byCategory={};
const hash=createHash('sha256');
const timings=[];
const started=performance.now();
const weight=config?.weights??defaultWeights;
const confidenceBin=(x)=>Math.max(0,Math.min(99,Math.floor(sigmoid((x-1.5)/2)*100)));
const probability=(x)=>config?.probabilities?.[confidenceBin(x)]??sigmoid((x-1.5)/2);
const acceptance=(r,p)=>r.ranked[0]?.strength>=2.5&&r.unknownScore<=.25&&p>=(config?.threshold??.95);
for(const item of cases(split,start,end)){
  hash.update(JSON.stringify([item.id,item.input,item.label])+'\n');
  const at=performance.now(), observed=profiles(item.input);
  if(mode==='fit'){
    for(const row of observed){const s=stats[Number(item.label.roots.includes(row.id))];s.n++;row.features.forEach((x,i)=>{s.sum[i]+=x;s.sq[i]+=x*x;});}
    continue;
  }
  const ranked=rankProfiles(observed,item.input.candidates,weight);
  if(item.id%20===0)timings.push(performance.now()-at);
  if(mode==='calibrate'){
    const bucket=calibration[confidenceBin(ranked.confidence)];
    bucket[0]++;bucket[1]+=Number(ranked.ranked[0]?.id&&item.label.roots.includes(ranked.ranked[0].id)&&!item.label.omitted&&!item.label.censored);
    continue;
  }
  const p=probability(ranked.confidence), accept=acceptance(ranked,p);
  const v=scoreRow(metrics.v5,ranked,item.label,p,accept);
  const group=byCategory[item.label.category]??=empty();
  scoreRow(group,ranked,item.label,p,accept);
  for(const method of ['anomaly','temporal','fixed']){
    const r=rankProfiles(observed,item.input.candidates,defaultWeights,method==='fixed'?'hybrid':method);
    scoreRow(metrics[method],r,item.label,sigmoid((r.confidence-1.5)/2),true);
  }
  const record=families[item.family]??=[0,0,0,0,0];
  record[0]++;record[1]+=Number(v.first===1);record[2]+=Number(v.accept);record[3]+=Number(v.accept&&v.correct);record[4]+=Number(v.first>0);
  if(split!=='validation'){
    for(const [i,condition] of [0,.25,.5,'jitter'].entries()){
      const state=recoveryDecision(item.recoveryInput,condition==='jitter'?0:condition,item.id+31,condition==='jitter'?6:0);
      metrics.v5.recovery[i][recoveryClasses.indexOf(item.label.recovery)][recoveryClasses.indexOf(state)]++;
    }
    // A deterministic, budgeted replay exposes hidden values only after selection.
    if(item.id%20===0){
      const visible=new Map(item.input.services.map(s=>[s.id,{id:s.id,signals:[...s.signals]}]));
      const actions=item.hidden.map(x=>({...x}));let cost=0,cursor=0;
      let r=ranked;
      for(const budget of [0,1,3,5]){
        while(cursor<actions.length&&budget>cost){
          // Order selection uses visible rankings and costs only.
          let best=-1,bestValue=-Infinity;
          for(let i=cursor;i<actions.length;i++){const a=actions[i];if(cost+a.cost>budget)continue;const position=r.all.findIndex(x=>x.id===a.service);
            const value=1/(1+Math.max(0,position))+.25/a.cost;
            if(value>bestValue){best=i;bestValue=value;}}
          if(best<0)break;
          [actions[cursor],actions[best]]=[actions[best],actions[cursor]];
          const action=actions[cursor++];visible.get(action.service).signals.push(action.signal);cost+=action.cost;
          r=rankProfiles(profiles({...item.input,services:[...visible.values()]}),item.input.candidates,weight);
        }
        const b=metrics.v5.acquisition[[0,1,3,5].indexOf(budget)];
        const ok=r.ranked[0]&&item.label.roots.includes(r.ranked[0].id)&&!item.label.omitted&&!item.label.censored;
        b[0]+=Number(ok&&acceptance(r,probability(r.confidence)));b[1]++;b[2]+=cost;
      }
    }
  }

}
parentPort.postMessage({split,start,end,mode,metrics,stats,calibration,byCategory,families,digest:hash.digest('hex'),timings,elapsedMs:performance.now()-started});
