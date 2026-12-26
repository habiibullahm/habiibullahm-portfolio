import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const homepage = readFileSync("dist/index.html", "utf8");
const archive = readFileSync("dist/projects/index.html", "utf8");
const expected = [
  ["nibie", "ai"],
  ["task-management", "web"],
  ["podmark", "web"],
  ["bidakara-ai-assistant", "ai"],
  ["agres-ai-sales-assistant", "ai"],
  ["trendplan", "web"],
  ["sahamku", "tools"],
  ["cv-screener", "tools"],
  ["jobmatch-helper", "tools"],
];
const published = readdirSync("src/content/projects").filter(
  (file) => file.endsWith(".mdx") && !/^draft: true$/m.test(readFileSync(`src/content/projects/${file}`, "utf8")),
);
assert.equal(published.length, expected.length, "Expected project list matches published project files");

const cardsOf = (html) =>
  [...html.matchAll(/<li\b[^>]*data-project-card[^>]*data-category="([^"]*)"[^>]*>[\s\S]*?<\/li>/g)].map(
    ([card, category]) => ({ card, category }),
  );

// Archive holds the full 9-project filterable collection
const lists = [...archive.matchAll(/<ul\b[^>]*data-project-collection[^>]*>/g)];
assert.equal(lists.length, 1, "Archive: exactly one project collection");
assert.equal(/\bis-limited\b/.test(lists[0][0]), false, "Archive: limit class absent");
const cards = cardsOf(archive);
assert.equal(cards.length, expected.length, "Archive: renders every project from the registry");

let previous = -1;
expected.forEach(([slug, category], index) => {
  assert.equal(cards[index].category, category, `Archive/${slug}: exactly one primary category`);
  const position = archive.indexOf(`href="/projects/${slug}"`);
  assert.ok(position > previous, `Archive/${slug}: correct order`);
  previous = position;
});

for (const filter of ["all", "ai", "web", "tools"]) {
  assert.match(archive, new RegExp(`<button[^>]*data-filter="${filter}"[^>]*aria-pressed=`), `Archive: ${filter} filter button`);
}
assert.match(archive, /role="group"[^>]*aria-label="Filter projects"/, "Archive: filters are an accessible group");
assert.match(archive, /Independent demo/, "Archive keeps Independent demo label");
assert.match(archive, /Demo · sample data/, "Archive keeps Demo · sample data label");

// Homepage Main Screen shows the 3 lead case studies + link to full archive
for (const slug of ["nibie", "bidakara-ai-assistant", "podmark"]) {
  assert.ok(homepage.includes(`href="/projects/${slug}"`), `Homepage Main Screen links to ${slug}`);
}
assert.ok(homepage.includes(`View all projects</span> (${expected.length})`) || homepage.includes(`(${expected.length})`), "Homepage links to full project count");
assert.match(homepage, /href="\/projects"/);

// Project detail pages keep back links and labels
for (const [slug] of expected) {
  const page = readFileSync(`dist/projects/${slug}/index.html`, "utf8");
  assert.equal([...page.matchAll(/href="\/#projects"/g)].length, 2, `${slug}: return links point to the Projects section`);
}
assert.match(readFileSync("dist/projects/bidakara-ai-assistant/index.html", "utf8"), /Independent demo/);
assert.match(readFileSync("dist/projects/agres-ai-sales-assistant/index.html", "utf8"), /Independent demo/);
assert.match(readFileSync("dist/projects/jobmatch-helper/index.html", "utf8"), /Demo · sample data/);

// Case study structure present on the 3 lead pages
for (const slug of ["nibie", "bidakara-ai-assistant", "podmark"]) {
  const page = readFileSync(`dist/projects/${slug}/index.html`, "utf8");
  assert.match(page, /Problem and who had it/, `${slug}: problem section rendered`);
  assert.match(page, /Role and key decisions/, `${slug}: role/decisions section rendered`);
  assert.match(page, /Hard problem and solution/, `${slug}: hard problem section rendered`);
  assert.match(page, /Result/, `${slug}: result section rendered`);
}

console.log(`Project collection checks passed: 3 lead case studies on Main Screen, ${expected.length} projects in /projects archive with filters, and all detail labels intact.`);
