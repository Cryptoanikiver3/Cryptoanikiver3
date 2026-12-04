'use strict';
(function(g){
 const N=180,deg=360/N, finite=Number.isFinite;
 const angle=Array.from({length:N},(_,i)=>[Math.cos(i*Math.PI*2/N),Math.sin(i*Math.PI*2/N)]);
 const sum=x=>x.reduce((a,b)=>a+b,0);
 const norm=x=>Math.sqrt(x.reduce((a,b)=>a+b*b,0));
 function normalize(x){
  const mean=sum(x)/x.length;
  const y=x.map(v=>v-mean),n=norm(y);
  return n>1e-6?y.map(v=>v/n):null;
 }
 function signature(sample,cx,cy,r0,r1){
  if(![cx,cy,r0,r1].every(finite)||r0<8||r1-r0<5)return null;
  const bands=[];
  for(let b=0;b<2;b++){
   const y=new Float64Array(N);
   for(let i=0;i<N;i++){
    const [x,z]=angle[i];
    for(let j=0;j<5;j++){
     const r=r0+(r1-r0)*(b*5+j+.5)/10;
     y[i]+=sample(cx+r*x,cy+r*z)/5;
    }
   }
   const t=normalize(y.map((v,i)=>y[(i+1)%N]-v));
   if(!t)return null;
   bands.push(t);
  }
  return bands;
 }
 function shift(a,b){
  if(!a||!b)return {error:'weak_texture'};
  const scores=new Float64Array(N);
  for(let k=0;k<N;k++){
   let s=0;
   for(let j=0;j<N;j++){
    const q=j+k<N?j+k:j+k-N;
    s+=a[0][j]*b[0][q]+a[1][j]*b[1][q];
   }
   scores[k]=s/2;
  }
  let im=0;
  for(let i=1;i<N;i++)if(scores[i]>scores[im])im=i;
  let alt=-1;
  for(let i=0;i<N;i++)if(Math.min(Math.abs(i-im),N-Math.abs(i-im))>2)alt=Math.max(alt,scores[i]);
  if(scores[im]<.68)return {error:'low_match'};
  if(scores[im]-alt<.04)return {error:'ambiguous_angle'};
  return {degrees:(im<=N/2?im:im-N)*deg};
 }
 function arrowChange(previous,current){
  if(!previous||!current||previous.length!==current.length||previous.length<100||previous.length>20000)return null;
  const bins=new Int32Array(511);
  for(let i=0;i<current.length;i++)bins[current[i]-previous[i]+255]++;
  let n=0,median=0;
  for(let i=0;i<bins.length;i++){n+=bins[i];if(n>Math.floor(current.length/2)){median=i-255;break}}
  let ns=0;
  for(let i=0;i<current.length;i++)if(Math.abs(current[i]-previous[i]-median)>=20)ns++;
  return ns/current.length;
 }
 function result(points,steps,arrow,bound){
  const times=points.map(p=>p.time);
  const gaps=times.slice(1).map((t,i)=>t-times[i]);
  const sorted=[...gaps].sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];
  const elapsed=(times.at(-1)??0)-(times[0]??0);
  const contiguous=points.length>=8&&elapsed>=.25&&points.every((p,i)=>finite(p.time)&&p.time>=0&&Number.isSafeInteger(p.counter)&&(!i||p.counter===points[i-1].counter+1))&&gaps.every(q=>q>0&&q<=.10&&q<=1.5*median+.0001);
  const base={observed_frames:points.length,from_media_seconds:times[0]??null,to_media_seconds:times.at(-1)??null,browser_frame_sequence_contiguous:contiguous,media_seconds:contiguous?elapsed:null,
              rotation:null,arrow_candidate_intervals:[],arrow_launch_verified:false,source_timestamps_verified:false};
  if(!contiguous)return {...base,rotation_status:'missing_or_discontinuous_frames'};
  if(arrow.length===gaps.length&&arrow.every(finite)&&arrow.slice(0,5).every(v=>v<.06)){
   let high=false;
   for(let i=5;i<arrow.length;i++){
    const rise=arrow[i]>=.08;
    if(rise&&!high)base.arrow_candidate_intervals.push([times[i],times[i+1]]);
    high=rise;
   }
  }
  if(!(finite(bound)&&bound>0&&bound<18))return {...base,rotation_status:'independent_motion_bound_required'};
  if(steps.length!==gaps.length||steps.some(s=>s.error||!finite(s.degrees)))return {...base,rotation_status:'angle_ambiguous_or_low_contrast'};
  // Include half of the angular grid when checking the independent <18° bound.
  if(steps.some(s=>Math.abs(s.degrees)>bound+deg/2))return {...base,rotation_status:'motion_exceeds_bound'};
  const net=sum(steps.map(s=>s.degrees))/360,travel=sum(steps.map(s=>Math.abs(s.degrees)))/360;
  return {...base,rotation_status:'provisional_optical_estimate',
   rotation:{net_turns:net,travel_turns:travel,average_travel_rpm:60*travel/elapsed,angular_bin_degrees:deg,absolute_angle_verified:false}};
 }
 const api={result,signature,shift,arrowChange};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.N3MotionCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
