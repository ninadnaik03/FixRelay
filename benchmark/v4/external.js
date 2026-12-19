import { readFileSync,statSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readZipMembers } from '../v3/external-rcaeval.js';
import { adaptMetrics } from '../overnight/rcaeval.js';
import { openDiagnosis } from './pr5/open-set.js';
import { diagnoseV4 } from '../../server/src/domain/diagnosis-v4.js';
import { ratio } from '../v3/metrics.js';

const cases=[
  ['A1','adservice_loss/1',1693322053,'adservice'],['A2','adservice_loss/2',1693316537,'adservice'],
  ['A3','adservice_loss/3',1693317308,'adservice'],['A4','adservice_loss/4',1692660354,'adservice'],['A5','adservice_loss/5',1693318081,'adservice'],
  ['C1','currencyservice_cpu/1',1685514134,'currencyservice'],['C2','currencyservice_cpu/2',1685518566,'currencyservice'],
  ['C3','currencyservice_cpu/3',1685523009,'currencyservice'],['C4','currencyservice_cpu/4',1685527349,'currencyservice']
];
const path=process.argv[2];
if(!path||statSync(path).size>34000000)throw new Error('Supply a bounded RE1-OB ZIP or a ZIP prefix (max 34 MB)');
const bytes=readFileSync(path);
const wanted=new Set(cases.flatMap(([,dir])=>['data.csv','inject_time.txt'].map((file)=>'RE1-OB/'+dir+'/'+file)));
const members=readZipMembers(bytes,wanted);
const selection=[];
const median=(xs)=>xs.toSorted((a,b)=>a-b)[Math.floor(xs.length/2)];
function baseline(item) {
  const series=new Map();
  for(const e of item.evidence){
    const key=e.service+'/'+e.payload.name;
    if(!series.has(key))series.set(key,{service:e.service,baseline:e.payload.baseline,values:[]});
    series.get(key).values.push(e.payload.value);
  }
  const strengths=new Map(item.hypotheses.map((h)=>[h.service,0]));
  for(const s of series.values()){
    const center=median(s.values), shift=Math.abs(center-s.baseline)/Math.max(1e-8,Math.abs(center)+Math.abs(s.baseline));
    strengths.set(s.service,Math.max(strengths.get(s.service),shift));
  }
  return [...strengths].sort(([a,x],[b,y])=>y-x||a.localeCompare(b)).map(([service])=>service);
}
for(const [key,dir,annotatedTime,expected] of cases){
  const prefix='RE1-OB/'+dir+'/';
  const csv=members.get(prefix+'data.csv'),time=Number(members.get(prefix+'inject_time.txt'));
  if(!csv||!Number.isFinite(time)){selection.push({key,accessible:false});continue;}
  const item=adaptMetrics(csv,{timeOfInjection:time,affectedService:'frontend'});
  const revised=diagnoseV4(item),prior=openDiagnosis(item),rank=baseline(item);
  if(time!==annotatedTime)throw new Error('Independent label index time does not match '+key);
  selection.push({key,accessible:true,digest:createHash('sha256').update(csv).digest('hex'),observations:item.evidence.length,
    candidates:item.hypotheses.length,eligible:item.hypotheses.some((h)=>h.service===expected),expected,
    revisedAbstains:revised.abstain,priorAbstains:prior.abstain,relativeChangeRank:rank.indexOf(expected)+1});
}
const eligible=selection.filter((x)=>x.eligible);
const report={source:'https://zenodo.org/records/14590730/files/RE1-OB.zip',labelIndex:'https://huggingface.co/datasets/phamquiluan/RCAEval',
  bytes:bytes.length,requested:cases.length,accessible:selection.filter((r)=>r.accessible).length,parsed:selection.filter((r)=>r.observations>0).length,eligible:eligible.length,
  priorCoverage:ratio(eligible.filter((x)=>!x.priorAbstains).length,eligible.length),revisedCoverage:ratio(eligible.filter((x)=>!x.revisedAbstains).length,eligible.length),
  baselineTop1:ratio(eligible.filter((x)=>x.relativeChangeRank===1).length,eligible.length),
  baselineTop3:ratio(eligible.filter((x)=>x.relativeChangeRank>=1&&x.relativeChangeRank<=3).length,eligible.length),selection};
writeFileSync(new URL('./results/external.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log({accessible:report.accessible,parsed:report.parsed,eligible:report.eligible,revisedCoverage:report.revisedCoverage,baselineTop1:report.baselineTop1,baselineTop3:report.baselineTop3});
