const assert = require("node:assert/strict");
const vm = require("node:vm");
const src = require("node:fs").readFileSync(__dirname + "/../frontend/service.js","utf8");
const ctx = vm.createContext({
  translations:{}, location:{search:""}, URLSearchParams,
  window:{addEventListener(){}}, states:["0","1","2","3","4","5"],
  tr:String,esc:String
});
vm.runInContext(src,ctx);
const order = {created:"2026-12-29 10:00:00",status:1,delivery:true};
const at = (minutes, overrides={}) => ctx.waitEstimate({...order,...overrides},
  Date.parse("2026-12-29T10:00:00Z") + minutes*60000);
assert.match(at(0),/25–40/);
assert.match(at(5,{area:2}),/50–65/);
assert.match(at(10,{delivery:false}),/5–15/);
assert.match(at(39),/≤ 1 /);
assert.match(at(40),/время прошло/);
assert.match(at(30,{slot:"2026-12-29T18:00"}),/18:00/);
assert.equal(at(25,{status:3}),"Ожидает курьера");
assert.equal(at(25,{delivery:false,status:3}),"Можно забирать");
assert.equal(at(25,{delivery:false,status:3,tableNo:2}),"Готов");
assert.equal(at(1,{status:5}),"");
assert.equal(ctx.trail({...order,status:6}),"");
for(const delivery of [true,false]){
  const html=ctx.trail({...order,delivery});
  assert.equal(html.match(/<li /g).length,delivery?6:5);
  assert.equal(html.match(/aria-current/g).length,1);
}
console.log("Tracking checks passed");
