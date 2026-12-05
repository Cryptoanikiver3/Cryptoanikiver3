'use strict';
const $=id=>document.getElementById(id);
let session=null,busy=false,epoch=0,view={audit:null,captures:null,validation:null,runs:null,receipt:null,coreJobs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,publishedBanks:null,cutoverPilot:null,cutoverError:false,errors:[]},limit=24,imageURL=null;
const count=v=>Number.isFinite(v)?String(v):'未確認';
const jst=v=>{const d=new Date(v??'');return Number.isFinite(+d)?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',dateStyle:'medium',timeStyle:'medium',hourCycle:'h23'}).format(d)+' JST':'未確認'};
function el(tag,value,cls){const n=document.createElement(tag);if(value!==undefined&&value!==null)n.textContent=String(value);if(cls)n.className=cls;return n}
function add(parent,...nodes){parent.append(...nodes);return parent}
function panel(title){return add(el('div',null,'panel'),el('h3',title))}
function row(a,b){return add(el('div',null,'row'),el('span',a),el('span',b))}
function link(text,url){const a=el('a',text);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
function metric(label,v,sub){return add(el('div',null,'metric'),el('small',label),el('strong',v,'accent'),el('small',sub))}
function pathURL(repo,endpoint){if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo))throw new Error('リポジトリ形式を確認してください');return 'https://api.github.com/repos/'+repo.split('/').map(encodeURIComponent).join('/')+'/'+endpoint}
async function request(s,endpoint,raw=false){
 const res=await fetch(pathURL(s.repo,endpoint),{method:'GET',headers:{Authorization:'Bearer '+s.token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout?AbortSignal.timeout(25000):undefined});
 if(!res.ok)throw Object.assign(new Error(({401:'認証エラー（有効期限を確認）',403:'アクセス制限・権限不足',404:'未作成または権限不足',429:'API利用制限'})[res.status]??('HTTP '+res.status)),{status:res.status});
 return raw?res.arrayBuffer():res.json();
}
async function file(s,path,ref='main'){const r=await request(s,'contents/'+path+'?ref='+ref,true);return JSON.parse(new TextDecoder().decode(r))}
async function readMainRef(s){const meta=await request(s,'git/ref/heads/main');const sha=meta?.object?.sha;if(!/^[a-f0-9]{40}$/.test(sha??''))throw new Error('mainの保存版を確認できません');return sha}
function validSession(s){return s===session}
function setBusy(on){busy=on;$('refresh').disabled=on||!session;$('connectForm').querySelector('button').disabled=on}
function showConnected(on){$('login').hidden=on;$('app').hidden=!on;$('nav').hidden=!on;$('refresh').disabled=!on||busy}
async function refresh(){
 if(!session||busy)return;const s=session;let bankRefVerified=false;setBusy(true);$('status').textContent='GitHubから読み取り中…';
 try{
 const ref=await readMainRef(s);
 if(!validSession(s))return;
 bankRefVerified=true;
 const bankView=readBankPublications(s,ref).then(published=>({published,error:null}),
  error=>({published:null,error:String(error?.message??'取得失敗')})).then(result=>{
  if(validSession(s)){view.publishedBanks=result.published;paintBankPublication();}
  return result;
 });
 const saved=path=>file(s,path,ref);
 const jobs=[['audit',saved('state/latest.json')],['bank',saved('state/bank_ledger.json')],['cutoverPilot',readCutoverPilot(s,ref)],['captures',saved('physical/captures/index.json')],['validation',saved('reports/full-history-validation-2026-12-02.json')],['runs',request(s,'actions/runs?per_page=25')],['receipt',saved('state/pdca_audit/latest.json')],['predictions',saved('state/predictions.json')],['engine',saved('state/engine_latest.json')],['vision',saved('physical/vision/latest.json')],['physicalV3',saved('state/physical_v3_latest.json')],['integrated',saved('physical/vision/unified_image_content_audit.json')]];
 const [results,banks]=await Promise.all([Promise.allSettled(jobs.map(x=>x[1])),bankView]);
 if(!validSession(s))return;
 view={audit:null,captures:null,validation:null,runs:null,receipt:null,coreJobs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,publishedBanks:null,cutoverPilot:null,cutoverError:false,errors:[]};
 view.publishedBanks=banks.published;
 if(banks.error)view.errors.push('publishedBanks：'+banks.error);
 results.forEach((r,i)=>{const k=jobs[i][0];if(r.status==='fulfilled')view[k]=r.value;else{if(k==='cutoverPilot')view.cutoverError=true;view.errors.push(k+'：'+String(r.reason?.message??'取得失敗'))}});
 const core=(view.runs?.workflow_runs??[]).find(isCoreRun);
 if(core?.status==='completed'&&core.conclusion==='success'&&Number.isSafeInteger(core.id)&&Number.isSafeInteger(core.run_attempt)&&!sameSavedRun(core)){
  const snapshot=view;
  void request(s,'actions/runs/'+core.id+'/attempts/'+core.run_attempt+'/jobs?per_page=20').then(result=>{
   if(!validSession(s)||view!==snapshot)return;
   snapshot.coreJobs={id:core.id,attempt:core.run_attempt,result};
   render();
  }).catch(()=>{});
 }
 $('status').textContent='最終取得 '+jst(new Date().toISOString())+(view.errors.length?' ／ 一部未取得':'');
 $('connectedRepo').textContent=s.repo;render();
 if(!$('predictions').hidden){void refreshPairs();void refreshRehearsal();}
 }catch{
  // Keep the previous coherent snapshot, but never label it as a fresh fetch.
  if(validSession(s)){
   if(!bankRefVerified){
    view.publishedBanks=null;paintBankPublication();
    $('status').textContent='最新保存版を確認できません。研究欄は前回取得分、当せん番号は未確認です。';
   }else $('status').textContent='研究の表示を更新できません。銀行結果は別に確認します。';
  }
 }finally{if(validSession(s))setBusy(false)}
}

const percent=v=>Number.isFinite(v)?(100*v).toFixed(2)+'%':'未評価';
const decimal=v=>Number.isFinite(v)?v.toFixed(5):'未評価';
const interval=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)?percent(v[0])+' – '+percent(v[1]):'未評価';
function decisionLabel(v){return ({collecting:'独立検証中',retain:'棄却・現行維持',promote:'採用条件達成',suspended_source_revision:'結果訂正により停止',suspended_training_revision:'学習履歴訂正により停止',suspended_data_conflict_or_missing:'欠測・矛盾により停止',search_space_exhausted:'探索範囲終了'})[v]??(v??'未取得')}
function progressLine(a,b,n,max){const p=el('progress');p.max=Number.isFinite(max)&&max>0?max:1;p.value=Number.isFinite(n)?Math.max(0,Math.min(p.max,n)):0;return add(el('div'),row(a,b),add(el('div',null,'bar'),p))}
function modelName(s){return s==='v12_mix'?'V12 Mix':s??'未確認'}
function candidateName(s){const f=({freq:'Frequency',ema:'EMA',transition:'Transition',lag2:'Lag2',lag3:'Lag3',cross:'Cross',difference:'Difference',mix:'Mix'})[s?.family];return f?f+' / '+s.window+'回 / '+percent(s.weight):'未確認'}
function isCoreRun(r){return r?.workflow_id===437199657&&r?.path==='.github/workflows/github-native-research.yml'}
function sameSavedRun(r,a=view.audit,e=view.engine,p=view.receipt){
 const id=String(r?.id);
 return Number.isSafeInteger(r?.id)&&Number.isSafeInteger(r?.run_attempt)&&['schedule','push','workflow_dispatch'].includes(r?.event)
   &&p?.record_type==='run_receipt'&&p?.trigger===r.event&&String(p.attempt)===String(r.run_attempt)
   &&p?.pipeline==='complete'&&p?.same_run_all_checkpoints===true&&[a,e,p].every(x=>String(x?.run_id)===id);
}
function actionStatus(r,jobInfo=view.coreJobs){
 if(!r)return {text:'未取得',ok:false};
 if(r.status!=='completed')return {text:r.status==='in_progress'?'ジョブ実行中':r.status==='queued'?'登録済み・開始待ち':String(r.status??'未確認'),ok:false};
 if(!isCoreRun(r))return {text:String(r.conclusion??'未確定'),ok:r.conclusion==='success'};
 if(r.conclusion!=='success')return {text:'研究ジョブ：'+String(r.conclusion??'未確定'),ok:false};
 if(sameSavedRun(r))return {text:r.event==='push'?'代替起動・同じ実行の保存あり':r.event==='workflow_dispatch'?'手動起動・同じ実行の保存あり':view.receipt.gate==='native_late_catchup'?'遅着補完・同じ実行の保存あり':'ジョブ成功・同じ実行の保存あり',ok:true};
 const jobs=jobInfo?.id===r.id&&jobInfo?.attempt===r.run_attempt?jobInfo.result?.jobs:[];
 const steps=Array.isArray(jobs)?jobs.filter(x=>x.run_id===r.id&&x.run_attempt===r.run_attempt&&x.name==='audit').flatMap(x=>x.steps??[]):[];
 if(steps.some(x=>x.name==='Persist and read back research checkpoints and PDCA receipt'&&x.conclusion==='skipped')){
  return {text:'ジョブ終了・研究保存をスキップ',ok:false};
 }
 return {text:'ジョブ成功・研究保存は未照合',ok:false};
}
const CUTOVER_DIR='state/core_cutover/pilot';
const CUTOVER_CORE=['latest.json','engine_latest.json','autonomous_admission_latest.json','predictions.json'];
function pilotDirectory(entries){
 if(!Array.isArray(entries))throw Error('試運転の索引形式を確認できません');
 const names=entries.filter(x=>x?.type==='dir').map(x=>x.name);
 const scheduled=names.filter(n=>typeof n==='string'&&/^20[0-9]{6}T[0-9]{4}JST$/.test(n)).sort().at(-1);
 return scheduled??names.filter(n=>typeof n==='string'&&/^manual-[1-9][0-9]{18}$/.test(n)).sort().at(-1)??null;
}
async function dataDigest(raw){
 return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',raw))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function readCutoverPilot(s,ref){
 if(s.repo.toLowerCase()!=='cryptoanikiver3/numbers-research')return null;
 let entries;
 try{entries=await request(s,'contents/'+CUTOVER_DIR+'?ref='+ref)}
 catch(e){if(e?.status===404)return null;throw e}
 const folder=pilotDirectory(entries);
 if(!folder)return null;
 const base=CUTOVER_DIR+'/'+folder+'/';
 const model=await file(s,base+'manifest.json',ref);
 const id=model?.run_id,slot=model?.scheduled_slot;
 const manual=folder.startsWith('manual-');
 if((manual&&(folder!=='manual-'+id||slot!=='manual-cutover-check'))||(!manual&&slot!==folder)
    ||!/^[1-9][0-9]{18}$/.test(id??'')||model.scope!=='cutover_isolated_pilot_only'
    ||model.production_saved!==false||model.native_continuity_credit!==false||model.new_actions_launched!==0
    ||!Number.isFinite(model.seconds)||model.seconds<=0||model.seconds>120||model.fresh_banks!==true
    ||!/^[a-f0-9]{40}$/.test(model.source_sha??'')||!Number.isFinite(Date.parse(model.bank_summary?.updated_jst??'')))
   throw Error('試運転の同一性を確認できません');
 if(!manual){
  const iso=folder.slice(0,4)+'-'+folder.slice(4,6)+'-'+folder.slice(6,8)+'T'+folder.slice(9,11)+':'+folder.slice(11,13)+':00+09:00';
  const delta=Number(BigInt(id)/1000000n)-Date.parse(iso);
  if(!Number.isFinite(delta)||delta<0||delta>300000)throw Error('試運転の時刻と定時枠が一致しません');
 }
 const names=['receipt.json',...CUTOVER_CORE];
 const raw=await Promise.all(names.map(n=>request(s,'contents/'+base+n+'?ref='+ref,true)));
 const docs=raw.map(x=>JSON.parse(new TextDecoder().decode(x)));
 const digests=await Promise.all(raw.map(dataDigest));
 const receipt=docs[0];
 if(receipt.trigger!=='offline_rehearsal'||receipt.gate!=='offline_only'||receipt.attempt!=='1'
    ||receipt.source_sha!==model.source_sha||receipt.checkout_sha!==model.source_sha
    ||receipt.pipeline!==model.pipeline||receipt.same_run_all_checkpoints!==true
    ||docs.some(x=>String(x.run_id)!==id)||digests[0]!==model.receipt_sha256
    ||CUTOVER_CORE.some((n,i)=>digests[i+1]!==model.checkpoint_sha256?.['state/'+n]
                         ||digests[i+1]!==receipt.checkpoint_sha256?.['state/'+n]))
   throw Error('試運転と保存のSHA-256が一致しません');
 return {ref,id,slot,manual,seconds:model.seconds,finished:model.bank_summary.updated_jst,
         held:['physical','independent','shadow'].filter(n=>receipt.stages?.[n]!=='success')};
}
function productionRoute(audit,receipt){
 if(!audit?.run_id||String(audit.run_id)!==String(receipt?.run_id)
    ||receipt.record_type!=='run_receipt')return '保存と照合を確認できません';
 if(receipt.trigger==='push')return '単発の代替起動';
 if(receipt.trigger==='workflow_dispatch')return '手動起動';
 if(receipt.trigger==='schedule'&&receipt.gate==='native_late_catchup')return '遅着補完（定時成功とは別）';
 if(receipt.trigger==='schedule'&&receipt.gate==='native_schedule')return 'GitHub定時経路の保存記録';
 return '経路未確認';
}
function cutoverCard(){
 const c=panel('研究の稼働・切替状況');
 c.append(row('本番の最終保存',jst(view.audit?.finished_jst)),
          row('本番保存の経路',productionRoute(view.audit,view.receipt)),
          row('新経路の本番反映','まだ確認できていません'));
 const p=view.cutoverPilot;
 if(!p){c.append(row('新経路の分離試運転',view.cutoverError?'取得・照合できません':'保存記録なし／未取得'));return c}
 c.append(row('新経路の分離試運転',p.manual?'手動試験：4ファイル照合済み':'定時試運転の記録：4ファイル照合済み'),
          row('試運転の銀行取得時刻',jst(p.finished)),
          row('試運転の処理時間',p.seconds.toFixed(2)+'秒'));
 const stages={physical:'物理',independent:'独立検証',shadow:'比較研究'};
 if(p.held.length)c.append(row('試運転で未実施',p.held.map(x=>stages[x]).join('・')));
 c.append(el('p','試運転は本番保存、定時成功、予測精度には加算しません。','muted'));
 return c;
}

