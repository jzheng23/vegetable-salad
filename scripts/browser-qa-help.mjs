/**
 * Real-browser checks for the Help page and its top-bar links. Requires the
 * local server and the same headless Chrome setup as the other QA scripts:
 *   node --experimental-websocket scripts/browser-qa-help.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { BrowserSession } from "./cdp.mjs";

const BASE = "http://127.0.0.1:4173";
const PORT = 9333;
const checks = [];
const record = (name, detail = "") => {
  checks.push({ name, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
};

const page = await BrowserSession.open(PORT, `${BASE}/`);
await page.setMotionPreference("no-preference");
await page.viewport(1440, 1000);

async function fresh(url) {
  await page.navigate(url);
  await page.evaluate(`localStorage.removeItem("vegetable-salad:save:v1")`);
  await page.reload();
  await page.sleep(320);
}

const readHelpLink = () =>
  page.evaluate(`(() => {
    const link = document.querySelector(".help-link");
    if (!link) return null;
    const box = link.getBoundingClientRect();
    return {
      href: link.getAttribute("href"),
      target: link.getAttribute("target"),
      rel: link.getAttribute("rel"),
      label: link.getAttribute("aria-label"),
      title: link.getAttribute("title"),
      text: link.textContent.trim(),
      hasIcon: Boolean(link.querySelector("svg")),
      visible: box.width > 0 && box.height > 0
    };
  })()`);

const expectedHelpLink = (chapter, newTab) => ({
  href: `./help.html?from=${chapter}`,
  target: newTab ? "_blank" : null,
  rel: newTab ? "noopener" : null,
  label: newTab ? "How to play — opens in a new tab" : "How to play",
  title: "How to play",
  text: "Help",
  hasIcon: true,
  visible: true,
});

async function waitForHelp(from) {
  await page.waitFor(
    `location.pathname.endsWith("/help.html") && location.search === "?from=${from}" && document.querySelectorAll(".help-piece").length === 7`,
    10000,
  );
  await page.sleep(220);
}

async function openLevel(level) {
  await page.evaluate(`document.querySelector('.level-btn[data-level="${level}"]').click()`);
  await page.waitFor(
    `document.querySelector(".board")?.getAttribute("aria-busy") === "false" && document.querySelectorAll(".tile").length > 0`,
    15000,
  );
  await page.sleep(250);
}

const readPlayState = () =>
  page.evaluate(`(() => ({
    path: location.pathname,
    viewPlay: Boolean(document.querySelector(".view-play")),
    heading: document.querySelector(".level-intro h1")?.textContent ?? null,
    tiles: document.querySelectorAll(".tile").length,
    moves: document.querySelector('[data-hud="moves"]')?.textContent ?? null,
    score: document.querySelector('[data-hud="score"]')?.textContent ?? null,
    selected: document.querySelectorAll(".tile.is-selected").length
  }))()`);

const readHelpPage = () =>
  page.evaluate(`(() => {
    const clean = (value) => value.replace(/\\s+/g, " ").trim();
    const text = (selector) => { const el = document.querySelector(selector); return el ? clean(el.textContent) : null; };
    const box = (selector) => { const el = document.querySelector(selector); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    return {
      title: document.title,
      h1: text(".help-head h1"),
      lede: text(".help-lede"),
      steps: [...document.querySelectorAll(".help-step h2")].map((el) => clean(el.textContent)),
      names: [...document.querySelectorAll(".help-piece h3")].map((el) => clean(el.textContent)),
      descriptions: [...document.querySelectorAll(".help-piece p")].map((el) => clean(el.textContent)),
      tag: text(".help-tag"),
      boards: [...document.querySelectorAll(".help-boards p")].map((el) => clean(el.textContent)),
      glyphs: [...document.querySelectorAll(".help-glyph")].map((el) => {
        const r = el.getBoundingClientRect();
        return { name: el.dataset.glyph, drawn: Boolean(el.querySelector("svg, .dressing-sheen")), w: Math.round(r.width), h: Math.round(r.height) };
      }),
      levelsHref: document.querySelector("#help-levels")?.getAttribute("href"),
      levelsLabel: document.querySelector("#help-levels")?.getAttribute("aria-label"),
      levelsIcon: Boolean(document.querySelector("#help-levels svg")),
      levelsBox: box("#help-levels"),
      brandMark: Boolean(document.querySelector(".brand .brand-svg")),
      version: text(".version-tag"),
      actions: [...document.querySelectorAll(".help-actions a")].map((a) => {
        const r = a.getBoundingClientRect();
        return { href: a.getAttribute("href"), text: clean(a.textContent), w: Math.round(r.width), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right) };
      }),
      words: document.querySelector(".help-main").innerText.trim().split(/\\s+/).length,
      viewport: { w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight },
      sectionsFit: [...document.querySelectorAll(".help-step, .help-piece, .help-pieces, .help-head, .help-boards")].every((el) => el.scrollWidth <= el.clientWidth + 1),
      piecesVisible: [...document.querySelectorAll(".help-piece")].every((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
    };
  })()`);

async function waitForHelpTarget(from, timeout = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    const match = targets.find((target) => target.type === "page" && target.url.includes(`/help.html?from=${from}`));
    if (match) return match;
    await page.sleep(100);
  }
  throw new Error(`Help did not open in a new tab for ${from}.`);
}

async function closeTarget(id) {
  await fetch(`http://127.0.0.1:${PORT}/json/close/${id}`);
  await page.sleep(300);
}

try {
  // -------------------------------------------------------------------------
  // 1. Help from the Square home, then back to its levels
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 24`);
  const squareHomeLink = await readHelpLink();
  assert.deepEqual(squareHomeLink, expectedHelpLink("square", false));
  await page.evaluate(`document.querySelector(".help-link").click()`);
  await waitForHelp("square");
  assert.ok((await page.evaluate(`location.href`)).endsWith("/help.html?from=square"));
  record(
    "The top-bar Help link on Square home opens the Help page in the same tab",
    "labeled Help, with a question-mark icon and no new-tab target",
  );

  // -------------------------------------------------------------------------
  // 2. Brief, complete rules content
  // -------------------------------------------------------------------------
  const help = await readHelpPage();
  assert.equal(help.title, "How to Play · Vegetable Salad");
  assert.equal(help.h1, "How to play");
  assert.deepEqual(help.steps, ["Swap", "Match", "Finish"]);
  assert.equal(help.names.length, 7, "one line for each special or obstacle");
  assert.deepEqual(help.names, [
    "Julienne",
    "Crouton Burst",
    "Dressing Bottle",
    "Snap Pea Square only",
    "Dressing",
    "Lettuce Wrap",
    "Mushroom",
  ]);
  assert.equal(help.tag, "Square only");
  assert.match(help.descriptions[0], /Four in a line\. Clears the whole line\./);
  assert.match(help.descriptions[1], /Cross two runs of three\./);
  assert.match(help.descriptions[2], /Five in a line\./);
  assert.match(help.descriptions[3], /Four in a 2×2\./);
  assert.ok(help.boards.some((line) => line.startsWith("Square Match rows or columns.")));
  assert.ok(help.boards.some((line) => line.includes("Hex Match vertically or diagonally. No Snap Pea.")));
  assert.equal(help.glyphs.length, 7);
  assert.ok(help.glyphs.every((glyph) => glyph.drawn && glyph.w >= 40 && glyph.h >= 40), JSON.stringify(help.glyphs));
  assert.ok(help.words <= 220, `Help page should stay brief; found ${help.words} words.`);
  assert.equal(help.brandMark, true);
  assert.equal(help.version, "v1.2.0");
  assert.deepEqual(help.actions.map((action) => action.href), ["./index.html", "./hex.html"]);
  record(
    "The Help page is a concise rules reference",
    `3 basics, 7 specials/obstacles, Square-only Snap Pea, no Snap Pea in hex; ${help.words} words; all 7 art glyphs drawn`,
  );

  // -------------------------------------------------------------------------
  // 3. Levels returns to the Square chapter
  // -------------------------------------------------------------------------
  assert.equal(help.levelsHref, "./index.html");
  assert.equal(help.levelsLabel, "Back to levels");
  assert.equal(help.levelsIcon, true);
  await page.evaluate(`document.querySelector("#help-levels").click()`);
  await page.waitFor(`location.pathname.endsWith("/index.html") && document.querySelectorAll(".level-btn").length === 24`, 10000);
  assert.equal(await page.evaluate(`Boolean(document.querySelector(".view-home:not(.view-hex)"))`), true);
  record("The Help page's Levels link returns to the Square level list", "24 square levels after leaving Help");

  // -------------------------------------------------------------------------
  // 4. Help from the Hex home remembers the Hex chapter
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/hex.html`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`);
  assert.deepEqual(await readHelpLink(), expectedHelpLink("hex", false));
  await page.evaluate(`document.querySelector(".help-link").click()`);
  await waitForHelp("hex");
  const hexHelp = await readHelpPage();
  assert.equal(hexHelp.levelsHref, "./hex.html");
  await page.evaluate(`document.querySelector("#help-levels").click()`);
  await page.waitFor(`location.pathname.endsWith("/hex.html") && document.querySelectorAll(".level-btn").length === 25`, 10000);
  assert.equal(await page.evaluate(`Boolean(document.querySelector(".view-home.view-hex"))`), true);
  record("Hex home opens Help with its own chapter context", "the Levels link returns to the 25 hex levels");

  // -------------------------------------------------------------------------
  // 5. Mid-level Help opens a new tab and leaves the Square board intact
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 24`);
  await openLevel(1);
  assert.deepEqual(await readHelpLink(), expectedHelpLink("square", true));
  const squareBefore = await readPlayState();
  await page.evaluate(`document.querySelector(".help-link").click()`);
  const squareHelpTarget = await waitForHelpTarget("square");
  const squareAfter = await readPlayState();
  assert.deepEqual(squareAfter, squareBefore);
  assert.equal(squareAfter.tiles, 64);
  await closeTarget(squareHelpTarget.id);
  record(
    "Help opened from a Square level leaves the level untouched",
    "target=_blank with rel=noopener; a separate Help tab opens while the board, moves, and score stay put",
  );

  // -------------------------------------------------------------------------
  // 6. Mid-level Help leaves the Hex board intact too
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/hex.html`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`);
  await openLevel(25);
  assert.deepEqual(await readHelpLink(), expectedHelpLink("hex", true));
  const hexBefore = await readPlayState();
  await page.evaluate(`document.querySelector(".help-link").click()`);
  const hexHelpTarget = await waitForHelpTarget("hex");
  const hexAfter = await readPlayState();
  assert.deepEqual(hexAfter, hexBefore);
  assert.equal(hexAfter.tiles, 61);
  await closeTarget(hexHelpTarget.id);
  record(
    "Help opened from a Hex level leaves the level untouched",
    "61 tiles stay in place while Help opens in a separate tab",
  );

  // -------------------------------------------------------------------------
  // 7. Help page fits small phones
  // -------------------------------------------------------------------------
  const phoneResults = [];
  for (const [width, height] of [
    [390, 844],
    [320, 700],
  ]) {
    await page.viewport(width, height, { mobile: true, touch: true });
    await page.navigate(`${BASE}/help.html?from=square`);
    await page.waitFor(`document.querySelectorAll(".help-glyph").length === 7 && document.querySelectorAll(".help-glyph svg, .help-glyph .dressing-sheen").length >= 7`, 10000);
    await page.sleep(250);
    const view = await readHelpPage();
    assert.ok(view.viewport.sw <= width, `Help page overflows horizontally at ${width}px: ${view.viewport.sw}px.`);
    assert.ok(view.sectionsFit, `A Help section overflows its card at ${width}px.`);
    assert.ok(view.piecesVisible, "all seven specials and obstacles should be visible");
    assert.ok(view.actions.every((action) => action.left >= 0 && action.right <= width && action.h >= 40), JSON.stringify(view.actions));
    assert.ok(view.levelsBox && view.levelsBox.left >= 0 && view.levelsBox.right <= width && view.levelsBox.h >= 40, JSON.stringify(view.levelsBox));
    assert.ok(view.glyphs.every((glyph) => glyph.w >= 40 && glyph.h >= 40), JSON.stringify(view.glyphs));
    phoneResults.push(`${width}×${height}: no overflow, 7 items, 40px+ controls, ${view.viewport.sh}px tall`);
    await page.screenshot(`artifacts/help-qa-mobile-${width}.png`, { fullPage: true });
  }
  record("The Help page fits 390px and 320px phones", phoneResults.join("; "));

  // -------------------------------------------------------------------------
  // 8. Game top bars with the Help control fit narrow phones
  // -------------------------------------------------------------------------
  const topbarResults = [];
  for (const width of [390, 320]) {
    const height = width === 390 ? 844 : 700;
    for (const [chapter, url, level, levelCount] of [
      ["square", `${BASE}/`, 1, 24],
      ["hex", `${BASE}/hex.html`, 25, 25],
    ]) {
      await page.viewport(width, height, { mobile: true, touch: true });
      await fresh(url);
      await page.waitFor(`document.querySelectorAll(".level-btn").length === ${levelCount}`);
      const readBar = () =>
        page.evaluate(`(() => {
          const rect = (selector) => { const el = document.querySelector(selector); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height) }; };
          const back = rect(".back-btn"), spacer = rect(".topbar-spacer"), brand = rect(".brand"), actions = rect(".topbar-actions"), help = rect(".help-link"), sound = rect(".sound-toggle");
          return { back, spacer, brand, actions, help, sound, sw: document.documentElement.scrollWidth, w: innerWidth };
        })()`);
      for (const state of ["home", "play"]) {
        if (state === "play") await openLevel(level);
        const bar = await readBar();
        const left = bar.back ?? bar.spacer;
        assert.ok(bar.sw <= bar.w, `${chapter} ${state} at ${width}px overflows horizontally.`);
        assert.ok(left && bar.brand && bar.actions && bar.help && bar.sound, `missing top-bar part on ${chapter} ${state} at ${width}px`);
        assert.ok(left.left >= 0 && bar.actions.right <= bar.w, `${chapter} ${state} at ${width}px: top-bar controls leave the viewport.`);
        assert.ok(bar.brand.left >= left.right && bar.brand.right <= bar.actions.left, `${chapter} ${state} at ${width}px: brand overlaps a top-bar control. ${JSON.stringify(bar)}`);
        assert.ok(bar.help.w >= 40 && bar.help.h >= 40 && bar.sound.w >= 40 && bar.sound.h >= 40, `${chapter} ${state} at ${width}px: control below 40px.`);
        topbarResults.push(`${chapter} ${state} ${width}px`);
      }
    }
  }
  record(
    "Game top bars keep the Help control usable at 390px and 320px",
    `${topbarResults.length} home/play layouts in both chapters; no overlap, no horizontal overflow, 40px Help targets`,
  );

  // -------------------------------------------------------------------------
  // 9. Runtime audit
  // -------------------------------------------------------------------------
  const badResponses = page.responses.filter((response) => response.status >= 400);
  const external = page.responses.filter((response) => !response.url.startsWith(BASE) && !response.url.startsWith("data:"));
  assert.deepEqual(external, [], `Unexpected external requests: ${JSON.stringify(external)}`);
  assert.equal(badResponses.length, 0, `Failed requests: ${JSON.stringify(badResponses)}`);
  assert.equal(page.exceptions.length, 0, `Browser exceptions: ${page.exceptions.join(" | ")}`);
  assert.equal(page.console.filter((entry) => entry.type === "error" || entry.type === "warning").length, 0, `Console output: ${JSON.stringify(page.console)}`);
  record(
    "Runtime audit is clean",
    `${page.responses.length} local requests, all successful; no console errors, exceptions, or external calls`,
  );

  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync(
    "reports/help-browser-qa.json",
    `${JSON.stringify({ checks, console: page.console, exceptions: page.exceptions, badResponses }, null, 2)}\n`,
    "utf8",
  );
  console.log(`\n${checks.length} Help browser checks passed.`);
} finally {
  await page.close();
}
