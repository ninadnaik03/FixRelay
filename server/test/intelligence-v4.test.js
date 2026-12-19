import { describe,expect,it } from 'vitest';
import { readFileSync } from 'node:fs';
import { diagnoseV4 } from '../src/domain/diagnosis-v4.js';
import { diagnose,nextEvidence } from '../src/domain/intelligence.js';
import { aggregateRecovery } from '../src/domain/recovery.js';
import { evidenceGraph } from '../src/domain/graph.js';
import { evidenceGraph as previousGraph } from '../../benchmark/v4/pr5/graph.js';
import { cases,project } from '../../benchmark/v4/generate.js';
import { verify } from '../../benchmark/v4/integrity.js';
import { verifySeal } from '../../benchmark/v4/seal.js';
import { rowFor } from '../../benchmark/v4/score.js';
import { acquire } from '../../benchmark/v4/studies.js';

const scope={service:'web',environment:'test'};
const stamp=(minutes)=>new Date(Date.UTC(2025,10,10,10,minutes)).toISOString();
const candidate=(id,service,category)=>({id,service,category,text:category+' on '+service,supportingEvidenceIds:[],contradictingEvidenceIds:[]});
const evidence=(id,service,minute,payload)=>({...scope,id,service,observedAt:stamp(minute),eventTime:stamp(minute),type:'log',
  payload,source:id,provenance:'isolated test'});

describe('intelligence v4',()=>{
  it('detects an omitted cause and cites unresolved evidence without accepting a plausible release',()=>{
    const item={...scope,hypotheses:[candidate('H1','web','deployment')],evidence:[
      evidence('A','web',1,{mode:'local',status:'error',incidentSignal:'deployment',trust:'primary'}),
      evidence('B','worker',2,{mode:'local',status:'error',message:'broker leader failed',trust:'primary',signalFamily:'runtime'}),
      evidence('C','worker',3,{mode:'local',status:'error',incidentSignal:'queue',trust:'primary',signalFamily:'control-plane'})
    ]};
    const missing=diagnose(item);
    expect(missing).toMatchObject({status:'suspected_missing_cause',abstain:true,unknown:{evidenceIds:['B','C']}});
    expect(nextEvidence(item,missing).some((action)=>action.service==='worker')).toBe(true);
    const listed=diagnose({...item,hypotheses:[...item.hypotheses,candidate('H2','worker','queue')]});
    expect(listed).toMatchObject({status:'supported',abstain:false});
    expect(listed.ranked[0].id).toBe('H2');
  });

  it('does not let forwarded copies manufacture additional confirmation',()=>{
    const item={...scope,hypotheses:[candidate('H','web','database')],evidence:[
      evidence('A','web',1,{mode:'local',status:'error',incidentSignal:'database',trust:'relay',independenceKey:'same'})
    ]};
    const copy=evidence('Z','web',2,{...item.evidence[0].payload});
    const result=diagnoseV4({...item,evidence:[copy,...item.evidence]});
    expect(result.status).toBe('insufficient_evidence');
    expect(result.features.origins).toBe(1);
    expect(result.features.score).toBe(diagnoseV4(item).features.score);
  });

  it('preserves graph output for deploy associations, equal-time conflicts and verified files',()=>{
    const start={...scope,title:'Graph parity',hypotheses:[candidate('H','web','deployment')],recovery:[],
      deployments:[{id:'D',owner:'owner',repo:'repo',sha:'x',verification:{status:'verified',files:[{filename:'index.js'},{filename:'index.js'}]}}],
      evidence:[
        {...evidence('release','web',1,{}),type:'deploy'},
        {...evidence('m1','web',3,{name:'errors',window:'impact',value:4,baseline:1,unit:'%'}),type:'metric'},
        {...evidence('m2','web',3,{name:'errors',window:'impact',value:5,baseline:1,unit:'%'}),type:'metric'},
        {...evidence('trace','web',2,{peerService:'worker',mode:'path'}),type:'trace'}
      ]};
    expect(evidenceGraph(start)).toEqual(previousGraph(start));
    const noDeploy={...start,evidence:start.evidence.slice(1)};
    expect(evidenceGraph(noDeploy)).toEqual(previousGraph(noDeploy));
  });

  it('reports observed late relapse without upgrading an incomplete healthy interval',()=>{
    const readings=[['baseline',-7,1],['baseline',-3,1],['impact',4,5],['impact',6,5],
      ['post',12,1],['post',25,5],['post',28,6]];
    const item={...scope,evidence:readings.map(([window,minute,value],i)=>({...evidence('M'+i,'web',minute,{name:'error',unit:'%',window,value}),type:'metric'})),
      recovery:[{...scope,metric:'error',threshold:2,direction:'below',unit:'%',baselineWindow:'baseline',beforeWindow:'impact',afterWindow:'post',
        incidentTime:stamp(0),fixTime:stamp(9),windowBounds:{baseline:[stamp(-9),stamp(-2)],impact:[stamp(3),stamp(7)],post:[stamp(10),stamp(30)]},
        evidenceIds:readings.map((_,i)=>'M'+i)}]};
    expect(aggregateRecovery(item,{sparse:true})).toMatchObject({classification:'inconclusive',verified:false});
    expect(aggregateRecovery(item,{sparse:true,adaptive:true})).toMatchObject({classification:'partial',verified:false});
    for(const row of item.evidence)if(row.payload.window==='post')row.payload.value=1;
    expect(aggregateRecovery(item,{sparse:true,adaptive:true})).toMatchObject({classification:'inconclusive',verified:false});
  });
});