function captureInventory(c){
 const rows=Array.isArray(c?.images)?c.images.filter(x=>Number.isSafeInteger(x?.draw)&&x.draw>0&&/^[0-9a-f]{64}$/.test(x.sha256??'')):[];
 const draw=rows.reduce((best,x)=>Math.max(best,x.draw),0);
 return draw?{draw,files:new Set(rows.filter(x=>x.draw===draw).map(x=>x.sha256)).size}:null;
}
function verifiedBankProgress(a,b,d,g){
 return Number.isSafeInteger(d)&&Number.isSafeInteger(a?.latest_dual_bank?.[g])&&a.latest_dual_bank[g]>=d&&b?.records?.[d+':'+g]?.quality==='bank_corroborated';
}
function healthCard(){
 const e=view.engine,p=view.physicalV3,run=(view.runs?.workflow_runs??[]).find(isCoreRun);
 const card=panel('PDCA-v3 Autonomous');
 const age=Date.now()-Date.parse(e?.updated_jst??'');const stale=!Number.isFinite(age)||age>3*3600000||age< -300000;
 const valid=e?.version==='pdca-v3-autonomous'&&e?.policy_valid===true;
 const failure=run?.status==='completed'&&run?.conclusion!=='success';
 const detail=actionStatus(run);
 const state=!e?'研究状態未取得':!valid?'旧版・停止・方針未確認':failure?'最新研究実行に異常':detail.text.includes('スキップ')?'最新ジョブは研究保存をスキップ':stale?'研究更新の遅延・時刻未確認':run?.status==='in_progress'||run?.status==='queued'?'研究実行中':'最新保存状態を確認';
 card.append(el('p',state,valid&&!stale&&!failure&&detail.ok?'accent':'warn'),row('研究更新',jst(e?.updated_jst)),row('定時起動予定','毎時34分 JST（18時台のみ03分）'),row('最新の研究ジョブ',detail.text),row('採用方針',valid?'有効':'未確認・停止'),row('物理予測適格',count(p?.predictive_eligible)));
 for(const g of ['3','4']){const x=e?.games?.[g];card.append(el('h3','N'+g+' ／ 第'+count(x?.generation)+'世代'),row('採用',modelName(x?.active_model)),row('挑戦',modelName(x?.challenger_model)),progressLine('独立検証',count(x?.n)+' / '+count(x?.required)+'回',x?.n,x?.required),row('挑戦モデル10候補一致率',percent(x?.challenger?.rate)),row('判定',decisionLabel(x?.decision)))}
 card.append(el('p','独立評価0回は未評価。実行成功や過去の診断値は当せん予測の実証ではありません。','muted'));return card;
}
function v3Details(){
 const root=panel('世代別・独立検証');const e=view.engine;
 const age=Date.now()-Date.parse(e?.updated_jst??'');
 root.append(row('エンジン',e?.version??'未取得'),row('研究本体の最終保存',jst(e?.updated_jst)),
     row('定時起動予定','毎時34分 JST（18時台のみ03分）'));
 if(!Number.isFinite(age)||age< -300000||age>3*3600000)root.append(el('p','研究本体の新しい保存を確認できていません。下は保存済みの検証結果です。','warn'));
 root.append(el('p','右上の更新ボタンは保存済みのデータを再取得します。研究本体を起動する操作ではありません。','muted'));
 for(const g of ['3','4']){
  const x=e?.games?.[g],p=x?.plan;const box=panel('N'+g+' ／ 第'+count(x?.generation)+'世代');
  box.append(row('採用モデル',modelName(x?.active_model)),row('挑戦モデル',modelName(x?.challenger_model)),row('探索候補数',count(x?.screen_candidates)),row('候補条件',candidateName(x?.challenger_spec)),progressLine('独立検証',count(x?.n)+' / '+count(x?.required)+'回',x?.n,x?.required),row('検証判定',decisionLabel(x?.decision)),row('暫定・未確定照合',count(x?.provisional)),row('締切前保存未確認',count(x?.uncommitted_before_cutoff)),row('有意水準',percent(x?.alpha)));
  const table=el('table');table.append(add(el('thead'),add(el('tr'),el('th','独立評価'),el('th','採用'),el('th','挑戦'))));const body=el('tbody');
  for(const [title,key,fmt] of [['完全一致率','rate',percent],['一致回数','hits',count],['対数損失','loss',decimal]])body.append(add(el('tr'),el('td',title),el('td',fmt(x?.incumbent?.[key])),el('td',fmt(x?.challenger?.[key]))));table.append(body);box.append(table,row('挑戦95%信頼区間',interval(x?.challenger_ci95)),row('均等10候補基準',g==='3'?'1.00%':'0.10%'));
  if(g==='3')box.append(progressLine('N3第一目標10%（観測値）',Number.isFinite(x?.challenger?.rate)?percent(x.challenger.rate)+' / 10%':'未評価 / 10%',x?.challenger?.rate,.1),el('small','観測値が目標に届いても独立検証・信頼区間・採用条件で判定します。'));
  const board=panel('各盤の独立評価');for(let i=0;i<Number(g);i++){const rate=x?.challenger?.board_rate?.[i];board.append(progressLine('盤 '+(i+1),percent(rate)+' / 15%',rate,.15),row('95%信頼区間',interval(x?.challenger_board_ci95?.[i])))}box.append(board);
  const details=el('details');details.append(el('summary','候補探索・時系列診断（事後）'));
  for(const f of p?.folds??[])details.append(row('時系列検証区間',f.join(' – ')));
  for(const [i,m] of (p?.candidate_ranking??[]).entries())details.append(row((i+1)+'. '+candidateName(m.spec),decimal(m.mean_loss)));
  if(p?.diagnostic){details.append(row('診断区間',p.diagnostic.draws?.join(' – ')??'未確認'),row('現行の過去一致率',percent(p.diagnostic.incumbent?.rate)),row('挑戦の過去一致率',percent(p.diagnostic.challenger?.rate)),row('現行の過去対数損失',decimal(p.diagnostic.incumbent?.loss)),row('挑戦の過去対数損失',decimal(p.diagnostic.challenger?.loss)))}
  box.append(details);if(x?.last_final)box.append(row('前世代判定',decisionLabel(x.last_final.decision)),row('前世代検証数',count(x.last_final.n)));
  root.append(box)
 }
 root.append(el('p','事前固定200回の公式結果を使う独立検証と、過去の候補選定を分離しています。世代移行・採用判定はGitHub側が実行します。','muted'));return root;
}
function physicalV3Card(){
 const p=view.physicalV3,u=view.integrated;const card=panel('物理PDCA-v3・証拠品質');
 card.append(row('更新時刻',jst(p?.updated_jst)),row('研究仮説',count(p?.hypotheses?.length)),row('統合画像・デコード成功',count(u?.decode_ok)+' / '+count(u?.total)),row('デコード失敗',count(u?.decode_fail)),row('物理予測適格',count(p?.predictive_eligible)),row('N3再確認枠',count(p?.quality?.review_queue?.['3']?.length)),row('N4再確認枠',count(p?.quality?.review_queue?.['4']?.length)));
 const details=el('details');details.append(el('summary','仮説・未解決の証拠条件'));
 const names={P1:'共通回転と個別回転',P2:'30/36/45/60/90/180°刻み',P3:'固定補正と変動補正',P4:'停止位相・個別残差',P5:'盤個体交換',P6:'速度・経過時間',P7:'画像誤差・遮蔽',Q1:'コントラストと幾何学誤差',Q2:'配列・照合の曖昧性',Q3:'低集中度と観測誤差'};
 const states={blocked:'証拠待ち',diagnostic_only:'参考診断',static_grid_diagnostic_only:'静止画の格子診断',static_lag_diagnostic_only:'静止画の残差診断',review_queue_generated:'再確認対象抽出',generated_from_quality_flags:'品質フラグから生成',qualified_adjacent_frames_available:'適格連続フレームあり'};
 for(const x of p?.hypotheses??[]){details.append(row(names[x.id]??x.id,states[x.status]??x.status));if(x.need)details.append(el('small',x.need))}
 card.append(details);
 const issues=el('details');issues.append(el('summary','品質フラグ（原因未確定）'));
 const qnames={ambiguous_layout:'配列の曖昧性',different_view_or_occlusion_candidate:'構図・遮蔽候補',legacy_recognition_review:'旧認識の再確認',low_contrast:'低コントラスト',dual_annulus_disagreement_or_threshold:'二重照合・閾値',unknown_game:'ゲーム未識別',geometry_or_ring_mismatch:'幾何学不一致'};
 for(const [k,n] of Object.entries(p?.quality?.counts??{}))issues.append(row(qnames[k]??k,count(n)));card.append(issues,el('p','静止画像の位相診断と実際の停止・開始・機械個体の証拠は別です。','muted'));return card;
}
function galleryItems(){
 const a=(view.captures?.images??[]).map(x=>({...x,source:'github_capture'}));const b=(view.integrated?.rows??[]).filter(x=>x.source==='railway_v23'&&x.decode_ok===true).map(x=>({...x,stage:'未確定'}));const seen=new Set();
 return [...a,...b].filter(x=>{if(seen.has(x.sha256))return false;seen.add(x.sha256);return true})
}

