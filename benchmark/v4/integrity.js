import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { families, splits, distribution } from './families.js';
import { cases, familyStructure } from './generate.js';
const here=new URL('./',import.meta.url);
const files=['families.js','generate.js','shift.js','integrity.js','protocol.md','../v3/families.js'];
const read=(name)=>readFileSync(new URL(name,here),'utf8').replaceAll('\r\n','\n');
export const sha=(text)=>createHash('sha256').update(text).digest('hex');
const source=()=>Object.fromEntries(files.map((file)=>[file,sha(read(file))]));
export function describe(split) {
  const hashes=Array.from({length:3},()=>createHash('sha256'));
  const unique=new Set(), members=new Set(), cohorts=new Set(), categories={};
  let total=0;
  for(const x of cases(split)){
    const observed=JSON.stringify(x.item);
    unique.add(sha(observed));
    hashes[0].update(JSON.stringify([x.id,x.family,x.cohort,x.group,x.actions])+'\n'+observed+'\n');
    hashes[1].update(JSON.stringify([x.id,x.label])+'\n');
    hashes[2].update(JSON.stringify([x.id,x.hidden])+'\n');
    total++; members.add(x.family);cohorts.add(x.cohort);categories[x.group]=(categories[x.group]||0)+1;
  }
  return {total,unique:unique.size,families:[...members],cohorts:[...cohorts],categories,
    input:hashes[0].digest('hex'),labels:hashes[1].digest('hex'),hidden:hashes[2].digest('hex')};
}
function construct(){
  const data={};
  const signatures=new Set([...families()].map((f)=>sha(JSON.stringify(familyStructure(f)))));
  for(const [split,n] of Object.entries(splits)){
    const part=describe(split);
    if(part.total!==n*20||part.families.length!==n||part.unique!==part.total)throw new Error('Invalid family/incident counts for '+split);
    data[split]=part;
    console.log(split,part.total,n);
  }
  if(new Set(Object.values(data).flatMap((d)=>d.cohorts)).size!==100||
    Object.values(data).reduce((n,d)=>n+d.cohorts.length,0)!==100)throw new Error('Leaking cohorts');
  for(const [key,count] of distribution)if(Object.values(data).reduce((sum,d)=>sum+(d.categories[key]||0),0)!==count)
    throw new Error('Invalid category total: '+key);
  return {version:4,structuralSignatures:signatures.size,sources:source(),splits:data};
}
export function verify(folder=[]){
  const manifest=JSON.parse(read('manifest.json'));
  if(JSON.stringify(manifest.sources)!==JSON.stringify(source()))throw new Error('Frozen v4 sources differ');
  for(const name of folder)if(JSON.stringify(manifest.splits[name])!==JSON.stringify(describe(name)))throw new Error('Frozen split differs: '+name);
  return manifest;
}
if(process.argv[1]?.replaceAll('\\','/').endsWith('/v4/integrity.js')){
  if(process.argv[2]==='freeze')writeFileSync(new URL('manifest.json',here),JSON.stringify(construct(),null,2)+'\n',{flag:'wx'});
  else console.log('Verified v4',Object.keys(verify(Object.keys(splits)).splits));
}
