import { acquisitionModes, operationalActions } from './acquisition.js';

const modalities={log:'runtime',trace:'span',metric:'telemetry',deploy:'change',configuration:'control-plane',baseline:'baseline'};
export function planEvidence(item,diagnosis,actions=operationalActions(item)){
  const linked=new Map((item.hypotheses||[]).map((h)=>[h.id,h]));
  const candidates=diagnosis.ranked.slice(0,4).map((r)=>({h:linked.get(r.id),score:r.score})).filter(({h})=>h);
  const best=candidates[0]?.score??0;
  const byService=new Map();
  for(const {h,score} of candidates){
    const s=h.service||item.service;
    const weight=Math.exp(Math.max(-7,score-best));
    byService.set(s,(byService.get(s)||0)+weight);
  }
  const seen=new Map();
  const unknown=new Set(diagnosis.unknown?.evidenceIds||[]);
  const missing=new Set();
  for(const e of item.evidence||[]){
    if(unknown.has(e.id))missing.add(e.service);
    if(e.payload?.channel==='recovery')continue;
    if(!seen.has(e.service))seen.set(e.service,new Set());
    seen.get(e.service).add(e.payload?.signalFamily||modalities[e.type]||e.type);
  }
  return actions.filter((a)=>Object.hasOwn(acquisitionModes,a.mode)&&Number.isFinite(a.cost)&&a.cost>0).map((a)=>{
    const fresh=!seen.get(a.service)?.has(a.sourceClass||modalities[a.mode]);
    const local=['log','trace','metric'].includes(a.mode);
    const possibilities=candidates.filter(({h})=>(h.service||item.service)===a.service);
    const matched=possibilities.some(({h})=>
      (a.mode==='deploy'&&['deployment','deploy'].includes(h.category))||
      (a.mode==='configuration'&&['configuration','config'].includes(h.category)));
    const alternatives=Math.min(1.6,byService.get(a.service)||0);
    const unresolved=missing.has(a.service);
    const prior={log:3.4,trace:2.65,metric:2.4,deploy:1.25,configuration:1.6,baseline:.9}[a.mode];
    const score=(prior+(fresh?1.35:-.7)*Number(local)+alternatives*(local?1.55:.72)+
      (local&&unresolved?2.4:0)+(matched?1.1:0))*Math.pow(a.cost,-.46);
    const reason=local&&unresolved?'Check the service that produced unexplained diagnostics':
      fresh&&local?'Add an independent measurement source':
      matched?'Inspect an intervention that could explain the leading candidate':
      alternatives?'Discriminate compatible hypotheses on this service':'Check a remaining coverage gap';
    return {...a,recommendation:acquisitionModes[a.mode][0],reason,priority:score};
  }).sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
}
