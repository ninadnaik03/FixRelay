import { recommendEvidence } from './pr5/acquisition.js';
import { planEvidence } from '../../server/src/domain/acquisition-v4.js';
import { diagnoseV4 } from '../../server/src/domain/diagnosis-v4.js';
import { unknownDetection,ratio,count } from '../v3/metrics.js';
import { families,rng,shuffle } from './families.js';
import { familyStructure } from './generate.js';
import { diagnosisInput,metrics,rankOnly,revised,rowFor,scoped,seed } from './score.js';

const missing=(rate)=>(item,random)=>{item.evidence=item.evidence.filter(()=>random()>=rate);};
const jitter=(item,random)=>{
  for(const evidence of item.evidence)evidence.eventTime=evidence.observedAt=new Date(Date.parse(evidence.eventTime)+(random()*2-1)*420000).toISOString();
};
const alternatives=(item)=>{
  const kinds=['deployment','configuration','database','capacity'];
  for(const kind of kinds)if(!item.hypotheses.some((h)=>h.service===item.service&&h.category===kind))item.hypotheses.push({
    id:'added-'+kind,service:item.service,category:kind,text:'Additional '+kind+' hypothesis',supportingEvidenceIds:[],contradictingEvidenceIds:[]
  });
};
const perturb={
  'missing-10':missing(.10),'missing-25':missing(.25),'missing-50':missing(.50),
  outage(item){
    const after=item.recovery[0].windowBounds.post.map(Date.parse);
    const span=after[1]-after[0];
    item.evidence=item.evidence.filter((e)=>{
      const when=Date.parse(e.eventTime)-e.clockOffsetMs;
      return when<after[0]+.23*span||when>after[0]+.72*span;
    });
  },
  channel(item){item.evidence=item.evidence.filter((e)=>e.payload.name!==item.recovery[1].metric);},
  delayed(item,random){
    const cutoff=Date.parse(item.recovery[0].windowBounds.post[1])+140000;
    item.evidence=item.evidence.filter((e)=>Date.parse(e.ingestedAt)+(random()<.34?1150000:0)<=cutoff);
  },
  severity(item,random){item.evidence=item.evidence.filter((e)=>random()>(e.payload.status==='error'||e.payload.window==='degraded'?.46:.14));},
  'jitter-420':jitter,
  duplicate(item){item.evidence.push(...item.evidence.map((e)=>({...e,id:e.id+'-duplicate'})));},
  order(item,random){item.evidence=shuffle(item.evidence,random);},
  expansion:alternatives,
  combined(item,random){missing(.25)(item,random);jitter(item,random);alternatives(item);}
};
export function robustness(panel,config){
  const rank=revised(config.policy);
  const clean=new Map(panel.map((x)=>[x.id,rowFor(x,rank,{recovery:'revised'})]));
  return Object.fromEntries(Object.entries(perturb).map(([name,transform])=>{
    const rows=[],before=[];
    for(const x of panel){
      const item=structuredClone(x.item);
      transform(item,rng(seed(x.id)));
      rows.push(rowFor(x,rank,{item,recovery:'revised'}));
      before.push(rowFor(x,()=>rankOnly([]),{item,recovery:'pr5'}));
    }
    const stable=count(rows,(r)=>{
      const base=clean.get(r.id);
      return base.top===r.top&&base.accepted===r.accepted&&base.recovery===r.recovery;
    });
    return [name,{...metrics(rows),pr5Recovery:metrics(before).recovery,invariance:ratio(stable,rows.length)}];
  }));
}

export function ablations(panel,config){
  const versions={complete:{},'one-hop':{graph:'one-hop'},'multi-hop':{graph:'multi'},'weighted-graph':{graph:'weighted'},
    'without-rejection':{rejection:false},'without-origins':{independence:false},'without-temporal':{temporal:false},
    'without-contradiction':{contradiction:false}};
  return Object.fromEntries(Object.entries(versions).map(([name,options])=>[name,metrics(panel.map((x)=>rowFor(x,revised(config.policy,options))))]));
}

