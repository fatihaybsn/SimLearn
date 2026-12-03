const freeze=Object.freeze;

export function sequence(seed,domain) {
  let state=(seed^0x811c9dc5)>>>0,count=0;
  for(const char of domain) state=Math.imul(state^char.codePointAt(0),0x01000193)>>>0;
  return {next(){
    state=(state+0x6d2b79f5)>>>0;count++;
    let n=Math.imul(state^(state>>>15),state|1);
    n^=n+Math.imul(n^(n>>>7),n|61);
    return ((n^(n>>>14))>>>0)/4294967296;
  },record:()=>freeze({algorithm:'mulberry32-v1',domain,seed,state,count})};
}
