const {chromium}=require('playwright');
const {createHash}=require('node:crypto');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const image=fs.readFileSync('docs/icon-180.png');
 const sha=createHash('sha256').update(image).digest('hex');
 const forecast={draw:1235,generated_jst:'2026-01-01T01:00:00+09:00',cutoff_jst:'2026-01-01T17:30:00+09:00',training_draws:3,games:{'3':{candidates:['012','123']},'4':{candidates:['0012','1234']}}};
 const sideStamp='2026-01-01T20:03:00+09:00', rPath='state/bank_publication/receipts/1235-3.json';
 const rr={version:'n-bank-publication-receipt-v1',scope:'publication_only_not_pdca_save_or_scoring',draw:1235,game:3,date:'2026-01-01',digits:'034',observed_jst:sideStamp,evidence:['rakuten','paypay'].map(source=>({source,url:source==='rakuten'?'https://takarakuji.rakuten.co.jp/backnumber/bank/numbers3/':'https://www.japannetbank.co.jp/lottery/co/numbers3jnb.csv',draw:1235,game:3,date:'2026-01-01',digits:'034',raw_sha256:'1'.repeat(64),fetched_jst:sideStamp}))};
 const rrRaw=JSON.stringify(rr);
 const index={version:'n-bank-publication-index-v1',entries:{3:{draw:1235,date:'2026-01-01',path:rPath,sha256:createHash('sha256').update(rrRaw).digest('hex')}}};
 const fixture={
 'physical/vision/latest.json':{version:'vision-v1',counts:{images:48,wide:20,template_candidates:50,digit_labeled_candidates:5,abstain:90},physical_qualified:0,endpoint_comparisons:[],frames:[]},
 'state/engine_latest.json':{version:'pdca-v3-autonomous',updated_jst:new Date().toISOString(),policy_valid:true,games:{'3':{generation:1,active_model:'v12_mix',challenger_model:'v3:lag3:50:0.05',challenger_spec:{family:'lag3',window:50,weight:.05},n:0,required:200,decision:'collecting',challenger:{rate:null,hits:0,loss:null,board_rate:[]},challenger_ci95:[null,null],plan:{candidate_ranking:[{spec:{family:'lag3',window:50,weight:.05},mean_loss:6.90}],folds:[[6000,6059]]}},'4':{generation:2,active_model:'v12_mix',challenger_model:'v3:cross:50:0.15',n:20,required:200,decision:'collecting',challenger:{rate:.05,hits:1,loss:9.2,board_rate:[.1,.2,.1,.1]},challenger_ci95:[.001,.25]}}},
 'state/physical_v3_latest.json':{predictive_eligible:0,hypotheses:[{id:'P4',status:'blocked',need:'verified stop'}],quality:{review_queue:{'3':[{}],'4':[]},counts:{low_contrast:1}}},
 'physical/vision/unified_image_content_audit.json':{total:2,decode_ok:2,decode_fail:0,rows:[{source:'railway_v23',draw:1233,game:3,decode_ok:true,sha256:'a'.repeat(64),path:'archive/railway_recovered/v23-20261202/images/'+'a'.repeat(64)+'.jpg'}]},
 'state/predictions.json':{status:'historical',recommendation:{forecast:{...forecast,sequence:1,games:{...forecast.games,'3':{candidates:['999','123']}}},lock_jst:'2026-01-01T18:10:00+09:00',revision_count:1,reason:'revised_by_formal_promotion',revision_history:[]},current:{forecast,results:{'3':{status:'official_scored',actual:'012',hit10:true}}},history:[{forecast,results:{}}],prospective_stats:{'3':{official_scored:1,hit10:1},'4':{official_scored:0,hit10:0}}},
 'state/latest.json':{finished_jst:'2026-01-01T01:00:00+09:00',history_pairs:3,history_missing:0,verified_reacquired_images:1,official_matched:{'3':1,'4':1},physical:{counts:{'3':{cause_evidence:0,physically_qualified_pairs:0},'4':{cause_evidence:0,physically_qualified_pairs:0}}}},
 'physical/captures/index.json':{images:[{draw:1234,path:'physical/captures/demo.png',sha256:sha}],last_run:{finished_utc:'2025-12-31T16:00:00Z'}},
 'reports/full-history-validation-2026-12-02.json':{metrics:['N3 mix n 500 board rate [0.10, 0.11, 0.12] top10 0.01 loss 6.9']}
 };
 await page.route('https://api.github.com/**',async route=>{
 const u=new URL(route.request().url());assert.equal(route.request().method(),'GET');assert.equal(route.request().headers().authorization,'Bearer synthetic-test-only');
 const p=u.pathname.split('/contents/')[1];const headers={'Access-Control-Allow-Origin':'*'};
 if(u.pathname.endsWith('/git/ref/heads/main'))return route.fulfill({status:200,headers,json:{object:{sha:'b'.repeat(40)}}});
 if(['state/latest.json','state/bank_ledger.json','physical/captures/index.json','state/pdca_audit/latest.json','state/engine_latest.json'].includes(p))assert.equal(u.searchParams.get('ref'),'b'.repeat(40));
 if(p==='physical/captures/demo.png')return route.fulfill({status:200,headers,body:image,contentType:'image/png'});
 if(u.pathname.endsWith('/actions/runs'))return route.fulfill({status:200,headers,json:{workflow_runs:[{name:'Test workflow',status:'completed',conclusion:'success',updated_at:'2026-01-01T00:00:00Z',html_url:'https://github.com/example/repo/actions/runs/1'}]}});
 if(p==='state/bank_publication/latest.json'||p===rPath){
   assert.equal(u.searchParams.get('ref'),'b'.repeat(40));
   return route.fulfill({status:200,headers,body:p===rPath?rrRaw:JSON.stringify(index),contentType:'application/json'});
 }
 if(fixture[p])return route.fulfill({status:200,headers,json:fixture[p]});
 return route.fulfill({status:404,headers});
 });
 await page.clock.setFixedTime(new Date('2026-01-01T21:00:00+09:00'));
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#repo').fill('example/repo');await page.locator('#token').fill('synthetic-test-only');await page.getByRole('button',{name:'接続する'}).click();
 await page.locator('#summary .metric').first().waitFor();assert.match(await page.locator('#summary').innerText(),/履歴データ/);assert.match(await page.locator('#summary').innerText(),/034/);assert.match(await page.locator('#summary').innerText(),/楽天・PayPay一致／先行反映/);assert.match(await page.locator('#summary').innerText(),/研究本体の保存・採点・予想更新とは別/);assert.match(await page.locator('#summary').innerText(),/PDCA-v3 Autonomous/);assert.match(await page.locator('#summary').innerText(),/第1世代/);assert.match(await page.locator('#summary').innerText(),/未評価/);
 const n3=page.locator('[data-bank-game="3"]');
 const n4=page.locator('[data-bank-game="4"]');
 assert.equal(await n3.locator('strong').first().innerText(),'034');
 assert.equal(await n4.locator('strong').first().innerText(),'当日未確認');
 await page.clock.setFixedTime(new Date('2026-01-02T00:00:01+09:00'));
 await n3.getByText('当日未確認',{exact:true}).waitFor();
 assert.match(await n3.innerText(),/過去の両行一致記録[\s\S]*034/);
 await page.clock.setFixedTime(new Date('2026-01-01T21:00:00+09:00'));
 await page.locator('[data-tab=predictions]').click();assert.match(await page.locator('#forecast').innerText(),/第1235回/);assert.match(await page.locator('#forecast').innerText(),/0012/);assert.match(await page.locator('#forecast').innerText(),/999/);assert.match(await page.locator('#forecast').innerText(),/更新締切/);assert.match(await page.locator('#forecast').innerText(),/100.00%/);
 await page.locator('[data-tab=gallery]').click();
 await page.getByRole('link',{name:'公式ライブ中継・最新の録画を開く'}).waitFor();
 await page.locator('#opticalDesk summary').click();
 await page.locator('#motionRun').click();
 await page.getByText('停止した動画で範囲を設定してください。',{exact:true}).waitFor();
 assert.equal(await page.locator('#officialVideo a').first().getAttribute('href'),'https://www.takarakuji-dream.jp/takarakuji/');
 assert.equal(await page.locator('#officialVideo a').first().getAttribute('rel'),'noopener noreferrer');
 await page.locator('#videoFile').setInputFiles({name:'synthetic.webm',mimeType:'video/webm',buffer:Buffer.from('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','base64')});
 await page.getByText('動画を読み込みました。停止してから記録してください。',{exact:true}).waitFor();
 await page.locator('#videoStage').selectOption('main');
 await page.locator('#videoLeft').fill('0');
 await page.locator('#videoPoint').click();
 assert.match(await page.locator('#videoPoints').innerText(),/左・中・右 0・不明・不明/);
 await page.locator('#videoStart').click();
 await page.locator('#researchVideo').evaluate(e=>{e.currentTime=1;});
 for(let poll=0;poll<30;poll++){
  if(await page.locator('#researchVideo').evaluate(e=>e.readyState>=2&&!e.seeking))break;
  await new Promise(r=>setTimeout(r,50));
 }
 assert.equal(await page.locator('#researchVideo').evaluate(e=>e.readyState>=2&&!e.seeking),true);
 await page.locator('#videoEnd').click();
 await page.locator('#videoContinuity').check();
 await page.locator('#turnLeft').fill('1');
 await page.locator('#videoSpeed').click();
 assert.match(await page.locator('#videoMeasurement').innerText(),/左：[0-9.]+ rpm/);
 const dl=page.waitForEvent('download');
 await page.locator('#videoSave').click();
 const downloaded=await dl;
 const memo=JSON.parse(fs.readFileSync(await downloaded.path(),'utf8'));
 assert.equal(memo.scope,'after_draw_local_review_only');assert.equal(memo.points[0].apex[0],'0');assert.equal(memo.estimate.kind,'user_counted_unverified');assert.ok(Math.abs(memo.estimate.rpm[0]-60/memo.interval.seconds)<1e-9);
 await page.locator('#researchVideo').evaluate(e=>{e.currentTime=0;});
 for(let poll=0;poll<30;poll++){
  if(await page.locator('#researchVideo').evaluate(e=>e.readyState>=2&&!e.seeking))break;
  await new Promise(r=>setTimeout(r,50));
 }
 assert.equal(await page.locator('#researchVideo').evaluate(e=>e.readyState>=2&&!e.seeking),true);
 await page.locator('#motionCalibrate').click();
 await page.locator('#motionArrow').click();
 const rect=await page.locator('#motionPreview').boundingBox();
 await page.locator('#motionPreview').click({position:{x:rect.width*.15,y:rect.height*.15}});
 await page.locator('#motionPreview').click({position:{x:rect.width*.55,y:rect.height*.55}});
 await page.locator('#motionReviewed').check();
 await page.locator('#motionLED').check();
 await page.locator('#motionRun').click();
 await page.getByText(/^取得 /).waitFor();
 const obsDownload=page.waitForEvent('download');
 await page.locator('#motionExport').click();
 const optics=JSON.parse(fs.readFileSync(await (await obsDownload).path(),'utf8'));
 assert.equal(optics.version,'n3-local-optical-v1');assert.ok(optics.observed_frames>=8);assert.equal(optics.rotation,null);assert.equal(optics.arrow_launch_verified,false);
 assert.equal(optics.audio.dart_launch_verified,false);
 assert.ok(optics.audio.transient_candidates.some(x=>x.media_seconds>.40&&x.media_seconds<.85),JSON.stringify(optics.audio));
 await page.locator('#videoClear').click();assert.equal(await page.locator('#researchVideo').getAttribute('src'),null);
 assert.match(await page.locator('#visionSummary').innerText(),/盤面照合候補/);await page.locator('.imageRow').first().click();await page.getByText('SHA-256一致',{exact:true}).waitFor();
 await page.locator('#close').click();await page.locator('#sourceFilter').selectOption('railway_v23');assert.equal(await page.locator('.imageRow').count(),1);assert.match(await page.locator('.imageRow').innerText(),/旧V23/);await page.locator('[data-tab=stats]').click();assert.match(await page.locator('#statistics').innerText(),/10.0%/);assert.match(await page.locator('#statistics').innerText(),/pdca-v3-autonomous/);assert.match(await page.locator('#statistics').innerText(),/20 \/ 200回/);assert.match(await page.locator('#statistics').innerText(),/5.00%/);assert.match(await page.locator('#statistics').innerText(),/N3第一目標10%/);assert.match(await page.locator('#statistics').innerText(),/物理予測適格/);
 await page.locator('[data-tab=logs]').click();await page.getByText('Test workflow',{exact:true}).waitFor();assert.match(await page.locator('#runs').innerText(),/新経路の本番反映[\s\S]*まだ確認できていません/);
 await page.locator('[data-tab=settings]').click();await page.locator('#disconnect').click();await page.locator('#login').waitFor();
 assert.equal(await page.locator('#token').inputValue(),'');assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 console.log('PASS: mobile layout, read-only mock connection, image SHA-256, stats, Actions, disconnect, no web storage');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