const priority=['log','trace','metric','configuration','deploy','baseline'];
export const policies={
  random:(_item,_diagnosis,menu,random)=>menu[Math.floor(random()*menu.length)],
  cheapest:(_item,_diagnosis,menu)=>menu.toSorted((a,b)=>a.cost-b.cost||a.id.localeCompare(b.id))[0],
  fixed:(_item,_diagnosis,menu)=>menu.toSorted((a,b)=>priority.indexOf(a.mode)-priority.indexOf(b.mode)||a.id.localeCompare(b.id))[0],
  pr5:(item,diagnosis,menu)=>recommendEvidence(item,diagnosis,menu)[0],
  revised:(item,diagnosis,menu)=>planEvidence(item,diagnosis,menu)[0]
};
export function acquire(entry,config,select,{budget=10,costCap=Infinity,salt=0}={}){
  let item=diagnosisInput(entry.item);
  const menu=entry.actions.map(({id,service,mode,cost,sourceClass})=>({id,service,mode,cost,sourceClass}));
  let cost=0;
  const received=[],result=[],random=rng(seed(entry.id,salt));
  for(let phase=0;phase<=budget;phase++){
    const diagnosis=diagnoseV4(item,{force:true,policy:config.policy});
    result.push({...rowFor(entry,()=>diagnosis,{item,received}),cost,phase});
    if(phase===budget)break;
    const publicMenu=menu.filter((a)=>cost+a.cost<=costCap);
    if(!publicMenu.length)break;
    const selection=select(item,diagnosis,publicMenu.map((a)=>({...a})),random);
    const selected=publicMenu.find((a)=>a.id===selection?.id);
    if(!selected)throw new Error('Unavailable acquisition action');
    menu.splice(menu.findIndex((a)=>a.id===selected.id),1);
    const outcome=entry.hidden[selected.id]; // Disclosure occurs only after selection.
    received.push(...outcome);
    item={...item,evidence:[...item.evidence,...outcome]};
    cost+=selected.cost;
  }
  return result;
}
function measure(rows,start) {
  const answers=count(rows,(r)=>r.accepted&&r.correct), bad=count(rows,(r)=>r.accepted&&!r.correct);
  const accepted=answers+bad, gained=answers-count(start,(r)=>r.accepted&&r.correct);
  return {cases:rows.length,answers,bad,gained,additionalIncorrectAcceptances:bad-count(start,(r)=>r.accepted&&!r.correct),
    coverage:ratio(accepted,rows.length),selective:ratio(answers,accepted),unresolved:rows.length-accepted,
    resolved:accepted-count(start,(r)=>r.accepted),cost:rows.reduce((s,r)=>s+r.cost,0),
    costPerAdditionalCorrect:ratio(rows.reduce((s,r)=>s+r.cost,0),Math.max(0,gained))};
}
export function acquisition(panel,config) {
  const budgets=[0,1,2,3,5,10], costBudgets=[5,10,20,30];
  return Object.fromEntries(Object.entries(policies).map(([key,select])=>{
    const paths=panel.map((x)=>acquire(x,config,select));
    const initial=paths.map((path)=>path[0]);
    const countBudget=Object.fromEntries(budgets.map((b)=>[b,measure(paths.map((path)=>path[b]||path.at(-1)),initial)]));
    const costBudget=Object.fromEntries(costBudgets.map((c)=>[c,measure(panel.map((x)=>acquire(x,config,select,{budget:30,costCap:c}).at(-1)),initial)]));
    return [key,{countBudget,costBudget}];
  }));
}
export function controls(panel,config) {
  const rank=revised(config.policy);
  const rows={},random=rng(71837);
  const permuted=shuffle(panel.map((x)=>x.label),random);
  const baseline=panel.map((x)=>rowFor(x,rank));
  for(const [index,x] of panel.entries()){
    const arrange=(fn)=>rankOnly(x.item.hypotheses.toSorted(fn));
    const ids=shuffle(x.item.hypotheses.map((h)=>h.id),random);
    const old=new Map(ids.map((id,i)=>[id,x.item.hypotheses[i].id]));
    const rename={...x.item,hypotheses:x.item.hypotheses.map((h,i)=>({...h,id:ids[i]}))};
    const mapped=(item)=>{
      const result=rank(item);
      return {...result,ranked:result.ranked.map((h)=>({...h,id:old.get(h.id)}))};
    };
    const tests={
      'candidate-order':rowFor(x,rank,{item:{...x.item,hypotheses:shuffle(x.item.hypotheses,random)}}),
      'candidate-id':rowFor(x,mapped,{item:rename}), 'metadata-only':rowFor(x,()=>arrange((a,b)=>Number(b.service===x.item.service)-Number(a.service===x.item.service))),
      'label-permutation':rowFor({...x,label:permuted[index]},rank),
      'signal-count':rowFor(x,scoped),
      'annotation-free':rowFor(x,rank,{item:{...x.item,hypotheses:x.item.hypotheses.map((h)=>({...h,supportingEvidenceIds:[],contradictingEvidenceIds:[]}))}})
    };
    for(const [name,row] of Object.entries(tests))(rows[name]??=[]).push(row);
  }
  return Object.fromEntries(Object.entries(rows).map(([key,value])=>[key,{...metrics(value),sameAcceptance:ratio(count(value,(r)=>r.accepted===baseline[value.indexOf(r)].accepted),value.length)}]));
}
function signature(family) {
  const f=familyStructure(family), counts=new Map();
  const add=(key)=>counts.set(key,(counts.get(key)||0)+1);
  const degree=new Map();
  for(const [a,b,channel,delay] of f.edges){
    add('typed:'+a+'/'+b+'/'+channel);add('interval:'+channel+'/'+Math.floor(delay/25));degree.set(a,(degree.get(a)||0)+1);
  }
  for(const [a,n] of degree) add('degree:'+a+'/'+n);
  add('regime:'+f.regime);add('kind:'+f.kind);add('propagation:'+f.propagation);add('schedule:'+f.duration);add('response:'+f.response);
  return [...counts.entries()];
}
function distance(a,b){
  let both=0,union=0;
  for(const [tag,count] of a){
    const right=b.get(tag)||0;
    both+=Math.min(count,right);union+=Math.max(count,right);
  }
  for(const [tag,count] of b)if(!a.has(tag))union+=count;
  return both/union;
}
export function similarity(split,panel){
  const familiesAll=[...families()];
  const reference=familiesAll.filter((f)=>['development','validation','calibration'].includes(f.split)).map((f)=>new Map(signature(f)));
  const samples=familiesAll.filter((f)=>f.split===split);
  const scores=samples.map((f)=>{
    const source=new Map(signature(f));
    return Math.max(...reference.map((target)=>distance(source,target)));
  }).sort((a,b)=>a-b);
  const shapes=new Map(samples.map((f)=>[f.id,f.template]));
  const templatesBySplit=Object.fromEntries([...new Set(familiesAll.map((f)=>f.split))].map((key)=>[key,[...new Set(familiesAll.filter((f)=>f.split===key).map((f)=>f.template))]]));
  const formats=new Set(panel.map((x)=>x.item.evidence.slice(0,20).map((e)=>e.type+'/'+e.payload.mode).join('/')));
  const byCount=new Map();
  for(const x of panel){
    const n=x.item.hypotheses.length;
    const cell=byCount.get(n)||{n:0,absent:0};
    cell.n++;cell.absent+=Number(x.label.absent);byCount.set(n,cell);
  }
  const countDetection=unknownDetection(panel.map((x)=>({absent:x.label.absent,score:x.item.hypotheses.length})),(e)=>e.score);
  return {cohorts:templatesBySplit,representativeFamilies:shapes.size,referenceFamilies:reference.length,medianNearest:scores[Math.floor(scores.length/2)],
    p90Nearest:scores[Math.floor(scores.length*.9)],above90:scores.filter((x)=>x>=.90).length,exact:scores.filter((x)=>x===1).length,
    diagnosticGrammarPatterns:formats.size,countsByCandidateSize:Object.fromEntries(byCount),countOnlyAuRoc:countDetection.auroc};
}
