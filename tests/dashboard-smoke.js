const assert = require("assert");
const fs = require("fs");

const html = fs.readFileSync("dashboard.html", "utf8");
const styles = fs.readFileSync("dashboard.css", "utf8");
const tokens = fs.readFileSync("src/ui-tokens.css", "utf8");
const script = fs.readFileSync("dashboard.js", "utf8");
const popup = fs.readFileSync("popup.html", "utf8");
const manifest = JSON.parse(fs.readFileSync("manifest.json", "utf8"));

[
  "semester-focus", "collection-bulletin", "course-search", "courses",
  "refresh", "cancel-refresh", "open-sigaa", "attendance-section", "attendance-overview",
  "attendance-filter", "course-order", "refresh-attendance"
].forEach((id) => assert.match(html, new RegExp(`id=["']${id}["']`)));
assert.match(script, /calculateRequiredSecondSemester/);
assert.match(script, /scope: "all"/);
assert.match(script, /Ainda não informado/);
assert.doesNotMatch(html, /Visão anual|attendance-summary|annual-simulator|custom-scenario/);
assert.match(html, /Faltas e frequência/);
assert.match(html, /limite estimado de 25%/);
assert.match(script, /scope: "attendance"/);
assert.match(script, /attendanceUi.comparison\(view, simulationSettings.attendanceMode\)/);
assert.match(script, /attendanceUi.detail\(view, simulationSettings.attendanceMode\)/);
assert.match(script, /Descartar hipóteses/);
assert.match(script, /scenarioDrafts.clear/);
assert.match(styles, /prefers-reduced-motion/);
assert.match(styles, /tabular-nums/);
assert.doesNotMatch(styles, /(?:linear|radial)-gradient/i);
assert.match(tokens, /--bg:\s*#171717/i);
assert.ok(html.indexOf('href="src/ui-tokens.css"') < html.indexOf('href="dashboard.css"'));
assert.ok(popup.indexOf('href="src/ui-tokens.css"') < popup.indexOf('href="popup.css"'));
assert.ok(popup.indexOf('src="src/academic-model.js"') < popup.indexOf('src="popup.js"'));
assert.ok(html.indexOf('src="src/ui-format.js"') < html.indexOf('src="dashboard.js"'));
assert.ok(popup.indexOf('src="src/ui-format.js"') < popup.indexOf('src="popup.js"'));
assert.ok(html.indexOf('src="src/ui-model.js"') < html.indexOf('src="dashboard.js"'));
assert.ok(popup.indexOf('src="src/ui-model.js"') < popup.indexOf('src="popup.js"'));
assert.ok(manifest.content_scripts.some((entry) => entry.run_at === "document_start" && entry.all_frames));

const forbiddenCopy = /sua jornada|domine seus estudos|tudo em um só lugar|transforme sua experiência/i;
[html, script, popup].forEach((content) => assert.doesNotMatch(content, forbiddenCopy));

console.log("dashboard-smoke-ok");
