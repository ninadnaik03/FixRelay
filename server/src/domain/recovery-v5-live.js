// Compare observed service health in both post-intervention windows. The input
// contains only measured request statistics; the fault controller is not consulted.
function average(values) {
  const finite=values.filter(Number.isFinite);
  return finite.length?finite.reduce((sum,x)=>sum+x,0)/finite.length:null;
}

function windowStatus(baseline, window) {
  let unavailable=false;
  for(const [service,readings] of Object.entries(baseline)){
    const after=window[service];
    if(!after?.length||after.filter(x=>x.requests>0).length<Math.ceil(after.length*.75)){
      unavailable=true;
      continue;
    }
    const normalLocal=average(readings.map(x=>x.localDuration));
    const normalTotal=average(readings.map(x=>x.duration));
    const local=average(after.map(x=>x.localDuration));
    const total=average(after.map(x=>x.duration));
    const errors=average(after.map(x=>x.errors));
    if([normalLocal,normalTotal,local,total,errors].some(x=>x===null)){
      unavailable=true;
      continue;
    }
    if(errors>.05||local>normalLocal+5||total>Math.max(normalTotal*2.5,normalTotal+8))return 'degraded';
  }
  return unavailable?'unknown':'healthy';
}

export function verifyLiveRecovery(before, early, late){
  const first=windowStatus(before,early),last=windowStatus(before,late);
  if(first==='healthy'&&last==='healthy')return 'pass';
  if(first==='degraded'&&last==='degraded')return 'fail';
  if(first==='unknown'||last==='unknown')return 'inconclusive';
  return 'partial';
}
