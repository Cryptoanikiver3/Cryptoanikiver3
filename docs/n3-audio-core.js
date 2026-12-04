'use strict';
(function(g){
 const verified=Number.isFinite, round=(x,d=3)=>Number(x.toFixed(d));
 const med=x=>{const a=[...x].sort((a,b)=>a-b);return a.length?a[a.length>>1]:NaN;};
 function clock(anchors,offsets){
  if(anchors.length<8||offsets.length<5)return null;
  if(!anchors.every(a=>verified(a.t)&&verified(a.p))||!offsets.every(verified))return null;
  const a=anchors[0],b=anchors.at(-1),videoOffset=med(anchors.map(x=>x.t-x.p)),audioOffset=med(offsets);
  const span=b.t-a.t;
  if(span<.35||Math.abs((b.p-a.p)-span)>.07)return null;
  const vd=Math.max(...anchors.map(x=>Math.abs((x.t-x.p)-videoOffset)));
  const ad=Math.max(...offsets.map(x=>Math.abs(x-audioOffset)));
  if(vd>.065||ad>.065)return null;
  return {mediaOffset:audioOffset+videoOffset, uncertainty:Math.max(.04,vd+ad+.02),
          start:a.t,end:b.t};
 }
 function stableStop(points,steps,rotation){
  if(!rotation||points.length!==steps.length+1||steps.length<10)return null;
  // Require observed motion immediately upstream and an interval that remains visually stable.
  for(let i=3;i+4<steps.length;i++){
   if(steps.slice(i-3,i).filter(s=>Math.abs(s.degrees)>=4).length<2)continue;
   let j=i;
   while(j<steps.length&&Math.abs(steps[j].degrees)<=2)j++;
   if(j===steps.length&&points[j].time-points[i].time>=.18)
    return {between_media_seconds:[round(points[i].time),round(points[i+1].time)],
            stable_through_media_seconds:round(points[j].time),kind:'optical_stop_candidate_only'};
  }
  return null;
 }
 function correlate({anchors,offsets,audio,points,steps,visual,optIn,status}){
  const stop=stableStop(points,steps,visual?.rotation);
  const base={status:'unavailable',clock:'same_playback_browser_clocks_not_source_pts',
              transient_candidates:[],optical_stop_candidate:stop,
              dart_launch_verified:false,impact_verified:false,mechanical_stop_verified:false};
  if(!optIn)return {...base,status:'not_enabled'};
  if(status!=='ready')return {...base,status:status||'unsupported'};
  if(!visual?.browser_frame_sequence_contiguous)return {...base,status:'visual_frames_discontinuous'};
  const fit=clock(anchors,offsets);
  if(!fit)return {...base,status:'audio_video_clock_unverified'};
  const inWindow=audio.filter(x=>verified(x.ctx)&&verified(x.rms)&&verified(x.hf)&&x.rms>=0&&x.hf>=0).map(x=>({...x,t:x.ctx+fit.mediaOffset})).filter(x=>x.t>=fit.start&&x.t<=fit.end);
  if(inWindow.length<24||!inWindow.some(x=>x.rms>.002))return {...base,status:'no_usable_audio',clock_uncertainty_seconds:round(fit.uncertainty)};
  const br=med(inWindow.map(x=>x.rms)),bh=med(inWindow.map(x=>x.hf));
  const mr=med(inWindow.map(x=>Math.abs(x.rms-br))),mh=med(inWindow.map(x=>Math.abs(x.hf-bh)));
  // Require both energy and sharp change; no sound/event classifier is implied.
  const rt=Math.max(.012,2.3*br,br+6*mr);
  const ht=Math.max(.004,2.6*bh,bh+7*mh);
  const out=[];
  for(let i=0;i<inWindow.length;i++){
   const x=inWindow[i];
   if(x.rms<rt||x.hf<ht)continue;
   let strongest=x;
   while(i+1<inWindow.length&&inWindow[i+1].t-x.t<=.08){
    i++;const n=inWindow[i];if(n.rms>=rt&&n.hf>=ht&&n.hf>strongest.hf)strongest=n;
   }
   if(out.length===12)break;
   const t=strongest.t,spread=fit.uncertainty+.005;
   const bounds=[round(Math.max(fit.start,t-spread)),round(Math.min(fit.end,t+spread))];
   const event={media_seconds:round(t),time_window_seconds:bounds,label:'acoustic_transient_unclassified',
                near_visual_motion:(visual.arrow_candidate_intervals??[]).some(([a,b])=>a<=bounds[1]&&b>=bounds[0])};
   if(stop){
    const [a,b]=stop.between_media_seconds;
    if(a>bounds[1])event.seconds_until_optical_stop_candidate=[round(a-bounds[1]),round(b-bounds[0])];
   }
   out.push(event);
  }
  return {...base,status:out.length?'acoustic_candidates_only':'no_distinct_transient',clock_uncertainty_seconds:round(fit.uncertainty),audio_frames_used:inWindow.length,transient_candidates:out};
 }
 const api={correlate,clock,stableStop};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.N3AudioCore=api;
})(typeof globalThis!=='undefined'?globalThis:this);
