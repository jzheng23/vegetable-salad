/**
 * Real-browser checks for the in-game Help overlay. Requires the local server
 * and the same headless Chrome setup as the other QA scripts:
 *   node --experimental-websocket scripts/browser-qa-help.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { BrowserSession } from "./cdp.mjs";

const BASE = "http://127.0.0.1:4173";
const PORT = Number(process.env.CDP_PORT || 9333);
const checks = [];
const record = (name, detail = "") => {
  checks.push({ name, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
};

const EXPECTED_SPECIALS = [
  ["Julienne", "Four in a line. Clears the whole line."],
  ["Crouton Burst", "Cross two runs of three. Clears the area around it."],
  ["Dressing Bottle", "Five in a line. Swap it with a vegetable to clear that color."],
  ["Snap Pea Square only", "Four in a 2×2. Swap it beside a vegetable to eat a helpful target."],
];
const EXPECTED_OBSTACLES = [
  ["Dressing", "Match or blast the vegetable on top to peel one layer."],
  ["Lettuce Wrap", "Match or blast beside it to peel one layer."],
  ["Mushroom", "Can’t be swapped. Clear below it to drop and collect it."],
];
const EXPECTED_COMBOS = [
  ["Julienne + Julienne", "Clears the full row and column through both."],
  ["Burst + Burst", "Clears a 5×5 area around the second Burst."],
  ["Julienne + Burst", "Clears a 3-wide cross through the Burst."],
  ["Bottle + Bottle", "Clears every piece on the board."],
  ["Bottle + Julienne", "Turns every piece of that color into Julienne, then clears them."],
  ["Bottle + Burst", "Turns every piece of that color into Crouton Burst, then clears them."],
];

const page = await BrowserSession.open(PORT, `${BASE}/`);
await page.setMotionPreference("no-preference");
await page.viewport(1440, 1000);

async function fresh(url) {
  await page.navigate(url);
  await page.evaluate(`localStorage.removeItem("vegetable-salad:save:v1")`);
  await page.reload();
  await page.sleep(320);
}

async function openLevel(level) {
  await page.evaluate(`document.querySelector('.level-btn[data-level="${level}"]').click()`);
  await page.waitFor(
    `document.querySelector(".board")?.getAttribute("aria-busy") === "false" && document.querySelectorAll(".tile").length > 0`,
    15000,
  );
  await page.sleep(250);
}

async function openHelp() {
  assert.equal(await page.evaluate(`document.querySelectorAll(".help-overlay").length`), 0, "Help should start closed.");
  await page.evaluate(`document.querySelector(".help-btn").click()`);
  await page.waitFor(`document.querySelector(".help-overlay")?.classList.contains("is-visible") === true`, 3000);
  await page.sleep(120);
}

async function closeHelpWith(selector) {
  await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await page.waitFor(`!document.querySelector(".help-overlay")`, 3000);
  await page.sleep(100);
}

async function waitForClosed() {
  await page.waitFor(`!document.querySelector(".help-overlay")`, 3000);
  await page.sleep(100);
}

const readPageState = () =>
  page.evaluate(`(() => ({
    href: location.href,
    path: location.pathname,
    view: document.querySelector(".view-play") ? "play" : "home",
    levelButtons: document.querySelectorAll(".level-btn").length,
    tiles: document.querySelectorAll(".tile").length,
    moves: document.querySelector('[data-hud="moves"]')?.textContent ?? null,
    score: document.querySelector('[data-hud="score"]')?.textContent ?? null,
    heading: document.querySelector(".level-intro h1")?.textContent ?? null,
    selected: document.querySelectorAll(".tile.is-selected").length,
    overlay: Boolean(document.querySelector(".help-overlay")),
    helpButtonFocused: document.activeElement?.classList.contains("help-btn") ?? false
  }))()`);

const readOverlay = () =>
  page.evaluate(`(() => {
    const clean = (value) => value.replace(/\\s+/g, " ").trim();
    const rect = (element) => {
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const overlay = document.querySelector(".help-overlay");
    const card = overlay?.querySelector(".help-card");
    const helpButton = document.querySelector(".help-btn");
    const shell = document.querySelector(".home-shell, .play-shell");
    return {
      helpButton: helpButton ? {
        tag: helpButton.tagName,
        href: helpButton.getAttribute("href"),
        target: helpButton.getAttribute("target"),
        popup: helpButton.getAttribute("aria-haspopup"),
        label: helpButton.getAttribute("aria-label"),
        title: helpButton.getAttribute("title"),
        text: clean(helpButton.textContent),
        icon: Boolean(helpButton.querySelector("svg"))
      } : null,
      overlay: Boolean(overlay),
      role: overlay?.getAttribute("role") ?? null,
      modal: overlay?.getAttribute("aria-modal") ?? null,
      labelledby: overlay?.getAttribute("aria-labelledby") ?? null,
      title: clean(document.querySelector(".help-head h2")?.textContent ?? ""),
      headings: [...document.querySelectorAll(".help-section h3")].map((el) => clean(el.textContent)),
      pieces: [...document.querySelectorAll(".help-section:not(.help-combos-section) .help-piece")].map((el) => ({
        section: clean(el.closest(".help-section")?.querySelector("h3")?.textContent ?? ""),
        name: clean(el.querySelector("h4")?.textContent ?? ""),
        text: clean(el.querySelector("p")?.textContent ?? "")
      })),
      combos: [...document.querySelectorAll(".help-combos li")].map((el) => ({
        pair: clean(el.querySelector(".help-combo-copy strong")?.textContent ?? ""),
        text: clean(el.querySelector(".help-combo-copy > span")?.textContent ?? ""),
        icons: el.querySelectorAll(".help-glyph-small").length,
        iconsDrawn: [...el.querySelectorAll(".help-glyph-small")].every((g) => g.querySelector("svg, .dressing-sheen"))
      })),
      glyphs: [...document.querySelectorAll(".help-section:not(.help-combos-section) .help-glyph")].map((el) => ({ name: el.dataset.glyph, drawn: Boolean(el.querySelector("svg, .dressing-sheen")), box: rect(el) })),
      card: rect(card),
      overlayBox: rect(overlay),
      closeButton: rect(document.querySelector(".help-close")),
      footButton: rect(document.querySelector(".help-foot .btn")),
      scroll: card ? { height: card.clientHeight, scrollHeight: card.scrollHeight, top: card.scrollTop } : null,
      words: clean(card?.innerText ?? "").split(/\\s+/).filter(Boolean).length,
      viewport: { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight },
      activeClass: document.activeElement?.className ?? "",
      activeAction: document.activeElement?.getAttribute("data-action") ?? null,
      activeInside: Boolean(overlay && overlay.contains(document.activeElement)),
      backgroundInert: Boolean(shell && [...shell.children].every((el) => (el.classList.contains("help-overlay") ? !el.inert : el.inert))),
      hasBasics: Boolean(document.querySelector(".help-steps, .help-lede, .help-boards")),
      linksInside: [...(overlay?.querySelectorAll("a[href]") ?? [])].map((a) => a.getAttribute("href"))
    };
  })()`);

function assertContent(overlay) {
  assert.equal(overlay.role, "dialog");
  assert.equal(overlay.modal, "true");
  assert.equal(overlay.labelledby, "help-title");
  assert.equal(overlay.title, "Help");
  assert.deepEqual(overlay.headings, ["Specials", "Obstacles", "Combinations"]);
  assert.equal(overlay.pieces.length, 7);
  assert.deepEqual(
    overlay.pieces.filter((piece) => piece.section === "Specials").map((piece) => [piece.name, piece.text]),
    EXPECTED_SPECIALS,
  );
  assert.deepEqual(
    overlay.pieces.filter((piece) => piece.section === "Obstacles").map((piece) => [piece.name, piece.text]),
    EXPECTED_OBSTACLES,
  );
  assert.deepEqual(overlay.combos.map((combo) => [combo.pair, combo.text]), EXPECTED_COMBOS);
  assert.deepEqual(overlay.combos.map((combo) => combo.icons), [2, 2, 2, 2, 2, 2], "each combination should show its icons");
  assert.ok(overlay.combos.every((combo) => combo.iconsDrawn), "every combination icon should be drawn");
  assert.ok(overlay.combos.every((combo) => !combo.pair.includes("Snap Pea")), "additive Snap Pea pair combinations should be omitted");
  assert.ok(overlay.combos.every((combo) => !combo.text.includes("eat targets")), "additive combo text should be omitted");
  assert.equal(overlay.combos.length, 6, "Bottle + Julienne and Bottle + Burst should be separate rows");
  assert.equal(overlay.hasBasics, false, "the overlay should not include the old basics, intro, or board notes");
  assert.deepEqual(overlay.linksInside, []);
  assert.equal(overlay.glyphs.length, 7);
  assert.deepEqual(
    overlay.glyphs.map((glyph) => glyph.name),
    ["julienne", "burst", "bottle", "fish", "dressing", "wrap", "mushroom"],
  );
  assert.ok(overlay.glyphs.every((glyph) => glyph.drawn && glyph.box.width >= 30 && glyph.box.height >= 30), JSON.stringify(overlay.glyphs));
  assert.ok(overlay.words <= 180, `Help should remain brief; found ${overlay.words} words.`);
}

try {
  // -------------------------------------------------------------------------
  // 1. Square home: opens in place, dialog semantics, background inert
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 24`);
  const squareHomeBefore = await readPageState();
  const initial = await readOverlay();
  assert.deepEqual(initial.helpButton, {
    tag: "BUTTON",
    href: null,
    target: null,
    popup: "dialog",
    label: "How to play",
    title: "How to play",
    text: "Help",
    icon: true,
  });
  await openHelp();
  const squareHomeOpen = await readPageState();
  const squareHomeOverlay = await readOverlay();
  assert.equal(squareHomeOpen.href, squareHomeBefore.href, "opening Help must not navigate");
  assert.equal(squareHomeOpen.view, "home");
  assert.equal(squareHomeOpen.overlay, true);
  assert.equal(squareHomeOverlay.backgroundInert, true);
  assert.equal(squareHomeOverlay.activeInside, true);
  assert.match(squareHomeOverlay.activeClass, /help-close/);
  record(
    "The Help button opens an in-game overlay on Square home",
    "a dialog over the level list with the page behind it inert; no navigation or new tab",
  );

  // -------------------------------------------------------------------------
  // 2. Content: only Specials, Obstacles, and non-additive Combinations
  // -------------------------------------------------------------------------
  assertContent(squareHomeOverlay);
  await page.screenshot("artifacts/help-overlay-desktop.png");
  record(
    "Help contains only Specials, Obstacles, and Combinations",
    `4 specials, 3 obstacles, ${squareHomeOverlay.combos.length} merged combos; ${squareHomeOverlay.words} words; additive Snap Pea combos omitted; 7 art glyphs`,
  );

  // -------------------------------------------------------------------------
  // 3. Every close path dismisses the overlay and returns focus
  // -------------------------------------------------------------------------
  await closeHelpWith(".help-close");
  const afterX = await readPageState();
  assert.equal(afterX.overlay, false);
  assert.equal(afterX.href, squareHomeBefore.href);
  assert.equal(afterX.levelButtons, 24);
  assert.equal(afterX.helpButtonFocused, true);
  assert.equal(await page.evaluate(`document.querySelector(".topbar").inert`), false);

  await openHelp();
  await page.key("Escape");
  await waitForClosed();
  assert.equal((await readPageState()).helpButtonFocused, true);

  await openHelp();
  await page.mouseClick(4, 4);
  await waitForClosed();
  assert.equal((await readPageState()).helpButtonFocused, true);

  await openHelp();
  await closeHelpWith(".help-foot .btn");
  assert.equal((await readPageState()).helpButtonFocused, true);
  record(
    "Close, Escape, backdrop, and the bottom button all dismiss Help",
    "each returns focus to the top-bar Help button and restores the level list",
  );

  // -------------------------------------------------------------------------
  // 4. Focus stays inside the overlay while tabbing
  // -------------------------------------------------------------------------
  await openHelp();
  await page.evaluate(`document.querySelector(".help-foot .btn").focus()`);
  await page.key("Tab");
  await page.sleep(100);
  let focusState = await readOverlay();
  assert.equal(focusState.activeInside, true);
  assert.match(focusState.activeClass, /help-close/);
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", modifiers: 8 });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", modifiers: 8 });
  await page.sleep(100);
  focusState = await readOverlay();
  assert.equal(focusState.activeInside, true);
  assert.match(focusState.activeClass, /btn btn-primary/);
  await closeHelpWith(".help-close");
  record("Keyboard focus stays inside the Help overlay", "Tab wraps from the bottom Close button to the top close control; Shift+Tab wraps back");

  // -------------------------------------------------------------------------
  // 5. Hex home uses the same overlay in place
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/hex.html`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`);
  const hexHomeBefore = await readPageState();
  await openHelp();
  const hexHomeOverlay = await readOverlay();
  const hexHomeOpen = await readPageState();
  assert.equal(hexHomeOpen.href, hexHomeBefore.href);
  assert.equal(hexHomeOpen.path, "/hex.html");
  assert.equal(hexHomeOpen.levelButtons, 25);
  assert.equal(hexHomeOverlay.backgroundInert, true);
  assertContent(hexHomeOverlay);
  await closeHelpWith(".help-foot .btn");
  assert.equal((await readPageState()).href, hexHomeBefore.href);
  record("Hex home opens the same Help overlay in place", "the 25-level hex board stays underneath; no navigation");

  // -------------------------------------------------------------------------
  // 6. Square play: board, moves, and score stay put behind the overlay
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 24`);
  await openLevel(1);
  const squarePlayBefore = await readPageState();
  await openHelp();
  const squarePlayOverlay = await readOverlay();
  const squarePlayDuring = await readPageState();
  assert.equal(squarePlayDuring.href, squarePlayBefore.href);
  assert.equal(squarePlayDuring.view, "play");
  assert.deepEqual(
    { tiles: squarePlayDuring.tiles, moves: squarePlayDuring.moves, score: squarePlayDuring.score, heading: squarePlayDuring.heading, selected: squarePlayDuring.selected },
    { tiles: squarePlayBefore.tiles, moves: squarePlayBefore.moves, score: squarePlayBefore.score, heading: squarePlayBefore.heading, selected: squarePlayBefore.selected },
  );
  assert.equal(squarePlayOverlay.backgroundInert, true);
  await page.screenshot("artifacts/help-overlay-square-play.png");
  await closeHelpWith(".help-foot .btn");
  const squarePlayAfter = await readPageState();
  assert.deepEqual(
    { view: squarePlayAfter.view, tiles: squarePlayAfter.tiles, moves: squarePlayAfter.moves, score: squarePlayAfter.score, heading: squarePlayAfter.heading, selected: squarePlayAfter.selected },
    { view: squarePlayBefore.view, tiles: squarePlayBefore.tiles, moves: squarePlayBefore.moves, score: squarePlayBefore.score, heading: squarePlayBefore.heading, selected: squarePlayBefore.selected },
  );
  assert.equal(squarePlayAfter.helpButtonFocused, true);
  record(
    "Help over Square play leaves the level exactly as it was",
    "64 tiles, moves, score, and heading stay unchanged while the overlay opens and closes",
  );

  // -------------------------------------------------------------------------
  // 7. Hex play: the 61-tile board stays put behind the overlay
  // -------------------------------------------------------------------------
  await fresh(`${BASE}/hex.html`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`);
  await openLevel(25);
  const hexPlayBefore = await readPageState();
  await openHelp();
  const hexPlayOverlay = await readOverlay();
  const hexPlayDuring = await readPageState();
  assert.equal(hexPlayDuring.href, hexPlayBefore.href);
  assert.equal(hexPlayDuring.path, "/hex.html");
  assert.equal(hexPlayDuring.tiles, 61);
  assert.equal(hexPlayDuring.moves, hexPlayBefore.moves);
  assert.equal(hexPlayDuring.score, hexPlayBefore.score);
  assert.equal(hexPlayDuring.heading, hexPlayBefore.heading);
  assert.equal(hexPlayOverlay.backgroundInert, true);
  await page.key("Escape");
  await waitForClosed();
  const hexPlayAfter = await readPageState();
  assert.equal(hexPlayAfter.href, hexPlayBefore.href);
  assert.equal(hexPlayAfter.tiles, 61);
  assert.equal(hexPlayAfter.moves, hexPlayBefore.moves);
  assert.equal(hexPlayAfter.score, hexPlayBefore.score);
  assert.equal(hexPlayAfter.helpButtonFocused, true);
  record(
    "Help over Hex play leaves the 61-tile board untouched",
    "Escape closes it in place; the level stays open with the same board, moves, and score",
  );

  // -------------------------------------------------------------------------
  // 8. Phone layouts: the overlay fits and scrolls inside the screen
  // -------------------------------------------------------------------------
  const phoneResults = [];
  for (const [width, height] of [
    [390, 844],
    [320, 700],
  ]) {
    await page.viewport(width, height, { mobile: true, touch: true });
    await fresh(`${BASE}/`);
    await page.waitFor(`document.querySelectorAll(".level-btn").length === 24`);
    await openHelp();
    const view = await readOverlay();
    assert.ok(view.card.left >= 0 && view.card.right <= width, `card out of viewport horizontally at ${width}px: ${JSON.stringify(view.card)}`);
    assert.ok(view.card.top >= 0 && view.card.bottom <= height, `card out of viewport vertically at ${width}px: ${JSON.stringify(view.card)}`);
    assert.ok(view.viewport.scrollWidth <= width, `page overflow at ${width}px: ${view.viewport.scrollWidth}`);
    assert.ok(view.closeButton.width >= 40 && view.closeButton.height >= 40, "top close control should be at least 40px");
    assert.ok(view.footButton.width >= 40 && view.footButton.height >= 40, "bottom Close button should be at least 40px");
    assert.ok(view.glyphs.every((glyph) => glyph.box.width >= 36 && glyph.box.height >= 36), JSON.stringify(view.glyphs));
    assert.equal(view.activeInside, true);
    await page.screenshot(`artifacts/help-overlay-mobile-${width}.png`);
    await page.evaluate(`document.querySelector(".help-card").scrollTop = document.querySelector(".help-card").scrollHeight`);
    await page.sleep(120);
    const scrolled = await readOverlay();
    assert.ok(scrolled.footButton.left >= 0 && scrolled.footButton.right <= width, `footer Close out of view at ${width}px`);
    assert.ok(scrolled.footButton.top >= 0 && scrolled.footButton.bottom <= height, `footer Close below the screen at ${width}px`);
    await closeHelpWith(".help-foot .btn");
    assert.equal((await readPageState()).overlay, false);
    phoneResults.push(`${width}×${height}: card ${view.card.width}×${view.card.height}, content ${view.scroll.scrollHeight}px in ${view.scroll.height}px, no overflow`);
  }
  record("The Help overlay fits 390px and 320px phones", phoneResults.join("; "));

  // -------------------------------------------------------------------------
  // 9. Top bars with the Help button still fit narrow phones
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
          const rect = (selector) => { const el = document.querySelector(selector); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) }; };
          const back = rect(".back-btn"), spacer = rect(".topbar-spacer"), brand = rect(".brand"), actions = rect(".topbar-actions"), help = rect(".help-btn"), sound = rect(".sound-toggle");
          return { back, spacer, brand, actions, help, sound, sw: document.documentElement.scrollWidth, w: innerWidth };
        })()`);
      for (const state of ["home", "play"]) {
        if (state === "play") await openLevel(level);
        const bar = await readBar();
        const left = bar.back ?? bar.spacer;
        assert.ok(bar.sw <= bar.w, `${chapter} ${state} at ${width}px overflows horizontally.`);
        assert.ok(left && bar.brand && bar.actions && bar.help && bar.sound, `missing top-bar part on ${chapter} ${state} at ${width}px`);
        assert.ok(left.left >= 0 && bar.actions.right <= bar.w, `${chapter} ${state} at ${width}px: top-bar controls leave the viewport.`);
        assert.ok(bar.brand.left >= left.right && bar.brand.right <= bar.actions.left, `${chapter} ${state} at ${width}px: brand overlaps a control. ${JSON.stringify(bar)}`);
        assert.ok(bar.help.width >= 40 && bar.help.height >= 40 && bar.sound.width >= 40 && bar.sound.height >= 40, `${chapter} ${state} at ${width}px: control below 40px.`);
        topbarResults.push(`${chapter} ${state} ${width}px`);
      }
    }
  }
  record(
    "Game top bars keep the Help button usable at 390px and 320px",
    `${topbarResults.length} home/play layouts in both chapters; no overlap, no horizontal overflow, 40px Help targets`,
  );

  // -------------------------------------------------------------------------
  // 10. Runtime audit
  // -------------------------------------------------------------------------
  const badResponses = page.responses.filter((response) => response.status >= 400);
  const external = page.responses.filter((response) => !response.url.startsWith(BASE) && !response.url.startsWith("data:"));
  assert.deepEqual(external, [], `Unexpected external requests: ${JSON.stringify(external)}`);
  assert.equal(badResponses.length, 0, `Failed requests: ${JSON.stringify(badResponses)}`);
  assert.equal(page.exceptions.length, 0, `Browser exceptions: ${page.exceptions.join(" | ")}`);
  assert.equal(page.console.filter((entry) => entry.type === "error" || entry.type === "warning").length, 0, `Console output: ${JSON.stringify(page.console)}`);
  record("Runtime audit is clean", `${page.responses.length} local requests, all successful; no console errors, exceptions, or external calls`);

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
