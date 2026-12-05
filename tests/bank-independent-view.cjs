'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createHash,webcrypto}=require('node:crypto'), {setImmediate:tick}=require('node:timers/promises');
const source=fs.readFileSync(process.argv[2]||'docs/app.js','utf8');
const root='state/bank_publication/',ref='a'.repeat(40);
const at='2026-12-04T21:00:00+09:00', stamp='2026-12-04T20:56:19+09:00';
const digits={3:'034',4:'0468'};
const files={};
const ix={version:'n-bank-publication-index-v1',entries:{}};
for(const [g,d] of Object.entries(digits)){
 const path=root+'receipts/7129-'+g+'.json';
 const urls={rakuten:'https://takarakuji.rakuten.co.jp/backnumber/bank/numbers'+g+'/',paypay:'https://www.japannetbank.co.jp/lottery/co/numbers'+g+'jnb.csv'};
 const base={draw:7129,game:Number(g),date:'2026-12-04',digits:d};
 const data={...base,version:'n-bank-publication-receipt-v1',scope:'publication_only_not_pdca_save_or_scoring',observed_jst:stamp,evidence:Object.entries(urls).map(([source,url])=>({...base,source,url,fetched_jst:stamp,raw_sha256:'a'.repeat(64)}))};
 files[path]=JSON.stringify(data);
 ix.entries[g]={draw:data.draw,date:data.date,path,sha256:createHash('sha256').update(files[path]).digest('hex')};
}
files[root+'latest.json']=JSON.stringify(ix);
if(process.env.NR_TEST_RECEIPTS){
 files[root+'latest.json']=fs.readFileSync(process.env.NR_TEST_RECEIPTS+'/index','utf8');
 for(const [g,m] of Object.entries(JSON.parse(files[root+'latest.json']).entries)){
  files[m.path]=fs.readFileSync(process.env.NR_TEST_RECEIPTS+'/7129-'+g+'.json','utf8');
  digits[g]=JSON.parse(files[m.path]).digits;
 }
}
class FixedDate extends Date{constructor(...args){super(...(args.length?args:[at]))}static now(){return Date.parse(at)}}
const response=json=>({ok:true,json:async()=>json});
let mediaRelease,failRef=false,failIndex=false,badThree=false;
let media=new Promise((_ok,fail)=>mediaRelease=()=>fail(Error('image service failed')));
const store=new Map();
function node(tag){return {tag,textContent:'',children:[],dataset:{},hidden:true,append(...a){this.children.push(...a)},
 prepend(x){this.children.unshift(x);if(x.id)store.set(x.id,x)},replaceWith(x){store.set(x.id,x)},querySelector(){return {}}}}
const $=id=>id==='bank-result-card'?store.get(id):(store.has(id)?store.get(id):(store.set(id,node(id)),store.get(id)));
const got=[];
const ctx=vm.createContext({document:{createElement:node,getElementById:$},Date:FixedDate,Intl,TextDecoder,AbortSignal,crypto:webcrypto,URL,
 fetch:async url=>{
  const u=new URL(url);const p=u.pathname.split('/repos/owner/repo/').at(-1);got.push(p);
  if(p==='git/ref/heads/main'){if(failRef)throw Error('main unavailable');return response({object:{sha:ref}})}
  const f=p.replace(/^contents\//,'');
  if(f.startsWith(root)){assert.equal(u.searchParams.get('ref'),ref);if(failIndex&&f===root+'latest.json')throw Error('index unavailable');
   const text=files[f]+(badThree&&f.endsWith('-3.json')?' ':'');
   return {ok:true,arrayBuffer:async()=>new TextEncoder().encode(text).buffer};
  }
  if(f==='physical/captures/index.json')return media;
  return {ok:true,arrayBuffer:async()=>new TextEncoder().encode('{}').buffer,json:async()=>({})};
 }
});
const code=source.slice(0,source.indexOf("const percent="))+source.slice(source.indexOf("const BANK_PUB_DIR="),source.indexOf("function render(){"));
vm.runInContext(code+"\nfunction readCutoverPilot(){return Promise.resolve(null)} function isCoreRun(){return false} function render(){paint()} function paint(){const card=winningCard();const old=$('bank-result-card');if(old)old.replaceWith(card);else $('summary').prepend(card)}; session={repo:'owner/repo',token:'fixture'};globalThis.start=refresh;",ctx);
async function waitForCard(){
 for(let i=0;i<100&&!$('bank-result-card');i++)await tick();
 return $('bank-result-card');
}
async function main(){
 const p=ctx.start();const fast=await waitForCard();
 assert(fast,'bank card still blocked by unfinished images');
 assert.equal(fast.children[1].children[1].textContent,digits[3]);
 assert.equal(fast.children[2].children[1].textContent,digits[4]);
 mediaRelease();await p;
 assert.equal($('bank-result-card').children[1].children[1].textContent,digits[3]);
 media=Promise.resolve(response({})); badThree=true;await ctx.start();
 assert.equal($('bank-result-card').children[1].children[1].textContent,'当日未確認');
 assert.equal($('bank-result-card').children[2].children[1].textContent,digits[4]);
 badThree=false;await ctx.start();failRef=true;await ctx.start();
 assert.equal($('bank-result-card').children[1].children[1].textContent,'当日未確認');
 assert.equal($('bank-result-card').children[2].children[1].textContent,'当日未確認');
 failRef=false;failIndex=true;await ctx.start();
 assert.equal($('bank-result-card').children[1].children[1].textContent,'当日未確認');
 assert(source.includes('await readMainRef(s);session=s;'),'initial connect still depends on research state');
 console.log('PASS: independent bank render before images, individual SHA refusal, source failure and startup independence');
}
main().catch(e=>{if(mediaRelease)mediaRelease();console.error(e);process.exitCode=1});
