import { mkdirSync,readFileSync,writeFileSync } from 'node:fs';
import { verify } from './integrity.js';
import { generate } from './generate.js';
import { families } from './families.js';

const out=new URL('./results/',import.meta.url), figures=new URL('figures/',out);
mkdirSync(figures,{recursive:true});
const read=(f)=>JSON.parse(readFileSync(new URL(f+'.json',out),'utf8'));
const write=(f,x)=>writeFileSync(new URL(f,out),x);
const csv=(rows)=>rows.map((r)=>r.map((value)=>'"'+String(value??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n';
const final=read('final/results'),challenge=read('challenge/results');
const prior=read('scale-pr5'),scale=read('scale-revised');
const stress=read('stress-sensitivity');
const c=challenge.comparisons.revised, old=challenge.comparisons.pr5;
const manifest=verify();
const p=(value)=>value==null?'—':(value*100).toFixed(2)+'%';
const format=(value)=>value==null?'—':Number(value).toFixed(4);
const values=[
  ['Top-1',.80,c.top1],['Top-3',.90,c.top3],['MRR',.85,c.mrr],['Selective accuracy',.95,c.selective],['Coverage',.75,c.coverage],
  ['Omitted-cause rejection',.95,c.absentRecall],['Attribution precision',.95,c.attributionPrecision],['Attribution recall',.80,c.attributionRecall],
  ['Recovery F1 at 25% missing',.85,challenge.robustness['missing-25'].recovery.f1],
  ['Recovery F1 at 50% missing',.65,challenge.robustness['missing-50'].recovery.f1],
  ['Recovery F1 at ±420 s',.85,challenge.robustness['jitter-420'].recovery.f1],
  ['False recovery verification',.01,c.recovery.falseVerification,true],
  ['ECE (selected logistic)',.05,{value:challenge.calibration[challenge.calibration.preferred].ece,den:challenge.scenarios},true],
  ['Duplicate invariance',1,challenge.robustness.duplicate.invariance],['Order invariance',1,challenge.robustness.order.invariance]
];
const compiled=values.map(([name,target,m,upper])=>({name,target,operator:upper?'≤':'≥',numerator:m.num??null,denominator:m.den,measured:m.value,
  met:upper?m.value<=target:m.value>=target}));
write('targets.csv',csv([Object.keys(compiled[0]),...compiled.map(Object.values)]));
write('targets.md',['# V4 challenge targets','', '| Metric | Target | Achieved | Numerator / denominator | Met |','| --- | ---: | ---: | ---: | :---: |',
  ...compiled.map((row)=>'| '+[row.name,row.operator+format(row.target),format(row.measured),(row.numerator===null?'—':Number(row.numerator.toFixed(3)))+' / '+row.denominator,row.met?'Yes':'No'].join(' | ')+' |'),''].join('\n'));
write('app-summary.json',JSON.stringify({
  total:Object.values(manifest.splits).reduce((sum,x)=>sum+x.total,0),families:Object.values(manifest.splits).reduce((sum,x)=>sum+x.families.length,0),
  finalCount:final.scenarios,challengeCount:challenge.scenarios,top1:c.top1,coverage:c.coverage,selective:c.selective,
  omitted:c.absentRecall,oldOmitted:old.absentRecall,robustRecovery:challenge.robustness['missing-25'].recovery.f1
},null,2)+'\n');

const colors=['#0a6679','#a03449','#6550a5','#8c641b','#3c748e'];
const escape=(v)=>String(v).replace(/[&<>"]/g,(k)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[k]);
const text=(x,y,s,ext='')=>'<text x="'+x+'" y="'+y+'" '+ext+'>'+escape(s)+'</text>';
const line=(x1,y1,x2,y2,ink='#dce5ee')=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+ink+'"/>';
const rect=(x,y,w,h,color)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+color+'"/>';
const dot=(x,y,ink)=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="'+ink+'"/>';
function svg(file,title,description,height,body){
  writeFileSync(new URL(file+'.svg',figures),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 '+height+'" role="img"><title>'+escape(title)+
  '</title><desc>'+escape(description)+'</desc><style>text{font:14px system-ui,sans-serif;fill:#223749}.title{font-size:25px;font-weight:700}.sub{fill:#4a6579}.inverse{fill:white}</style>'+
  rect(0,0,880,height,'#fff')+text(31,38,title,'class="title"')+text(31,66,description,'class="sub"')+body+'</svg>\n');
}
function bars(file,title,desc,rows){
  const height=120+rows.length*35;
  let body=[0,.25,.5,.75,1].map((x)=>line(220+x*540,87,220+x*540,height-30)+text(220+x*540,height-12,p(x),'text-anchor="middle"')).join('');
  rows.forEach(([name,value],i)=>{
    const y=90+i*35;
    body+=text(204,y+15,name,'text-anchor="end"')+rect(220,y,value*540,21,i?colors[0]:colors[1])+text(225+value*540,y+15,p(value));
  });
  svg(file,title,desc,height,body);
}
const ticks=[0,.25,.5,.75,1].map((x)=>[x,p(x)]);
function xy(file,title,desc,xLabel,yLabel,series,{xTicks=ticks,yTicks=ticks,logX=false,logY=false}={}){
  const range=(x,values,log)=>{
    const a=values[0][0],b=values.at(-1)[0];
    return log?Math.log(x/a)/Math.log(b/a):(x-a)/(b-a);
  };
  const x=(v)=>102+range(v,xTicks,logX)*682,y=(v)=>416-range(v,yTicks,logY)*265;
  let body=xTicks.map(([v,label])=>line(x(v),151,x(v),416)+text(x(v),437,label,'text-anchor="middle"')).join('');
  body+=yTicks.map(([v,label])=>line(102,y(v),784,y(v))+text(91,y(v)+4,label,'text-anchor="end"')).join('');
  body+=text(444,473,xLabel,'text-anchor="middle"')+text(25,281,yLabel,'text-anchor="middle" transform="rotate(-90 25 281)"');
  series.forEach(([name,points,symbols=true],i)=>{
    const color=colors[i%colors.length],lx=111+(i%3)*240,ly=92+Math.floor(i/3)*23;
    body+=dot(lx,ly,color)+text(lx+13,ly+4,name);
    const list=points.map(([a,b])=>[x(a).toFixed(2),y(b).toFixed(2)]);
    body+='<polyline points="'+list.map((v)=>v.join(',')).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="2.4"/>';
    if(symbols)body+=list.map(([a,b])=>dot(a,b,color)).join('');
  });
  svg(file,title,desc,493,body);
}
const names={revised:'FixRelay v4',pr5:'PR #5 FixRelay',random:'Random',temporal:'Temporal proximity',keyword:'Keyword',weighted:'Evidence weighting',scoped:'Scoped signal count',learned:'Learned baseline'};
bars('baselines','Challenge ranking comparison','Top-1 on 17,296 incidents where a true cause was listed',
  Object.entries(challenge.comparisons).map(([name,m])=>[names[name],m.top1.value]).sort((a,b)=>b[1]-a[1]));
bars('omissions','Rejection when the cause was omitted','Same challenge incidents for both engines',
  [['V4 challenge',c.absentRecall.value],['PR #5 challenge',old.absentRecall.value],['V4 final',final.comparisons.revised.absentRecall.value],['PR #5 final',final.comparisons.pr5.absentRecall.value]]);
bars('structural','Nearest earlier-split family structure','Jaccard on directed roles, edge types, delay bins and intervention descriptors',
  [['Final median',final.similarity.medianNearest],['Final p90',final.similarity.p90Nearest],['Challenge median',challenge.similarity.medianNearest],['Challenge p90',challenge.similarity.p90Nearest]]);
xy('risk','Challenge risk and coverage','Grouped confidence ties · raw ordering versus validation-selected logistic calibration','Coverage','Error among answered cases',
  Object.entries(challenge.risk).map(([name,value])=>[name,value.points.map(({coverage,risk})=>[coverage,risk]),false]));
xy('reliability','Confidence reliability','Challenge shift · held-out methods use calibration families only','Mean probability','Observed correctness',[
  ['Ideal',[[0,0],[1,1]],false],['Final logistic',final.calibration.logistic.bins.filter((b)=>b.n).map((b)=>[b.predicted,b.actual])],
  ['Challenge logistic',challenge.calibration.logistic.bins.filter((b)=>b.n).map((b)=>[b.predicted,b.actual])],
  ['Challenge isotonic',challenge.calibration.isotonic.bins.filter((b)=>b.n).map((b)=>[b.predicted,b.actual])]
]);
xy('acquisition','Additional correctly diagnosed incidents','Fixed challenge panel · all policies start from the same 745 correct answers','Additional measurements','Correct diagnoses',Object.entries(challenge.acquisition)
  .map(([name,record])=>[name,Object.entries(record.countBudget).map(([budget,point])=>[Number(budget),point.answers])]),
{xTicks:[0,1,2,3,5,10].map((v)=>[v,String(v)]),yTicks:[700,725,750,775,800,825].map((v)=>[v,String(v)])});
xy('recovery','Recovery with missing observations','1,000-case challenge panel · identical random masks','Observations removed','Recovery macro-F1',[
  ['V4 adaptive', [10,25,50].map((n)=>[n,challenge.robustness['missing-'+n].recovery.f1.value])],
  ['PR #5 sparse',[10,25,50].map((n)=>[n,challenge.robustness['missing-'+n].pr5Recovery.f1.value])]
],{xTicks:[0,10,25,50].map((v)=>[v,v+'%'])});
xy('jitter','Recovery with event-time jitter','Exploratory 400-case panel · identical perturbations for both engines','Maximum timestamp change (seconds)','Recovery macro-F1',[
  ['V4 adaptive',[60,180,420,660].map((n)=>[n,stress.records['jitter-'+n].recovery.f1.value])],
  ['PR #5 sparse',[60,180,420,660].map((n)=>[n,stress.records['jitter-'+n].pr5Recovery.f1.value])]
],{xTicks:[0,60,180,420,660].map((v)=>[v,String(v)])});
bars('ablation','Selective accuracy after component removal','Fixed challenge panel · each policy uses its own coverage',
  Object.entries(challenge.ablations).map(([name,m])=>[name,m.selective.value]));
xy('latency','Graph and ranking scale','Paired isolated warm-process sweeps · p95 in milliseconds','Observations (log scale)','Latency (ms, log scale)',
  [prior,scale].flatMap((source)=>['ranking','graph'].map((stage)=>[source.mode+' '+stage,source.rows.filter((r)=>r.stage===stage).map((r)=>[r.n,r.p95])])),
  {logX:true,logY:true,xTicks:[100,1000,5000,10000,25000].map((v)=>[v,v.toLocaleString('en-US')]),
    yTicks:[.1,1,10,100,1000].map((v)=>[v,String(v)])});
xy('memory','Graph and ranking heap growth','Paired isolated warm-process sweeps · p95 positive per-operation heap delta','Observations (log scale)','Heap growth (MiB)',
  [prior,scale].flatMap((source)=>['ranking','graph'].map((stage)=>[source.mode+' '+stage,
    source.rows.filter((r)=>r.stage===stage).map((r)=>[r.n,r.heapP95/1048576])])),
  {logX:true,xTicks:[100,1000,5000,10000,25000].map((v)=>[v,v.toLocaleString('en-US')]),
    yTicks:[0,20,40,60,80].map((v)=>[v,String(v)])});
const distribution=Object.values(manifest.splits).reduce((totals,split)=>{
  for(const [category,count] of Object.entries(split.categories))totals[category]=(totals[category]??0)+count;
  return totals;
},{});
write('distribution.csv',csv([['category','incidents','families'],...Object.entries(distribution).map(([category,count])=>[category,count,count/20])]));
const classes=Object.keys(c.recovery.confusion), max=Math.max(...Object.values(c.recovery.confusion).flatMap(Object.values));
svg('recovery-confusion','Recovery labels and predictions','Clean challenge · rows actual, columns predicted',390,
  classes.map((s,j)=>text(265+j*145,116,s,'text-anchor="middle"')).join('')+
  classes.map((actual,i)=>text(183,169+i*59,actual,'text-anchor="end"')+classes.map((predicted,j)=>{
    const count=c.recovery.confusion[actual][predicted];
    return rect(195+j*145,131+i*59,140,55,'hsl(192 55% '+(95-62*Math.sqrt(count/max))+'%)')+
      text(265+j*145,165+i*59,count,'text-anchor="middle"'+(count/max>.4?' class="inverse"':''));
  }).join('')).join(''));

const allFamilies=new Map([...families()].map((entry)=>[entry.id,entry]));
const cases=Object.fromEntries(Object.entries(challenge.examples).map(([kind,result])=>{
  if(!result)return [kind,null];
  const replay=generate(allFamilies.get(result.family),Number(result.id.slice(1))%20);
  return [kind,{result,expected:replay.label,observations:replay.item.evidence.filter((e)=>e.payload.mode==='local')}];
}));
write('failures.json',JSON.stringify(cases,null,2)+'\n');
const experiments=[];
for(const [stage,methods] of [['robustness',challenge.robustness],['ablation',challenge.ablations],['controls',challenge.controls]]){
  for(const [method,s] of Object.entries(methods)) experiments.push([stage,method,'',s.cases,s.top1.value,s.selective.value,s.coverage.value,s.recovery.f1.value,'','']);
}
for(const [name,m] of Object.entries(challenge.acquisition))for(const [type,trials] of Object.entries(m)){
  for(const [budget,r] of Object.entries(trials))experiments.push([type,name,budget,r.cases,'',r.selective.value,r.coverage.value,'',r.answers,r.costPerAdditionalCorrect.value]);
}
write('experiments.csv',csv([['experiment','method','budget','cases','top1','selective_accuracy','coverage','recovery_f1','correct','cost_per_additional_correct'],...experiments]));
console.log('Wrote app summary, measurements, target matrix, figures and failure examples.');
