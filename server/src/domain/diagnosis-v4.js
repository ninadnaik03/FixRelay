import { openDiagnosis } from './open-set.js';
import { eventTime } from './event-time.js';
import { dependencyEdges, isDegraded, observationIndex } from './observations.js';

const lexicon={
  deployment:/\b(release|artifact|canary|rollout)\b/i, configuration:/\b(setting|override|configuration)\b/i,
  database:/\b(database|transaction|replica|lock wait)\b/i, infrastructure:/\b(filesystem|evicted|node lease|storage)\b/i,
  external:/\b(provider|partner|remote endpoint|upstream)\b/i, network:/\b(connection loss|routing loop|retransmits|packet loss)\b/i,
  capacity:/\b(admission queue|retry budget|saturates|exceeds workers)\b/i, cache:/\b(cache|invalidation|keyspace)\b/i,
  queue:/\b(broker|consumer lag|partition leader)\b/i, schema:/\b(serializer|schema|payload validation)\b/i,
  authentication:/\b(token|issuer|identity|key rotation)\b/i
};
const aliases={deploy:'deployment',config:'configuration',upstream:'external',store:'infrastructure'};
const normalize=(kind)=>Object.hasOwn(aliases,kind)?aliases[kind]:kind;
const key=(service,kind)=>service+'\u0000'+normalize(kind);
const blank={positive:[],against:[],score:0,opposition:0,origins:0,channels:0,strong:0};
export const operationalPolicy={minScore:1.35,minMargin:.35,unknownFraction:.82,origins:1};
const lexical=(payload)=>Object.entries(lexicon).filter(([,pattern])=>pattern.test(String(payload.message||'')+' '+String(payload.name||''))).map(([name])=>name);

function buildProfiles(evidence,options,service) {
  const groups=new Map();
  let onset=null;
  for(const entry of evidence){
    const payload=entry.payload||{}, time=eventTime(entry);
    if(!Number.isFinite(time.time))continue;
    if(entry.service===service&&isDegraded(entry)&&(!onset||time.time<onset.time.time))onset={entry,time};
    if(payload.mode!=='local')continue;
    const negative=payload.polarity==='normal'||payload.healthCheck==='healthy';
    if(!negative&&payload.status!=='error'&&payload.severity!=='error')continue;
    const reported=normalize(payload.incidentSignal);
    const derived=lexical(payload);
    const types=Object.hasOwn(lexicon,reported)?[reported]:derived;
    if(!types.length)continue;
    const origin=payload.independenceKey||entry.source||entry.type;
    const channel=payload.signalFamily||entry.type;
    for(const kind of types){
      const points=(payload.trust==='primary'?1.6:payload.trust==='relay'?.72:1.04)*(reported===kind?1:.81)/Math.sqrt(types.length);
      const profile=key(entry.service,kind);
      if(!groups.has(profile))groups.set(profile,new Map());
      const perOrigin=groups.get(profile);
      const source=options.independence===false?entry.id:origin;
      const pair=perOrigin.get(source)||{};
      const side=negative?'against':'positive';
      if(!pair[side]||pair[side].points<points)pair[side]={entry,points,channel,time,explicit:reported===kind,origin};
      perOrigin.set(source,pair);
    }
  }
  const profiles=new Map();
  for(const [name,byOrigin] of groups){
    const pairs=[...byOrigin.values()];
    const positive=pairs.flatMap((e)=>e.positive?[e.positive]:[]);
    const against=options.contradiction===false?[]:pairs.flatMap((e)=>e.against?[e.against]:[]);
    const opposition=against.reduce((sum,e)=>sum+e.points,0);
    const channels=new Set(positive.map((e)=>e.channel)).size;
    const amount=positive.reduce((sum,e)=>sum+e.points,0);
    const disagreement=positive.filter((e)=>against.some((a)=>a.origin===e.origin)).length;
    profiles.set(name,{positive,against,opposition,origins:positive.length,channels,strong:positive.filter((e)=>e.explicit).length,
      score:amount+Math.max(0,channels-1)*.24-opposition*1.15-disagreement*.22});
  }
  return {profiles,onset};
}

function pathsFrom(item,evidence,graph){
  if(!graph||graph==='none')return new Map();
  const links=new Map();
  for(const segment of dependencyEdges(evidence,item.environment)){
    if(!links.has(segment.from))links.set(segment.from,[]);
    links.get(segment.from).push(segment);
  }
  const found=new Map([[item.service,[]]]), queue=[item.service];
  for(let i=0;i<queue.length;i++){
    const trail=found.get(queue[i]);
    if(trail.length>=(graph==='one-hop'?1:3))continue;
    for(const link of links.get(queue[i])||[])if(!found.has(link.to)){
      found.set(link.to,[...trail,link.evidenceId]);
      queue.push(link.to);
    }
  }
  return found;
}

