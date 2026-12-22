import { readFileSync, writeFileSync } from "node:fs";
const html = readFileSync(new URL("../insights.html", import.meta.url), "utf8");
const blocks = ["sample", "topics"].map((name) => {
  const start = html.indexOf("const " + name + "=[");
  if (start < 0) throw Error("Calendar missing");
  return html.slice(start, html.indexOf("\n]", start) + 2);
});
writeFileSync(
  new URL("./calendar.js", import.meta.url),
  blocks.join("\n") + "\nexport default topics\n",
);
