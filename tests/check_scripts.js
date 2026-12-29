// Parse both builds as classic scripts to catch conflicting global declarations.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const read = path => fs.readFileSync(path, "utf8");
const paths = [...read("frontend/index.html").matchAll(/<script src="\/(frontend\/[^"]+)"><\/script>/g)]
  .map(match => match[1]);
assert.equal(new Set(paths).size, paths.length, "Repeated script");
assert.equal(paths.at(-1), "frontend/app.js");
new vm.Script(paths.map(read).join("\n"), {filename: "storefront.js"});

const demo = [...read("index.html").matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).join("\n");
new vm.Script(demo, {filename: "demo.js"});
for (const path of paths.filter(p => p !== "frontend/bridge.js")) {
  assert(demo.includes(read(path)), "Missing demo script: " + path);
}
console.log("Storefront and demo scripts verified");
