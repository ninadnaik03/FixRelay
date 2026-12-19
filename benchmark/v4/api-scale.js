import 'dotenv/config';
import express from 'express';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { app } from '../../server/src/app.js';
import { connectDatabase,disconnectDatabase } from '../../server/src/db.js';
import { Investigation } from '../../server/src/models/Investigation.js';
import { openDiagnosis } from './pr5/open-set.js';
import { recommendEvidence } from './pr5/acquisition.js';
import { correlate } from './pr5/correlation.js';
import { workload } from './scale.js';

const uri=process.env.MONGODB_TEST_URI&&new URL(process.env.MONGODB_TEST_URI);
if(!uri||!uri.pathname.endsWith('/fixrelay_test'))throw new Error('Requires isolated fixrelay_test URI');
uri.pathname+='_v4_'+randomUUID().replaceAll('-','');
const mode=process.argv[2]==='pr5'?'pr5':'revised';
const old=express();
old.get('/api/investigations/:id/intelligence',async(req,res)=>{
  const item=await Investigation.findById(req.params.id);
  const hypotheses=openDiagnosis(item);
  res.json({findings:correlate(item),hypotheses,acquisition:hypotheses.abstain?recommendEvidence(item,hypotheses).slice(0,3):[]});
});
const server=mode==='pr5'?old:app;
const rows=[];
try{
  await connectDatabase(uri.toString());
  for(const n of [100,1000,5000,10000,25000]){
    const item=await Investigation.create(workload(n));
    try{
      const endpoint='/api/investigations/'+item.id+'/intelligence';
      for(const [stage,act] of [
        ['mongo-read',()=>Investigation.findById(item.id).lean().exec()],
        ['http-intelligence',async()=>{
          const response=await request(server).get(endpoint);
          if(response.status!==200)throw new Error('HTTP status '+response.status);
        }]
      ]){
        for(let i=0;i<2;i++)await act();
        const samples=[];
        for(let i=0;i<9;i++){
          const start=performance.now();await act();samples.push(performance.now()-start);
        }
        const sorted=samples.toSorted((a,b)=>a-b);
        rows.push({n,stage,p50:sorted[4],p95:sorted[8],p99:sorted[8],throughput:9000/samples.reduce((sum,x)=>sum+x,0),repeats:samples.length});
      }
    } finally{await Investigation.deleteOne({_id:item.id});}
  }
} finally{await disconnectDatabase();}
writeFileSync(new URL('./results/api-'+mode+'.json',import.meta.url),JSON.stringify({mode,rows},null,2)+'\n');
writeFileSync(new URL('./results/api-'+mode+'.csv',import.meta.url),Object.keys(rows[0]).join(',')+'\n'+rows.map((row)=>Object.values(row).join(',')).join('\n')+'\n');
console.table(rows);