const BANK_PUB_DIR='state/bank_publication/';
const BANK_PUB_FORMAT='n-bank-publication-receipt-v1';
function bankEvidenceValid(rec,g,entry,now){
 const stamp=Date.parse(rec?.observed_jst??'');
 const iso=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+09:00$/.test(s);
 const path=BANK_PUB_DIR+'receipts/'+entry?.draw+'-'+g+'.json';
 if(rec?.version!==BANK_PUB_FORMAT||rec.scope!=='publication_only_not_pdca_save_or_scoring'
    ||rec.game!==Number(g)||!Number.isSafeInteger(rec.draw)||rec.draw<1||rec.draw!==entry?.draw
    ||rec.date!==entry.date||entry.path!==path||!iso(rec.observed_jst)||rec.observed_jst.slice(0,10)!==rec.date
    ||!Number.isFinite(stamp)||stamp>now+300000||!new RegExp('^[0-9]{'+g+'}$').test(rec.digits??'')
    ||!Array.isArray(rec.evidence)||rec.evidence.length!==2)return false;
 const banks={rakuten:'https://takarakuji.rakuten.co.jp/backnumber/bank/numbers'+g+'/',paypay:'https://www.japannetbank.co.jp/lottery/co/numbers'+g+'jnb.csv'};
 if(new Set(rec.evidence.map(x=>x?.source)).size!==2)return false;
 return rec.evidence.every(x=>{
   const date=Date.parse(x?.fetched_jst??'');
   return typeof x==='object'&&x!==null&&Object.hasOwn(banks,x.source)&&x.url===banks[x.source]&&x.draw===rec.draw&&x.game===rec.game
     &&x.date===rec.date&&x.digits===rec.digits&&/^[a-f0-9]{64}$/.test(x.raw_sha256??'')
     &&iso(x.fetched_jst)&&Number.isFinite(date)&&stamp-date>=0&&stamp-date<=120000;
 });
}
async function readBankPublications(s,ref,now=Date.now()){
 let index;
 try{index=await file(s,BANK_PUB_DIR+'latest.json',ref);}
 catch(e){if(e?.status===404)return {};throw e}
 if(index?.version!=='n-bank-publication-index-v1'||!index.entries||typeof index.entries!=='object'
    ||Object.keys(index.entries).some(x=>x!=='3'&&x!=='4'))throw Error('銀行先行結果の索引不正');
 const all=await Promise.all(Object.entries(index.entries).map(async([g,m])=>{
  try{
   if(!Number.isSafeInteger(m?.draw)||m.draw<1||m.path!==BANK_PUB_DIR+'receipts/'+m.draw+'-'+g+'.json'
      ||!/^[a-f0-9]{64}$/.test(m.sha256??''))return [g,null];
   const data=await request(s,'contents/'+m.path+'?ref='+ref,true);
   const buf=await globalThis.crypto.subtle.digest('SHA-256',data);
   const actual=[...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,'0')).join('');
   if(actual!==m.sha256)return [g,null];
   const doc=JSON.parse(new TextDecoder().decode(data));
   return [g,bankEvidenceValid(doc,g,m,now)?doc:null];
  }catch{return [g,null]}
 }));
 return Object.fromEntries(all);
}
const bankDayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'});
function bankResultDay(now){return bankDayFormat.format(new Date(now))}
function publishedBankChoice(g,p,now){
 // The independent receipt has already passed per-source checks and the pinned byte hash.
 // Do not substitute the research ledger or a single-bank result, even when it looks newer.
 if(p?.game!==Number(g))return {record:null,archive:null};
 const today=bankResultDay(now);
 return p.date===today?{record:p,archive:null}:{record:null,archive:p.date<today?p:null};
}
function winningCard(now=Date.now()){
 const card=panel('最新当せん番号');card.id='bank-result-card';card.dataset.jstDate=bankResultDay(now);
 for(const g of ['3','4']){
  const {record:r,archive}=publishedBankChoice(g,view.publishedBanks?.[g],now);
  const box=panel('ナンバーズ'+g);box.dataset.bankGame=g;
  box.append(el('strong',r?r.digits:'当日未確認',r?'accent':'warn'),
   row('抽せん回',r?'第'+r.draw+'回':'未確認'),
   row('抽せん日',r?r.date:'未確認'),
   row('照合',r?'楽天・PayPay一致／先行反映':'両行一致の新規記録なし'));
  if(r)box.append(row('両行の取得時刻',jst(r.observed_jst)),
   el('p','結果のみ先行反映。研究本体の保存・採点・予想更新とは別です。','muted'));
  if(archive)box.append(row('過去の両行一致記録',archive.date+' 第'+archive.draw+'回 '+archive.digits));
  card.append(box);
 }
 return card;
}
function paintBankPublication(){
 const card=$('bank-result-card');
 if(card)card.replaceWith(winningCard());
 else $('summary')?.prepend(winningCard());
}
function refreshBankResultDay(){
 const card=$('bank-result-card'),now=Date.now();
 if(card&&card.dataset.jstDate!==bankResultDay(now))card.replaceWith(winningCard(now));
}
function render(){
 const a=view.audit,c=view.captures,p=a?.physical?.counts??{},last=c?.last_run,summary=$('summary');summary.replaceChildren();
 const inventory=captureInventory(c);
 const stamps=add(el('div',null,'panel'),el('span','N3 80%　/　N4 20%','pill'),el('p','監査：'+jst(a?.finished_jst),'statusline'),el('p','最新の保存画像：'+(inventory?'第'+inventory.draw+'回 ／ '+inventory.files+'枚':'未確認'),'statusline'));
 add(summary,winningCard(),cutoverCard(),healthCard(),stamps,add(el('div',null,'grid'),metric('履歴データ',count(a?.history_pairs),'対象 2493回'),metric('保存画像',count(galleryItems().length),'統合デコード '+count(view.integrated?.decode_ok)),metric('履歴欠測',count(a?.history_missing),'公式未照合とは別'),metric('同期原因の証拠',a?count((p['3']?.cause_evidence??0)+(p['4']?.cause_evidence??0)):'未確認','物理実証のみ')));
 const verify=panel('銀行照合・画像保存');add(verify,row('N3 両行照合の最新回',Number.isSafeInteger(a?.latest_dual_bank?.['3'])?'第'+a.latest_dual_bank['3']+'回':'未確認'),row('N4 両行照合の最新回',Number.isSafeInteger(a?.latest_dual_bank?.['4'])?'第'+a.latest_dual_bank['4']+'回':'未確認'),row('最新二次情報 N3',count(a?.bank_results?.secondary_publications?.latest?.['3'])),row('最新二次情報 N4',count(a?.bank_results?.secondary_publications?.latest?.['4'])),row('V23原本',view.integrated?.decode_ok>0?'画像・DB統合済み':a?.v23_original_recovered===true?'回収済み':'未確認'));
 const details=el('details');details.append(el('summary','取得・収集の詳細'));
 for(const x of a?.bank_results?.attempts??[])details.append(el('p',(x.source??'取得')+' N'+x.game+'：'+(x.status??'未確認')+(Number.isSafeInteger(x.latest)?'（第'+x.latest+'回まで）':'')+' '+(x.error??''),x.status==='ok'?'muted':'warn'));
 for(const x of last?.attempts??[])details.append(el('p','直近の収集処理（最新画像とは別） 第'+x.draw+'回：'+(x.status??'未確認')+' ／ '+count(x.saved)+'枚 '+(x.error??''),'muted'));
 verify.append(details);
 for(const e of view.errors)verify.append(el('p',e,'warn'));summary.append(verify);
 const physical=$('physical');physical.replaceChildren(el('h2','物理観測'));
 for(const g of ['3','4']){const x=p[g]??{},card=panel('N'+g);for(const [label,key] of [['全盤通過候補','all_board_candidates'],['連続観測候補','continuous_candidates'],['物理適格','physically_qualified_pairs'],['同期原因の証拠','cause_evidence'],['要再確認','recheck']])card.append(row(label,count(x[key])));physical.append(card)}
 physical.append(physicalV3Card());physical.append(el('p','画像の保存は観測候補であり、同期原因や予測優位性の実証ではありません。','muted'));
 const filter=$('drawFilter'),old=filter.value;filter.replaceChildren(new Option('すべて',''));for(const d of [...new Set(galleryItems().map(x=>x.draw).filter(Number.isInteger))].sort((a,b)=>b-a))filter.add(new Option('第'+d+'回',d));if([...filter.options].some(o=>o.value===old))filter.value=old;
 renderImages();renderStats();renderRuns();renderForecast();
}
function renderVision(){const root=$('visionSummary');if(!root)return;root.replaceChildren();const v=view.vision;const card=panel('画像認識・盤面位相');const c=v?.counts;card.append(row('解析時刻',jst(v?.updated_utc)),row('解析画像',count(c?.images)),row('全景候補',count(c?.wide)),row('盤面照合候補',count(c?.template_candidates)),row('数字ラベル候補',count(c?.digit_labeled_candidates)),row('保留判定',count(c?.abstain)),row('端点位相比較',count(v?.endpoint_comparisons?.length)),row('物理適格',count(v?.physical_qualified)));const d=el('details');d.append(el('summary','直近の盤面照合候補'));for(const f of (v?.frames??[]).filter(x=>x.boards?.some(b=>b.status==='template_candidate')&&!x.is_reference).slice(0,8)){d.append(el('p','第'+f.draw+'回 '+Number(f.sample_seconds??0).toFixed(2)+'秒'));for(const b of f.boards.filter(x=>x.status==='template_candidate'))d.append(row('位置'+b.position+'／参照盤'+b.reference_disc,String(b.relative_clockwise_deg)+'°'))}card.append(d,el('p','候補は画像上の模様・相対角度。個体番号・校正済み角度・速度・抽せん段階は未確定。予想には未使用。','muted'));root.append(card)}
function renderImages(){renderVision();
 const images=$('images');images.replaceChildren();const all=galleryItems().filter(x=>(!$('drawFilter').value||String(x.draw)===$('drawFilter').value)&&(!$('sourceFilter').value||x.source===$('sourceFilter').value)).sort((a,b)=>b.draw-a.draw);
 if(!all.length)images.append(el('p',view.captures?'画像がありません。':'画像情報未取得。','muted'));
 for(const x of all.slice(0,limit)){const b=el('button',null,'imageRow');b.type='button';b.append(add(el('div'),el('strong','第'+x.draw+'回'),el('small',(x.game===3||x.game===4?'N'+x.game:'ゲーム未確定')+' / '+(x.source==='railway_v23'?'旧V23':'公式映像候補')+' / '+(x.stage??'未分類'))),el('span','見る ›','accent'));b.addEventListener('click',()=>openImage(x));images.append(b)}
 $('more').hidden=all.length<=limit;
}
async function openImage(x){
 const s=session,id=++epoch;const detail=$('detail'),body=$('detailBody');$('detailTitle').textContent='第'+x.draw+'回';body.replaceChildren(el('p','取得・ハッシュ検査中…'));if(!detail.open)detail.showModal();
 try{
 if(!s||!(/^physical\/captures\/[A-Za-z0-9_.-]+$/.test(x.path)||/^archive\/railway_recovered\/v23-20261202\/images\/[a-f0-9]{64}\.jpg$/.test(x.path))||x.path.includes('..'))throw Error('画像パス不正');
 const raw=await request(s,'contents/'+x.path+'?ref=main',true);
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 if(sha!==String(x.sha256).toLowerCase())throw Error('SHA-256不一致');
 if(!validSession(s)||epoch!==id||!detail.open)return;
 if(imageURL)URL.revokeObjectURL(imageURL);
 imageURL=URL.createObjectURL(new Blob([raw],{type:x.path.endsWith('.png')?'image/png':'image/jpeg'}));const img=el('img');img.src=imageURL;img.alt='抽せん観測候補画像';body.replaceChildren(img,el('p','SHA-256一致','accent'),el('p',(x.source==='railway_v23'?'旧V23回収画像':'現行取得画像')+'・物理未認定','muted'));
 }catch(e){if(epoch===id&&detail.open)body.replaceChildren(el('p',e.message,'warn'))}
}
function renderStats(){
 const root=$('statistics');root.replaceChildren(el('h2','統計検証'));const v=view.validation;
 root.append(v3Details(),physicalV3Card());
 const card=panel('過去500回の事後検証');card.append(el('p','検証時刻：'+jst(v?.completed_jst),'muted'));
 const rates=new Map();for(const line of v?.metrics??[]){const m=line.match(/^N([34]) (\w+) n (\d+) board rate \[([^\]]+)\] top10 ([\d.]+) loss ([\d.]+)/);if(m)rates.set(m[1]+m[2],{n:Number(m[3]),board:m[4].split(',').map(Number),rate:100*Number(m[5]),loss:Number(m[6])})}
 const table=el('table'),thead=el('thead'),tbody=el('tbody');thead.append(add(el('tr'),el('th','モデル'),el('th','N3'),el('th','N4')));for(const [k,name] of [['uniform','均等'],['frequency','頻度'],['transition','遷移'],['mix','混合']])tbody.append(add(el('tr'),el('td',name),...['3','4'].map(g=>el('td',rates.has(g+k)?rates.get(g+k).rate.toFixed(2)+'%':'未確認'))));table.append(thead,tbody);card.append(table,el('p','10候補の完全一致率。事前予測ではありません。','muted'));root.append(card);
 for(const g of ['3','4']){const card=panel('N'+g+' 混合モデル・各盤');const x=rates.get(g+'mix');if(x){x.board.forEach((v,i)=>{const value=v*100,progress=el('progress');progress.max=15;progress.value=Math.min(15,value);card.append(row('盤 '+(i+1),value.toFixed(1)+'% / 15%'),add(el('div',null,'bar'),progress))})}else card.append(el('p','未確認','muted'));root.append(card)}
 root.append(el('p','予測優位性は未実証。表示値は保存済み基準検証の結果です。','muted'));
}
const PAIR_REPO='cryptoanikiver3/numbers-research';
const PAIR_ROWS=[['左・中央','A','JA','TA',2],['左・右','B','JB','TB',1],['中央・右','C','JC','TC',0]];
const PAIR_STUDIES=[['n3_pair_trial','n3-pair-trial-v1','同時頻度'],['n3_pair_transition','n3-pair-transition-v1','2盤遷移']];
let pairState=null,pairEpoch=0;

