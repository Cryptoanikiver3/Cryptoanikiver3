'use strict';
(()=>{
 const av=globalThis.N3AudioTrack,audioCore=globalThis.N3AudioCore;
 const $=id=>document.getElementById(id),v=$('researchVideo'),core=globalThis.N3MotionCore;
 const shown=$('motionPreview'),panel=$('motionStatus');
 if(!v||!core||!shown)return;
 const read=document.createElement('canvas'),px=read.getContext('2d',{willReadFrequently:true}),marks=shown.getContext('2d');
 if(!px||!marks)return;
 let width=0,height=0,ann=[],roi=[],target='board',active=null,report=null;
 const drawPreview=()=>{
  marks.clearRect(0,0,width,height);marks.drawImage(read,0,0);
  marks.lineWidth=2;
  if(ann.length){
   const [x,y]=ann[0];
   marks.strokeStyle='#35e0c5';marks.beginPath();marks.moveTo(x-4,y);marks.lineTo(x+4,y);marks.moveTo(x,y-4);marks.lineTo(x,y+4);marks.stroke();
   for(const [a,b] of ann.slice(1)){marks.beginPath();marks.arc(x,y,Math.hypot(x-a,y-b),0,Math.PI*2);marks.stroke();}
  }
  if(roi.length===2){marks.strokeStyle='#ffc863';const [[a,b],[c,d]]=roi;marks.strokeRect(Math.min(a,c),Math.min(b,d),Math.abs(a-c),Math.abs(b-d));}
 };
 function ring(){
  if(ann.length!==3)return null;
  const [[x,y],[a,b],[c,d]]=ann;
  const lo=Math.hypot(a-x,b-y),hi=Math.hypot(c-x,d-y);
  if(lo<8||hi-lo<5||x-hi<2||y-hi<2||x+hi>=width-2||y+hi>=height-2)return null;
  return [x,y,lo,hi];
 }
 function region(){
  if(roi.length!==2)return null;
  const [[x,y],[a,b]]=roi, left=Math.min(x,a),top=Math.min(y,b),w=Math.abs(x-a),h=Math.abs(y-b);
  if(w<8||h<8||w*h<100||w*h>20000||left+w>=width||top+h>=height)return null;
  const q=ring();
  if(q&&Math.hypot(q[0]-Math.min(Math.max(q[0],left),left+w),q[1]-Math.min(Math.max(q[1],top),top+h))<q[3]+3)return null;
  return [left,top,w,h];
 }
 const reason={missing_or_discontinuous_frames:'表示フレーム不足・欠落',independent_motion_bound_required:'独立した速度上限なし',angle_ambiguous_or_low_contrast:'盤の角度が曖昧、またはコントラスト不足',motion_exceeds_bound:'速度上限と不一致'};
 const say=s=>{panel.textContent=s;};
 function reportText(r){
  const a='取得 '+r.observed_frames+' フレーム'+(r.media_seconds===null?'':' ／ '+r.media_seconds.toFixed(3)+' 秒');
  const b=r.rotation?'光学推定（実機未照合）：'+r.rotation.travel_turns.toFixed(3)+' 周、平均 '+r.rotation.average_travel_rpm.toFixed(1)+' rpm':'回転数は未測定：'+(reason[r.rotation_status]??r.rotation_status);
  const c=r.arrow_candidate_intervals.length?'矢の領域で動きを検出（発射未確認）：'+r.arrow_candidate_intervals.map(w=>w.map(s=>s.toFixed(3)).join('〜')+' 秒').join('、'):'矢の発射時刻は未確認';
  return a+' ／ '+b+' ／ '+c;
 }
 function audioText(x){
  const vals={not_enabled:'音声照合はオフ',unsupported:'このブラウザーでは音声同期未対応',unsupported_or_decode_error:'音声処理の開始不可',visual_frames_discontinuous:'映像のフレームが連続せず同期不可',audio_video_clock_unverified:'音声と映像の時刻を照合できず',no_usable_audio:'使える音声がありません',no_distinct_transient:'明瞭な衝撃音候補なし',unavailable:'音声照合未確認'};
  const format=v=>v.toFixed(3);
  if(x.status!=='acoustic_candidates_only')return '音声：'+(vals[x.status]??vals.unavailable);
  const rows=x.transient_candidates.map(o=>{
   const detected=o.time_window_seconds.map(format).join('〜')+' 秒';
   const overlapping=o.near_visual_motion?'（映像の動き候補と重なる）':'';
   const distance=o.seconds_until_optical_stop_candidate?'、映像上の停止候補まで '+o.seconds_until_optical_stop_candidate.map(format).join('〜')+' 秒':'';
   return detected+overlapping+distance;
  });
  return '音声の衝撃候補：'+rows.join(' ／ ')+'。発射・着弾・制動は未確定。';
 }
 function stop(print){
  if(!active)return;
  const a=active;active=null;
  clearTimeout(a.timer);av?.stop(a);
  if(a.handle!==undefined)v.cancelVideoFrameCallback?.(a.handle);
  v.pause();$('motionRun').disabled=false;
  if(print){
   const result=core.result(a.points,a.steps,a.signal,a.bound);
   const acoustic=audioCore?.correlate({...a,visual:result,status:a.audioStatus});
   report={version:'n3-local-optical-v1',audio:acoustic??null,stage:a.stage,board:a.board,draw:a.draw,calibration:a.calibration,identified_video_frame:'browser_presented_only',...result};
   say(reportText(result)+(acoustic?' ／ '+audioText(acoustic):''));$('motionExport').disabled=false;
  }
 }
 function reset(){stop(false);ann=[];roi=[];shown.hidden=true;width=0;report=null;$('motionExport').disabled=true;say('動画を停止し、測りたい区間の先頭を表示してください。');}
 v.addEventListener('emptied',reset);
 v.addEventListener('seeking',()=>{if(active){stop(false);say('シークが入ったため計測を破棄しました。');}});
 v.addEventListener('ended',()=>stop(true));
 $('motionCalibrate').addEventListener('click',()=>{
  if(active)return;
  if(v.readyState<2||v.seeking||!v.paused||!v.videoWidth||!v.videoHeight){say('停止した動画の画面を表示してください。');return;}
  const scale=Math.min(1,640/v.videoWidth,640/v.videoHeight);
  width=read.width=shown.width=Math.round(v.videoWidth*scale);
  height=read.height=shown.height=Math.round(v.videoHeight*scale);
  px.drawImage(v,0,0,width,height);ann=[];roi=[];target='board';shown.hidden=false;
  $('motionReviewed').checked=false;
  $('motionLED').checked=false;
  drawPreview();say('盤の中心 → 数字部分の内側 → 数字部分の外側を順番にタップしてください。');
 });
 shown.addEventListener('click',e=>{
  if(active||!width)return;
  const rect=shown.getBoundingClientRect();
  const p=[Math.max(0,Math.min(width-1,Math.floor((e.clientX-rect.left)*width/rect.width))),Math.max(0,Math.min(height-1,Math.floor((e.clientY-rect.top)*height/rect.height)))];
  if(target==='board'){
   if(ann.length===3)ann=[];
   ann.push(p);
   if(ann.length===3)say(ring()?'数字の輪を指定しました。外周LEDを含まないことを確認してください。':'輪が小さいか画像の外に出ています。盤の中心から指定し直してください。');
  }else{
   if(roi.length===2)roi=[];
   roi.push(p);
   if(roi.length===2)say(region()?'矢の領域を指定しました。黄色の矩形にLEDを含めないでください。':'矢の領域が小さい、大きすぎる、または盤に重なっています。');
  }
  $('motionLED').checked=false;drawPreview();
 });
 $('motionArrow').addEventListener('click',()=>{
  if(!width||active)return;
  target='arrow';roi=[];drawPreview();say('矢が見える領域の対角2点を選んでください。LEDや盤は含めないでください。');
 });
 $('motionNoArrow').addEventListener('click',()=>{if(active)return;roi=[];target='board';if(width)drawPreview();});
 $('motionRun').addEventListener('click',async()=>{
  if(active)return;
  if(!width||v.seeking||!v.paused||!v.videoWidth){say('停止した動画で範囲を設定してください。');return;}
  if(typeof v.requestVideoFrameCallback!=='function'){say('このブラウザーはフレーム時刻を取得できません。手動観測を使ってください。');return;}
  const board=ring(),arrow=roi.length?region():null,stage=$('videoStage').value;
  if((!board&&!arrow)||(roi.length&&!arrow)||!$('motionReviewed').checked||!$('motionLED').checked||stage==='unknown'){
   say('盤または矢の有効な範囲を指定し、場面、LED除外、同一画角を確認してください。');return;
  }
  const f=$('motionBound'),bound=f.value&&f.validity.valid?f.valueAsNumber:null;
  const n=$('videoDraw'),draw=n.value&&n.validity.valid?n.valueAsNumber:null;
  const optIn=$('motionAudio').checked;
  const run={points:[],steps:[],signal:[],anchors:[],offsets:[],audio:[],audioStatus:'unsupported',optIn,bound,stage,draw,board:$('motionBoard').value,calibration:{working_resolution:[width,height],annulus:board,arrow_box:arrow,independent_bound_degrees_per_frame:bound}};
  active=run;report=null;$('motionExport').disabled=true;$('motionRun').disabled=true;
  say('連続フレームを取得中。再生位置を動かさないでください。');
  let last=null,prevArrow=null;
  const gray=image=>{const t=new Uint8Array(image.data.length/4);for(let i=0;i<t.length;i++){const j=i*4;t[i]=(image.data[j]*77+image.data[j+1]*150+image.data[j+2]*29)>>8;}return t;};
  const receive=(_stamp,info)=>{
   if(active!==run)return;
   try{
    px.drawImage(v,0,0,width,height);
    let sig=null,arrowData=null;
    if(board){
     const [x,y,r0,r1]=board, r=Math.ceil(r1)+1,bx=x-r,by=y-r,w=2*r+1;
     const g=gray(px.getImageData(bx,by,w,w));
     const sample=(a,b)=>{
      a-=bx;b-=by;const i=Math.floor(a),j=Math.floor(b),tx=a-i,ty=b-j,k=j*w+i;
      return (1-ty)*((1-tx)*g[k]+tx*g[k+1])+ty*((1-tx)*g[k+w]+tx*g[k+w+1]);
     };
     sig=core.signature(sample,x,y,r0,r1);
    }
    if(arrow)arrowData=gray(px.getImageData(...arrow));
    if(run.points.length){run.steps.push(core.shift(last,sig));if(arrow)run.signal.push(core.arrowChange(prevArrow,arrowData));}
    av?.observe(run,info);
    last=sig;prevArrow=arrowData;run.points.push({time:info.mediaTime,counter:info.presentedFrames});
    if(run.points.length>=180||info.mediaTime-run.points[0].time>=3){stop(true);return;}
    run.handle=v.requestVideoFrameCallback(receive);
   }catch{stop(false);say('フレームを読み取れなかったため、計測を保存しませんでした。');}
  };
  if(optIn&&av&&v.playbackRate===1){
   const setupTimer=setTimeout(()=>{if(active===run)av.stop(run);},2500);
   try{run.audioStatus=await Promise.race([av.start(v,run),new Promise(resolve=>setTimeout(()=>resolve('unavailable'),2700))]);}
   finally{clearTimeout(setupTimer);}
  }
  if(active!==run)return;
  run.timer=setTimeout(()=>{if(active===run)stop(true);},7000);
  run.handle=v.requestVideoFrameCallback(receive);
  try{await v.play();}catch{if(active===run){stop(false);say('動画を再生できませんでした。');}}
 });
 $('motionStop').addEventListener('click',()=>stop(true));
 $('motionExport').addEventListener('click',()=>{
  if(!report)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='n3-optical-observation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 });
})();
