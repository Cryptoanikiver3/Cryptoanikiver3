'use strict';
const $=id=>document.getElementById(id);
let session=null,busy=false,epoch=0,view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,errors:[]},limit=24,imageURL=null;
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
 if(!res.ok)throw new Error(({401:'認証エラー（有効期限を確認）',403:'アクセス制限・権限不足',404:'未作成または権限不足',429:'API利用制限'})[res.status]??('HTTP '+res.status));
 return raw?res.arrayBuffer():res.json();
}
async function file(s,path){const r=await request(s,'contents/'+path+'?ref=main',true);return JSON.parse(new TextDecoder().decode(r))}
function validSession(s){return s===session}
function setBusy(on){busy=on;$('refresh').disabled=on||!session;$('connectForm').querySelector('button').disabled=on}
function showConnected(on){$('login').hidden=on;$('app').hidden=!on;$('nav').hidden=!on;$('refresh').disabled=!on||busy}
async function refresh(){
 if(!session||busy)return;const s=session;setBusy(true);$('status').textContent='GitHubから読み取り中…';
 const jobs=[['audit',file(s,'state/latest.json')],['bank',file(s,'state/bank_ledger.json')],['captures',file(s,'physical/captures/index.json')],['validation',file(s,'reports/full-history-validation-2026-12-02.json')],['runs',request(s,'actions/runs?per_page=25')],['predictions',file(s,'state/predictions.json')],['engine',file(s,'state/engine_latest.json')],['vision',file(s,'physical/vision/latest.json')],['physicalV3',file(s,'state/physical_v3_latest.json')],['integrated',file(s,'physical/vision/unified_image_content_audit.json')]];
 try{
 const results=await Promise.allSettled(jobs.map(x=>x[1]));
 if(!validSession(s))return;
 view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,errors:[]};
 results.forEach((r,i)=>{const k=jobs[i][0];if(r.status==='fulfilled')view[k]=r.value;else view.errors.push(k+'：'+String(r.reason?.message??'取得失敗'))});
 $('status').textContent='最終取得 '+jst(new Date().toISOString())+(view.errors.length?' ／ 一部未取得':'');
 $('connectedRepo').textContent=s.repo;render();
 }finally{if(validSession(s))setBusy(false)}
}

