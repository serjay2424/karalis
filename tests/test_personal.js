// Run with node test_personal.js
const assert = require("node:assert/strict");
const fs = require("node:fs");
const source = fs.readFileSync(__dirname + "/../frontend/app.js", "utf8");
const data = new Map();
const localStorage = {
  getItem: key => data.get(key),
  setItem: (key, value) => data.set(key, value),
  removeItem: key => data.delete(key)
};
const c = require("../business.json");
const fav = [];
const elements = {personal: {}, findDish: {value: ""}, pickList: {}, forgetViews: {}};
const $ = key => elements[key];
const cat = "Все", includeFood = "", excludeFood = "";
const money = String, tr = String, esc = String, dishName = i => i.name;
const available = k => k !== "999";
const {rememberDish, recentDishes, dishPicks, refreshPicks, mergeOrder} = Function(
  "localStorage", "c", "fav", "$", "cat", "includeFood", "excludeFood",
  "money", "tr", "esc", "dishName", "available",
  source.slice(source.indexOf("function recentDishes"), source.indexOf("function like(")) +
  "return {rememberDish, recentDishes, dishPicks, refreshPicks, mergeOrder}"
)(localStorage,c,fav,$,cat,includeFood,excludeFood,money,tr,esc,dishName,available);
data.set("recentDishes","bad");
assert.deepEqual(recentDishes(),[]);
for (const id of [1,2,3,4,5,6,7,4]) rememberDish(id);
assert.deepEqual(recentDishes(),[4,7,6,5,3,2]);
elements.forgetViews.onclick();
assert.deepEqual(recentDishes(),[]);
fav.push(1);
refreshPicks();
assert(!elements.personal.hidden);
const picks = dishPicks().picks;
assert(picks.length && picks.length <= 3);
assert(picks.every(i => i.id !== 1 && i.category === c.items[0].category));
picks[0].hidden = true;
assert(!dishPicks().picks.includes(picks[0]));
elements.findDish.value = "pizza";
refreshPicks();
assert(elements.personal.hidden);
const cart = {"1":2};
assert.deepEqual(mergeOrder(cart,{"1":1,"2:30:0:0:0":2}),{"1":3,"2:30:0:0:0":2});
assert.equal(mergeOrder(cart,{"1":49}),null);
assert.equal(mergeOrder(cart,{"999":1}),null);
assert.deepEqual(cart,{"1":2});
console.log("Personal menu and reorder checks passed");
