const freeze=Object.freeze;

export function sequence(seed,domain,resume=null) {
  let state=(seed^0x811c9dc5)>>>0,count=0;
  for(const char of domain) state=Math.imul(state^char.codePointAt(0),0x01000193)>>>0;
  if (resume) ({state,count}=resume);
  return {next(){
    state=(state+0x6d2b79f5)>>>0;count++;
    let n=Math.imul(state^(state>>>15),state|1);
    n^=n+Math.imul(n^(n>>>7),n|61);
    return ((n^(n>>>14))>>>0)/4294967296;
  },record:()=>freeze({algorithm:'mulberry32-v1',domain,seed,state,count})};
}

export function shuffle(values,rng){
  const result=[...values];
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(rng.next()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
