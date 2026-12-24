import test from "node:test";
import assert from "node:assert/strict";
import { checkDrawing, cleanText, density } from "./src/rules.js";
import { signedIn } from "./src/access.js";
import * as pages from "./src/pages.js";

const blank = "9".repeat(256);
const dot = `0${blank.slice(1)}`;

test("only real drawings are accepted", () => {
  assert.equal(checkDrawing({ pixels: dot, name: " a  dot " }).drawing.name, "a dot");
  assert.equal(checkDrawing({ pixels: dot, name: "x" }).drawing.author, "anonymous");
  assert.equal(checkDrawing({ pixels: "0".repeat(256), name: "full" }).drawing.density, 1);
  for (const pixels of [blank, dot.slice(1), `${dot}0`, dot.replace("0", "7"), dot.replace("0", "\n"), [dot], 5, undefined]) {
    assert.ok(checkDrawing({ pixels, name: "x" }).error, String(pixels));
  }
  for (const name of ["", "   ", "\u200b\u202e", null, 5]) assert.ok(checkDrawing({ pixels: dot, name }).error);
  assert.ok(checkDrawing(null).error);
});

test("text is trimmed to size without control characters", () => {
  assert.equal(cleanText("a\u202eb\nc", 10), "a b c");
  assert.equal([...cleanText("🐟".repeat(50), 40)].length, 40);
  assert.equal(density(dot), 1 / 256);
});

test("names can't inject markup", () => {
  const out = pages.picture({ id: 1, pixels: dot, name: `<script>"'`, author: `"><img src=x>`, status: "approved" });
  assert.ok(!out.includes("<script>\"") && !out.includes("<img"));
  assert.ok(out.includes("&lt;script&gt;&quot;&#39;"));
});

test("the review page only accepts Access's own signature", async () => {
  const env = { ACCESS_TEAM: "https://team.example", REVIEW_AUD: "review" };
  const algorithm = { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" };
  const make = () => crypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const [real, other] = [await make(), await make()];
  const jwk = { ...await crypto.subtle.exportKey("jwk", real.publicKey), kid: "k" };
  const b64 = data => Buffer.from(data).toString("base64url");
  const check = async (claims, key = real, header = {}) => {
    const text = [{ alg: "RS256", kid: "k", ...header }, { iss: env.ACCESS_TEAM, aud: ["review"], exp: Date.now() / 1000 + 60, ...claims }]
      .map(part => b64(JSON.stringify(part))).join(".");
    const signature = b64(await crypto.subtle.sign(algorithm.name, key.privateKey, Buffer.from(text)));
    const request = new Request("https://x", { headers: { "cf-access-jwt-assertion": `${text}.${signature}` } });
    return signedIn(request, env, async () => [jwk]);
  };
  assert.equal(await check({}), true);
  assert.equal(await check({ aud: ["another app"] }), false);
  assert.equal(await check({ iss: "https://elsewhere" }), false);
  assert.equal(await check({ exp: 1 }), false);
  assert.equal(await check({ exp: undefined }), false);
  assert.equal(await check({}, other), false);
  assert.equal(await check({}, real, { alg: "none" }), false);
  assert.equal(await signedIn(new Request("https://x"), env, async () => [jwk]), false);
});
