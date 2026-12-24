// Checks the signed pass Cloudflare Access adds once someone has signed in.
// Access already guards /review; this makes sure the page stays shut if that
// setting is ever changed or removed.
const decode = part => Uint8Array.from(
  atob(part.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const json = part => JSON.parse(new TextDecoder().decode(decode(part)));

export async function signedIn(request, env, getKeys = fetchKeys) {
  try {
    const token = request.headers.get("cf-access-jwt-assertion");
    if (!token || !env.REVIEW_AUD || !env.ACCESS_TEAM) return false;
    const [head, body, signature] = token.split(".");
    const { alg, kid } = json(head);
    if (alg !== "RS256") return false;
    const jwk = (await getKeys(env)).find(k => k.kid === kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey(
      "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5", key, decode(signature), new TextEncoder().encode(`${head}.${body}`));
    if (!valid) return false;
    const claims = json(body);
    const now = Date.now() / 1000;
    return claims.iss === env.ACCESS_TEAM
      && [claims.aud].flat().includes(env.REVIEW_AUD)
      && claims.exp > now && !(claims.nbf > now + 60);
  } catch {
    return false;
  }
}

async function fetchKeys(env) {
  const res = await fetch(`${env.ACCESS_TEAM}/cdn-cgi/access/certs`, { cf: { cacheTtl: 3600 } });
  return (await res.json()).keys;
}
