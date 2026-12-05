'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(process.argv[2]||'docs/app.js','utf8');
const fixture={draw:7129,draw_date_estimate:'2026-12-04',generated_jst:'2026-12-03T20:19:30+09:00',
 cutoff_jst:'2026-12-04T17:30:00+09:00',games:{3:{candidates:['434']},4:{candidates:['0699']}}};
const banks={3:{game:3,draw:7129,date:'2026-12-04',digits:'434'},4:{game:4,draw:7129,date:'2026-12-04',digits:'4686'}};
class FixedDate extends Date{static now(){return Date.parse('2026-12-05T16:49:00+09:00');}}
function node(tag,message){return {tag,message,children:[],append(...args){this.children.push(...args);},replaceChildren(...args){this.children=args;}};}
const root=node('forecast');
const sandbox={root,Date:FixedDate,$:()=>root,panel:x=>node('panel',x),row:(k,v)=>node(k,v),el:node,jst:s=>s,count:n=>n,
 view:{publishedBanks:banks,predictions:{current:{forecast:fixture,results:{}},status:'frozen_pre_draw',latest_complete_draw:7128,
 updated_jst:'2026-12-04T10:16:23+09:00',prospective_stats:{3:{official_scored:0}}}}};
vm.createContext(sandbox);
const start=source.lastIndexOf('function forecastPublication(')>=0?source.indexOf('function forecastPublication('):source.indexOf('function renderForecast()');
vm.runInContext(source.slice(start,source.indexOf('async function diagnoseRunPages'))+';globalThis.refresh=renderForecast;',sandbox);
const output=()=>{sandbox.refresh();return JSON.stringify(root);};
const h=output();
assert.match(h,/過去候補／両行で結果確認/);assert.match(h,/銀行結果のみ。研究採点とは別/);
assert.match(h,/"tag":"当せん番号","message":"434"/);
assert.doesNotMatch(h,/結果待ち（最新予想として扱わない）/);
assert.match(h,/"tag":"N3 照合済み","message":"0回"/);
sandbox.view.publishedBanks={3:banks[3]};
assert.match(output(),/過去候補／N3のみ結果確認/);
sandbox.view.publishedBanks={3:{...banks[3],draw:7130},4:{...banks[4],date:'2026-12-03'}};
assert.match(output(),/過去候補／結果未確認/);
sandbox.view.publishedBanks=banks;
sandbox.view.predictions.current.results={'3':{status:'official_scored',actual:'123'}};
assert.match(output(),/研究記録と両行結果に不一致/);
assert.doesNotMatch(output(),/過去候補／両行で結果確認/);
console.log('PASS: actual forecast card separates exact id/date bank display from research scoring');
