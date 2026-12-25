import {createHash} from 'node:crypto';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {writeFileSync} from 'node:fs';
import {cases,family,splits} from './simulator.js';
const hash=(x)=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
if(!isMainThread){
  const {split,start,end}=workerData,inputs=[],families=[],graphs=[];
  for(let i=start;i<end;i++){
    const configuration=Object.fromEntries(Object.entries(family(split,i)).filter(([key])=>key!=='id'&&key!=='split'));
    families.push(hash(configuration));
    graphs.push(hash([configuration.n,configuration.edges]));
  }
  const digest=createHash('sha256');
  for(const item of cases(split,start,end)){const observed=hash(item.input);inputs.push(observed);digest.update(observed);}
  parentPort.postMessage({split,start,end,inputs,families,graphs,digest:digest.digest('hex')});
}else{
  const jobs=[];
  for(const [split,n] of Object.entries(splits))for(let start=0;start<n;start+=250)jobs.push({split,start,end:Math.min(start+250,n)});
  const observed=new Set(),configuration=new Set(),graphBySplit=new Map(),reports=[],results=Array(jobs.length);
  let next=0,done=0,duplicates=0,familyDuplicates=0;
  async function run(){while(next<jobs.length){const i=next++,job=jobs[i];
    const work=await new Promise((resolve,reject)=>{const w=new Worker(new URL(import.meta.url),{workerData:job});w.once('message',resolve);w.once('error',reject);});
    for(const digest of work.inputs){if(observed.has(digest))duplicates++;observed.add(digest);}
    for(const digest of work.families){if(configuration.has(digest))familyDuplicates++;configuration.add(digest);}
    const graphs=graphBySplit.get(work.split)??new Set();for(const g of work.graphs)graphs.add(g);graphBySplit.set(work.split,graphs);
    results[i]={split:work.split,start:work.start,end:work.end,digest:work.digest,observed:work.inputs.length};
    done++;if(done%10===0||done===jobs.length)console.log('Integrity shards',done+'/'+jobs.length);
  }}
  await Promise.all(Array.from({length:6},run));
  const fit=new Set(['development','validation','calibration'].flatMap(split=>[...graphBySplit.get(split)]));
  for(const [split,graphs] of graphBySplit)reports.push({split,distinctGraphShapes:graphs.size,overlapWithFitShapes:[...graphs].filter(g=>fit.has(g)).length});
  const output={caseIds:500000,observedInputs:observed.size,exactObservedDuplicates:duplicates,distinctFamilyConfigurations:configuration.size,familyConfigurationDuplicates:familyDuplicates,graphShapeAudit:reports,shards:results,definition:'Canonical JSON input SHA-256 excluding the labels, case ID and family ID. Graph shape includes ordered service edges and width; topological equivalence under renaming is not assessed.'};
  writeFileSync(new URL('results/integrity.json',import.meta.url),JSON.stringify(output,null,2)+'\n');
  console.log(JSON.stringify({...output,shards:undefined},null,2));
  if(observed.size!==500000||duplicates||configuration.size!==25000)process.exitCode=1;
}
