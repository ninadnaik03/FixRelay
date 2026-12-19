import { rng, shuffle } from '../v3/families.js';
export { rng, shuffle };
export const distribution = [
  ['deployment',7000], ['configuration',6000], ['database',6000], ['infrastructure',5000],
  ['external',5000], ['cascade',7000], ['network',5000], ['capacity',5000], ['cache',4000],
  ['queue',4000], ['schema',4000], ['authentication',3000], ['contradictory',5000],
  ['missing-cause',8000], ['insufficient',5000], ['correlation',5000], ['partial',4000],
  ['simultaneous',5000], ['delayed',4000], ['relapse',3000]
];
export const splits = { development:1000, validation:750, calibration:750, final:1500, challenge:1000 };
export const mechanisms = {
  deployment:['release cohort diverged','new artifact rejects traffic','version canary exceptions'],
  configuration:['effective runtime setting changed','override routes to inactive zone','budget policy cuts requests'],
  database:['transaction lock wait','replica watermark stalls','database pool remains full'],
  infrastructure:['filesystem stalls writes','worker evicted under memory pressure','node lease expires repeatedly'],
  external:['provider returns throttle response','remote endpoint rejects requests','partner responses arrive incomplete'],
  network:['connection loss between zones','unexpected routing loop','handshake retransmits'],
  capacity:['arrival rate exceeds workers','admission queue grows','retry budget saturates'],
  cache:['invalidation misses keyspace','stale value differs across replicas','cache eviction changes hit rate'],
  queue:['broker retries after acknowledgement','consumer lag increases','partition leader stalls'],
  schema:['serializer cannot decode field','consumer schema version mismatch','payload validation rejects variant'],
  authentication:['token issuer rejects audience','identity verification times out','key rotation breaks token lookup']
};
export const categoryNames = Object.keys(mechanisms);

const splitOrder = Object.entries(splits).flatMap(([name, count]) => Array(count / 50).fill(name));
const allocation = shuffle(splitOrder, rng(992133));
const templates = {
  development: ['chain','fanout','tree','scatter'], validation: ['double-star','hedge','leader-tree'],
  calibration: ['branch-join','pipe-fan','quorum-tree'], final: ['tiered','mesh-retry','island-bridge','ring-backup'],
  challenge: ['lattice','gossip','broker-spill','cell-federation']
};

export function* families() {
  if (distribution.reduce((s,[,n])=>s+n,0)!==100000) throw new Error('Invalid v4 scenario total');
  let cohort = 0;
  for (const [group,total] of distribution) for (let groupCohort=0;groupCohort<total/1000;groupCohort++,cohort++) {
    const split = allocation[cohort];
    const kind = Object.hasOwn(mechanisms,group) ? group : categoryNames[(cohort * 7 + 3) % categoryNames.length];
    const template = templates[split][cohort % templates[split].length];
    for (let v=0;v<50;v++) yield {
      id:cohort*50+v, cohort, group, split, template, kind,
      width:6+v%10, response:Math.floor(v/10), secondary:categoryNames[(cohort+v%5+2)%categoryNames.length],
      propagation:['linear','backpressure','retry','load-shed','failover'][groupCohort%5],
      delay:15+groupCohort*11, sampled:6+v%5, trigger:(cohort+v)%3
    };
  }
}

export function primaryTopology(f) {
  const edges=[];
  const add=(u,v,channel='rpc')=>edges.push([u,v,channel,f.delay+v*(f.response+1)*3]);
  for(let i=1;i<f.width;i++){
    switch(f.template){
      case 'chain': add(i-1,i); break;
      case 'fanout': add(0,i,i%2?'rpc':'async'); break;
      case 'tree': add(Math.floor((i-1)/2),i); break;
      case 'scatter': add(i<4?0:1+i%3,i,'hedge'); break;
      case 'double-star': add(i>3?1+i%2:0,i); if(i>4)add(3,i,'backup'); break;
      case 'hedge': add(i<3?0:i-2,i,'hedge'); if(i>2)add(i-1,i,'backup'); break;
      case 'leader-tree': add(Math.floor((i-1)/2),i,i%2?'rpc':'quorum'); if(i>4)add(i,1,'retry'); break;
      case 'branch-join': add(i<3?0:1+i%2,i); if(i>3)add(2-i%2,i,'quorum'); break;
      case 'pipe-fan': add(i<4?i-1:3,i,'async'); break;
      case 'quorum-tree': add(Math.floor((i-1)/3),i,'quorum'); if(i>4)add(0,i,'backup'); break;
      case 'tiered': add(i<4?0:1+i%3,i,i%3?'rpc':'async'); if(i>7)add(i-3,i,'backup'); break;
      case 'mesh-retry': add(i<3?0:i-2,i); if(i>3)add(i,i-3,'retry'); break;
      case 'island-bridge': add(i%4===0?0:i-1,i,'bridge'); if(i>5&&i%2===0)add(i-4,i,'backup'); break;
      default: add(i<3?0:i-1,i); if(i===f.width-1)add(i,1,'backup');
    }
  }
  return edges;
}
