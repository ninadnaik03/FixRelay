import { readFileSync,writeFileSync } from 'node:fs';
import { sha,verify } from './integrity.js';
const root=new URL('./',import.meta.url);
const files=['run.js','score.js','studies.js','prepare.js','results/decision.json','../v3/calibration.js','../v3/metrics.js',
  '../../server/src/domain/diagnosis-v4.js','../../server/src/domain/acquisition-v4.js','../../server/src/domain/aligned-recovery.js'];
const fingerprint=(file)=>sha(readFileSync(new URL(file,root),'utf8').replaceAll('\r\n','\n'));
export function verifySeal(){
  const locked=JSON.parse(readFileSync(new URL('results/evaluation-lock.json',root),'utf8'));
  for(const file of files)if(locked[file]!==fingerprint(file))throw new Error('Evaluation seal differs: '+file);
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/v4/seal.js')){
  verify();
  writeFileSync(new URL('results/evaluation-lock.json',root),JSON.stringify(Object.fromEntries(files.map((file)=>[file,fingerprint(file)])),null,2)+'\n',{flag:'wx'});
}
