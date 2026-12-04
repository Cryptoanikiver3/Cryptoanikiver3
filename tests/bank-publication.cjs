'use strict';const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{createHash,webcrypto}=require('node:crypto');
const js=fs.readFileSync('docs/app.js','utf8');
const path='state/bank_publication/receipts/7129-3.json', stamp='2026-12-04T20:56:19+09:00', now=Date.parse(stamp)+60000;
const evidence=(source,url)=>({source,url,draw:7129,game:3,date:'2026-12-04',digits:'034',raw_sha256:'a'.repeat(64),fetched_jst:stamp});
const r={version:'n-bank-publication-receipt-v1',scope:'publication_only_not_pdca_save_or_scoring',draw:7129,game:3,date:'2026-12-04',digits:'034',observed_jst:stamp,evidence:[evidence('rakuten','https://takarakuji.rakuten.co.jp/backnumber/bank/numbers3/'),evidence('paypay','https://www.japannetbank.co.jp/lottery/co/numbers3jnb.csv')]};
let raw=JSON.stringify(r),hash=createHash('sha256').update(raw).digest('hex');
const e={draw:7129,date:r.date,path,sha256:hash};
const ix={version:'n-bank-publication-index-v1',entries:{3:e}};
let ref='a'.repeat(40),receiptURL='';
const published=async (_s,p)=>{receiptURL=p;return new TextEncoder().encode(raw)};
const context=vm.createContext({TextDecoder,crypto:webcrypto,file:async (_s,p,h)=>{assert.equal(p,'state/bank_publication/latest.json');assert.equal(h,ref);return ix},request:published});
vm.runInContext(js.slice(js.indexOf('const BANK_PUB_DIR='),js.indexOf('function winningCard()'))+';globalThis.checked={readBankPublications,bankEvidenceValid,publishedBankChoice}',context);
const a=context.checked;
(async()=>{
 const x=await a.readBankPublications({},ref,now);assert.equal(x['3'].digits,'034');assert.match(receiptURL,new RegExp('ref='+ref+'$'));
 assert.equal(a.publishedBankChoice('3',null,x['3']).route,'independent');
 const c={latest:{3:7129},records:{'7129:3':{...r,quality:'bank_corroborated'}}};
 assert.equal(a.publishedBankChoice('3',c,x['3']).route,'core');
 c.records['7129:3'].digits='999';assert.ok(a.publishedBankChoice('3',c,x['3']).conflict);
 assert.equal(a.bankEvidenceValid({...r,evidence:[r.evidence[0],r.evidence[0]]},'3',e,now),false);
 assert.equal(a.bankEvidenceValid({...r,evidence:[r.evidence[0],{...r.evidence[1],digits:'999'}]},'3',e,now),false);
 raw+=' ';assert.equal((await a.readBankPublications({},ref,now))['3'],null);
 if(process.argv[2]){
  const stored=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).files;
  for(const [g,z] of Object.entries(JSON.parse(stored['state/bank_publication/latest.json']).entries)){
   const candidate=stored[z.path];assert.equal(createHash('sha256').update(candidate).digest('hex'),z.sha256);
   assert.equal(a.bankEvidenceValid(JSON.parse(candidate),g,z,now),true);
  }
 }
 console.log('PASS: immutable receipt checksum, source mismatch, conflict, leading zero, detached display');
})().catch(e=>{console.error(e);process.exit(1)});