export function decide(features,policy=operationalPolicy,options={}){
  const f=features;
  if(options.rejection!==false&&f.unexplained>=1.05&&f.unexplained>Math.max(.15,f.score)*(policy.unknownFraction??.82))
    return 'suspected_missing_cause';
  if(!f.candidate)return 'unresolved';
  if(f.opposition>=1&&f.score<(policy.minScore??1.35))return 'contradictory_evidence';
  if(f.origins<(policy.origins??1)||f.score<(policy.minScore??1.35))return 'insufficient_evidence';
  if(f.margin<(policy.minMargin??.35))return 'multiple_plausible';
  return 'supported';
}
const reasons={
  suspected_missing_cause:'Local diagnostic evidence is stronger outside the candidate set',unresolved:'No candidate can be evaluated',
  contradictory_evidence:'Comparable observations contradict this diagnosis',insufficient_evidence:'The candidate needs more independent diagnostic evidence',
  multiple_plausible:'The strongest candidate does not clearly outrank the alternatives',supported:'Independent diagnostic evidence supports the leading candidate'
};

export function diagnoseV4(item, options={}) {
  const observed=(item.evidence||[]).filter((e)=>e.environment===item.environment&&e.payload?.channel!=='recovery');
  if(!options.force&&!observed.some((e)=>e.payload?.mode==='local'))return openDiagnosis(item,options);
  // Sorting makes duplicate canonical identities deterministic across input order.
  const {distinct}=observationIndex(observed.toSorted((a,b)=>a.id.localeCompare(b.id)));
  const identities=new Set();
  const evidence=distinct.filter((e)=>{
    const identity=e.observationKey??e.id;
    if(identities.has(identity))return false;
    identities.add(identity);
    return true;
  });
  const {profiles,onset}=buildProfiles(evidence,options,item.service);
  const paths=pathsFrom(item,evidence,options.graph??'none');
  const candidates=new Set();
  const ranked=(item.hypotheses||[]).map((h)=>{
    const lookup=key(h.service||item.service,h.category);
    const compatible=!h.environment||h.environment===item.environment;
    if(compatible)candidates.add(lookup);
    const profile=(compatible&&profiles.get(lookup))||blank;
    const contributions=profile.positive.map((e)=>({kind:'support',points:e.points,evidenceIds:[e.entry.id],
      reason:e.explicit?'Scoped originating instrument identified a local diagnostic':'Local diagnostic text matches the candidate mechanism'}));
    for(const e of profile.against)contributions.push({kind:'contradict',points:-1.15*e.points,evidenceIds:[e.entry.id],reason:'Comparable local measurement was normal'});
    const trail=paths.get(h.service);
    const confirmed=profile.positive[0];
    let bonus=0;
    if(trail?.length&&confirmed){
      const points=options.graph==='weighted'?.55/(trail.length**1.5):.28/trail.length;
      bonus+=points;
      contributions.push({kind:'dependency',points,evidenceIds:[...trail,confirmed.entry.id],reason:'A bounded directed path connects the service to impact'});
    }
    const early=options.temporal!==false&&onset&&profile.positive.find((e)=>e.time.latest<onset.time.earliest&&onset.time.time-e.time.time<1800000);
    if(early){bonus+=.22;contributions.push({kind:'temporal',points:.22,evidenceIds:[early.entry.id,onset.entry.id],reason:'Local evidence precedes the impacted measurement'});}
    return {id:h.id,text:h.text,evidenceScore:profile.score,score:profile.score+bonus,contributions,profile,
      missing:profile.origins?[]:['No comparable local diagnostic evidence']};
  }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  const top=ranked[0];
  const out=[...profiles.entries()].filter(([name])=>!candidates.has(name)).map(([,entry])=>entry)
    .sort((a,b)=>b.score-a.score||b.origins-a.origins)[0]||blank;
  const margin=top?top.score-(ranked[1]?.score??0):0;
  const support=[...profiles.values()].reduce((sum,p)=>sum+Math.max(0,p.score),0);
  const features={candidate:!!top,score:top?.evidenceScore??0,margin,sources:top?.profile.origins??0,
    origins:top?.profile.origins??0,unexplained:Math.max(0,out.score),opposition:top?.profile.opposition??0,
    explained:support?Math.max(0,top?.evidenceScore??0)/support:0};
  const status=decide(features,options.policy,options);
  const heuristic=.72*features.score+.52*margin+.42*features.origins+.55*features.explained-
    1.18*features.unexplained-.68*features.opposition;
  return {status,abstain:status!=='supported',reason:reasons[status],features,heuristic,margin,
    ranked:ranked.map(({profile,...entry})=>({...entry,sources:profile.origins,supported:profile.origins>0})),
    unknown:{strongestUnrepresentedScore:features.unexplained,evidenceIds:out.positive.map((p)=>p.entry.id)},
    scoreKind:'heuristic evidence points',method:'open-set v4',duplicateObservations:observed.length-evidence.length};
}
