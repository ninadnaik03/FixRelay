import {describe,it,expect} from 'vitest';
import {diagnoseV5,signalFeatures} from '../src/domain/diagnosis-v5.js';
import {cases,family,incident,splits,variations} from '../../benchmark/v5/simulator.js';
import {empty,scoreRow,summarize} from '../../benchmark/v5/metrics.js';
import {verifyLiveRecovery} from '../src/domain/recovery-v5-live.js';

describe('V5 benchmark',()=>{
  it('allocates exactly 500,000 cases in disjoint deterministic family spaces',()=>{
    expect(Object.values(splits).reduce((s,n)=>s+n*variations,0)).toBe(500000);
    const ids=Object.keys(splits).map(key=>family(key,0).id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(incident(family('challenge',0),4)).toEqual(incident(family('challenge',0),4));
    expect([...cases('final',0,1)]).toHaveLength(20);
  });
  it('ranks observable anomalous service and never needs labels',()=>{
    const signal=(id,post)=>({id,kind:'metric',pre:[1,1,1,1,1],post});
    const input={services:[{id:'a',signals:[signal('a1',[1,1,1,1])]},{id:'b',signals:[signal('b1',[4,5,5,6])]}],edges:[['a','b']],candidates:['a','b']};
    expect(diagnoseV5(input).ranked[0].id).toBe('b');
    expect(diagnoseV5({...input,candidates:['a']}).unknownScore).toBeGreaterThan(0);
    expect(signalFeatures(signal('missing',[null,null,null]))).toBeNull();
  });
  it('accounts for abstentions and incorrect accepted predictions',()=>{
    const m=empty(),label={roots:['b'],direct:['b1'],omitted:false,censored:false};
    const rank={ranked:[{id:'b',score:5,strength:8,evidence:['b1']}],unknownScore:-1};
    scoreRow(m,rank,label,.9,true);scoreRow(m,rank,label,.8,false);
    scoreRow(m,{...rank,ranked:[{...rank.ranked[0],id:'a'}]},label,.7,true);
    const result=summarize(m);
    expect(result.coverage).toBe(2/3);expect(result.selectiveAccuracy).toBe(.5);expect(result.correctYield).toBe(1/3);
  });
});


it('does not verify recovery when a downstream service remains degraded',()=>{
  const healthy=[{requests:3,localDuration:0.1,duration:1,errors:0},{requests:3,localDuration:0.2,duration:1.1,errors:0}];
  const normal={gateway:healthy,payment:healthy};
  const broken={gateway:healthy,payment:healthy.map(x=>({...x,errors:1}))};
  expect(verifyLiveRecovery(normal,normal,normal)).toBe('pass');
  expect(verifyLiveRecovery(normal,normal,broken)).toBe('partial');
  expect(verifyLiveRecovery(normal,broken,broken)).toBe('fail');
  expect(verifyLiveRecovery(normal,normal,{gateway:healthy,payment:[]})).toBe('inconclusive');
});