describe('v4 integrity and offline policies',()=>{
  it('preserves frozen split and decision integrity with a bounded deterministic smoke case',()=>{
    const manifest=verify();
    expect(Object.values(manifest.splits).map((s)=>s.total)).toEqual([20000,15000,15000,30000,20000]);
    expect(new Set(Object.values(manifest.splits).flatMap((s)=>s.families)).size).toBe(5000);
    expect(new Set(Object.values(manifest.splits).flatMap((s)=>s.cohorts)).size).toBe(100);
    expect(()=>verifySeal()).not.toThrow();
    const expected=JSON.parse(readFileSync(new URL('../../benchmark/v4/results/decision.json',import.meta.url)));
    const production=JSON.parse(readFileSync(new URL('../src/domain/intelligence-policy.json',import.meta.url)));
    expect(production).toEqual(expected.policy);
    expect(cases('development',{offset:4,limit:1}).next().value).toEqual([...cases('development',{limit:5})][4]);
  });

  it('does not give diagnosis labels, hidden values, or recovery data',()=>{
    const initial=cases('development').next().value;
    const poisoned=structuredClone(initial.item);
    poisoned.expected=initial.label;
    poisoned.evidence[0].payload.answer=initial.label;
    expect(project(poisoned)).toEqual(initial.item);
    let scored=false;
    rowFor({...initial,get label(){expect(scored).toBe(true);return initial.label;}},(item)=>{
      expect(item.recovery).toEqual([]);
      expect(item.evidence.every((e)=>e.payload.channel!=='recovery')).toBe(true);
      scored=true;
      return diagnoseV4(item,{force:true});
    });
  });

  it('enforces real cost limits and only reveals hidden outcomes after action selection',()=>{
    const input=cases('development').next().value;
    let selections=0, disclosures=0;
    const entry={...input,hidden:new Proxy(input.hidden,{get(target,key){disclosures++;expect(selections).toBe(disclosures);return target[key];}})};
    const trail=acquire(entry,{policy:{}},(item,diagnosis,menu)=>{
      expect(item).not.toHaveProperty('hidden');
      expect(diagnosis).not.toHaveProperty('label');
      expect(menu[0]).not.toHaveProperty('measurement');
      selections++;
      return menu[0];
    },{budget:10,costCap:5});
    expect(selections).toBeGreaterThan(0);
    expect(trail.at(-1).cost).toBeLessThanOrEqual(5);
  });
});
