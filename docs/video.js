'use strict';
(function(){
 const stages={unknown:'未分類',rehearsal:'リハーサル',idle:'空回し',main:'本抽せん'};
 const names=['左','中央','右'], positions=['Left','Center','Right'];
 const fine=n=>Number.isFinite(n)&&n>=0;
 function interval(a,b){return fine(a)&&fine(b)&&b-a>=.25?b-a:null}
 function speeds(seconds,turns,continuous){
  if(!continuous||!fine(seconds)||seconds<.25||!Array.isArray(turns)||turns.length!==3)return null;
  const items=turns.map(t=>typeof t==='number'&&Number.isFinite(t)&&t>=0&&t<=9999?t*60/seconds:null);
  return items.some(x=>x!==null)?items:null;
 }
 function apex(v){return typeof v==='string'&&/^[0-9]$/.test(v)?v:null}
 if(typeof module!=='undefined'&&module.exports){module.exports={interval,speeds,apex};return;}
 const $=id=>document.getElementById(id),v=$('researchVideo'),file=$('videoFile');
 if(!v||!file)return;
 let src=null,clip=0,frame=null,handle=null,points=[],start=null,end=null,estimate=null;
 const controls=$('videoControls'), status=$('videoStatus'), out=$('videoMeasurement');
 const say=x=>{status.textContent=x};
 function now(){
  if(v.seeking||v.readyState<2||!fine(v.currentTime)||!src)return null;
  if(frame&&Math.abs(frame.seconds-v.currentTime)<=.08)return frame;
  return {seconds:v.currentTime,source:'player_position'};
 }
 function showTime(){const t=now();$('videoTime').textContent=t?'再生位置：'+t.seconds.toFixed(3)+' 秒（'+(t.source==='browser_presented_frame'?'ブラウザー表示フレーム':'プレーヤー概算')+'）':'再生位置：未測定'}
 function listenFrame(k){
  if(typeof v.requestVideoFrameCallback!=='function'||k!==clip)return;
  handle=v.requestVideoFrameCallback((_when,m)=>{
   handle=null;if(k!==clip)return;
   if(!v.seeking&&fine(m.mediaTime))frame={seconds:m.mediaTime,source:'browser_presented_frame'};
   showTime();listenFrame(k);
  });
 }
 function reset(){
  clip++;if(handle!==null&&typeof v.cancelVideoFrameCallback==='function')v.cancelVideoFrameCallback(handle);handle=null;
  v.pause();v.removeAttribute('src');v.load();v.hidden=true;
  if(src)URL.revokeObjectURL(src);src=null;frame=null;points=[];start=null;end=null;estimate=null;
  file.value='';$('videoDraw').value='';$('videoStage').value='unknown';$('videoContinuity').checked=false;
  for(const side of positions){$('video'+side).value='';$('turn'+side).value='';}
  $('videoSave').disabled=true;$('videoClear').hidden=true;controls.disabled=true;
  $('videoPoints').replaceChildren();out.textContent='';showTime();say('動画ファイルを選択してください。');
 }
 file.addEventListener('change',()=>{
  const f=file.files?.[0];reset();
  if(!f)return;
  if(!(f.type.startsWith('video/')||/\.(mp4|mov|webm|m4v)$/i.test(f.name))||!f.size){say('対応する動画ファイルを選択してください。');return;}
  src=URL.createObjectURL(f);v.src=src;v.hidden=false;$('videoClear').hidden=false;
  say('端末内の動画を読み込み中です。');listenFrame(clip);
 });
 $('videoClear').addEventListener('click',reset);
 $('disconnect')?.addEventListener('click',reset);
 v.addEventListener('loadeddata',()=>{
  if(!src||v.currentSrc!==src)return;
  if(!Number.isFinite(v.duration)||v.duration<=0){say('動画の長さを確認できません。');return;}
  controls.disabled=false;say('動画を読み込みました。停止してから記録してください。');showTime();
 });
 v.addEventListener('error',()=>{
  if(!src||v.getAttribute('src')!==src)return;
  controls.disabled=true;say('この端末では動画を再生できません。MP4など別形式をお試しください。');
 });
 for(const event of ['timeupdate','seeked','pause'])v.addEventListener(event,showTime);
 v.addEventListener('seeking',()=>{frame=null;showTime()});
 function step(by){if(!src||!Number.isFinite(v.duration))return;v.pause();frame=null;v.currentTime=Math.min(v.duration,Math.max(0,v.currentTime+by));}
 $('videoBack').addEventListener('click',()=>step(-.1));
 $('videoForward').addEventListener('click',()=>step(.1));
 function take(){
  const stamp=v.paused?now():null;
  if(!stamp){say('再生を停止し、移動先の映像が表示されてから記録してください。');return null;}
  return {...stamp,stage:$('videoStage').value};
 }
 $('videoPoint').addEventListener('click',()=>{
  const p=take();if(!p)return;
  if(points.length>=200){say('記録は最大200件です。メモを保存してから開き直してください。');return;}
  p.apex=positions.map(s=>apex($('video'+s).value));points.push(p);
  const row=document.createElement('li');row.textContent=p.seconds.toFixed(3)+' 秒 ／ '+stages[p.stage]+' ／ 左・中・右 '+p.apex.map(x=>x??'不明').join('・');
  $('videoPoints').append(row);$('videoSave').disabled=false;say('盤の観測を記録しました。');
 });
 $('videoStart').addEventListener('click',()=>{
  const p=take();if(!p)return;start=p;end=null;estimate=null;$('videoContinuity').checked=false;out.textContent='開始 '+start.seconds.toFixed(3)+' 秒';
 });
 $('videoEnd').addEventListener('click',()=>{
  const p=take();if(!p)return;
  if(!start||p.stage!==start.stage||interval(start.seconds,p.seconds)===null){end=null;estimate=null;out.textContent='同じ場面で、開始から0.25秒以上後を選んでください。';return;}
  end=p;estimate=null;$('videoContinuity').checked=false;out.textContent='区間 '+interval(start.seconds,end.seconds).toFixed(3)+' 秒（映像内）';$('videoSave').disabled=false;
 });
 $('videoSpeed').addEventListener('click',()=>{
  const seconds=start&&end?interval(start.seconds,end.seconds):null;
  const turns=positions.map(s=>{const x=$('turn'+s);return x.value&&x.validity.valid?x.valueAsNumber:null;});
  const values=speeds(seconds,turns,$('videoContinuity').checked);
  estimate=values?{kind:'user_counted_unverified',seconds,turns,rpm:values}:null;
  out.textContent=values?seconds.toFixed(3)+' 秒 ／ '+values.map((x,i)=>names[i]+'：'+(x===null?'未計測':x.toFixed(1)+' rpm')).join(' ／ ')+'（入力した周回数による概算）':'同じ画角の連続区間を記録し、目視で数えた周回数を入力してください。';
 });
 function clearEstimate(){estimate=null;if(start&&end)out.textContent='区間 '+interval(start.seconds,end.seconds).toFixed(3)+' 秒（映像内）';}
 $('videoContinuity').addEventListener('change',clearEstimate);
 for(const s of positions)$('turn'+s).addEventListener('input',clearEstimate);
 $('videoSave').addEventListener('click',()=>{
  if(!points.length&&!(start&&end))return;
  const field=$('videoDraw'),draw=field.value&&field.validity.valid?field.valueAsNumber:null;
  const doc={version:'numbers-video-observations-v1',draw,scope:'after_draw_local_review_only',source:'local_video',duration_seconds:v.duration,points,interval:start&&end?{start,end,seconds:interval(start.seconds,end.seconds)}:null,estimate};
  const url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='numbers-video-observations.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 });
})();
