// Exercise the checkout handlers with a minimal DOM. Run with node test_checkout.js.
const assert = require("node:assert/strict");
const vm = require("node:vm");
const read = name => require("node:fs").readFileSync(__dirname+"/../frontend/"+name+".js","utf8");
async function checkout(method, demo, conflict=false) {
  const nodes = {}, sent = [];
  const fields = {};
  const $ = key => nodes[key];
  let screen;
  function popup(html) {
    screen = html;
    for (const [,id] of html.matchAll(/ id="(\w+)"/g))
      nodes[id] = {focus(){},prepend(){}};
    for (const [,name] of html.matchAll(/ name="(\w+)"/g))
      fields[name] = {value:""};
    Object.assign(fields.method,{value:method, selectedOptions:[{textContent:method}]});
    Object.assign($("pay"),fields,{elements:{...fields,namedItem:k=>fields[k]}});
    nodes.err = {};
  }
  const noop = () => "";
  const ctx = vm.createContext({
    $,popup, demo, TypeError, sessionStorage:{}, tableNo:7, area:1,zones:["A","B"],lang:"ru",tg:null,
    c:{delivery:true,pickup:true,minimum:10,free:50,promo:"OK",percent:10},
    cart:{"1":2},variant:()=>({price:15}),request:"test",uid:noop,count:noop,
    tr:String, label:String, money:String, rewardLabel:noop,comboBase:()=>0,
    intakeBanner:noop,suggest:noop,zonePicker:noop,bindZones:noop,areaPrice:()=>5,
    message:s=>$("err").textContent=s,modal:{querySelectorAll:()=>[]},
    document:{createElement:()=>({})},HTMLElement:class {},
    FormData:class { *[Symbol.iterator]() {for(const [k,v] of Object.entries(fields)) yield [k,v.value]} },
    api:async (path,data)=>{sent.push(data);return 123}
  });
  ctx.document.getElementById = $;
  vm.runInContext(read("dom"),ctx);
  vm.runInContext(read("checkout"),ctx);
  vm.runInContext("renderBasket({discount:0})",ctx);
  const submit = ()=>$("pay").onsubmit({preventDefault(){}});
  assert.equal($("stepMeter").value,1);
  $("continueOrder").onclick();
  fields.address.value="old address";
  fields.comment.value="<note>";
  fields.promo.value="bad";
  await submit();
  assert.equal($("stepMeter").value,2);
  assert($("err").textContent);
  fields.promo.value="OK";
  await submit();
  assert.equal($("stepMeter").value,3);
  assert($("reviewStep").innerHTML.includes("&lt;note&gt;"));
  assert.equal(sent.length,0);
  $("stepBack").onclick();
  $("stepBack").onclick();
  $("continueOrder").onclick();
  assert.equal(fields.comment.value,"<note>");
  await submit();
  if (!demo) {
    const send = ctx.api;
    ctx.api = async () => {throw new TypeError("timeout")};
    await submit();
    assert.match($("err").textContent,/Не удалось подтвердить/);
    assert.equal(ctx.sessionStorage.pendingOrder, "test");
    ctx.request = "new-page";
    ctx.api = send;
    if (conflict) {
      ctx.api = async () => {throw Object.assign(new Error(), {status:409})};
      await submit();
      assert(screen.includes("Проверьте историю заказов"));
      assert.equal(ctx.cart["1"],2);
      assert.equal(ctx.sessionStorage.pendingOrder,undefined);
      return;
    }
  }
  await Promise.all([submit(),submit()]);
  assert.equal(sent[0].request,"test");
  assert.equal(ctx.sessionStorage.pendingOrder,undefined);
  assert.equal(sent.length,1);
  assert.equal(sent[0].address,method==="d"?"old address":"");
  assert.equal(sent[0].expected,method==="d"?32:27);
  if(method==="t")assert.equal(sent[0].tableNo,7);
  assert(screen.includes("orderDone") && screen.includes("123"));
}
Promise.all([checkout("d",true),checkout("p",false),checkout("t",true),checkout("d",false,true)])
  .then(()=>console.log("Checkout checks passed"));
