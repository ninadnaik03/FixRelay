export const ratio=(a,b)=>b?a/b:null;
export const recoveryClasses=['pass','fail','partial','inconclusive'];
export function empty(){
  return {n:0,listed:0,top1:0,top3:0,top5:0,mrr:0,ndcg:0,rootHits:0,rootPred:0,rootTotal:0,exact:0,accepted:0,correct:0,incorrect:0,omitted:0,omittedRejected:0,
    citations:0,citationHits:0,expectedCitations:0,brier:0,nll:0,confidenceBins:Array.from({length:100},()=>[0,0,0,0]),
    policyBins:Array.from({length:100},()=>[0,0,0,0]),unknownBins:Array.from({length:100},()=>[0,0]),recovery:[0,.25,.5, 'jitter'].map(()=>Array.from({length:4},()=>Array(4).fill(0))),acquisition:[0,1,3,5].map(()=>[0,0,0]),families:0};
}
const bin=(x)=>Math.max(0,Math.min(99,Math.floor(x*100)));
export function sigmoid(x){return 1/(1+Math.exp(-Math.max(-35,Math.min(35,x))));}
export function scoreRow(metric, rank, label, probability, accept) {
  const roots=label.roots, names=rank.ranked.map(x=>x.id), first=names.findIndex(id=>roots.includes(id))+1;
  const correct=first===1&&!label.censored&&!label.omitted, listed=roots.some(id=>names.includes(id));
  metric.n++;metric.listed+=Number(listed);
  if(listed){metric.top1+=Number(first===1);metric.top3+=Number(first>0&&first<=3);metric.top5+=Number(first>0&&first<=5);metric.mrr+=first?1/first:0;
    const dcg=names.slice(0,5).reduce((s,x,i)=>s+(roots.includes(x)?1/Math.log2(i+2):0),0);
    metric.ndcg+=dcg/roots.slice(0,5).reduce((s,_,i)=>s+1/Math.log2(i+2),0);}
  const predicted=rank.ranked.filter((x,i)=>i===0||i<3&&x.score>=rank.ranked[0].score-.35&&x.strength>=2.5).map(x=>x.id);
  const hits=predicted.filter(x=>roots.includes(x)).length;
  metric.rootHits+=hits;metric.rootPred+=predicted.length;metric.rootTotal+=roots.length;metric.exact+=Number(hits===roots.length&&hits===predicted.length);
  metric.accepted+=Number(accept);metric.correct+=Number(accept&&correct);metric.incorrect+=Number(accept&&!correct);
  metric.omitted+=Number(label.omitted);metric.omittedRejected+=Number(label.omitted&&!accept);
  const citations=accept?(rank.ranked[0]?.evidence??[]):[];
  metric.citations+=citations.length;metric.citationHits+=citations.filter(id=>label.direct.includes(id)).length;metric.expectedCitations+=label.direct.length;
  const p=Math.min(1-1e-8,Math.max(1e-8,probability));
  metric.brier+=(p-Number(correct))**2;metric.nll-=Math.log(correct?p:1-p);
  const b=metric.confidenceBins[bin(p)];b[0]++;b[1]+=Number(correct);b[2]+=p;b[3]+=Number(label.omitted);
  metric.unknownBins[bin(sigmoid(rank.unknownScore))][Number(label.omitted)]++;
  if(rank.ranked[0]?.strength>=2.5&&rank.unknownScore<=.25){const policy=metric.policyBins[bin(p)];policy[0]++;policy[1]+=Number(correct);policy[2]+=p;policy[3]+=Number(label.omitted);}
  return {correct,first,probability,accept};
}
export function add(a,b){
  if(Array.isArray(a))return a.map((x,i)=>add(x,b[i]));
  if(typeof a==='object')return Object.fromEntries(Object.keys(a).map(k=>[k,add(a[k],b[k])]));
  return a+b;
}
export function confusionSummary(matrix){
  let sum=0,nonpass=0,falsepass=0;
  for(let c=0;c<4;c++){const tp=matrix[c][c],actual=matrix[c].reduce((a,b)=>a+b,0),pred=matrix.reduce((s,r)=>s+r[c],0);sum+=ratio(2*tp,actual+pred)??0;if(c!==0){nonpass+=actual;falsepass+=matrix[c][0];}}
  return {confusion:matrix,macroF1:sum/4,falsePass:ratio(falsepass,nonpass),falsePassCount:falsepass,nonPass:nonpass};
}
export function curve(bins){
  let n=0,correct=0,omitted=0,aurc=0,augrc=0,previous=0;const total=bins.reduce((s,r)=>s+r[0],0),points=[];
  for(let i=bins.length-1;i>=0;i--){
    const b=bins[i];n+=b[0];correct+=b[1];omitted+=b[3];if(!b[0])continue;
    const coverage=n/total,risk=1-correct/n;
    aurc+=(coverage-previous)*risk;augrc+=(coverage-previous)*(n-correct)/total;previous=coverage;
    points.push({threshold:i/100,coverage,risk,correct,accepted:n,omitted});
  }
  return {aurc,augrc,points,coverageAt95:Math.max(0,...points.filter(p=>p.risk<=.05).map(p=>p.coverage))};
}
function auc(bins){let negatives=0,wins=0,positive=0;for(const [n,p] of bins){wins+=p*(negatives+n/2);negatives+=n;positive+=p;}return ratio(wins,negatives*positive);}
export function summarize(m){
  const rc=curve(m.confidenceBins);
  return {incidents:m.n,listed:m.listed,top1:ratio(m.top1,m.listed),top3:ratio(m.top3,m.listed),top5:ratio(m.top5,m.listed),mrr:ratio(m.mrr,m.listed),ndcg5:ratio(m.ndcg,m.listed),
    multiCauseF1:ratio(2*m.rootHits,m.rootPred+m.rootTotal),exactRootSet:ratio(m.exact,m.n),accepted:m.accepted,correctAccepted:m.correct,incorrectAccepted:m.incorrect,
    selectiveAccuracy:ratio(m.correct,m.accepted),coverage:ratio(m.accepted,m.n),correctYield:ratio(m.correct,m.n),incorrectYield:ratio(m.incorrect,m.n),omissionRejection:ratio(m.omittedRejected,m.omitted),
    attributionPrecision:ratio(m.citationHits,m.citations),attributionRecall:ratio(m.citationHits,m.expectedCitations),brier:ratio(m.brier,m.n),nll:ratio(m.nll,m.n),
    ece:ratio(m.confidenceBins.reduce((s,b)=>s+Math.abs(b[1]-b[2]),0),m.n),unknownAuroc:auc(m.unknownBins),...rc,
    recovery:m.recovery.map(confusionSummary),acquisition:m.acquisition.map(([correct,total,cost],i)=>({budget:[0,1,3,5][i],correctYield:ratio(correct,total),cost,correct,total}))};
}
