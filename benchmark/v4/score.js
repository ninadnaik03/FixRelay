import { baselineRank } from '../baselines.js';
import { predict } from '../v3/calibration.js';
import { summarize, ratio, count } from '../v3/metrics.js';
import { openDiagnosis as previous } from './pr5/open-set.js';
import { aggregateRecovery as previousRecovery } from './pr5/recovery.js';
import { diagnoseV4 } from '../../server/src/domain/diagnosis-v4.js';
import { aggregateRecovery } from '../../server/src/domain/recovery.js';
import { rng, shuffle } from './families.js';

export const seed = (id,salt=0)=>Number(id.slice(1))*32027+salt+82829;
export function diagnosisInput(item) {
  return {service:item.service,environment:item.environment,title:item.title,synthetic:item.synthetic,
    hypotheses:item.hypotheses,evidence:item.evidence.filter((e)=>e.payload?.channel!=='recovery'),recovery:[],deployments:[]};
}
export const pr5=(item)=>previous(item,{force:true});
export const revised=(policy,options={})=>(item)=>diagnoseV4(item,{force:true,policy,...options});
export const rankOnly=(ranked)=>({ranked,abstain:false});
export function scoped(item) {
  const groups=new Map();
  for(const e of item.evidence){
    const p=e.payload||{};
    if(p.mode!=='local'||p.status!=='error'||!p.incidentSignal||e.environment!==item.environment)continue;
    const k=e.service+'/'+p.incidentSignal;
    if(!groups.has(k))groups.set(k,new Set());
    groups.get(k).add(p.independenceKey||e.source);
  }
  return rankOnly(item.hypotheses.map((h)=>({id:h.id,score:groups.get(h.service+'/'+h.category)?.size||0}))
    .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)));
}
export function candidateFeatures(candidate,index,ranking){
  return {score:candidate.evidenceScore,margin:candidate.score-(ranking.ranked[index===0?1:0]?.score??0),sources:candidate.sources,
    unexplained:ranking.features.unexplained,opposition:candidate.contributions.filter((e)=>e.kind==='contradict').length,
    explained:Math.max(0,candidate.evidenceScore)/(Math.max(0,ranking.ranked[0]?.evidenceScore??0)+ranking.features.unexplained+1)};
}
export function methods(config){
  return {
    random:(item,id)=>rankOnly(shuffle(item.hypotheses,rng(seed(id)))),
    temporal:(item)=>baselineRank(item,'temporal'),keyword:(item)=>baselineRank(item,'keyword'),weighted:(item)=>baselineRank(item,'weighted'),
    scoped,learned(item){
      const logic=diagnoseV4(item,{force:true});
      return rankOnly(logic.ranked.map((h,index)=>({id:h.id,score:predict(config.learned,'logistic',{features:candidateFeatures(h,index,logic)})}))
        .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)));
    },
    pr5,revised:revised(config.policy)
  };
}
export function rowFor(entry,rank,{item=entry.item,recovery,received}={}){
  const result=rank(diagnosisInput(item),entry.id);
  const assessment=recovery==='pr5'?previousRecovery(item,{sparse:true}):recovery==='revised'?aggregateRecovery(item,{sparse:true,adaptive:true}):null;
  const label=entry.label;
  const trueRank=result.ranked.findIndex((h)=>label.roots.includes(h.id))+1;
  const eligible=!label.absent&&(!label.censored||(received||[]).some((e)=>e.payload.status==='error'&&item.hypotheses.some((h)=>
    h.service===e.service&&h.category===e.payload.incidentSignal&&label.roots.includes(h.id))));
  const citations=new Set(result.abstain?[]:result.ranked[0]?.contributions?.filter((p)=>p.kind==='support').flatMap((p)=>p.evidenceIds)||[]);
  return {id:entry.id,family:entry.family,group:entry.group,rank:trueRank,listed:label.roots.length>0,absent:label.absent,eligible,
    correct:eligible&&trueRank===1,accepted:!result.abstain,top:result.ranked[0]?.id,status:result.status,
    features:result.features,heuristic:result.heuristic??result.confidence??0,cites:citations.size,
    hits:trueRank===1?label.support.filter((id)=>citations.has(id)).length:0,expectedCites:label.roots.length?label.support.length:0,
    recovery:assessment?.classification,verified:assessment?.verified,expectedRecovery:label.recovery};
}
export function metrics(rows) {
  const list=rows.filter((row)=>row.listed);
  return {...summarize(rows),allListedRejection:ratio(count(list,(r)=>!r.accepted),list.length)};
}
export function panel(cases,index=7) {
  const output=[];
  for(const entry of cases)if(Number(entry.id.slice(1))%20===index)output.push(entry);
  return output;
}
