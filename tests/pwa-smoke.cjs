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
 'state/engine_latest.json':{version:'pdca-v2',games:{'3':{active_model:'v12_mix',challenger_model:'trans100',n:0,required:200,decision:'collecting'}}},
 'state/predictions.json':{status:'historical',current:{forecast,results:{'3':{status:'official_scored',actual:'012',hit10:true}}},history:[{forecast,results:{}}],prospective_stats:{'3':{official_scored:1,hit10:1},'4':{official_scored:0,hit10:0}}},
 'state/latest.json':{finished_jst:'2026-01-01T01:00:00+09:00',history_pairs:3,history_missing:0,verified_reacquired_images:1,official_matched:{'3':1,'4':1},physical:{counts:{'3':{cause_evidence:0,physically_qualified_pairs:0},'4':{cause_evidence:0,physically_qualified_pairs:0}}}},
 'physical/captures/index.json':{images:[{draw:1234,path:'physical/captures/demo.png',sha256:sha}],last_run:{finished_utc:'2025-12-31T16:00:00Z'}},
 'reports/full-history-validation-2026-12-02.json':{metrics:['N3 mix n 500 board rate [0.10, 0.11, 0.12] top10 0.01 loss 6.9']}
 };
 await page.route('https://api.github.com/**',async route=>{
 const u=new URL(route.request().url());assert.equal(route.request().method(),'GET');assert.equal(route.request().headers().authorization,'Bearer synthetic-test-only');
 const p=u.pathname.split('/contents/')[1];const headers={'Access-Control-Allow-Origin':'*'};
 if(p==='physical/captures/demo.png')return route.fulfill({status:200,headers,body:image,contentType:'image/png'});
 if(u.pathname.endsWith('/actions/runs'))return route.fulfill({status:200,headers,json:{workflow_runs:[{name:'Test workflow',status:'completed',conclusion:'success',updated_at:'2026-01-01T00:00:00Z',html_url:'https://github.com/example/repo/actions/runs/1'}]}});
 if(fixture[p])return route.fulfill({status:200,headers,json:fixture[p]});
 return route.fulfill({status:404,headers});
 });
 await page.goto('http://127.0.0.1:8765/');
 await page.locator('#repo').fill('example/repo');await page.locator('#token').fill('synthetic-test-only');await page.getByRole('button',{name:'接続する'}).click();
 await page.locator('#summary .metric').first().waitFor();assert.match(await page.locator('#summary').innerText(),/履歴データ/);
 await page.locator('[data-tab=predictions]').click();assert.match(await page.locator('#forecast').innerText(),/第1235回/);assert.match(await page.locator('#forecast').innerText(),/0012/);assert.match(await page.locator('#forecast').innerText(),/100.00%/);
 await page.locator('[data-tab=gallery]').click();assert.match(await page.locator('#visionSummary').innerText(),/盤面照合候補/);await page.locator('.imageRow').first().click();await page.getByText('SHA-256一致',{exact:true}).waitFor();
 await page.locator('#close').click();await page.locator('[data-tab=stats]').click();assert.match(await page.locator('#statistics').innerText(),/10.0%/);assert.match(await page.locator('#statistics').innerText(),/pdca-v2/);
 await page.locator('[data-tab=logs]').click();await page.getByText('Test workflow',{exact:true}).waitFor();
 await page.locator('[data-tab=settings]').click();await page.locator('#disconnect').click();await page.locator('#login').waitFor();
 assert.equal(await page.locator('#token').inputValue(),'');assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);
 console.log('PASS: mobile layout, read-only mock connection, image SHA-256, stats, Actions, disconnect, no web storage');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
