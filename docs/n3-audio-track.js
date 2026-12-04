'use strict';
(()=>{
 let context,node,source,boundVideo,init;
 let runId=0,active=null;
 function finiteOffsets(r){
  const t=context?.getOutputTimestamp?.();
  if(t&&Number.isFinite(t.performanceTime)&&t.performanceTime>0&&Number.isFinite(t.contextTime)&&t.contextTime>=0&&r.offsets.length<240){
   const performanceSeconds=t.performanceTime/1000;
   if(Math.abs(performance.now()/1000-performanceSeconds)<.45)r.offsets.push(performanceSeconds-t.contextTime);
  }
 }
 async function start(v,run){
  const C=globalThis.AudioContext??globalThis.webkitAudioContext;
  if(!C||!globalThis.AudioWorkletNode)return 'unsupported';
  try{
   if(!context)context=new C();
   if(typeof context.getOutputTimestamp!=='function'||!context.audioWorklet)return 'unsupported';
   const wake=context.resume();
   // Only a user-selected local media element is attached, never the microphone.
   if(!init)init=(async()=>{
    await context.audioWorklet.addModule('n3-audio-worklet.js?v=3.18');
    node=new AudioWorkletNode(context,'n3-audio-features', {numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2]});
    boundVideo=v;
    source=context.createMediaElementSource(v);
    source.connect(node).connect(context.destination);
    node.port.onmessage=e=>{if(active&&active.audio.length<500)active.audio.push(e.data);};
   })().catch(e=>{init=null;throw e;});
   await Promise.all([wake,init]);
   if(boundVideo!==v||context.state!=='running'||run.cancelled)return 'unavailable';
   active=run;run.id=++runId;
   node.port.postMessage({capture:true});
   return 'ready';
  }catch{return 'unsupported_or_decode_error';}
 }
 function observe(run,info){
  if(active!==run)return;
  if(Number.isFinite(info.expectedDisplayTime)&&Number.isFinite(info.mediaTime)){
   run.anchors.push({p:info.expectedDisplayTime/1000,t:info.mediaTime});
   finiteOffsets(run);
  }
 }
 function stop(run){
  if(!run)return;run.cancelled=true;
  if(active===run){node?.port.postMessage({capture:false});active=null;}
 }
 globalThis.N3AudioTrack={start,observe,stop};
})();
