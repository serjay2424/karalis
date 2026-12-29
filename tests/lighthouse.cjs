const fs = require("node:fs");
const {categories, audits, runtimeError} = require("../mobile.report.json");
if (runtimeError) throw new Error(runtimeError.message);
const lines = ["## Mobile Lighthouse · local demo", ""];
for (const group of Object.values(categories)) {
  lines.push(`- ${group.title} **${Math.round(100 * group.score)}**`);
  for (const {id, weight} of group.auditRefs) {
    const audit = audits[id];
    if (!weight || audit.score === null || audit.score >= 1) continue;
    console.log(id, audit.displayValue || "", (audit.details?.items || []).slice(0, 4)
      .map(i => i.node?.selector || i.url || "").join(" ").slice(0, 250));
  }
}
for (const id of ["largest-contentful-paint","cumulative-layout-shift","total-blocking-time","total-byte-weight"]) {
  lines.push(`- ${audits[id].title} · ${audits[id].displayValue}`);
}
console.log(lines.join("\n"));
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n")+"\n");
