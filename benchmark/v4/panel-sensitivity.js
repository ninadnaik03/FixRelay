import { readFileSync,writeFileSync } from 'node:fs';
import { families,rng } from './families.js';
import { generate } from './generate.js';
import { verifySeal } from './seal.js';
import { metrics,pr5,revised,rowFor } from './score.js';
import { acquisition,ablations,robustness } from './studies.js';

verifySeal();
const awaitUrl=new URL('./results/',import.meta.url);
const config=JSON.parse(readFileSync(new URL('decision.json',awaitUrl),'utf8'));
const sample=[...families()].filter((f)=>f.split==='challenge'&&f.id%50<20).map((f)=>generate(f,Math.floor(rng(f.id*14159+661)()*20)));
const clean=sample.map((x)=>rowFor(x,revised(config.policy),{recovery:'revised'}));
const common=new Set(['deployment','configuration','infrastructure','external','capacity']);
const comparable=sample.filter((x)=>x.item.hypotheses.some((h)=>x.label.roots.includes(h.id)&&common.has(h.category)));
const result={note:'Exploratory, after the sealed evaluation. The original panel fixes index 7, which excludes index-dependent weak-evidence scenarios. This second panel uses 20 families per challenge cohort, and one deterministic random index per family.',
  count:sample.length,clean:metrics(clean),commonVocabulary:{cases:comparable.length,revised:metrics(comparable.map((x)=>rowFor(x,revised(config.policy)))),
    pr5:metrics(comparable.map((x)=>rowFor(x,pr5)))},robustness:robustness(sample,config),acquisition:acquisition(sample,config),ablations:ablations(sample,config)};
writeFileSync(new URL('panel-sensitivity.json',awaitUrl),JSON.stringify(result,null,2)+'\n');
console.log('Exploratory panel',result.count,result.clean.top1,result.clean.selective,result.clean.coverage);
