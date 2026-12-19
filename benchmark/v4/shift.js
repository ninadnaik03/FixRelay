export function shiftedTopology(f) {
  const links=[];
  const emit=(a,b,mode,lag)=>links.push([a,b,mode,lag]);
  for(let k=1;k<f.width;k++){
    const hub=k<=3?0:1+k%3;
    switch(f.template){
      case 'lattice':
        emit(hub,k,'buffer',22+f.delay+k*7); if(k>4)emit(k-2,k,'mesh',67+k*5);
        if(k>6)emit(k,1+k%2,'gossip',115+f.response*8); break;
      case 'gossip':
        emit(k<=3?0:k-3,k,'gossip',24+k*11); if(k>4)emit(k,k-2,'feedback',85+f.delay); break;
      case 'broker-spill':
        emit(k<=2?0:1+k%2,k,'broker',43+k*f.response);
        if(k>4)emit(2-k%2,k,'spill',140+f.delay); break;
      default:
        emit(k%3===1?0:k-1,k,'cell',30+k*9);
        if(k>5)emit(1+(k+1)%3,k,'federation',120+k*f.response);
    }
  }
  return links;
}

export function propagateShift(links,roots,f,severity) {
  const wave=new Map(roots.map((r,i)=>[r.site,{time:i*95,level:severity*(1-i*0.24)}]));
  for(let pass=0;pass<5;pass++){
    const next=new Map(wave);
    for(const [caller,callee,mode,lag] of links){
      const downstream=wave.get(callee);
      if(!downstream||roots.some((r)=>r.site===caller))continue;
      const attenuation=mode==='feedback'?0.76:mode==='spill'?0.4:0.52+f.response*.07;
      const candidate={time:downstream.time+lag+pass*13,level:downstream.level*attenuation};
      if(candidate.level>0.20&&(!next.has(caller)||candidate.level>next.get(caller).level*1.22))next.set(caller,candidate);
    }
    for(const [site,value] of next)wave.set(site,value);
  }
  return wave;
}

export function shiftedReading(random,local,phase,fraction) {
  const tail=-Math.log(Math.max(0.005,random()))*(random()<0.5?-0.20:0.17);
  return local+Math.sin(fraction*10+phase*2)*.16+tail;
}