function pairFormat(values,free){
 if(!Array.isArray(values)||values.length!==10||new Set(values).size!==10||values.some(x=>typeof x!=='string'||!/^[0-9]{3}$/.test(x)))throw Error('候補の形式不一致');
 const first=values[0],wanted=new Set(Array.from({length:10},(_,i)=>first.slice(0,free)+i+first.slice(free+1)));
 if(values.some(v=>!wanted.has(v)))throw Error('流し10通りが揃っていません');
 return [...first].map((v,i)=>i===free?'流し':v).join('・');
}
function pairCanonical(x){
 if(Array.isArray(x))return '['+x.map(pairCanonical).join(',')+']';
 if(x!==null&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+pairCanonical(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
function pairEqual(a,b){
 const x=new Uint8Array(a),y=new Uint8Array(b);
 return x.length===y.length&&x.every((v,i)=>v===y[i]);
}
async function pairDigest(plan){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pairCanonical(plan)));
 return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function pairDate(value){
 return typeof value==='string'?Date.parse(value.replace(/\.(\d{3})\d+(?=Z$|[+-]\d{2}:\d{2}$)/,'.$1')):NaN;
}
function pairDisplayMode(cutoff,now){
 if(!Number.isFinite(cutoff)||!Number.isFinite(now))return 'hidden';
 if(now<cutoff)return 'live';
 return rehearsalDate(now)===rehearsalDate(cutoff)?'archived':'hidden';
}
function pairTarget(a,p,now){
 const last=a?.latest_dual_bank?.['3'],current=p?.current?.forecast,target=last+1;
 if(!Number.isSafeInteger(last)||last<=0||a?.latest_bank?.['3']!==last||a?.bank_source_conflicts!==0||
    p?.latest_complete_draw!==last||p?.status!=='frozen_pre_draw'||current?.draw!==target||
    current?.training_last!==last||p?.current?.results?.['3']?.status!=='awaiting_result')throw Error('次回対象を照合できません');
 const cutoff=pairDate(current.cutoff_jst);
 if(pairDisplayMode(cutoff,now)==='hidden')throw Error('当日または期限前の固定記録を確認できません');
 if(current?.draw_date_estimate!==rehearsalDate(cutoff))throw Error('対象日と固定期限が一致しません');
 return {target,last,cutoff};
}
async function pairFetchStudy(read,raw,study,ref,target,cutoff,now){
 const [dir,version]=study,path='state/'+dir+'/frozen/'+target+'.json',planPath='state/'+dir+'/plan.json';
 const [plan,progress,commits,atRef]=await Promise.all([
  read('contents/'+planPath+'?ref='+ref,true).then(x=>JSON.parse(new TextDecoder().decode(x))),
  read('contents/state/'+dir+'/latest.json?ref='+ref,true).then(x=>JSON.parse(new TextDecoder().decode(x))).catch(()=>null),
  read('commits?path='+encodeURIComponent(path)+'&sha='+ref+'&per_page=2'),
  raw(path,ref)
 ]);
 if(!Array.isArray(commits)||commits.length!==1||!/^[a-f0-9]{40}$/.test(commits[0]?.sha??''))throw Error('不変の固定コミットを確認できません');
 const c=commits[0],immutable=await raw(path,c.sha);
 if(!pairEqual(atRef,immutable))throw Error('固定ファイルの照合不一致');
 const f=JSON.parse(new TextDecoder().decode(immutable)),created=pairDate(plan?.created_utc),generated=pairDate(f?.generated_jst),committed=pairDate(c.commit?.committer?.date);
 if(f.draw!==target||f.training_last!==target-1||pairDate(f.cutoff_jst)!==cutoff||
    !(created<generated&&generated<=now&&Math.floor(generated/1000)*1000<=committed&&committed<=now&&committed<cutoff)||
    !/^[1-9][0-9]*$/.test(String(f.run_id))||!/^[a-f0-9]{64}$/.test(f.history_sha256??'')||
    plan.version!==version||!Number.isSafeInteger(plan.first_draw)||!Number.isSafeInteger(plan.last_draw)||
    target<plan.first_draw||target>plan.last_draw||plan.required!==200||await pairDigest(plan)!==f.plan_sha256)throw Error('期限前の固定条件を照合できません');
 const n=progress?.version===version&&progress?.required===200&&Number.isInteger(progress.scored)&&progress.scored>=0&&progress.scored<=200?progress.scored:null;
 return {f,n,committed};
}
async function loadPairs(read,now=Date.now()){
 const head=await read('git/ref/heads/main'),ref=head?.object?.sha;
 if(!/^[a-f0-9]{40}$/.test(ref??''))throw Error('同じコミットでの参照を確認できません');
 const raw=(path,sha)=>read('contents/'+path+'?ref='+sha,true);
 const obj=(path)=>raw(path,ref).then(x=>JSON.parse(new TextDecoder().decode(x)));
 const [a,p]=await Promise.all([obj('state/latest.json'),obj('state/predictions.json')]);
 const {target,last,cutoff}=pairTarget(a,p,now);
 const [base,trans]=await Promise.all(PAIR_STUDIES.map(t=>pairFetchStudy(read,raw,t,ref,target,cutoff,now)));
 if(base.f.history_sha256!==trans.f.history_sha256)throw Error('2研究の学習データが一致しません');
 const rows=PAIR_ROWS.map(([label,x,y,z,free])=>{
  const baseline=pairFormat(base.f.candidates?.[x],free);
  if(baseline!==pairFormat(trans.f.candidates?.[x],free))throw Error('比較基準の候補が不一致です');
  return {label,baseline,joint:pairFormat(base.f.candidates?.[y],free),transition:pairFormat(trans.f.candidates?.[z],free)};
 });
 return {target,last,cutoff,rows,committed:[base.committed,trans.committed],scored:[base.n,trans.n],checked:now};
}
function renderPairs(){
 renderPrimaryForecast();
 const root=$('pairForecast');if(!root)return;
 const card=panel('N3｜2盤固定・1盤流し'),m=pairState;
 card.append(el('p','盤の順は左・中央・右。流しの盤だけ0〜9に広げます。各組は研究候補で、表示順は順位ではありません。','muted'));
 const now=Date.now(),mode=m?.data?pairDisplayMode(m.data.cutoff,now):'hidden';
 if(!m?.data||mode==='hidden'||now-m.data.checked>5400000){
  const reason=m?.data?'当日の記録ではないか、最終照合から90分を超えました。固定記録は非表示です。':m?.reason??'予想タブを開くと固定記録を照合します。';
  card.append(el('p',reason,'warn'));
 }else{
  const d=m.data;
  if(mode==='archived')card.append(el('p','固定済み・締切済み。以下は第'+d.target+'回の事前記録です。次回の予想ではありません。','warn'));
  card.append(row('対象回','第'+d.target+'回'),row('学習最終回','第'+d.last+'回'),row('事前固定期限',jst(d.cutoff)),row('固定コミット',jst(Math.max(...d.committed))));
  for(const z of d.rows){
   const box=panel(z.label),detail=el('details');
   box.append(el('strong',z.baseline,mode==='live'?'accent':'muted'));
   detail.append(el('summary','比較モデル'),row('同時頻度（研究）',z.joint),row('2盤遷移（研究）',z.transition));
   box.append(detail);card.append(box);
  }
  for(let i=0;i<PAIR_STUDIES.length;i++)card.append(row(PAIR_STUDIES[i][2]+'の前向き評価',d.scored[i]===null?'未確認':d.scored[i]+' / 200回'));
  card.append(el('p','2盤1組を固定した場合、均等・独立と仮定したランダム基準は1%。候補の表示は予測優位性の証明や購入の推奨ではありません。','muted'));
 }
 root.replaceChildren(card);
}
async function refreshPairs(){
 const s=session;if(!s)return;
 if(s.repo.toLowerCase()!==PAIR_REPO){pairState={reason:'このリポジトリでは2盤研究を利用できません。'};renderPairs();return}
 const generation=++pairEpoch;pairState={reason:'固定記録を照合中…'};renderPairs();
 try{
  const data=await loadPairs((path,raw=false)=>request(s,path,raw));
  if(validSession(s)&&generation===pairEpoch){pairState={data};renderPairs()}
 }catch(e){if(validSession(s)&&generation===pairEpoch){pairState={reason:'当回の固定記録は未確認：'+String(e?.message??'取得失敗')};renderPairs()}}
}


const REHEARSAL_PLAN='3bf8eb4ac7bd862e1e8aa57df16df97bda608978';
const REHEARSAL_SOURCE='https://www.hpfree.com/numbers/rehearsal.html';
const REHEARSAL_RECEIPT='n3-rehearsal-web-1';
let rehearsalState=null,rehearsalEpoch=0,rehearsalLoading=false,rehearsalTimer=0;
function rehearsalDate(now){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
}
function rehearsalSlot(a,p,now){
 const f=p?.current?.forecast,last=a?.latest_dual_bank?.['3'],target=last+1,date=f?.draw_date_estimate;
 if(!Number.isSafeInteger(last)||last<7128||target>7628||a?.latest_bank?.['3']!==last||a.bank_source_conflicts!==0||
    p?.latest_complete_draw!==last||f?.draw!==target||f?.training_last!==last||
    p?.current?.results?.['3']?.status!=='awaiting_result'||!/^\d{4}-\d{2}-\d{2}$/.test(date??'')||date!==rehearsalDate(now))
   throw Error('当日の対象回を確認できません');
 return {target,date,cutoff:Date.parse(date+'T18:20:00+09:00'),earliest:Date.parse(date+'T17:40:00+09:00')};
}
async function loadRehearsal(read,now=Date.now()){
 const head=await read('git/ref/heads/main'),ref=head?.object?.sha;
 if(!/^[0-9a-f]{40}$/.test(ref??''))throw Error('同じコミットでの照合ができません');
 const raw=(path,sha)=>read('contents/'+path+'?ref='+sha,true);
 const obj=(path,sha)=>raw(path,sha).then(x=>JSON.parse(new TextDecoder().decode(x)));
 const [a,p]=await Promise.all([obj('state/latest.json',ref),obj('state/predictions.json',ref)]);
 const slot=rehearsalSlot(a,p,now),{target,date,cutoff,earliest}=slot;
 if(now>=cutoff)return {...slot,reason:'18:20 JST締切：当回の研究候補は表示しません'};
 if(now<earliest)return {...slot,reason:'当日のリハーサル待ち。取得確認は18:00、未取得なら18:10 JST'};
 const path='state/n3_rehearsal_web/receipts/'+target+'.json';
 let atRef;
 try{atRef=await raw(path,ref)}catch(e){
   if(e?.status===404)return {...slot,reason:'締切前の取得記録がまだありません'};
   throw e;
 }
 const [cs,plan]=await Promise.all([
  read('commits?path='+encodeURIComponent(path)+'&sha='+ref+'&per_page=2'),
  obj('ops/n3_rehearsal_shift_pdca_2026-12-04.json',REHEARSAL_PLAN)
 ]);
 if(!Array.isArray(cs)||cs.length!==1||!/^[a-f0-9]{40}$/.test(cs[0]?.sha??''))throw Error('初回の不変保存だけを扱います');
 const commit=cs[0],frozen=await raw(path,commit.sha);
 if(!pairEqual(atRef,frozen))throw Error('保存内容の照合不一致');
 const receipt=JSON.parse(new TextDecoder().decode(frozen)),e=receipt?.evidence;
 const observed=pairDate(e?.observed_at_utc),committed=pairDate(commit?.commit?.committer?.date),server=Date.parse(e?.source_response_date??'');
 if(e?.version!==REHEARSAL_RECEIPT||e?.draw!==target||e?.game!==3||e?.date_jst!==date||
    e?.source_url!==REHEARSAL_SOURCE||e?.plan_ref!==REHEARSAL_PLAN||e?.main_empty!==true||e?.unique_n3_row!==true||!Number.isSafeInteger(e?.source_response_age)||e.source_response_age<0||e.source_response_age>90||!(Math.abs(observed-server)<=180000)||
    typeof e?.rehearsal!=='string'||!/^\d{3}$/.test(e.rehearsal)||
    !/^[a-f0-9]{64}$/.test(e.source_body_sha256??'')||await pairDigest(e)!==receipt.evidence_sha256||
    !(observed>=earliest&&Math.floor(observed/1000)*1000<=committed&&committed<=now&&committed<cutoff))
   throw Error('締切前の取得・保存条件を確認できません');
 const table=plan?.frozen_candidate?.lookup;
 if(plan?.frozen_candidate?.pair!=='left_right'||plan?.shadow?.first_draw!==7129||plan.shadow.last_draw!==7628||
    typeof table!=='object'||!table||Object.keys(table).length!==100||
    !Array.from({length:100},(_,i)=>String(i).padStart(2,'0')).every(k=>typeof table[k]==='string'&&/^\d{2}$/.test(table[k])))
   throw Error('固定ルールに不一致があります');
 const q=table[e.rehearsal[0]+e.rehearsal[2]];
 const forecast=pairFormat(Array.from({length:10},(_,i)=>q[0]+i+q[1]),1);
 return {...slot,observed,committed,forecast,checked:now};
}
// Main card is only a display switch; immutable trial and rehearsal records are never rewritten.
function primaryN3Choice(fixed,rehearsal,now){
 const comma=value=>typeof value==='string'&&/^\d・流し・\d$/.test(value)?value.replaceAll('・',','):null;
 const today=rehearsalDate(now),live=comma(rehearsal?.forecast);
 if(live&&Number.isSafeInteger(rehearsal.target)&&rehearsal.date===today&&
    now<rehearsal.cutoff&&now-rehearsal.checked>=0&&now-rehearsal.checked<90000)
   return {mode:'rehearsal',value:live,draw:rehearsal.target,cutoff:rehearsal.cutoff,
           observed:rehearsal.observed,committed:rehearsal.committed};
 const prior=comma(fixed?.rows?.[1]?.baseline);
 if(prior&&Number.isSafeInteger(fixed.target)&&now<fixed.cutoff&&rehearsalDate(fixed.cutoff)===today&&
    now-fixed.checked>=0&&now-fixed.checked<=5400000&&(!rehearsal?.target||rehearsal.target===fixed.target))
   return {mode:'fixed',value:prior,draw:fixed.target,cutoff:fixed.cutoff};
 const close=Date.parse(today+'T18:20:00+09:00');
 return {mode:now>=close?'closed':'waiting'};
}
function renderPrimaryForecast(){
 const root=$('activeForecast');if(!root)return;
 const info=primaryN3Choice(pairState?.data,rehearsalState,Date.now());
 const card=panel('N3｜当日の予想');
 if(info.mode==='rehearsal'||info.mode==='fixed'){
  card.append(row('対象回','第'+info.draw+'回'),el('strong',info.value,'accent'));
  if(info.mode==='rehearsal')card.append(row('根拠','当日リハーサル反映済み'),row('リハ取得',jst(info.observed)),
    row('保存照合',jst(info.committed)),row('表示期限','18:20 JST'));
  else card.append(row('根拠','リハ前の固定候補'),row('事前固定期限',jst(info.cutoff)),
    el('p','当日のリハ記録が照合できたら、ここを自動で切り替えます。','muted'));
 }else{
  const msg=info.mode==='closed'?'18:20 JSTの締切後は当日の候補を表示しません。':
    '当日のリハーサル記録を確認中です。照合できるまで新しい候補は表示しません。';
  card.append(el('p',msg,'warn'));
 }
 card.append(el('p','順番は左・中央・右。中央の流しは0〜9。研究用で、優位性は未実証です。','muted'));
 root.replaceChildren(card);
}
function renderRehearsal(){
 renderPrimaryForecast();
 const root=$('rehearsalForecast');if(!root)return;
 const card=panel('N3｜左・右リハーサル研究');
 card.append(el('p','左・右を固定し中央を流す（10通り）。事前の固定候補は書き換えず、上段の当日表示だけを切り替えます。','muted'));
 const s=rehearsalState,n=Date.now();
 if(s?.target)card.append(row('対象','第'+s.target+'回'),row('研究の締切','18:20 JST'));
 if(s?.forecast&&n<s.cutoff&&n-s.checked<90000){
  card.append(el('strong',s.forecast,'accent'),row('公開元を取得',jst(s.observed)),row('保存照合',jst(s.committed)));
 }else{
  let reason=s?.reason??'取得記録を確認していません。';
  if(s?.cutoff&&n>=s.cutoff)reason='締切を過ぎたため当回候補は非表示';
  else if(s?.forecast)reason='記録を再確認中。候補は非表示です';
  card.append(el('p',reason,'warn'));
 }
 card.append(row('比較基準（均等）','1%'),el('p','研究用・優位性未実証。締切後や取得できなかった記録は当日の事前採点に使いません。','muted'));
 const videos=el('details');videos.append(el('summary','映像の確認（予想とは別）'),el('p','本番映像は答え合わせ用。公開時刻と回号が確認できないリハ映像は当日の予想に使用しません。','muted'),link('公式ライブ・録画','https://www.takarakuji-dream.jp/takarakuji/'),el('br'),link('YouTube：過去のN3リハ動画','https://www.youtube.com/watch?v=ypIaAsG0KII'));card.append(videos);
 root.replaceChildren(card);
}
function clearRehearsal(){
 rehearsalEpoch++;rehearsalLoading=false;rehearsalState=null;
 clearTimeout(rehearsalTimer);renderRehearsal();
}
async function refreshRehearsal(){
 const s=session;
 if(!s||rehearsalLoading||$('predictions').hidden)return;
 if(s.repo.toLowerCase()!==PAIR_REPO){clearRehearsal();return;}
 const gen=++rehearsalEpoch;rehearsalLoading=true;
 try{
  const info=await loadRehearsal((path,raw=false)=>request(s,path,raw));
  if(!validSession(s)||gen!==rehearsalEpoch)return;
  rehearsalState=info;clearTimeout(rehearsalTimer);
  if(info.forecast&&info.cutoff>Date.now()){
   rehearsalTimer=setTimeout(()=>{renderRehearsal();},Math.min(info.cutoff-Date.now(),90000));
  }
  renderRehearsal();
 }catch(e){
  if(validSession(s)&&gen===rehearsalEpoch){
   rehearsalState={reason:'照合できないため候補は非表示：'+String(e?.message??'取得失敗')};renderRehearsal();
  }
 }finally{if(validSession(s)&&gen===rehearsalEpoch)rehearsalLoading=false;}
}

// A published result may already be confirmed while the research snapshot
// is older. Match that exact draw/date and never add it to the scorecard here.
function forecastPublication(f,results,published){
 const games={};
 for(const g of ['3','4']){
  const b=published?.[g],r=results?.[g];
  if(!f||b?.game!==Number(g)||b.draw!==f.draw||b.date!==f.draw_date_estimate
     ||typeof b.digits!=='string'||!new RegExp('^[0-9]{'+g+'}$').test(b.digits))continue;
  games[g]=r?.status==='conflict'||(r?.actual&&r.actual!==b.digits)?{conflict:true}:{digits:b.digits};
 }
 return games;
}
function renderForecast(){
 const root=$('forecast');root.replaceChildren(el('h2','研究予想'));const p=view.predictions;
 root.append(el('p','GitHub保存済みの研究候補。購入推奨ではなく、予測優位性は未実証です。','muted'));
 if(!p){root.append(el('p','予想データ未取得。更新を押してください。','warn'));return}
 const current=p.current,rec=p.recommendation,original=current?.forecast,f=rec?.forecast?.draw===original?.draw?rec.forecast:original;
 const bank=forecastPublication(f,current?.results,view.publishedBanks),bankGames=['3','4'].filter(g=>bank[g]?.digits);
 const disagreement=Object.values(bank).some(b=>b.conflict);
 const resultLabel=disagreement?'研究記録と両行結果に不一致':bankGames.length===2?'両行で結果確認':bankGames.length===1?'N'+bankGames[0]+'のみ結果確認':null;
 const status=resultLabel??({frozen_pre_draw:'抽せん前固定',awaiting_result:'結果待ち',historical:'過去の固定候補',waiting_for_data:'データ待ち'})[p.status]??'未確認';
 root.append(row('更新時刻',jst(p.updated_jst)),row('学習用最新回',count(p.latest_complete_draw)),row('状態',status));
 if(p.reason)root.append(el('p','新規生成保留：'+p.reason,'warn'));
 if(f){
 const card=panel('第'+f.draw+'回');card.append(row('固定時刻',jst(f.generated_jst)),row('抽せん日（予定）',f.draw_date_estimate??'未確認'),row('初回固定締切',jst(original?.cutoff_jst)),row('更新締切',jst(rec?.lock_jst??f.cutoff_jst)),row('改訂回数',count(rec?.revision_count??0)),row('学習回数',count(f.training_draws)),el('p',f.model??'モデル未確認','muted'),el('p','物理観測未反映。正式採用モデルによる改訂のみ、元の候補は保存します。','muted'));
 const active=!resultLabel&&f.draw>p.latest_complete_draw&&Date.now()<Date.parse(rec?.lock_jst??f.cutoff_jst);
 card.append(el('p',active?'抽せん前の研究候補':'過去候補／'+(resultLabel??'結果未確認')+'（最新予想として扱わない）',active?'accent':'warn'));
 const grid=el('div',null,'grid');for(const g of ['3','4']){const game=f.games?.[g],res=current.results?.[g],box=panel('N'+g);for(const [i,n] of (game?.candidates??[]).entries())box.append(row(String(i+1).padStart(2,'0'),n));if(!game?.candidates?.length)box.append(el('p','候補未確認','muted'));if(bank[g]?.conflict)box.append(el('p','研究記録と両行結果に不一致','warn'));
 else if(bank[g]?.digits&&res?.status!=='official_scored')box.append(row('当せん番号',bank[g].digits),row('結果の区分','銀行結果のみ。研究採点とは別'));
 else if(res?.actual)box.append(row('当せん番号',res.actual),row('表示候補の照合',game?.candidates?.includes(res.actual)?'一致':'不一致'),row('結果の区分',res.status==='official_scored'?'公式・銀行公表で照合':'暫定／事後'));else box.append(el('p',res?.status==='conflict'?'結果に不一致あり':'結果未取得','muted'));grid.append(box)}card.append(grid);if(rec){card.append(row('改訂判定',({legacy_fixed_protected:'既存固定候補を保護',no_new_formally_promoted_candidate:'正式採用モデルの変更なし',revised_by_formal_promotion:'正式採用モデルで改訂',publication_margin_or_locked:'締切・公開余裕時間',history_or_result_conflict:'結果取得済み／矛盾',stale_or_suspended_policy:'研究方針未更新／停止'})[rec.reason]??rec.reason??'未確認'));const detail=el('details');detail.append(el('summary','改訂履歴・初回候補'));for(const g of ['3','4'])detail.append(el('p','初回 N'+g+'：'+(original?.games?.[g]?.candidates??[]).join(' ')));for(const x of rec.revision_history??[])detail.append(row('改訂 '+x.sequence,jst(x.generated_jst)),el('p',Object.entries(x.changes??{}).map(([g,v])=>'N'+g+' '+v.new_model).join(' ／ ')));card.append(detail)}root.append(card);
 }else root.append(el('p','固定済み候補はありません。','warn'));
 const stats=panel('初回固定候補の検証（改訂と分離）');for(const g of ['3','4']){const s=p.prospective_stats?.[g];stats.append(row('N'+g+' 照合済み',count(s?.official_scored)+'回'),row('N'+g+' 10候補一致率',s?.official_scored>0?(100*s.hit10/s.official_scored).toFixed(2)+'%':'未評価'),row('N'+g+' 暫定照合',count(s?.provisional_scored)+'回'))}root.append(stats);
 const history=panel('保存済み予想履歴（直近30回）');for(const h of [...(p.history??[])].reverse()){const d=h.forecast?.draw;if(!Number.isInteger(d))continue;const detail=el('details');detail.append(el('summary','第'+d+'回 '+jst(h.forecast?.generated_jst)));for(const g of ['3','4']){detail.append(el('p','N'+g+'：'+(h.forecast?.games?.[g]?.candidates??[]).join(' ')));const r=h.results?.[g];if(r?.actual)detail.append(el('p','結果 '+r.actual+' ／ '+r.status,'muted'))}history.append(detail)}root.append(history);
}
async function diagnoseRunPages(read,status){
 const items=new Map();let total=null;
 for(let page=1;page<=20;page++){
  const q='actions/runs?per_page=100&page='+page+(status?'&status='+encodeURIComponent(status):'');
  const d=await read(q);
  if(!Number.isSafeInteger(d?.total_count)||d.total_count<0||!Array.isArray(d.workflow_runs))throw Error('応答形式不正');
  if(total===null)total=d.total_count;
  if(total!==d.total_count)throw Error('ページ間の件数変動');
  for(const x of d.workflow_runs){if(!Number.isSafeInteger(x.id)||items.has(x.id))throw Error('ID欠落・重複');items.set(x.id,x.status)}
  if(items.size>=total||d.workflow_runs.length<100)break;
 }
 const mismatch=items.size!==total||[...items.values()].some(x=>typeof x!=='string'||(status&&x!==status));
 return {total,rows:items.size,consistent:!mismatch,active:[...items].filter(x=>x[1]!=='completed').map(x=>({id:x[0],status:x[1]}))};
}
async function runApiDiagnostic(read){
 const results={};
 for(const key of ['all','in_progress','queued','waiting','requested','pending']){
  try{results[key]=await diagnoseRunPages(read,key==='all'?null:key)}catch(e){results[key]={error:e.message,consistent:false}}
 }
 const a=results.all,states=['in_progress','queued','waiting','requested','pending'];
 const coherent=a.consistent&&states.every(k=>results[k].consistent&&results[k].total===a.active.filter(x=>x.status===k).length&&results[k].active.every(x=>a.active.some(y=>x.id===y.id&&x.status===y.status)))&&a.active.every(x=>states.includes(x.status));
 return {results,coherent,clear:coherent&&a.active.length===0};
}
function apiDiagnosticCard(){
 const card=panel('GitHub直接API診断（読み取り専用）'),button=el('button','実行中ジョブの整合性を確認','outline'),out=el('div');
 button.type='button';card.append(el('p','GitHub APIをこの端末から直接照会します。研究の起動・変更はしません。','muted'),button,out);
 button.addEventListener('click',async()=>{
  const sess=session;if(!sess||button.disabled)return;
  button.disabled=true;out.replaceChildren(el('p','照会中…'));
  try{
   const d=await runApiDiagnostic(q=>request(sess,q));
   if(!validSession(sess))return;
   out.replaceChildren(row('取得時刻',jst(new Date().toISOString())),row('整合性',d.coherent?'一致':'不一致・取得不能'),row('実行中判定',d.clear?'照会時点でなし':'安全判定不可／稼働あり'));
   for(const [key,v] of Object.entries(d.results)){
    out.append(row(key,v.error?'取得失敗：'+v.error:v.total+'件 / 明細 '+v.rows+'件'));
    for(const a of v.active??[])out.append(row(String(a.id),a.status));
   }
   out.append(el('p','この結果は端末での診断です。無人監視の代替起動許可には使用しません。','muted'));
  }catch(e){if(validSession(sess))out.replaceChildren(el('p',e.message,'warn'))}finally{button.disabled=false}
 });
 return card;
}
function renderRuns(){const root=$('runs');root.replaceChildren(cutoverCard(),apiDiagnosticCard());for(const r of view.runs?.workflow_runs??[]){const card=el('div',null,'run');const status=actionStatus(r);card.append(el('strong',r.name),el('p',status.text,status.ok?'accent':'warn'),el('small',jst(r.updated_at)));if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(r.html_url??''))card.append(el('br'),link('GitHubの実行ログ',r.html_url));root.append(card)}if(!(view.runs?.workflow_runs??[]).length)root.append(el('p','実行履歴未取得','muted'))}
$('connectForm').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const repo=$('repo').value.trim(),token=$('token').value.trim();if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!token){$('status').textContent='入力内容を確認してください';return}const s={repo,token};setBusy(true);$('status').textContent='接続確認中…';try{await readMainRef(s);session=s;$('token').value='';showConnected(true)}catch(e){$('status').textContent=e.message;return}finally{setBusy(false)}await refresh()});
$('refresh').addEventListener('click',refresh);$('disconnect').addEventListener('click',()=>{session=null;epoch++;pairEpoch++;pairState=null;renderPairs();clearRehearsal();busy=false;view={audit:null,captures:null,validation:null,runs:null,receipt:null,coreJobs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,publishedBanks:null,cutoverPilot:null,cutoverError:false,errors:[]};if($('detail').open)$('detail').close();$('token').value='';render();showConnected(false);$('status').textContent='接続解除済み'});
$('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b)return;document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!==b.dataset.tab);document.querySelectorAll('nav button').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));window.scrollTo(0,0);if(b.dataset.tab==='predictions'){void refreshPairs();void refreshRehearsal()}});
$('drawFilter').addEventListener('change',()=>{limit=24;renderImages()});$('sourceFilter').addEventListener('change',()=>{limit=24;renderImages()});$('more').addEventListener('click',()=>{limit+=24;renderImages()});$('close').addEventListener('click',()=>$('detail').close());$('detail').addEventListener('close',()=>{epoch++;if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshBankResultDay();if(session)refresh()}});
setInterval(()=>{if(!document.hidden)refreshBankResultDay()},1000);
// Refresh while the authenticated app remains visible, never in the background.
setInterval(()=>{if(!document.hidden&&session)refresh()},300000);
setInterval(()=>{
 const d=pairState?.data;
 if(!document.hidden&&session&&!$('predictions').hidden&&d){
  const now=Date.now(),mode=pairDisplayMode(d.cutoff,now);
  if(mode==='hidden'||now-d.checked>5400000){pairState={reason:'当日の有効な照合記録がありません。固定記録は非表示です。'};renderPairs()}
  else if(mode!==pairDisplayMode(d.cutoff,d.checked)&&!$('pairForecast').textContent.includes('固定済み・締切済み'))renderPairs();
 }
},30000);
setInterval(()=>{
 if(document.hidden||!session||$('predictions').hidden)return;
 const now=Date.now(),dt=rehearsalDate(now),open=Date.parse(dt+'T17:40:00+09:00'),close=Date.parse(dt+'T18:20:00+09:00');
 if(now>=open&&now<close)void refreshRehearsal();
 else renderRehearsal();
},45000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
