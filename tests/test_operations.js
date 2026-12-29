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
