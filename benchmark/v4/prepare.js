import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { cases } from './generate.js';
import { verify, sha } from './integrity.js';
import { calibrationMetrics,fitIsotonic,fitLogistic } from '../v3/calibration.js';
import { diagnosisInput,candidateFeatures,revised,rowFor } from './score.js';
import { diagnoseV4, decide } from '../../server/src/domain/diagnosis-v4.js';

const out=new URL('./results/',import.meta.url);
mkdirSync(out,{recursive:true});
const manifest=verify();
const edges=['../../server/src/domain/diagnosis-v4.js','../../server/src/domain/acquisition-v4.js','../../server/src/domain/aligned-recovery.js','score.js'];
const implementation=Object.fromEntries(edges.map((f)=>[f,sha(readFileSync(new URL(f,import.meta.url),'utf8').replaceAll('\r\n','\n'))]));

const training=[];
for(const entry of cases('development'))if(Number(entry.id.slice(1))%20<4){
  const ranks=diagnoseV4(diagnosisInput(entry.item),{force:true});
  for(const [i,candidate] of ranks.ranked.entries()){
    if(!candidate.supported&&i>5)continue;
    training.push({features:candidateFeatures(candidate,i,ranks),correct:entry.label.roots.includes(candidate.id)});
  }
}
const learned=fitLogistic(training);
function rows(split){
  const output=[];
  const rank=revised();
  for(const entry of cases(split))output.push({...rowFor(entry,rank),cohort:entry.cohort});
  return output;
}
const validation=rows('validation');
const grid=[];
for(const minScore of [1.12,1.35,1.6,2.0])for(const minMargin of [.22,.40,.65])for(const unknownFraction of [.63,.82,1.05])for(const origins of [1,2]){
  const policy={minScore,minMargin,unknownFraction,origins};
  let accepts=0,correct=0,omitted=0,withheld=0;
  for(const row of validation){
    const accepted=decide(row.features,policy)==='supported';
    accepts+=Number(accepted);
    correct+=Number(accepted&&row.correct);
    omitted+=Number(row.absent);
    withheld+=Number(row.absent&&!accepted);
  }
  const accuracy=accepts?correct/accepts:0, recall=withheld/omitted;
  grid.push({policy,accepts,correct,withheld,omitted,accuracy,recall,fit:Math.min(accuracy/.90,recall/.95,1)});
}
grid.sort((a,b)=>b.fit-a.fit||b.correct-a.correct||b.accuracy-a.accuracy);
const selected=grid[0];
const cohorts=[...new Set(validation.map((r)=>r.cohort))].sort((a,b)=>a-b);
const fitCohorts=new Set(cohorts.filter((_,i)=>i%2===0));
const fit=validation.filter((r)=>fitCohorts.has(r.cohort)),test=validation.filter((r)=>!fitCohorts.has(r.cohort));
const selection={logistic:calibrationMetrics(test,'logistic',fitLogistic(fit)),isotonic:calibrationMetrics(test,'isotonic',fitIsotonic(fit))};
const preferred=Object.keys(selection).sort((a,b)=>selection[a].brier-selection[b].brier)[0];
const calibration=rows('calibration');
const models={logistic:fitLogistic(calibration),isotonic:fitIsotonic(calibration)};
const decision={manifest:manifest.sources,implementation,policy:selected.policy,selected,preferred,selection,models,learned,
  counts:{validation:validation.length,fit:fit.length,selection:test.length,calibration:calibration.length,trainingCandidates:training.length}};
writeFileSync(new URL('decision.json',out),JSON.stringify(decision,null,2)+'\n',{flag:'wx'});
writeFileSync(new URL('validation-grid.json',out),JSON.stringify(grid,null,2)+'\n');
console.log(JSON.stringify({selected,preferred,counts:decision.counts},null,2));
