// What counts as a drawing: 16 by 16 pixels, one digit each, row by row.
export const COLORS = {
  black: "0", red: "1", orange: "2", yellow: "3",
  green: "4", blue: "5", purple: "6",
};
const BLANK = "9";

export const LIMITS = { name: 40, author: 24, perDay: 10, waiting: 300, body: 2000 };

export function density(pixels) {
  return [...pixels].filter(p => p !== BLANK).length / pixels.length;
}

// Drops control, formatting and stacked accent characters, which can break or spoof the page.
export function cleanText(value, max) {
  if (typeof value !== "string") return "";
  const text = value.normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/gu, " ")
    .replace(/(\p{M}{2})\p{M}+/gu, "$1")
    .replace(/\s+/g, " ").trim();
  return [...text].slice(0, max).join("").trim();
}

// Returns { drawing } or { error }.
export function checkDrawing(body) {
  const pixels = body?.pixels;
  if (typeof pixels !== "string" || !/^[0-69]{256}$/.test(pixels)) {
    return { error: "That isn't a 16 by 16 drawing." };
  }
  if (density(pixels) === 0) return { error: "Draw something first!" };
  const name = cleanText(body.name, LIMITS.name);
  if (!name) return { error: "Give your drawing a name." };
  const author = cleanText(body.author, LIMITS.author) || "anonymous";
  return { drawing: { pixels, name, author, density: density(pixels) } };
}
