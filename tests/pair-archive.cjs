const assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const src=fs.readFileSync('docs/app.js','utf8');
const bounds=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const record={target:100,last:99,cutoff:Date.parse('2026-12-04T17:30:00+09:00'),checked:Date.parse('2026-12-04T17:29:00+09:00'),committed:[0,0],
 rows:[{label:'fixture',baseline:'0・0・流し',joint:'0・1・流し',transition:'1・0・流し'}],scored:[0,0]};
const state={latest_dual_bank:{3:99},latest_bank:{3:99},bank_source_conflicts:0};
const predictions={status:'frozen_pre_draw',latest_complete_draw:99,current:{forecast:{draw:100,training_last:99,cutoff_jst:'2026-12-04T17:30:00+09:00',draw_date_estimate:'2026-12-04'},results:{3:{status:'awaiting_result'}}}};
const context=vm.createContext({record,state,predictions});
vm.runInContext(`
 class TestDate extends Date { static now(){return globalThis.t} }
 globalThis.Date=TestDate;
 function el(_,text=''){return {textContent:text,append(...v){this.textContent+=v.map(x=>x.textContent).join('|')}}}
 function panel(t){return el('panel',t)}
 function row(a,b){return el('row',a+':'+b)}
 function jst(){return '__date'}
 function renderPrimaryForecast(){}
 const root={replaceChildren(card){globalThis.output=card.textContent}}, $=()=>root, PAIR_STUDIES=[];
 let pairState={data:record};
 `+bounds('function pairDate(','async function pairFetchStudy(')+bounds('function rehearsalDate(','function rehearsalSlot(')+bounds('function renderPairs(','async function refreshPairs('),context);
function ui(t, checked=t){context.t=Date.parse(t);record.checked=Date.parse(checked);vm.runInContext('renderPairs()',context);return context.output}
const before=ui('2026-12-04T17:29:00+09:00');
assert.match(before,/0・0・流し/);assert.doesNotMatch(before,/締切済み/);
const now='2026-12-04T18:09:00+09:00';
assert.match(ui(now),/固定済み・締切済み.*次回の予想ではありません.*0・0・流し/);
assert.equal(vm.runInContext('pairTarget(state,predictions,t).target',context),100);
assert.doesNotMatch(ui(now,'2026-12-04T16:05:00+09:00'),/0・0・流し/);
assert.doesNotMatch(ui('2026-12-05T00:00:00+09:00'),/0・0・流し/);
assert.throws(()=>vm.runInContext('pairTarget(state,predictions,t)',context),/当日/);
context.t=Date.parse(now);
assert.throws(()=>vm.runInContext('pairTarget({...state,bank_source_conflicts:1},predictions,t)',context),/照合/);
assert.throws(()=>vm.runInContext('pairTarget(state,{...predictions,current:{...predictions.current,forecast:{...predictions.current.forecast,draw_date_estimate:"2026-12-05"}}},t)',context),/対象日/);
console.log('PASS: active, same-day archived, stale, next day, conflicts and date mismatch');
