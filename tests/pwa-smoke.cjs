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
 if(fixture[p])return route.fulfill({status:200,headers,json:fixture[p]});
 return route.fulfill({status:404,headers});
 });
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#repo').fill('example/repo');await page.locator('#token').fill('synthetic-test-only');await page.getByRole('button',{name:'接続する'}).click();
 await page.locator('#summary .metric').first().waitFor();assert.match(await page.locator('#summary').innerText(),/履歴データ/);assert.match(await page.locator('#summary').innerText(),/PDCA-v3 Autonomous/);assert.match(await page.locator('#summary').innerText(),/第1世代/);assert.match(await page.locator('#summary').innerText(),/未評価/);
 await page.locator('[data-tab=predictions]').click();assert.match(await page.locator('#forecast').innerText(),/第1235回/);assert.match(await page.locator('#forecast').innerText(),/0012/);assert.match(await page.locator('#forecast').innerText(),/999/);assert.match(await page.locator('#forecast').innerText(),/更新締切/);assert.match(await page.locator('#forecast').innerText(),/100.00%/);
 await page.locator('[data-tab=gallery]').click();
 await page.getByRole('link',{name:'公式ライブ中継・最新の録画を開く'}).waitFor();
 await page.locator('#opticalDesk summary').click();
 await page.locator('#motionRun').click();
 await page.getByText('停止した動画で範囲を設定してください。',{exact:true}).waitFor();
 assert.equal(await page.locator('#officialVideo a').first().getAttribute('href'),'https://www.takarakuji-dream.jp/takarakuji/');
 assert.equal(await page.locator('#officialVideo a').first().getAttribute('rel'),'noopener noreferrer');
 await page.locator('#videoFile').setInputFiles({name:'synthetic.webm',mimeType:'video/webm',buffer:Buffer.from('GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAWWEU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggWA7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDNEiYhAn0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WItE5am/ZYPrKcgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QC+vCA4JCwgUC6gUCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYxLjcuMTAzc3PWY8CLY8WItE5am/ZYPrJnyKFFo4dFTkNPREVSRIeUTGF2YzYxLjE5LjEwMSBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAyLjAwMDAwMDAwMAAfQ7Z1Q9fngQCjqoEAAIDwAgCdASpAAEAAAEcIhYWIhYSIAgIABnA8QmAKsiD3MAD+/6tQgKOWgQAyANEBAAUQrAAYABhYL/QACI6AAKOWgQBkANEBAAUQrAAYABhYL/QACI6AAKOWgQCWANEBAAUQrAAYABhYL/QACI6AAKOWgQDIANEBAAUQrAAYABhYL/QACI6AAKOWgQD6ANEBAAUQrAAYABhYL/QACI6AAKOWgQEsANEBAAUQrAAYABhYL/QACI6AAKOWgQFeANEBAAUQEBRgAGFgv9AAIjoAAKOWgQGQANEBAAUQrAAYABhYL/QACI6AAKOWgQHCANEBAAUQrAAYABhYL/QACI6AAKOWgQH0ANEBAAUQrAAYABhYL/QACI6AAKOWgQImANEBAAUQrAAYABhYL/QACI6AAKOWgQJYANEBAAUQrAAYABhYL/QACI6AAKOWgQKKANEBAAUQrAAYABhYL/QACI6AAKOWgQK8ANEBAAUQrAAYABhYL/QACI6AAKOWgQLuANEBAAUQrAAYABhYL/QACI6AAKOWgQMgANEBAAUQrAAYABhYL/QACI6AAKOWgQNSANEBAAUQrAAYABhYL/QACI6AAKOWgQOEANEBAAUQEBRgAGFgv9AAIjoAAKOWgQO2ANEBAAUQrAAYABhYL/QACI6AAKOWgQPoANEBAAUQrAAYABhYL/QACI6AAKOWgQQaANEBAAUQrAAYABhYL/QACI6AAKOWgQRMANEBAAUQrAAYABhYL/QACI6AAKOWgQR+ANEBAAUQrAAYABhYL/QACI6AAKOWgQSwANEBAAUQrAAYABhYL/QACI6AAKOWgQTiANEBAAUQrAAYABhYL/QACI6AAKOWgQUUANEBAAUQrAAYABhYL/QACI6AAKOWgQVGANEBAAUQrAAYABhYL/QACI6AAKOWgQV4ANEBAAUQrAAYABhYL/QACI6AAKOWgQWqANEBAAUQEBRgAGFgv9AAIjoAAKOWgQXcANEBAAUQrAAYABhYL/QACI6AAKOWgQYOANEBAAUQrAAYABhYL/QACI6AAKOWgQZAANEBAAUQrAAYABhYL/QACI6AAKOWgQZyANEBAAUQrAAYABhYL/QACI6AAKOWgQakANEBAAUQrAAYABhYL/QACI6AAKOWgQbWANEBAAUQrAAYABhYL/QACI6AAKOWgQcIANEBAAUQrAAYABhYL/QACI6AAKOWgQc6ANEBAAUQrAAYABhYL/QACI6AAKOWgQdsANEBAAUQrAAYABhYL/QACI6AAKOWgQeeANEBAAUQrAAYABhYL/QACI6AABxTu2uRu4+zgQC3iveBAfGCAaPwgQM=','base64')});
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
 await page.locator('#videoClear').click();assert.equal(await page.locator('#researchVideo').getAttribute('src'),null);
 assert.match(await page.locator('#visionSummary').innerText(),/盤面照合候補/);await page.locator('.imageRow').first().click();await page.getByText('SHA-256一致',{exact:true}).waitFor();
 await page.locator('#close').click();await page.locator('#sourceFilter').selectOption('railway_v23');assert.equal(await page.locator('.imageRow').count(),1);assert.match(await page.locator('.imageRow').innerText(),/旧V23/);await page.locator('[data-tab=stats]').click();assert.match(await page.locator('#statistics').innerText(),/10.0%/);assert.match(await page.locator('#statistics').innerText(),/pdca-v3-autonomous/);assert.match(await page.locator('#statistics').innerText(),/20 \/ 200回/);assert.match(await page.locator('#statistics').innerText(),/5.00%/);assert.match(await page.locator('#statistics').innerText(),/N3第一目標10%/);assert.match(await page.locator('#statistics').innerText(),/物理予測適格/);
 await page.locator('[data-tab=logs]').click();await page.getByText('Test workflow',{exact:true}).waitFor();
 await page.locator('[data-tab=settings]').click();await page.locator('#disconnect').click();await page.locator('#login').waitFor();
 assert.equal(await page.locator('#token').inputValue(),'');assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 console.log('PASS: mobile layout, read-only mock connection, image SHA-256, stats, Actions, disconnect, no web storage');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
