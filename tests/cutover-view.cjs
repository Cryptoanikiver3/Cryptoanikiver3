'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto');
const js=fs.readFileSync('docs/app.js','utf8');
const ref='a'.repeat(40),commit='b'.repeat(40), id='1796400603742016702';
let dir='manual-'+id, bad=false, stale=false;
const repo={repo:'Cryptoanikiver3/numbers-research'};
const files=['latest.json','engine_latest.json','autonomous_admission_latest.json','predictions.json'];
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=Object.fromEntries(files.map(n=>[n,JSON.stringify({run_id:id})]));
const digests=Object.fromEntries(files.map(n=>['state/'+n,hash(bytes[n])]));
const receipt={run_id:id,attempt:'1',trigger:'offline_rehearsal',gate:'offline_only',source_sha:commit,
 checkout_sha:commit,pipeline:'degraded',same_run_all_checkpoints:true,checkpoint_sha256:digests,
 stages:{physical:'unknown',independent:'unknown',shadow:'unknown'}};
bytes['receipt.json']=JSON.stringify(receipt);
function manifest(){return {source_sha:commit,run_id:id,scheduled_slot:dir.startsWith('manual-')?'manual-cutover-check':dir,
 scope:'cutover_isolated_pilot_only',production_saved:stale,native_continuity_credit:false,new_actions_launched:0,
 seconds:5.107,fresh_banks:true,pipeline:'degraded',bank_summary:{updated_jst:'2026-12-05T01:10:08+09:00'},
 receipt_sha256:hash(bytes['receipt.json']),checkpoint_sha256:digests}}
const c=vm.createContext({TextDecoder,crypto:webcrypto,view:{},
 request:async (_s,p,raw)=>{assert.ok(p.endsWith('?ref='+ref)); if(!raw)return [{name:'../bad',type:'dir'},{name:dir,type:'dir'}];
 const n=p.split('/').at(-1).split('?')[0]; assert.ok(Object.hasOwn(bytes,n));
 return new TextEncoder().encode(bytes[n]+(bad&&n==='latest.json'?' ':'')).buffer;},
 file:async(_s,p,r)=>{assert.equal(r,ref);assert.equal(p,'state/core_cutover/pilot/'+dir+'/manifest.json');return manifest();}});
vm.runInContext(js.slice(js.indexOf('const CUTOVER_DIR'),js.indexOf('function captureInventory'))+
 ';globalThis.out={pilotDirectory,readCutoverPilot,productionRoute}',c);
(async()=>{
 const a=c.out;
 assert.equal(a.pilotDirectory([{type:'dir',name:'manual-'+id},{type:'dir',name:'20261205T0134JST'}]),'20261205T0134JST');
 assert.equal(a.pilotDirectory([{type:'file',name:'20261205T0134JST'},{type:'dir',name:'../bad'}]),null);
 assert.equal((await a.readCutoverPilot(repo,ref)).manual,true);
 assert.equal(a.productionRoute({run_id:'7'},{run_id:'7',record_type:'run_receipt',trigger:'push'}),'単発の代替起動');
 assert.equal(a.productionRoute({run_id:'8'},{run_id:'7',record_type:'run_receipt',trigger:'push'}),'保存と照合を確認できません');
 bad=true;await assert.rejects(a.readCutoverPilot(repo,ref),/SHA-256/);bad=false;
 stale=true;await assert.rejects(a.readCutoverPilot(repo,ref),/同一性/);stale=false;
 dir='20261205T0134JST';await assert.rejects(a.readCutoverPilot(repo,ref),/定時枠/);
 dir='20261205T0109JST';assert.equal((await a.readCutoverPilot(repo,ref)).manual,false);
 if(process.argv[2]){
  const actual=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  dir='manual-'+actual.manifest.run_id;
  Object.assign(bytes,actual.files);
  c.file=async(_s,p,r)=>{assert.equal(r,ref);return actual.manifest;};
  assert.equal((await a.readCutoverPilot(repo,ref)).seconds,5.107);
 }
 console.log('PASS: separate production and pilot, fixed-SHA readback and wrong-window refusal');
})().catch(e=>{console.error(e);process.exitCode=1});
