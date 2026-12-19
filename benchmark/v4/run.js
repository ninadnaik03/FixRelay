import { mkdirSync,readFileSync,writeFileSync,existsSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { cpus,totalmem,release,platform } from 'node:os';
import { cases } from './generate.js';
import { verify,sha } from './integrity.js';
import { rng } from './families.js';
import { calibrationMetrics,predict } from '../v3/calibration.js';
import { unknownDetection } from '../v3/metrics.js';
import { methods,metrics,panel,rowFor } from './score.js';
import { ablations,acquisition,controls,robustness,similarity } from './studies.js';
import { verifySeal } from './seal.js';

const [split='development',mode,from,length]=process.argv.slice(2);
const here=new URL('./',import.meta.url), root=new URL('./results/',here);
const frozen=verify(mode==='verify'?[split]:[]);
verifySeal();
const canon=(file)=>readFileSync(new URL(file,here),'utf8').replaceAll('\r\n','\n');
const configBytes=readFileSync(new URL('decision.json',root),'utf8');
const config=JSON.parse(configBytes);
if(JSON.stringify(config.manifest)!==JSON.stringify(frozen.sources))throw new Error('Decision and manifest do not match');
for(const [file,digest] of Object.entries(config.implementation))if(sha(canon(file))!==digest)throw new Error('Implementation differs from frozen fit: '+file);
const archived=JSON.parse(readFileSync(new URL('prior-audit.json',root)));
for(const [file,digest] of Object.entries(archived.snapshot))if(sha(canon('pr5/'+file))!==digest)throw new Error('PR #5 snapshot differs: '+file);
const study=['final','challenge'].includes(split)&&mode!=='batch';
const bounds=mode==='batch'?{offset:Number(from),limit:Number(length)}:{};
if(mode==='batch'&&!(Number.isSafeInteger(bounds.offset)&&bounds.offset>=0&&Number.isSafeInteger(bounds.limit)&&bounds.limit>0))
  throw new Error('Use: split batch OFFSET POSITIVE_LIMIT');
const folder=new URL(mode==='batch'?split+'-batch-'+from+'-'+length+'/':split+'/',root);
mkdirSync(folder,{recursive:true});
const write=(name,content)=>writeFileSync(new URL(name,folder),content);
const json=(name,value)=>write(name,JSON.stringify(value,null,2)+'\n');
const csv=(rows)=>rows.map((row)=>row.map((cell)=>'"'+String(cell??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
const started=performance.now();

function bootstrap(v4,prior,strong){
  const strata=new Map();
  for(const [i,r] of v4.entries()){
    if(!strata.has(r.group))strata.set(r.group,new Map());
    const families=strata.get(r.group);
    if(!families.has(r.family))families.set(r.family,Array(9).fill(0));
    const data=[Number(r.listed),Number(r.rank===1),Number(prior[i].rank===1),Number(strong[i].rank===1),
      Number(r.accepted&&r.correct),Number(r.accepted),1,Number(r.absent&&!r.accepted),Number(r.absent)];
    const f=families.get(r.family); data.forEach((x,j)=>f[j]+=x);
  }
  const random=rng(31973), result={};
  const buckets=[...strata.values()].map((n)=>[...n.values()]);
  for(let trial=0;trial<250;trial++){
    const total=Array(9).fill(0);
    for(const group of buckets)for(let i=0;i<group.length;i++)group[Math.floor(random()*group.length)].forEach((x,j)=>total[j]+=x);
    const [listed,hits,p5,strongest,correct,answers,n,rejected,absent]=total;
    for(const [name,value] of Object.entries({top1:hits/listed,gainPr5:(hits-p5)/listed,gainStrongest:(hits-strongest)/listed,
      selective:correct/answers,coverage:answers/n,omittedRecall:rejected/absent}))if(Number.isFinite(value))(result[name]??=[]).push(value);
  }
  return Object.fromEntries(Object.entries(result).map(([key,items])=>{
    items.sort((a,b)=>a-b);
    return [key,{low:items[Math.floor(items.length*.025)],high:items[Math.ceil(items.length*.975)-1],replicates:items.length}];
  }));
}

function risk(rows,prop){
  const list=rows.toSorted((a,b)=>b[prop]-a[prop]),points=[];
  let bad=0,area=0,previous=0;
  for(const [i,row] of list.entries()){
    bad+=Number(!row.correct);
    if(list[i+1]?.[prop]===row[prop])continue;
    const coverage=(i+1)/list.length, risk=bad/(i+1);
    area+=(coverage-previous)*risk;previous=coverage;
    points.push({coverage,risk,threshold:row[prop],accepted:i+1});
  }
  return {area,points,byCoverage:Object.fromEntries([.5,.6,.7,.75,.8,.9,.95].map((x)=>[x,points.find((p)=>p.coverage>=x)])),
    byAccuracy:Object.fromEntries([.85,.90,.95].map((x)=>[x,points.filter((p)=>1-p.risk>=x).at(-1)?.coverage??0]))};
}
function calibrated(rows,method,model){
  const result=calibrationMetrics(rows,method,model);
  const nll=rows.reduce((sum,row)=>{
    const p=Math.min(1-1e-8,Math.max(1e-8,predict(model,method,row)));
    return sum-Math.log(row.correct?p:1-p);
  },0)/rows.length;
  return {...result,nll};
}

const corePath=new URL('clean.json',folder);
let report;
if(mode==='resume'&&existsSync(corePath)){
  report=JSON.parse(readFileSync(corePath));
  if(report.decision!==sha(configBytes))throw new Error('Cannot resume with a different policy');
} else {
  const adapters=methods(config), names=Object.keys(adapters);
  const data=Object.fromEntries(names.map((name)=>[name,[]]));
  for(const entry of cases(split,bounds))for(const name of names)data[name].push(rowFor(entry,adapters[name],
    {recovery:['pr5','revised'].includes(name)?name:null}));
  const tested=data.revised;
  if(!tested.length)throw new Error('Empty split');
  const comparisons=Object.fromEntries(Object.entries(data).map(([name,rows])=>[name,metrics(rows)]));
  const selection=Object.keys(adapters).filter((name)=>!['pr5','revised'].includes(name)).sort((a,b)=>comparisons[b].top1.value-comparisons[a].top1.value)[0];
  const scored=tested.map((row)=>({...row,confidence:predict(config.models[config.preferred],config.preferred,row)}));
  const curves={raw:risk(scored,'heuristic'),calibrated:risk(scored,'confidence')};
  const display=({points,...summary})=>({...summary,points:points.filter((_,i)=>i%Math.max(1,Math.floor(points.length/350))===0||i===points.length-1)});
  const c=Object.fromEntries(Object.entries(curves).map(([name,result])=>[name,display(result)]));
  report={split,bounds,decision:sha(configBytes),scenarios:tested.length,families:new Set(tested.map((r)=>r.family)).size,
    comparisons,strongest:selection,intervals:bootstrap(tested,data.pr5,data[selection]),calibration:{preferred:config.preferred,
      ...Object.fromEntries(Object.entries(config.models).map(([name,model])=>[name,calibrated(tested,name,model)]))},
    risk:c,detect:unknownDetection(tested,(row)=>row.features.unexplained-row.features.score),
    examples:{incorrectAccepted:tested.find((r)=>r.accepted&&!r.correct),omittedRejected:tested.find((r)=>r.absent&&!r.accepted),
      knownWithheld:tested.find((r)=>r.eligible&&!r.accepted),falseVerification:tested.find((r)=>r.verified&&r.expectedRecovery!=='pass')??null},
    hardware:{node:process.version,cpu:cpus()[0]?.model,logical:cpus().length,platform:platform(),release:release(),memory:totalmem()},
    repeated:{clean:tested.length*names.length}};
  write('risk.csv',csv([['method','coverage','risk','threshold','accepted'],...Object.entries(curves).flatMap(([name,curve])=>
    curve.points.map((p)=>[name,p.coverage,p.risk,p.threshold,p.accepted]))]));
  write('baseline.csv',csv([['method','metric','numerator','denominator','value'],...Object.entries(comparisons).flatMap(([name,s])=>
    Object.entries(s).filter(([,m])=>Object.hasOwn(m,'num')).map(([key,m])=>[name,key,m.num,m.den,m.value]))]));
  json('clean.json',report);
  console.table(Object.fromEntries(Object.entries(comparisons).map(([name,m])=>[name,
    {top1:m.top1.value,top3:m.top3.value,selective:m.selective.value,coverage:m.coverage.value,omittedRecall:m.absentRecall.value}])));
}
if(study){
  const selected=panel(cases(split));
  report.panel=selected.length;
  report.ablations=ablations(selected,config); console.log('Ablations complete',split);
  report.robustness=robustness(selected,config); console.log('Robustness complete',split);
  report.acquisition=acquisition(selected,config); console.log('Acquisition complete',split);
  report.controls=controls(selected,config); report.similarity=similarity(split,selected);
  report.repeated={...report.repeated,ablation:selected.length*Object.keys(report.ablations).length,robustness:selected.length*2*Object.keys(report.robustness).length,
    controls:selected.length*Object.keys(report.controls).length,acquisitionTrials:selected.length*Object.keys(report.acquisition).length*5};
}
report.elapsedMs=Math.round(performance.now()-started);
json('results.json',report);
console.log('Finished',split,report.scenarios,'cases',report.elapsedMs,'ms');
