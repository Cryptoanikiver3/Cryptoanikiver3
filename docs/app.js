'use strict';
const $=id=>document.getElementById(id);
let session=null,busy=false,epoch=0,view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,errors:[]},limit=24,imageURL=null;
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
 const jobs=[['audit',file(s,'state/latest.json')],['captures',file(s,'physical/captures/index.json')],['validation',file(s,'reports/full-history-validation-2026-12-02.json')],['runs',request(s,'actions/runs?per_page=25')],['predictions',file(s,'state/predictions.json')],['engine',file(s,'state/engine_latest.json')],['vision',file(s,'physical/vision/latest.json')]];
 try{
 const results=await Promise.allSettled(jobs.map(x=>x[1]));
 if(!validSession(s))return;
 view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,errors:[]};
 results.forEach((r,i)=>{const k=jobs[i][0];if(r.status==='fulfilled')view[k]=r.value;else view.errors.push(k+'：'+String(r.reason?.message??'取得失敗'))});
 $('status').textContent='最終取得 '+jst(new Date().toISOString())+(view.errors.length?' ／ 一部未取得':'');
 $('connectedRepo').textContent=s.repo;render();
 }finally{if(validSession(s))setBusy(false)}
}
function render(){
 const a=view.audit,c=view.captures,p=a?.physical?.counts??{},last=c?.last_run,summary=$('summary');summary.replaceChildren();
 const stamps=add(el('div',null,'panel'),el('span','N3 80%　/　N4 20%','pill'),el('p','監査：'+jst(a?.finished_jst),'statusline'),el('p','画像：'+jst(last?.finished_utc),'statusline'));
 add(summary,stamps,add(el('div',null,'grid'),metric('履歴データ',count(a?.history_pairs),'対象 2493回'),metric('保存画像',count(c?.images?.length),'監査済み '+count(a?.verified_reacquired_images)),metric('履歴欠測',count(a?.history_missing),'公式未照合とは別'),metric('同期原因の証拠',a?count((p['3']?.cause_evidence??0)+(p['4']?.cause_evidence??0)):'未確認','物理実証のみ')));
 const verify=panel('公式照合・移管状況');add(verify,row('N3 公式一致',count(a?.official_matched?.['3'])+' / 2493'),row('N4 公式一致',count(a?.official_matched?.['4'])+' / 2493'),row('最新二次情報 N3',count(a?.secondary_latest?.latest?.['3'])),row('最新二次情報 N4',count(a?.secondary_latest?.latest?.['4'])),row('V23原本',a?.v23_original_recovered===true?'回収済み':a?'未回収':'未確認'));
 for(const x of a?.attempts??[])verify.append(el('p',(x.name??'取得')+'：'+(x.status??'未確認')+' '+(x.error??x.reason??''),'warn'));
 for(const x of last?.attempts??[])verify.append(el('p','映像 第'+x.draw+'回：'+(x.status??'未確認')+' ／ '+count(x.saved)+'枚 '+(x.error??''),'muted'));
 for(const e of view.errors)verify.append(el('p',e,'warn'));summary.append(verify);
 const physical=$('physical');physical.replaceChildren(el('h2','物理観測'));
 for(const g of ['3','4']){const x=p[g]??{},card=panel('N'+g);for(const [label,key] of [['全盤通過候補','all_board_candidates'],['連続観測候補','continuous_candidates'],['物理適格','physically_qualified_pairs'],['同期原因の証拠','cause_evidence'],['要再確認','recheck']])card.append(row(label,count(x[key])));physical.append(card)}
 physical.append(el('p','画像の保存は観測候補であり、同期原因や予測優位性の実証ではありません。','muted'));
 const filter=$('drawFilter'),old=filter.value;filter.replaceChildren(new Option('すべて',''));for(const d of [...new Set((c?.images??[]).map(x=>x.draw))].sort((a,b)=>b-a))filter.add(new Option('第'+d+'回',d));if([...filter.options].some(o=>o.value===old))filter.value=old;
 renderImages();renderStats();renderRuns();renderForecast();
}
function renderVision(){const root=$('visionSummary');if(!root)return;root.replaceChildren();const v=view.vision;const card=panel('画像認識・盤面位相');const c=v?.counts;card.append(row('解析時刻',jst(v?.updated_utc)),row('解析画像',count(c?.images)),row('全景候補',count(c?.wide)),row('盤面照合候補',count(c?.template_candidates)),row('数字ラベル候補',count(c?.digit_labeled_candidates)),row('保留判定',count(c?.abstain)),row('端点位相比較',count(v?.endpoint_comparisons?.length)),row('物理適格',count(v?.physical_qualified)));const d=el('details');d.append(el('summary','直近の盤面照合候補'));for(const f of (v?.frames??[]).filter(x=>x.boards?.some(b=>b.status==='template_candidate')&&!x.is_reference).slice(0,8)){d.append(el('p','第'+f.draw+'回 '+Number(f.sample_seconds??0).toFixed(2)+'秒'));for(const b of f.boards.filter(x=>x.status==='template_candidate'))d.append(row('位置'+b.position+'／参照盤'+b.reference_disc,String(b.relative_clockwise_deg)+'°'))}card.append(d,el('p','候補は画像上の模様・相対角度。個体番号・校正済み角度・速度・抽せん段階は未確定。予想には未使用。','muted'));root.append(card)}
function renderImages(){renderVision();
 const images=$('images');images.replaceChildren();const all=[...(view.captures?.images??[])].filter(x=>!$('drawFilter').value||String(x.draw)===$('drawFilter').value).sort((a,b)=>b.draw-a.draw);
 if(!all.length)images.append(el('p',view.captures?'画像がありません。':'画像情報未取得。','muted'));
 for(const x of all.slice(0,limit)){const b=el('button',null,'imageRow');b.type='button';b.append(add(el('div'),el('strong','第'+x.draw+'回'),el('small',(x.game??'未分類')+' / '+(x.stage??'未分類'))),el('span','見る ›','accent'));b.addEventListener('click',()=>openImage(x));images.append(b)}
 $('more').hidden=all.length<=limit;
}
async function openImage(x){
 const s=session,id=++epoch;const detail=$('detail'),body=$('detailBody');$('detailTitle').textContent='第'+x.draw+'回';body.replaceChildren(el('p','取得・ハッシュ検査中…'));if(!detail.open)detail.showModal();
 try{
 if(!s||!/^physical\/captures\/[A-Za-z0-9_.-]+$/.test(x.path)||x.path.includes('..'))throw Error('画像パス不正');
 const raw=await request(s,'contents/'+x.path+'?ref=main',true);
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('');
 if(sha!==String(x.sha256).toLowerCase())throw Error('SHA-256不一致');
 if(!validSession(s)||epoch!==id||!detail.open)return;
 if(imageURL)URL.revokeObjectURL(imageURL);
 imageURL=URL.createObjectURL(new Blob([raw],{type:x.path.endsWith('.png')?'image/png':'image/jpeg'}));const img=el('img');img.src=imageURL;img.alt='抽せん観測候補画像';body.replaceChildren(img,el('p','SHA-256一致','accent'),el('p','保存画像・物理未認定','muted'));
 }catch(e){if(epoch===id&&detail.open)body.replaceChildren(el('p',e.message,'warn'))}
}
function renderStats(){
 const root=$('statistics');root.replaceChildren(el('h2','統計検証'));const v=view.validation;
 const eng=view.engine;const pdca=panel('自動モデル改善（PDCA）');pdca.append(row('バージョン',eng?.version??'未取得'),row('更新',jst(eng?.updated_jst)));for(const g of ['3','4']){const x=eng?.games?.[g],p=eng?.plan?.games?.[g];pdca.append(el('h3','N'+g),row('現行モデル',x?.active_model??'未確認'),row('検証候補',x?.challenger_model??'未確認'),row('公式事前照合',count(x?.n)+' / '+count(x?.required)),row('採用判定',({collecting:'検証中',retain:'現行維持',promote:'採用条件達成'})[x?.decision]??'未確認'));if(p?.development){const items=Object.entries(p.development).sort((a,b)=>a[1].loss-b[1].loss);const d=el('details');d.append(el('summary','過去1493回のモデル比較'));for(const [name,m] of items)d.append(row(name,Number(m.loss).toFixed(5)+' / '+(100*m.rate).toFixed(2)+'%'));pdca.append(d)}}pdca.append(el('p','過去比較は事後検証。独立した公式事前検証で優位性が確認されるまで現行モデルを維持します。','muted'));root.append(pdca);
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
 const current=p.current,f=current?.forecast;
 const status=({frozen_pre_draw:'抽せん前固定',awaiting_result:'結果待ち',historical:'過去の固定候補',waiting_for_data:'データ待ち'})[p.status]??'未確認';
 root.append(row('更新時刻',jst(p.updated_jst)),row('学習用最新回',count(p.latest_complete_draw)),row('状態',status));
 if(p.reason)root.append(el('p','新規生成保留：'+p.reason,'warn'));
 if(f){
 const card=panel('第'+f.draw+'回');card.append(row('固定時刻',jst(f.generated_jst)),row('抽せん日（予定）',f.draw_date_estimate??'未確認'),row('固定締切',jst(f.cutoff_jst)),row('学習回数',count(f.training_draws)),el('p',f.model??'モデル未確認','muted'),el('p','物理観測未反映・固定済み候補は上書きしません。','muted'));
 const active=p.status==='frozen_pre_draw'&&Date.now()<Date.parse(f.cutoff_jst);
 card.append(el('p',active?'抽せん前の研究候補':'過去候補／結果待ち（最新予想として扱わない）',active?'accent':'warn'));
 const grid=el('div',null,'grid');for(const g of ['3','4']){const game=f.games?.[g],res=current.results?.[g],box=panel('N'+g);for(const [i,n] of (game?.candidates??[]).entries())box.append(row(String(i+1).padStart(2,'0'),n));if(!game?.candidates?.length)box.append(el('p','候補未確認','muted'));if(res?.actual)box.append(row('当せん番号',res.actual),row('10候補照合',res.hit10===true?'一致':'不一致'),row('結果の区分',res.status==='official_scored'?'公式・銀行公表で照合':'暫定／事後'));else box.append(el('p',res?.status==='conflict'?'結果に不一致あり':'結果未取得','muted'));grid.append(box)}card.append(grid);root.append(card);
 }else root.append(el('p','固定済み候補はありません。','warn'));
 const stats=panel('抽せん前固定の検証');for(const g of ['3','4']){const s=p.prospective_stats?.[g];stats.append(row('N'+g+' 照合済み',count(s?.official_scored)+'回'),row('N'+g+' 10候補一致率',s?.official_scored>0?(100*s.hit10/s.official_scored).toFixed(2)+'%':'未評価'),row('N'+g+' 暫定照合',count(s?.provisional_scored)+'回'))}root.append(stats);
 const history=panel('保存済み予想履歴（直近30回）');for(const h of [...(p.history??[])].reverse()){const d=h.forecast?.draw;if(!Number.isInteger(d))continue;const detail=el('details');detail.append(el('summary','第'+d+'回 '+jst(h.forecast?.generated_jst)));for(const g of ['3','4']){detail.append(el('p','N'+g+'：'+(h.forecast?.games?.[g]?.candidates??[]).join(' ')));const r=h.results?.[g];if(r?.actual)detail.append(el('p','結果 '+r.actual+' ／ '+r.status,'muted'))}history.append(detail)}root.append(history);
}
function renderRuns(){const root=$('runs');root.replaceChildren();for(const r of view.runs?.workflow_runs??[]){const card=el('div',null,'run');const status=r.status==='completed'?(r.conclusion??'未確定'):r.status;card.append(el('strong',r.name),el('p',status,status==='success'?'accent':'warn'),el('small',jst(r.updated_at)));if(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/actions\/runs\/\d+$/.test(r.html_url??''))card.append(el('br'),link('GitHubの実行ログ',r.html_url));root.append(card)}if(!root.childNodes.length)root.append(el('p','実行履歴未取得','muted'))}
$('connectForm').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const repo=$('repo').value.trim(),token=$('token').value.trim();if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)||!token){$('status').textContent='入力内容を確認してください';return}const s={repo,token};setBusy(true);$('status').textContent='接続確認中…';try{await file(s,'state/latest.json');session=s;$('token').value='';showConnected(true)}catch(e){$('status').textContent=e.message;return}finally{setBusy(false)}await refresh()});
$('refresh').addEventListener('click',refresh);$('disconnect').addEventListener('click',()=>{session=null;epoch++;busy=false;view={audit:null,captures:null,validation:null,runs:null,predictions:null,engine:null,vision:null,errors:[]};if($('detail').open)$('detail').close();$('token').value='';render();showConnected(false);$('status').textContent='接続解除済み'});
$('nav').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b)return;document.querySelectorAll('.screen').forEach(s=>s.hidden=s.id!==b.dataset.tab);document.querySelectorAll('nav button').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));window.scrollTo(0,0)});
$('drawFilter').addEventListener('change',()=>{limit=24;renderImages()});$('more').addEventListener('click',()=>{limit+=24;renderImages()});$('close').addEventListener('click',()=>$('detail').close());$('detail').addEventListener('close',()=>{epoch++;if(imageURL){URL.revokeObjectURL(imageURL);imageURL=null}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session)refresh()});
// Refresh while the authenticated app remains visible, never in the background.
setInterval(()=>{if(!document.hidden&&session)refresh()},300000);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
