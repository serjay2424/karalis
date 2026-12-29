// Read a list of product codes from the Python comparison test.
const fs = require("node:fs");
const vm = require("node:vm");
const c = require("../business.json");
const context = vm.createContext({
  c,
  item: code => c.items.find(i => i.id === parseInt(code, 10)),
  dishName: i => i.name,
  lang: "ru",
  tr: String,
});
vm.runInContext(fs.readFileSync("frontend/pricing.js", "utf8"), context);
const codes = JSON.parse(fs.readFileSync(0, "utf8"));
process.stdout.write(JSON.stringify(codes.map(code => context.variant(code).price)));
