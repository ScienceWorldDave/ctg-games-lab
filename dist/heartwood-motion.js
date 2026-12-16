const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const smooth=t=>t*t*(3-2*t);
export const far=11.65,near=2.62;
export function pose(distance){
  const charge=smooth(clamp((6.8-distance)/3.4,0,1));
  const seed=smooth(clamp((4.65-distance)/1.96,0,1));
  return {distance,charge,seed,wave:-1};
}
export function flight(t){
  const pullback=smooth(clamp(t/3.35,0,1));
  const cool=smooth(clamp((t-5.2)/2.3,0,1));
  return {distance:near+(far-near)*pullback,charge:1-cool,seed:1-cool,wave:Math.min(10,t*2.25)};
}
