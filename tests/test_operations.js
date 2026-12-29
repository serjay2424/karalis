const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const ctx = vm.createContext({
  document:{addEventListener(){}}, setInterval(){}, Intl
});
for (const file of ["dom","reports","kitchen","nutrition","templates"]) {
  vm.runInContext(fs.readFileSync("frontend/"+file+".js","utf8"),ctx);
}
assert.equal(ctx.stageClock(1000,62000),"1:01");
assert.equal(ctx.stageClock(5000,3000),"0:00");
const hours = ctx.hourlySales([{created:"2026-01-01 20:30:00",total:10.1},
  {created:"2026-01-02 20:40:00",total:15.2}],"Asia/Tbilisi");
assert.equal(hours[0][1],2);
assert.equal(hours[0][2],25.3);
const xml = ctx.salesWorkbook({Test:[["<food> &",15]]});
assert(xml.includes("&lt;food&gt; &amp;"));
const {items} = require("../business.json");
for(const kind of ["pizza","restaurant","cafe","burger","sushi","bakery"]){
  const first=ctx.presetItems(items,kind);
  const again=ctx.presetItems(first,kind);
  assert(first.some(i=>!i.hidden));
  assert.equal(first.length,again.length);
  assert.equal(first.length,new Set(first.map(i=>i.id)).size);
}
assert.equal(items.filter(i=>i.hidden).length,0);
console.log("Kitchen, reports and template checks passed");

Object.assign(ctx, {localStorage:{}, structuredClone, window:{pantrySeed:require("../pantry.json")}});
vm.runInContext(fs.readFileSync("frontend/inventory.js","utf8"),ctx);
const profile = {...require("../business.json"),autoStop:true};
const reserved = {status:0, usage: {"Тесто":ctx.window.pantrySeed.stock["Тесто"].qty}};
assert(!ctx.demoAvailability(profile,[reserved]).items.some(i=>i.id===1));
assert(ctx.demoAvailability(profile,[{...reserved,status:6}]).items.some(i=>i.id===1));
assert.throws(()=>ctx.demoAvailability(profile,[reserved],{"1":1}),{status:423});
assert.throws(()=>ctx.demoAvailability({...profile,kitchenLimit:1},[reserved],{"1":1}),/загружена/);

const pizza = profile.items.find(i => i.id === 1);
const shortage = ctx.portionInfo(pizza,ctx.demoRemaining([reserved]),profile);
assert.equal(shortage.problem,true);
assert.match(shortage.note,/Тесто · 250 г/);
const released = ctx.portionInfo(pizza,ctx.demoRemaining([{...reserved,status:6}]),profile);
assert.equal(released.problem,false);
assert.match(released.note,/порций/);
assert.match(ctx.kitchenOverview([{status:1},{status:3},{status:2,sample:true}],4),/Свободно мест · 3/);
assert.match(ctx.kitchenOverview([{status:2}],1),/Лимит достигнут/);

Object.assign(ctx,{translations:{},sumOf:(rows,key)=>rows.reduce((n,r)=>n+r[key],0)});
vm.runInContext(fs.readFileSync("frontend/venue.js","utf8"),ctx);
const rules={open:9,close:21,hours:{"0":[],"2027-01-04":[11,15]}};
assert.equal(ctx.dayHours(rules,"2027-01-11").length,0);
assert.equal(ctx.dayHours(rules,"2027-01-04")[0],11);
const shopping=ctx.shoppingList({stock:{cheese:{low:500,qty:-100,price:20}}},2);
assert.equal(shopping[0].grams,1100);
assert.equal(shopping[0].cost,22);
const margins=ctx.dishMargins([{total:32,fee:5,dishSales:[
  {name:"A",qty:2,gross:20,cost:7},{name:"B",qty:1,gross:10,cost:null}]}]);
assert.equal(margins[0].revenue,1800);
assert.equal(margins[0].cost,700);
assert.equal(margins[1].cost,null);

assert.equal(vm.runInContext(`esc("A & B <3 ' > " + String.fromCharCode(34))`,ctx),
  "A &amp; B &lt;3 &#39; &gt; &quot;");
