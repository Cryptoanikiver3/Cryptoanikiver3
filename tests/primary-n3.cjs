const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const s=fs.readFileSync('docs/app.js','utf8'), head='c'.repeat(40);
const stamp=t=>Date.parse('2026-12-04T'+t+'+09:00');
const fixed={target:7129,cutoff:stamp('17:30:00'),checked:stamp('17:25:00'),
 rows:[{}, {baseline:'1・流し・3'}]};
const fresh={target:7129,date:'2026-12-04',forecast:'6・流し・7',checked:stamp('18:00:30'),
 cutoff:stamp('18:20:00'),observed:stamp('18:00:04'),committed:stamp('18:00:15')};
const c=vm.createContext({TextEncoder,TextDecoder,crypto,fixed,fresh,now:stamp('17:29:00')});
const slice=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b));
vm.runInContext(`class D extends Date{static now(){return globalThis.now}};globalThis.Date=D;
function el(_,text=''){return {textContent:text,append(...v){this.textContent+=v.map(x=>x.textContent).join('|')}}}
function panel(t){return el('panel',t)}
function row(a,b){return el('row',a+':'+b)}
function jst(){return '__date'}
const root={replaceChildren(card){globalThis.output=card.textContent}}, $=()=>root;
let pairState={data:fixed};
`+slice('function pairFormat','function pairDisplayMode')+slice('const REHEARSAL_PLAN','function renderRehearsal')+
";globalThis.paint=(x)=>{rehearsalState=x;renderPrimaryForecast()};",c);
const paint=(t,r)=>{c.now=stamp(t);c.paint(r);return c.output};
assert.match(paint('17:29:00',null),/1,流し,3.*リハ前の固定候補/);
assert.doesNotMatch(paint('17:59:59',null),/\d,流し,\d/);
assert.match(paint('18:01:15',fresh),/6,流し,7.*当日リハーサル反映済み/);
assert.doesNotMatch(paint('18:02:01',fresh),/\d,流し,\d/);
assert.doesNotMatch(paint('18:01:15',{...fresh,date:'2026-12-03'}),/\d,流し,\d/);
assert.doesNotMatch(paint('18:01:15',{...fresh,forecast:'24'}),/\d,流し,\d/);
assert.match(paint('18:20:00',{...fresh,checked:stamp('18:19:50')}),/締切後/);
assert.doesNotMatch(c.output,/\d,流し,\d/);
console.log('PASS: fixed, automatic verified switch, expiry, stale, wrong date, malformed pattern');
if(process.argv[2]) (async()=>{
 const f=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
 const read=async (p)=>{
  if(p==='git/ref/heads/main')return {object:{sha:head}};
  if(p.startsWith('commits?'))return JSON.parse(f['receipt-history']);
  const v=f[p.split('?')[0].replace('contents/','')];
  if(!v)throw Error(p);
  return new TextEncoder().encode(v);
 };
 c.read=read;c.now=stamp('18:09:03');
 const live=await vm.runInContext('loadRehearsal(read,now)',c);
 assert.match(paint('18:09:03',live),/第7129回.*[0-9],流し,[0-9].*当日リハーサル反映済み/);
 c.now=stamp('18:20:00');
 const closed=await vm.runInContext('loadRehearsal(read,now)',c);
 assert.equal(closed.forecast,undefined);
 assert.doesNotMatch(paint('18:20:00',closed),/\d,流し,\d/);
 console.log('PASS: 7129 actual receipt accepted and screened from the current-card exactly at cutoff');
})().catch(e=>{console.error(e);process.exit(1)});