const percent=v=>Number.isFinite(v)?(100*v).toFixed(2)+'%':'未評価';
const decimal=v=>Number.isFinite(v)?v.toFixed(5):'未評価';
const interval=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)?percent(v[0])+' – '+percent(v[1]):'未評価';
function decisionLabel(v){return ({collecting:'独立検証中',retain:'棄却・現行維持',promote:'採用条件達成',suspended_source_revision:'結果訂正により停止',suspended_training_revision:'学習履歴訂正により停止',suspended_data_conflict_or_missing:'欠測・矛盾により停止',search_space_exhausted:'探索範囲終了'})[v]??(v??'未取得')}
function progressLine(a,b,n,max){const p=el('progress');p.max=Number.isFinite(max)&&max>0?max:1;p.value=Number.isFinite(n)?Math.max(0,Math.min(p.max,n)):0;return add(el('div'),row(a,b),add(el('div',null,'bar'),p))}
function modelName(s){return s==='v12_mix'?'V12 Mix':s??'未確認'}
function candidateName(s){const f=({freq:'Frequency',ema:'EMA',transition:'Transition',lag2:'Lag2',lag3:'Lag3',cross:'Cross',difference:'Difference',mix:'Mix'})[s?.family];return f?f+' / '+s.window+'回 / '+percent(s.weight):'未確認'}
function healthCard(){
 const e=view.engine,p=view.physicalV3,run=(view.runs?.workflow_runs??[]).find(x=>x.name==='GitHub-native hourly research audit');
 const card=panel('PDCA-v3 Autonomous');
 const age=Date.now()-Date.parse(e?.updated_jst??'');const stale=!Number.isFinite(age)||age>3*3600000||age< -300000;
 const valid=e?.version==='pdca-v3-autonomous'&&e?.policy_valid===true;
 const failure=run?.status==='completed'&&run?.conclusion!=='success';
 const state=!e?'研究状態未取得':!valid?'旧版・停止・方針未確認':failure?'最新研究実行に異常':stale?'研究更新の遅延・時刻未確認':run?.status==='in_progress'||run?.status==='queued'?'研究実行中':'最新保存状態を確認';
 card.append(el('p',state,valid&&!stale&&!failure?'accent':'warn'),row('研究更新',jst(e?.updated_jst)),row('次回予定','毎時27分 JST（18時台のみ03分・遅延あり）'),row('最新Actions',run?run.status==='completed'?(run.conclusion??'不明'):run.status:'未取得'),row('採用方針',valid?'有効':'未確認・停止'),row('物理予測適格',count(p?.predictive_eligible)));
 for(const g of ['3','4']){const x=e?.games?.[g];card.append(el('h3','N'+g+' ／ 第'+count(x?.generation)+'世代'),row('採用',modelName(x?.active_model)),row('挑戦',modelName(x?.challenger_model)),progressLine('独立検証',count(x?.n)+' / '+count(x?.required)+'回',x?.n,x?.required),row('挑戦モデル10候補一致率',percent(x?.challenger?.rate)),row('判定',decisionLabel(x?.decision)))}
 card.append(el('p','独立評価0回は未評価。実行成功や過去の診断値は当せん予測の実証ではありません。','muted'));return card;
}
function v3Details(){
 const root=panel('世代別・独立検証');const e=view.engine;
 root.append(row('エンジン',e?.version??'未取得'),row('更新',jst(e?.updated_jst)));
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

function winningCard(){
 const card=panel('最新当せん番号');const b=view.bank;
 for(const g of ['3','4']){
  const d=b?.latest?.[g],k=d+':'+g,r=b?.records?.[k];
  const valid=Number.isInteger(d)&&r?.draw===d&&String(r?.game)===g&&typeof r?.digits==='string'&&new RegExp('^[0-9]{'+g+'}
 const a=view.audit,c=view.captures,p=a?.physical?.counts??{},last=c?.last_run,summary=$('summary');summary.replaceChildren();
 const stamps=add(el('div',null,'panel'),el('span','N3 80%　/　N4 20%','pill'),el('p','監査：'+jst(a?.finished_jst),'statusline'),el('p','画像：'+jst(last?.finished_utc),'statusline'));
 add(summary,winningCard(),healthCard(),stamps,add(el('div',null,'grid'),metric('履歴データ',count(a?.history_pairs),'対象 2493回'),metric('保存画像',count(galleryItems().length),'統合デコード '+count(view.integrated?.decode_ok)),metric('履歴欠測',count(a?.history_missing),'公式未照合とは別'),metric('同期原因の証拠',a?count((p['3']?.cause_evidence??0)+(p['4']?.cause_evidence??0)):'未確認','物理実証のみ')));
 const verify=panel('公式照合・移管状況');add(verify,row('N3 公式一致',count(a?.official_matched?.['3'])+' / 2493'),row('N4 公式一致',count(a?.official_matched?.['4'])+' / 2493'),row('最新二次情報 N3',count(a?.secondary_latest?.latest?.['3'])),row('最新二次情報 N4',count(a?.secondary_latest?.latest?.['4'])),row('V23原本',view.integrated?.decode_ok>0?'画像・DB統合済み':a?.v23_original_recovered===true?'回収済み':'未確認'));
 for(const x of a?.attempts??[])verify.append(el('p',(x.name??'取得')+'：'+(x.status??'未確認')+' '+(x.error??x.reason??''),'warn'));
 for(const x of last?.attempts??[])verify.append(el('p','映像 第'+x.draw+'回：'+(x.status??'未確認')+' ／ '+count(x.saved)+'枚 '+(x.error??''),'muted'));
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
function renderForecast(){
 const root=$('forecast');root.replaceChildren(el('h2','研究予想'));const p=view.predictions;
 root.append(el('p','GitHub保存済みの研究候補。購入推奨ではなく、予測優位性は未実証です。','muted'));
 if(!p){root.append(el('p','予想データ未取得。更新を押してください。','warn'));return}
 const current=p.current,rec=p.recommendation,original=current?.forecast,f=rec?.forecast?.draw===original?.draw?rec.forecast:original;
 const status=({frozen_pre_draw:'抽せん前固定',awaiting_result:'結果待ち',historical:'過去の固定候補',waiting_for_data:'データ待ち'})[p.status]??'未確認';
 root.append(row('更新時刻',jst(p.updated_jst)),row('学習用最新回',count(p.latest_complete_draw)),row('状態',status));
 if(p.reason)root.append(el('p','新規生成保留：'+p.reason,'warn'));
 if(f){
 const card=panel('第'+f.draw+'回');card.append(row('固定時刻',jst(f.generated_jst)),row('抽せん日（予定）',f.draw_date_estimate??'未確認'),row('初回固定締切',jst(original?.cutoff_jst)),row('更新締切',jst(rec?.lock_jst??f.cutoff_jst)),row('改訂回数',count(rec?.revision_count??0)),row('学習回数',count(f.training_draws)),el('p',f.model??'モデル未確認','muted'),el('p','物理観測未反映。正式採用モデルによる改訂のみ、元の候補は保存します。','muted'));
 const active=f.draw>p.latest_complete_draw&&Date.now()<Date.parse(rec?.lock_jst??f.cutoff_jst);
 card.append(el('p',active?'抽せん前の研究候補':'過去候補／結果待ち（最新予想として扱わない）',active?'accent':'warn'));
 const grid=el('div',null,'grid');for(const g of ['3','4']){const game=f.games?.[g],res=current.results?.[g],box=panel('N'+g);for(const [i,n] of (game?.candidates??[]).entries())box.append(row(String(i+1).padStart(2,'0'),n));if(!game?.candidates?.length)box.append(el('p','候補未確認','muted'));if(res?.actual)box.append(row('当せん番号',res.actual),row('表示候補の照合',game?.candidates?.includes(res.actual)?'一致':'不一致'),row('結果の区分',res.status==='official_scored'?'公式・銀行公表で照合':'暫定／事後'));else box.append(el('p',res?.status==='conflict'?'結果に不一致あり':'結果未取得','muted'));grid.append(box)}card.append(grid);if(rec){card.append(row('改訂判定',({legacy_fixed_protected:'既存固定候補を保護',no_new_formally_promoted_candidate:'正式採用モデルの変更なし',revised_by_formal_promotion:'正式採用モデルで改訂',publication_margin_or_locked:'締切・公開余裕時間',history_or_result_conflict:'結果取得済み／矛盾',stale_or_suspended_policy:'研究方針未更新／停止'})[rec.reason]??rec.reason??'未確認'));const detail=el('details');detail.append(el('summary','改訂履歴・初回候補'));for(const g of ['3','4'])detail.append(el('p','初回 N'+g+'：'+(original?.games?.[g]?.candidates??[]).join(' ')));for(const x of rec.revision_history??[])detail.append(row('改訂 '+x.sequence,jst(x.generated_jst)),el('p',Object.entries(x.changes??{}).map(([g,v])=>'N'+g+' '+v.new_model).join(' ／ ')));card.append(detail)}root.append(card);
 }else root.append(el('p','固定済み候補はありません。','warn'));
 const stats=panel('初回固定候補の検証（改訂と分離）');for(const g of ['3','4']){const s=p.prospective_stats?.[g];stats.append(row('N'+g+' 照合済み',count(s?.official_scored)+'回'),row('N'+g+' 10候補一致率',s?.official_scored>0?(100*s.hit10/s.official_scored).toFixed(2)+'%':'未評価'),row('N'+g+' 暫定照合',count(s?.provisional_scored)+'回'))}root.append(stats);
 const history=panel('保存済み予想履歴（直近30回）');for(const h of [...(p.history??[])].reverse()){const d=h.forecast?.draw;if(!Number.isInteger(d))continue;const detail=el('details');detail.append(el('summary','第'+d+'回 '+jst(h.forecast?.generated_jst)));for(const g of ['3','4']){detail.append(el('p','N'+g+'：'+(h.forecast?.games?.[g]?.candidates??[]).join(' ')));const r=h.results?.[g];if(r?.actual)detail.append(el('p','結果 '+r.actual+' ／ '+r.status,'muted'))}history.append(detail)}root.append(history);
}
function renderRuns(){const root=$('runs');root.replaceChildren();for(const r of view.runs?.workflow_runs??[]){const card=el('div',null,'run');const status=r.status==='completed'?(r.conclusion??'未確定'):r.status;card.append(el('strong',r.name),el('p',status,status==='success'?'accent':'warn'),el('small',jst(r.updated_at)));if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(r.html_url??''))card.append(el('br'),link('GitHubの実行ログ',r.html_url));root.append(card)}if(!root.childNodes.length)root.append(el('p','実行履歴未取得','muted'))}
$('connectForm').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const repo=$('repo').value.trim(),token=$('token').value.trim();if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!token){$('status').textContent='入力内容を確認してください';return}const s={repo,token};setBusy(true);$('status').textContent='接続確認中…';try{await file(s,'state/latest.json');session=s;$('token').value='';showConnected(true)}catch(e){$('status').textContent=e.message;return}finally{setBusy(false)}await refresh()});
$('refresh').addEventListener('click',refresh);$('disconnect').addEventListener('click',()=>{session=null;epoch++;busy=false;view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,errors:[]};if($('detail').open)$('detail').close();$('token').value='';render();showConnected(false);$('status').textContent='接続解除済み'});
$('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b)return;document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!==b.dataset.tab);document.querySelectorAll('nav button').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));window.scrollTo(0,0)});
$('drawFilter').addEventListener('change',()=>{limit=24;renderImages()});$('sourceFilter').addEventListener('change',()=>{limit=24;renderImages()});$('more').addEventListener('click',()=>{limit+=24;renderImages()});$('close').addEventListener('click',()=>$('detail').close());$('detail').addEventListener('close',()=>{epoch++;if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session)refresh()});
// Refresh while the authenticated app remains visible, never in the background.
setInterval(()=>{if(!document.hidden&&session)refresh()},300000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
).test(r.digits)&&!b?.conflicts?.[k]&&['bank_corroborated','bank_published'].includes(r.quality);
  const box=panel('ナンバーズ'+g);
  box.append(el('strong',valid?r.digits:'未確認','accent'),row('抽せん回',valid?'第'+d+'回':'未確認'),row('抽せん日',valid?r.date:'未確認'),row('照合',valid?(r.quality==='bank_corroborated'?'銀行2経路照合':'銀行公表・単一経路'):'未取得・不一致'));
  if(valid)box.append(row('公表元',(r.sources??[]).join(' / ')));
  card.append(box);
 }
 card.append(row('結果取得更新',jst(b?.updated_jst)),el('p','銀行公表結果。みずほ公式との直接照合は別管理。予想数字ではありません。','muted'));return card;
}
function render(){
 const a=view.audit,c=view.captures,p=a?.physical?.counts??{},last=c?.last_run,summary=$('summary');summary.replaceChildren();
 const stamps=add(el('div',null,'panel'),el('span','N3 80%　/　N4 20%','pill'),el('p','監査：'+jst(a?.finished_jst),'statusline'),el('p','画像：'+jst(last?.finished_utc),'statusline'));
 add(summary,healthCard(),stamps,add(el('div',null,'grid'),metric('履歴データ',count(a?.history_pairs),'対象 2493回'),metric('保存画像',count(galleryItems().length),'統合デコード '+count(view.integrated?.decode_ok)),metric('履歴欠測',count(a?.history_missing),'公式未照合とは別'),metric('同期原因の証拠',a?count((p['3']?.cause_evidence??0)+(p['4']?.cause_evidence??0)):'未確認','物理実証のみ')));
 const verify=panel('公式照合・移管状況');add(verify,row('N3 公式一致',count(a?.official_matched?.['3'])+' / 2493'),row('N4 公式一致',count(a?.official_matched?.['4'])+' / 2493'),row('最新二次情報 N3',count(a?.secondary_latest?.latest?.['3'])),row('最新二次情報 N4',count(a?.secondary_latest?.latest?.['4'])),row('V23原本',view.integrated?.decode_ok>0?'画像・DB統合済み':a?.v23_original_recovered===true?'回収済み':'未確認'));
 for(const x of a?.attempts??[])verify.append(el('p',(x.name??'取得')+'：'+(x.status??'未確認')+' '+(x.error??x.reason??''),'warn'));
 for(const x of last?.attempts??[])verify.append(el('p','映像 第'+x.draw+'回：'+(x.status??'未確認')+' ／ '+count(x.saved)+'枚 '+(x.error??''),'muted'));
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
function renderForecast(){
 const root=$('forecast');root.replaceChildren(el('h2','研究予想'));const p=view.predictions;
 root.append(el('p','GitHub保存済みの研究候補。購入推奨ではなく、予測優位性は未実証です。','muted'));
 if(!p){root.append(el('p','予想データ未取得。更新を押してください。','warn'));return}
 const current=p.current,rec=p.recommendation,original=current?.forecast,f=rec?.forecast?.draw===original?.draw?rec.forecast:original;
 const status=({frozen_pre_draw:'抽せん前固定',awaiting_result:'結果待ち',historical:'過去の固定候補',waiting_for_data:'データ待ち'})[p.status]??'未確認';
 root.append(row('更新時刻',jst(p.updated_jst)),row('学習用最新回',count(p.latest_complete_draw)),row('状態',status));
 if(p.reason)root.append(el('p','新規生成保留：'+p.reason,'warn'));
 if(f){
 const card=panel('第'+f.draw+'回');card.append(row('固定時刻',jst(f.generated_jst)),row('抽せん日（予定）',f.draw_date_estimate??'未確認'),row('初回固定締切',jst(original?.cutoff_jst)),row('更新締切',jst(rec?.lock_jst??f.cutoff_jst)),row('改訂回数',count(rec?.revision_count??0)),row('学習回数',count(f.training_draws)),el('p',f.model??'モデル未確認','muted'),el('p','物理観測未反映。正式採用モデルによる改訂のみ、元の候補は保存します。','muted'));
 const active=f.draw>p.latest_complete_draw&&Date.now()<Date.parse(rec?.lock_jst??f.cutoff_jst);
 card.append(el('p',active?'抽せん前の研究候補':'過去候補／結果待ち（最新予想として扱わない）',active?'accent':'warn'));
 const grid=el('div',null,'grid');for(const g of ['3','4']){const game=f.games?.[g],res=current.results?.[g],box=panel('N'+g);for(const [i,n] of (game?.candidates??[]).entries())box.append(row(String(i+1).padStart(2,'0'),n));if(!game?.candidates?.length)box.append(el('p','候補未確認','muted'));if(res?.actual)box.append(row('当せん番号',res.actual),row('表示候補の照合',game?.candidates?.includes(res.actual)?'一致':'不一致'),row('結果の区分',res.status==='official_scored'?'公式・銀行公表で照合':'暫定／事後'));else box.append(el('p',res?.status==='conflict'?'結果に不一致あり':'結果未取得','muted'));grid.append(box)}card.append(grid);if(rec){card.append(row('改訂判定',({legacy_fixed_protected:'既存固定候補を保護',no_new_formally_promoted_candidate:'正式採用モデルの変更なし',revised_by_formal_promotion:'正式採用モデルで改訂',publication_margin_or_locked:'締切・公開余裕時間',history_or_result_conflict:'結果取得済み／矛盾',stale_or_suspended_policy:'研究方針未更新／停止'})[rec.reason]??rec.reason??'未確認'));const detail=el('details');detail.append(el('summary','改訂履歴・初回候補'));for(const g of ['3','4'])detail.append(el('p','初回 N'+g+'：'+(original?.games?.[g]?.candidates??[]).join(' ')));for(const x of rec.revision_history??[])detail.append(row('改訂 '+x.sequence,jst(x.generated_jst)),el('p',Object.entries(x.changes??{}).map(([g,v])=>'N'+g+' '+v.new_model).join(' ／ ')));card.append(detail)}root.append(card);
 }else root.append(el('p','固定済み候補はありません。','warn'));
 const stats=panel('初回固定候補の検証（改訂と分離）');for(const g of ['3','4']){const s=p.prospective_stats?.[g];stats.append(row('N'+g+' 照合済み',count(s?.official_scored)+'回'),row('N'+g+' 10候補一致率',s?.official_scored>0?(100*s.hit10/s.official_scored).toFixed(2)+'%':'未評価'),row('N'+g+' 暫定照合',count(s?.provisional_scored)+'回'))}root.append(stats);
 const history=panel('保存済み予想履歴（直近30回）');for(const h of [...(p.history??[])].reverse()){const d=h.forecast?.draw;if(!Number.isInteger(d))continue;const detail=el('details');detail.append(el('summary','第'+d+'回 '+jst(h.forecast?.generated_jst)));for(const g of ['3','4']){detail.append(el('p','N'+g+'：'+(h.forecast?.games?.[g]?.candidates??[]).join(' ')));const r=h.results?.[g];if(r?.actual)detail.append(el('p','結果 '+r.actual+' ／ '+r.status,'muted'))}history.append(detail)}root.append(history);
}
function renderRuns(){const root=$('runs');root.replaceChildren();for(const r of view.runs?.workflow_runs??[]){const card=el('div',null,'run');const status=r.status==='completed'?(r.conclusion??'未確定'):r.status;card.append(el('strong',r.name),el('p',status,status==='success'?'accent':'warn'),el('small',jst(r.updated_at)));if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(r.html_url??''))card.append(el('br'),link('GitHubの実行ログ',r.html_url));root.append(card)}if(!root.childNodes.length)root.append(el('p','実行履歴未取得','muted'))}
$('connectForm').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const repo=$('repo').value.trim(),token=$('token').value.trim();if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!token){$('status').textContent='入力内容を確認してください';return}const s={repo,token};setBusy(true);$('status').textContent='接続確認中…';try{await file(s,'state/latest.json');session=s;$('token').value='';showConnected(true)}catch(e){$('status').textContent=e.message;return}finally{setBusy(false)}await refresh()});
$('refresh').addEventListener('click',refresh);$('disconnect').addEventListener('click',()=>{session=null;epoch++;busy=false;view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,physicalV3:null,integrated:null,bank:null,errors:[]};if($('detail').open)$('detail').close();$('token').value='';render();showConnected(false);$('status').textContent='接続解除済み'});
$('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b)return;document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!==b.dataset.tab);document.querySelectorAll('nav button').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));window.scrollTo(0,0)});
$('drawFilter').addEventListener('change',()=>{limit=24;renderImages()});$('sourceFilter').addEventListener('change',()=>{limit=24;renderImages()});$('more').addEventListener('click',()=>{limit+=24;renderImages()});$('close').addEventListener('click',()=>$('detail').close());$('detail').addEventListener('close',()=>{epoch++;if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session)refresh()});
// Refresh while the authenticated app remains visible, never in the background.
setInterval(()=>{if(!document.hidden&&session)refresh()},300000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
