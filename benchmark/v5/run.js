import { Worker } from 'node:worker_threads';
import { mkdirSync,readFileSync,writeFileSync,existsSync,renameSync } from 'node:fs';
import { cpus } from 'node:os';
import { createHash } from 'node:crypto';
import { splits,variations,rng } from './simulator.js';
import { add,summarize,curve } from './metrics.js';
import { defaultWeights } from '../../server/src/domain/diagnosis-v5.js';
const here=new URL('./',import.meta.url), results=new URL('results/',here), shardRoot=new URL('shards/',results);
mkdirSync(shardRoot,{recursive:true});
const hash=x=>createHash('sha256').update(x).digest('hex');
const files=['simulator.js','metrics.js','shard.js','run.js','../../server/src/domain/diagnosis-v5.js'];
const code=Object.fromEntries(files.map(f=>[f,hash(readFileSync(new URL(f,here)))]));
const args=process.argv.slice(2), pilot=args.includes('--pilot'), workers=Number(args.find(x=>x.startsWith('--workers='))?.split('=')[1]??Math.min(6,cpus().length));
const tag=pilot?'pilot':'full';
const output=(name,value)=>{const path=new URL(tag+'-'+name+'.json',results);writeFileSync(path,JSON.stringify(value,null,2)+'\n');};
function worker(data){return new Promise((resolve,reject)=>{const w=new Worker(new URL('shard.js',here),{workerData:data});w.once('message',resolve);w.once('error',reject);w.once('exit',n=>{if(n!==0)reject(Error('Worker exited '+n));});});}
async function stage(split,mode,config){
  const size=pilot?Math.min(25,splits[split]):splits[split], batch=pilot?5:125, jobs=[];
  const signature=hash(JSON.stringify({code,config,split,mode,tag})).slice(0,16);
  for(let start=0;start<size;start+=batch)jobs.push({split,start,end:Math.min(size,start+batch),mode,config});
  const records=Array(jobs.length);let next=0,done=0;
  async function loop(){while(next<jobs.length){const i=next++,job=jobs[i],path=new URL(tag+'-'+signature+'-'+job.start+'.json',shardRoot);
    if(existsSync(path))records[i]=JSON.parse(readFileSync(path));
    else {records[i]=await worker(job);const tmp=new URL(path.href+'.tmp');writeFileSync(tmp,JSON.stringify(records[i]));renameSync(tmp,path);}
    done++;if(done%5===0||done===jobs.length)console.log(split,mode,done+'/'+jobs.length,(records.reduce((s,x)=>s+(x?(x.end-x.start)*variations:0),0))+' cases');
  }}
  await Promise.all(Array.from({length:Math.min(workers,jobs.length)},loop));
  return records;
}
const aggregate=(records,key)=>records.map(x=>x[key]).reduce(add);
function fit(records){
 const [negative,positive]=aggregate(records,'stats');
 return positive.sum.map((s,i)=>{const pos=s/positive.n,neg=negative.sum[i]/negative.n;const variance=(positive.sq[i]/positive.n-pos*pos+negative.sq[i]/negative.n-neg*neg)/2;
   return Math.max(-2,Math.min(2,(pos-neg)/Math.max(.15,variance)));});
}
function calibrate(bins){
 const groups=[];
 for(const [i,[n,c]] of bins.entries()){
   if(!n)continue;
   groups.push({start:i,end:i,n,c});
   while(groups.length>1){const a=groups.at(-2), b=groups.at(-1);if(a.c/a.n<=b.c/b.n)break;groups.splice(-2,2,{start:a.start,end:b.end,n:a.n+b.n,c:a.c+b.c});}
 }
 const p=Array(100).fill(0);let current=groups[0]?.c/groups[0]?.n||0;
 for(let i=0;i<p.length;i++){const match=groups.find(g=>i>=g.start&&i<=g.end);if(match)current=match.c/match.n;p[i]=Math.min(.999,Math.max(.001,current));}
 return p;
}
function intervals(records){
 const grouped=records.flatMap(x=>Object.values(x.families)),random=rng(981721),samples=[];
 for(let i=0;i<300;i++){const counts=[0,0,0,0,0];for(let j=0;j<grouped.length;j++)grouped[Math.floor(random()*grouped.length)].forEach((x,k)=>counts[k]+=x);
   samples.push([counts[1]/counts[4],counts[3]/counts[2],counts[2]/counts[0]]);}
 return Object.fromEntries(['top1','selectiveAccuracy','coverage'].map((k,i)=>{const v=samples.map(x=>x[i]).filter(Number.isFinite).sort((a,b)=>a-b);return [k,v.length?[v[Math.floor(v.length*.025)],v[Math.ceil(v.length*.975)-1]]:null];}));
}
function report(records){
 const combined=aggregate(records,'metrics');
 const all={};for(const [method,metrics] of Object.entries(combined))all[method]=summarize(metrics);
 const categories={};for(const r of records)for(const [name,m] of Object.entries(r.byCategory))categories[name]=categories[name]?add(categories[name],m):m;
 const time=records.flatMap(r=>r.timings).sort((a,b)=>a-b);
 return {count:records.reduce((s,x)=>s+(x.end-x.start)*variations,0),methods:all,byCategory:Object.fromEntries(Object.entries(categories).map(([k,v])=>[k,summarize(v)])),
   interval95:intervals(records),timing:{sampleCount:time.length,p50Ms:time[Math.floor(time.length*.5)],p95Ms:time[Math.floor(time.length*.95)],p99Ms:time[Math.floor(time.length*.99)]},
   shards:records.map(r=>({start:r.start,end:r.end,digest:r.digest}))};
}
const development=await stage('development','fit',null);
const weights=fit(development);
const validation=await stage('validation','evaluate',{weights});
const v=report(validation);
const selected=(v.methods.v5.top1??0)>=(v.methods.fixed.top1??0)?weights:defaultWeights;
const calibration=await stage('calibration','calibrate',{weights:selected});
const probabilities=calibrate(aggregate(calibration,'calibration'));
const tuning=await stage('validation','policy',{weights:selected,probabilities,threshold:0});
const tune=aggregate(tuning,'metrics').v5;
const choices=curve(tune.policyBins).points.filter(p=>p.risk<=.10&&(1-p.omitted/Math.max(1,tune.omitted))>=.95);
const fallback=curve(tune.policyBins).points.sort((a,b)=>Math.min((1-b.risk)/.90,(1-b.omitted/Math.max(1,tune.omitted))/.95)-Math.min((1-a.risk)/.90,(1-a.omitted/Math.max(1,tune.omitted))/.95))[0];
const threshold=(choices.sort((a,b)=>b.correct-a.correct)[0]??fallback)?.threshold??.95;
const config={weights:selected,probabilities,threshold,code,source:'development-fitted discriminant with validation selection; distinct calibration fold; validation operating threshold'};
output('frozen',config);output('validation',v);
const all={};
for(const split of ['final','challenge','adversarial']){const records=await stage(split,'evaluate',config);all[split]=report(records);output(split,all[split]);}
output('summary',{version:5,pilot,config,splitCounts:Object.fromEntries(Object.entries(splits).map(([k,n])=>[k,(pilot?Math.min(25,n):n)*variations])),evaluation:all,developmentWeights:weights,totalGenerated:Object.values(splits).reduce((s,n)=>s+(pilot?Math.min(25,n):n)*variations,0)});
console.log('Completed',tag,Object.fromEntries(Object.entries(all).map(([k,s])=>[k,{n:s.count,top1:s.methods.v5.top1,selective:s.methods.v5.selectiveAccuracy,coverage:s.methods.v5.coverage}])));
