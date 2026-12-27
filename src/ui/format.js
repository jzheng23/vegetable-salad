const exactFormatter = new Intl.NumberFormat("en-US");
const compactFormatter = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const COMPACT_THRESHOLD = 1_000_000;
const MIN_FIT_FONT_SIZE = 7;
const TEXT_WIDTH_PROPERTIES = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-stretch",
  "font-variant",
  "font-variant-numeric",
  "font-feature-settings",
  "letter-spacing",
  "text-transform",
];

let textWidthProbe = null;

function cleanNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.trunc(number);
}

/** Exact comma-separated integer, used for titles and tooltips. */
export function formatExact(value) {
  return exactFormatter.format(cleanNumber(value));
}

/**
 * HUD-friendly number: exact with commas below one million, then compact
 * (for example, 1.2M) so a runaway cascade can never push the score out of its
 * card. The exact value stays available in the element's title attribute.
 */
export function formatScore(value) {
  const number = cleanNumber(value);
  if (number >= COMPACT_THRESHOLD) return compactFormatter.format(number);
  return exactFormatter.format(number);
}

export function hudNumberClass(text) {
  const length = String(text).length;
  if (length >= 10) return "is-huge";
  if (length >= 8) return "is-very-long";
  if (length >= 7) return "is-long";
  return "";
}

function contentWidth(element) {
  if (!element) return 0;
  const style = getComputedStyle(element);
  return (
    element.clientWidth -
    (parseFloat(style.paddingLeft) || 0) -
    (parseFloat(style.paddingRight) || 0)
  );
}

/**
 * The width a score can occupy without touching the edges of its own card.
 * The HUD score is measured against its card; the result score may expand
 * across the result card; the goal counter shares a row with its label and
 * target text.
 */
function availableWidthFor(element) {
  const hudCard = element.closest(".hud-score");
  if (hudCard) return contentWidth(hudCard);

  const resultBox = element.closest(".result-score");
  if (resultBox) {
    const resultCard = resultBox.closest(".result-card");
    if (!resultCard) return contentWidth(resultBox);
    const style = getComputedStyle(resultBox);
    return (
      contentWidth(resultCard) -
      (parseFloat(style.paddingLeft) || 0) -
      (parseFloat(style.paddingRight) || 0) -
      (parseFloat(style.borderLeftWidth) || 0) -
      (parseFloat(style.borderRightWidth) || 0)
    );
  }

  const goalValue = element.closest(".goal-value");
  if (goalValue) {
    const row = goalValue.closest(".goal-name-row");
    if (!row) return contentWidth(goalValue);
    const name = row.querySelector(".goal-name");
    const suffix = goalValue.querySelector(".goal-of");
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const suffixStyle = suffix ? getComputedStyle(suffix) : null;
    return Math.max(
      0,
      row.clientWidth -
        gap -
        (name?.getBoundingClientRect().width || 0) -
        (suffix?.getBoundingClientRect().width || 0) -
        (suffixStyle ? parseFloat(suffixStyle.marginLeft) || 0 : 0),
    );
  }

  return 0;
}

/**
 * Measure rendered text with the element's own typography, away from any
 * transform (the result card animates from scale(.97)). A Range or
 * getBoundingClientRect on the live element would include that transform, and
 * the clipped inline-block box would hide the overflow we need to detect.
 */
function measureTextWidth(element) {
  if (!textWidthProbe) {
    textWidthProbe = document.createElement("span");
    textWidthProbe.setAttribute("aria-hidden", "true");
    Object.assign(textWidthProbe.style, {
      position: "fixed",
      top: "0",
      left: "-100000px",
      visibility: "hidden",
      pointerEvents: "none",
      whiteSpace: "nowrap",
      display: "inline-block",
    });
    document.body.append(textWidthProbe);
  }
  const source = getComputedStyle(element);
  for (const property of TEXT_WIDTH_PROPERTIES) {
    textWidthProbe.style.setProperty(property, source.getPropertyValue(property));
  }
  textWidthProbe.textContent = element.textContent;
  return textWidthProbe.getBoundingClientRect().width;
}

/**
 * Writes a formatted value and shrinks its font only as much as the actual
 * rendered glyphs need to stay inside their card. A character-count heuristic
 * is kept as a CSS fallback, but it cannot know that "123.5M" is wider than
 * "987.7B" at the same length.
 */
export function fitNumberText(element, value) {
  if (!element) return;
  const exact = cleanNumber(value);
  const text = formatScore(exact);
  element.textContent = text;
  element.title = exactFormatter.format(exact);
  element.classList.toggle("is-long", text.length >= 7);
  element.classList.toggle("is-very-long", text.length >= 8);
  element.classList.toggle("is-huge", text.length >= 10);
  element.style.removeProperty("font-size");
  if (!element.isConnected) return;

  const available = availableWidthFor(element);
  if (!(available > 0)) return;
  let width = measureTextWidth(element);
  if (width <= available) return;

  const baseSize = parseFloat(getComputedStyle(element).fontSize);
  if (!(baseSize > 0)) return;
  let size = baseSize;
  for (let pass = 0; pass < 4 && width > available; pass += 1) {
    size = Math.max(MIN_FIT_FONT_SIZE, size * (available / width) * 0.995);
    element.style.fontSize = `${size.toFixed(2)}px`;
    width = measureTextWidth(element);
  }
}

/** Formats a number of seconds as MM:SS, for example 900 → "15:00". */
export function formatClock(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}
