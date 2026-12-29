const fs = require("node:fs");
const lines = ["## Mobile Lighthouse · median of three local runs", "",
  "| Build | Performance | Accessibility | Best practices | SEO | LCP (ms) | CLS | TBT (ms) | KiB |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"];

for (const version of ["baseline", "current"]) {
  const runs = [1,2,3].map(i => {
    const {categories, audits, runtimeError} = require(`../mobile-${version}-${i}.report.json`);
    if (runtimeError) throw new Error(runtimeError.message);
    const scores = ["performance","accessibility","best-practices","seo"]
      .map(key => Math.round(100 * categories[key].score));
    const values = ["largest-contentful-paint","cumulative-layout-shift","total-blocking-time","total-byte-weight"]
      .map(key => audits[key].numericValue);
    console.log(version, i, scores, values);
    return [...scores, values[0], values[1], values[2], values[3]/1024];
  });
  const median = runs[0].map((_, i) => {
    const value = runs.map(row => row[i]).sort((a,b) => a-b)[1];
    return i === 5 ? value.toFixed(3) : Math.round(value);
  });
  lines.push(`| ${version} | ${median.join(" | ")} |`);
}
console.log(lines.join("\n"));
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n")+"\n");
