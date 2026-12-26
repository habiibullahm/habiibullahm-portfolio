import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { gzipSync } from "node:zlib";

const readPage = (path) => readFileSync(join("dist", path), "utf8");
const homepage = readPage("index.html");
const plain = readPage("plain/index.html");
const workWithMe = readPage("work-with-me/index.html");
const resume = readPage("resume/index.html");
const sections = new Set(
  [...homepage.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id),
);

assert.match(homepage, /<html lang="en" data-lang="en"/, "Homepage defaults to English");
assert.match(homepage, /Muhammad Habiibullah · AI &amp; Full-Stack Engineer/);
assert.match(homepage, /<meta name="twitter:card" content="summary_large_image"/);
assert.match(homepage, /<link rel="canonical" href="https:\/\/habiibullahm\.my\.id\//);
assert.match(homepage, /data-set-lang="en"[^>]*aria-pressed="true"/, "EN toggle is active by default");
assert.match(homepage, /data-set-lang="id"/, "ID toggle is present");

for (const file of [
  "Muhammad_Habiibullah_CV.pdf",
  "images/studio/night-studio-desktop.svg",
  "images/studio/night-studio-mobile.svg",
  "plain/index.html",
  "work-with-me/index.html",
  "projects/index.html",
  "lab/index.html",
  "resume/index.html",
]) {
  assert.ok(existsSync(join("dist", file)), `${file} exists in dist`);
}

assert.match(homepage, /Bidakara AI Assistant/, "Lead case study Bidakara is on homepage");
assert.match(homepage, /Nibie/, "Lead case study Nibie is on homepage");
assert.match(homepage, /PodMark/, "Lead case study PodMark is on homepage");
assert.match(homepage, /Independent demo/, "Independent demo label preserved on homepage");
assert.match(homepage, /href="\/Muhammad_Habiibullah_CV\.pdf"/, "Download CV links to published PDF");
assert.match(homepage, /href="\/work-with-me"/, "Client page linked inside Contact panel");
assert.match(homepage, /href="\/plain"/, "Plain view route linked from homepage");
assert.match(plain, /Muhammad Habiibullah/, "Plain view renders identity");
assert.match(workWithMe, /Work with me/, "Work with me page renders");
assert.match(resume, /Print \/ Save PDF/, "Resume keeps print/save control");
assert.match(resume, /href="\/Muhammad_Habiibullah_CV\.pdf"/, "Resume offers direct PDF download");

// Portrait moved out of first-screen hero into About panel
const heroMatch = homepage.match(/<section\b[^>]*id="home"[\s\S]*?<\/section>/);
assert.ok(heroMatch, "Hero container found");
assert.ok(!heroMatch[0].includes("habib-profile-transparent.webp"), "Portrait is not inside the first-screen hero");
const aboutMatch = homepage.match(/<section\b[^>]*id="about"[\s\S]*?<\/section>/);
assert.ok(aboutMatch && aboutMatch[0].includes("habib-profile-transparent.webp"), "Portrait renders inside About panel");

// Legacy homepage anchors remain reachable
for (const id of ["home", "projects", "ai-projects", "engineering-projects", "focus", "about", "experience", "contributions", "nibie", "lab", "contact"]) {
  assert.ok(sections.has(id), `Homepage anchor #${id} exists`);
}

for (const slug of [
  "agres-ai-sales-assistant",
  "bidakara-ai-assistant",
  "nibie",
  "cv-screener",
  "jobmatch-helper",
  "podmark",
  "sahamku",
  "task-management",
  "trendplan",
]) {
  const path = `projects/${slug}/index.html`;
  assert.ok(existsSync(join("dist", path)), `Project page ${slug} exists`);
  const projectPage = readPage(path);
  assert.match(projectPage, /rel="canonical"/);
  assert.match(projectPage, /<title\b/);
}

for (const [, target] of homepage.matchAll(/\bhref="([^"]+)"/g)) {
  if (target.startsWith("#")) {
    assert.ok(sections.has(target.slice(1)), `Homepage anchor ${target} exists`);
  }
}

const pages = readdirSync("dist", { recursive: true }).filter((path) => path.endsWith(".html"));
for (const path of pages) {
  const page = readPage(path);
  assert.ok(!page.includes("ai.habiibullahm.my.id"), `${path}: retired ai subdomain removed`);
  assert.ok(!/eternal\s+bloom/i.test(page), `${path}: no Eternal Bloom mention`);
  assert.ok(!/nibie\s+moment/i.test(page), `${path}: no Nibie Moment mention`);
  for (const [, attributes] of page.matchAll(/<script\b([^>]*)>/g)) {
    if (/\btype="module"/.test(attributes)) {
      assert.match(attributes, /\bsrc="/, `${path}: module scripts remain compatible with CSP`);
    }
  }
  for (const [, target] of page.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    if (!target.startsWith("/") && !target.startsWith("#")) continue;
    const url = new URL(target, `https://habiibullahm.my.id/${path.replaceAll("\\", "/")}`);
    const destination = decodeURIComponent(url.pathname).slice(1);
    const file = extname(destination) ? destination : join(destination, "index.html");
    assert.ok(existsSync(join("dist", file)), `${path}: ${target} resolves`);
    if (url.hash && file.endsWith(".html")) {
      const ids = new Set([...readPage(file).matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));
      assert.ok(ids.has(decodeURIComponent(url.hash.slice(1))), `${path}: ${target} anchor exists`);
    }
  }
}

// 3D lazy-loading and < 1 MB budget check
const astroAssets = readdirSync(join("dist", "_astro")).filter((f) => f.endsWith(".js"));
const sceneChunks = astroAssets.filter((f) => {
  const code = readFileSync(join("dist", "_astro", f), "utf8");
  return f.includes("studio-scene-3d") || code.includes("WebGLRenderer");
});
assert.ok(sceneChunks.length >= 1, "Lazy 3D scene chunk exists in dist/_astro");
let sceneRawBytes = 0;
let sceneGzipBytes = 0;
for (const chunk of sceneChunks) {
  assert.ok(!homepage.includes(chunk), `${chunk} is lazy-loaded (not eagerly referenced in dist/index.html)`);
  const buf = readFileSync(join("dist", "_astro", chunk));
  sceneRawBytes += buf.byteLength;
  sceneGzipBytes += gzipSync(buf).byteLength;
}
assert.ok(
  sceneRawBytes < 1_048_576,
  `3D scene bundle (${(sceneRawBytes / 1024).toFixed(1)} KB raw) exceeds 1 MB budget`,
);

console.log(
  `Portfolio checks passed: EN default, CV PDF, studio stills, 3D chunk ${(sceneRawBytes / 1024).toFixed(1)} KB raw (${(sceneGzipBytes / 1024).toFixed(1)} KB gzipped), /plain, /work-with-me, reversible portrait, 9 project pages, retired-domain & unreleased-project guards, and links/assets across ${pages.length} pages.`,
);
