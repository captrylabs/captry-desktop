// Checks that captry.app/desktop serves exactly the newest published release.
//
//   node verify.mjs [https://captry.app]
//
// Works from the public captry-desktop repository (next to desktop/) and from
// the app's own repository (tools/desktop-viewer/). It:
//
// 1. checks the source here is the newest release: index.html and every file
//    hash to what releases.json records, and so do the page's headers in
//    _headers, for releases that record them; and that releases.json lists
//    each release once, newest first;
// 2. fetches the live page, without following a redirect, and checks it is
//    the newest release, or the one before it for a while after the newest
//    was sealed (publish.mjs runs just before the deploy): 6 hours after the
//    time a release records, or, for releases that record only a date, until
//    the end of the day after it. A rollback to an older release fails;
// 3. checks the page's headers against the ones its release records (every
//    header _headers gives /desktop/, those from /* included), and fails on
//    a header that could send the page or what it reports elsewhere when the
//    release does not set it (but for the error reporting Cloudflare adds
//    of its own: hostsOwn), and on any other header that is neither the
//    release's nor one the host adds to every answer (HOSTS_OWN). A release
//    that recorded none is skipped, but for the newest, which is held to
//    _headers here. The page's Content-Type must be exactly HTML in UTF-8;
// 4. fetches every script the page pins and checks each against its SHA-384,
//    its Content-Type and its headers by the same rule as the page's, and
//    the manifest against the release, for releases that record it;
// 5. fetches every other page on the site, and a page that does not exist,
//    and checks that each answer runs no script. They share the page's
//    storage, where its key is kept, so a script on any of them could use
//    that key. A release that records them (from release 89) names the pages
//    and the whole Content-Security-Policy they carry; for one that does not,
//    / and /privacy/ are checked, and the policy must have script-src 'none'.
//
// Exits 1 on a mismatch, and 2 when it could not check at all (the site was
// unreachable or too slow, or refused this machine). Needs Node 18 or later.

import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

/** Whether a path pattern in _headers (/*, /desktop/*, /a/:name) covers [at]. */
function covers(pattern, at) {
  const re = pattern.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/:\w+/g, "[^/]+")).join(".*");
  return new RegExp(`^${re}$`).test(at);
}

/**
 * The headers _headers gives the page at [at], as Cloudflare Pages applies
 * them: every block that covers it, in order; "! Name" takes away what an
 * earlier block set, and a name set twice is joined with ", ". Names in
 * lower case, sorted, so two sets compare as text.
 */
export function headersFor(file, at = "/desktop/") {
  const out = new Map();
  let on = false;
  for (const line of file.replace(/\r\n/g, "\n").split("\n")) {
    const text = line.trim();
    if (!text || text.startsWith("#")) continue;
    if (!/^[ \t]/.test(line)) {
      on = covers(text, at);
      continue;
    }
    if (!on) continue;
    const detach = /^!\s*([A-Za-z0-9-]+)$/.exec(text);
    if (detach) {
      out.delete(detach[1].toLowerCase());
      continue;
    }
    const m = /^([A-Za-z0-9-]+):\s*(.*)$/.exec(text);
    if (!m) continue;
    const name = m[1].toLowerCase();
    out.set(name, out.has(name) ? `${out.get(name)}, ${m[2]}` : m[2]);
  }
  return Object.fromEntries([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

// Headers no release sets, any of which could send the page somewhere else,
// report on it to an address of someone else's choosing, or leave something
// in the browser. Served when the release does not set it, it is a mismatch.
export const WATCHED = ["refresh", "location", "content-security-policy-report-only", "reporting-endpoints", "report-to", "nel", "link", "set-cookie"];

/**
 * Whether a served report-to or nel is the host's own. Cloudflare adds both
 * to what it serves, for its Network Error Logging: a browser that fails to
 * reach the site tells Cloudflare so. That is the one case let through, and
 * only in exactly that form: a single report-to group, cf-nel, whose every
 * endpoint is https on a one-letter host of nel.cloudflare.com (a.nel, b.nel:
 * Cloudflare moves between them), and a nel that reports to that group.
 * Anything else under either name is still a mismatch.
 */
export function hostsOwn(name, value) {
  try {
    const v = JSON.parse(value);
    if (name === "nel") return v.report_to === "cf-nel";
    if (name !== "report-to" || v.group !== "cf-nel" || !Array.isArray(v.endpoints) || !v.endpoints.length) return false;
    return v.endpoints.every((e) => {
      const url = new URL(e.url);
      return url.protocol === "https:" && /^[a-z]\.nel\.cloudflare\.com$/.test(url.hostname);
    });
  } catch (e) {
    return false;
  }
}

/** A served value as it may be printed: one line, quoted, short, no backticks. */
export function shown(value) {
  const s = JSON.stringify(String(value)).replace(/`/g, "\\u0060");
  return s.length > 300 ? `${s.slice(0, 300)}…"` : s;
}

/**
 * Compares the headers served ([get] reads one by name, null when absent)
 * with [wanted], a release's headers. Returns lines: [true, text] passes and
 * [false, text] mismatches.
 */
export function compareHeaders(wanted, get) {
  const lines = [];
  for (const [name, value] of Object.entries(wanted)) {
    const served = get(name);
    if (served === value) lines.push([true, name]);
    else lines.push([false, `${name} is ${served === null ? "missing" : shown(served)}, not the release's`]);
  }
  return lines.concat(watchedLines(wanted, get));
}

/** The WATCHED half of compareHeaders: what is served under a watched name the release does not set. */
export function watchedLines(wanted, get) {
  const lines = [];
  for (const name of WATCHED) {
    if (Object.hasOwn(wanted, name)) continue;
    const served = get(name);
    if (served === null) continue;
    if (hostsOwn(name, served)) lines.push([true, `${name} (Cloudflare's own error reporting)`]);
    else lines.push([false, `${name} is served as ${shown(served)}, and the release sets no ${name}`]);
  }
  return lines;
}

// Headers Cloudflare Pages puts on what it serves whatever _headers says:
// the transport, its caching, its own identifiers. Any other header on the
// page or a script that its release does not set is a mismatch, as new
// headers keep appearing that change what a page does (Clear-Site-Data,
// Speculation-Rules, Service-Worker-Allowed). content-type is checked on its
// own, against TYPES; nel and report-to are WATCHED, and pass only as
// Cloudflare's own. Some are here because the host may send them, not
// because it is known to: none of them can run anything or send the page
// elsewhere, and a false alarm every hour would bury a real one.
export const HOSTS_OWN = [
  "accept-ranges", "access-control-allow-origin", "age", "alt-svc", "cf-cache-status", "cf-ray", "connection",
  "content-encoding", "content-length", "content-type", "date", "etag", "expect-ct", "keep-alive", "last-modified",
  "server", "server-timing", "strict-transport-security", "transfer-encoding", "vary",
];

// What the page and its scripts are served as. A charset other than UTF-8
// would have the browser read the same bytes as different text. Modules are
// always read as UTF-8, and Pages may name JavaScript either way.
export const TYPES = {
  page: ["text/html; charset=utf-8"],
  script: ["application/javascript", "application/javascript; charset=utf-8", "text/javascript", "text/javascript; charset=utf-8"],
};

/**
 * Whether a served Speculation-Rules is the host's own: Cloudflare's Speed
 * Brain names rules it serves under /cdn-cgi/ on the same site. Anything
 * else under that name is a mismatch.
 */
export function hostsOwnRules(value) {
  return value.split(",").every((item) => /^"\/cdn-cgi\/[^"\s]*"$/.test(item.trim()));
}

/**
 * Lines for every served header ([served], [name, value] pairs) that is
 * neither in [wanted], a release's headers, nor the host's own, nor WATCHED
 * (compareHeaders and watchedLines report those). Only mismatches: [false, text].
 */
export function strayHeaders(wanted, served) {
  const lines = [];
  for (const [name, value] of served) {
    if (Object.hasOwn(wanted, name) || WATCHED.includes(name) || HOSTS_OWN.includes(name)) continue;
    if (name === "speculation-rules" && hostsOwnRules(value)) continue;
    lines.push([false, `${name} is served as ${shown(value)}, and the release sets no ${name}`]);
  }
  return lines;
}

/**
 * Whether a Content-Security-Policy runs no script at all: one of its
 * policies (a served header can join several with ", ", and a browser
 * enforces each) has script-src 'none', and neither script-src-elem nor
 * script-src-attr there allows more.
 */
export function runsNoScript(csp) {
  if (typeof csp !== "string") return false;
  return csp.split(",").some((policy) => {
    const directives = new Map();
    for (const part of policy.split(";")) {
      const [name, ...values] = part.trim().split(/\s+/);
      if (name && !directives.has(name.toLowerCase())) directives.set(name.toLowerCase(), values.join(" ").toLowerCase());
    }
    const none = (name) => directives.get(name) === "'none'";
    return none("script-src") && ["script-src-elem", "script-src-attr"].every((n) => !directives.has(n) || none(n));
  });
}

// A path no page has, standing for every address that does not exist: the
// site answers it with 404.html. verify.mjs asks for a new random one each
// time, so the answer cannot be one kept for this check.
export const PROBE = "/no-such-page";

/**
 * What a release records of the rest of the site: the address of every
 * other page, and the Content-Security-Policy _headers ([file]) gives them,
 * which must be the same for all of them and for a page that does not
 * exist, and must run no script. Throws otherwise.
 */
export function elsewhereFor(file, pages) {
  const policies = new Set([...pages, PROBE].map((at) => headersFor(file, at)["content-security-policy"]));
  const [csp] = policies;
  if (policies.size !== 1 || !runsNoScript(csp)) {
    throw new Error("_headers does not give every page outside /desktop/ one Content-Security-Policy with script-src 'none'");
  }
  return { "content-security-policy": csp, pages };
}

// The other pages, for releases that do not record them (88 and before).
export const PAGES_BEFORE_RECORD = ["/", "/privacy/"];

/**
 * The name a release goes by: its number's tens and ones after "1.", so 92 is
 * v1.9.2 and 105 is v1.10.5 (versionOf in web/desktop/library.js, which the
 * page shows; this file stands alone in the public repository, so it is
 * written again here, and test.mjs holds the two together).
 */
export function versionOf(release) {
  const n = Number(release);
  return `v1.${Math.floor(n / 10)}.${n % 10}`;
}

/** Whether releases.json lists each release once, newest first. */
export function releasesInOrder(published) {
  return published.every((r, i) => Number.isInteger(r.release) && (i === 0 || published[i - 1].release > r.release));
}

// How long after the newest release is sealed the one before it may still
// be live: publish.mjs, then the deploy, then every edge serving it.
export const PREVIOUS_HOURS = 6;

/**
 * Whether [at], the index of the live release in [published], is right at
 * [now]: the newest, or the one before it until PREVIOUS_HOURS after the
 * newest was sealed. A newest release that records only a date (88 and
 * before) keeps the rule it was published under: until the end of the day
 * after that date (UTC).
 */
export function liveIsRight(published, at, now) {
  if (at === 0) return true;
  if (at !== 1) return false;
  const { sealed, date } = published[0];
  if (sealed !== undefined) return now < Date.parse(sealed) + PREVIOUS_HOURS * 3_600_000;
  return now < Date.parse(date) + 2 * 86_400_000;
}

async function main() {
  const origin = (process.argv[2] ?? "https://captry.app").replace(/\/$/, "");
  const sha = (algo, bytes, enc = "hex") => createHash(algo).update(bytes).digest(enc);

  // The source: desktop/ beside this file, or web/desktop/ in the app's repository.
  let dir;
  for (const candidate of ["./desktop/", "../../web/desktop/"]) {
    const url = new URL(candidate, import.meta.url);
    try {
      await readFile(new URL("releases.json", url));
      dir = url;
      break;
    } catch (e) {
      // Try the next layout.
    }
  }
  if (!dir) throw new Error("releases.json not found beside this script");
  const published = JSON.parse(await readFile(new URL("releases.json", dir), "utf8")).releases;

  let ok = true;
  const pass = (line) => console.log(`ok    ${line}`);
  const fail = (line) => {
    ok = false;
    console.log(`FAIL  ${line}`);
  };

  // 1. The source in this repository is the newest release.
  // Out of order, "the newest" and "the one before it" would not mean what
  // the checks below take them to, and a number listed twice was resealed.
  if (!releasesInOrder(published)) fail("releases.json does not list each release once, newest first");
  const newest = published[0];
  const localIndex = await readFile(new URL("index.html", dir));
  if (sha("sha256", localIndex) === newest.index) pass(`the source here is ${versionOf(newest.release)}`);
  else fail(`the source here does not hash to ${versionOf(newest.release)}`);
  for (const [name, expected] of Object.entries(newest.files)) {
    const bytes = await readFile(new URL(name, dir)).catch(() => null);
    if (!bytes || sha("sha256", bytes) !== expected) fail(`${name} here is not the one in ${versionOf(newest.release)}`);
  }
  const headersFile = await readFile(new URL("../_headers", dir), "utf8").catch(() => null);
  const local = headersFile ? headersFor(headersFile) : null;
  if (newest.headers && local && JSON.stringify(local) !== JSON.stringify(newest.headers)) {
    fail(`_headers here does not give the page the headers ${versionOf(newest.release)} records`);
  }
  if (newest.elsewhere && headersFile) {
    const record = newest.elsewhere["content-security-policy"];
    if ([...newest.elsewhere.pages, PROBE].some((at) => headersFor(headersFile, at)["content-security-policy"] !== record)) {
      fail(`_headers here does not give the other pages the policy ${versionOf(newest.release)} records`);
    }
  }

  // 2. The live page is the newest release.
  // Not being able to look is not a mismatch, and is reported as its own thing:
  // no answer, no answer in time, a refusal, or the server failing. Any other
  // answer that is not the file is a mismatch, a redirect included: it is not
  // followed, as the page is only ever served from its own address.
  // [expected] is a status that is the answer looked for although not 2xx:
  // 404 for an address that does not exist.
  const get = async (url, expected) => {
    let response;
    let body;
    try {
      response = await fetch(url, { cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(30_000) });
      body = Buffer.from(await response.arrayBuffer());
    } catch (e) {
      const why = e.name === "TimeoutError" ? "no answer in 30 seconds" : e.cause?.code ?? e.message;
      console.log(`COULD NOT CHECK  ${url}: ${why}`);
      process.exit(ok ? 2 : 1);
    }
    if (!response.ok && response.status !== expected) {
      const challenged = response.headers.get("cf-mitigated");
      const to = response.headers.get("location");
      const line = `${url} answered ${response.status}${challenged ? ` (Cloudflare: ${shown(challenged)})` : ""}${to ? `, to ${shown(to)}` : ""}`;
      if (challenged || response.status === 403 || response.status === 429 || response.status >= 500) {
        console.log(`COULD NOT CHECK  ${line}`);
        process.exit(ok ? 2 : 1);
      }
      fail(line);
      return { body: null, headers: response.headers };
    }
    return { body, headers: response.headers };
  };
  const live = await get(`${origin}/desktop/`);
  if (!live.body) process.exit(1);
  const page = live.body;
  const hash = sha("sha256", page);
  const at = published.findIndex((r) => r.index === hash);
  const release = published[at];
  if (at === 0) pass(`${origin}/desktop/ is ${versionOf(release.release)} (${release.date}), the newest`);
  else if (liveIsRight(published, at, Date.now())) pass(`${origin}/desktop/ is ${versionOf(release.release)}; the newest, ${versionOf(newest.release)}, is not deployed yet`);
  else if (release) fail(`${origin}/desktop/ is ${versionOf(release.release)} (${release.date}), not the newest, ${versionOf(newest.release)} (sealed ${newest.sealed ?? newest.date})`);
  else {
    fail(`${origin}/desktop/ has sha256 ${hash}, which is not a published release`);
    if (/__CF\$cv\$params|\/cdn-cgi\/challenge-platform\/|cloudflareinsights/.test(page.toString("utf8"))) {
      console.log("      Cloudflare added a script of its own to the page.");
    }
  }

  // 3. Its headers, the Content-Security-Policy above all, are its release's.
  // A release records them from release 74 on; before that only _headers
  // here says what they are, and it is the newest release's.
  const wanted = release?.headers ?? (at === 0 ? local : null);
  if (!release) console.log("skip  the page's headers: the page is not a published release");
  else if (!wanted) console.log(`skip  the page's headers: ${versionOf(release.release)} recorded none${at === 0 ? ", and there is no _headers here" : ""}`);
  else {
    if (!Object.hasOwn(wanted, "content-security-policy")) fail(`${versionOf(release.release)} sets no Content-Security-Policy for /desktop/`);
    for (const [good, line] of compareHeaders(wanted, (name) => live.headers.get(name))) (good ? pass : fail)(line);
    for (const [, line] of strayHeaders(wanted, live.headers)) fail(`/desktop/: ${line}`);
  }
  const typeIs = (headers, kinds, what) => {
    const type = headers.get("content-type");
    if (!kinds.includes(type)) fail(`${what} is served as ${type === null ? "no Content-Type" : shown(type)}`);
  };
  typeIs(live.headers, TYPES.page, "/desktop/");

  // 4. Every script it pins matches its pin, and the manifest is the release's.
  // A script's headers come from the same _headers block as the page's; only
  // which ones are served is checked, as their values do nothing to a script.
  const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(page.toString("utf8"));
  const pins = map ? JSON.parse(map[1]).integrity ?? {} : {};
  if (!Object.keys(pins).length) fail("the page pins no scripts");
  for (const [url, expected] of Object.entries(pins)) {
    const { body: script, headers } = await get(origin + url);
    if (!script) continue;
    if (`sha384-${sha("sha384", script, "base64")}` === expected) pass(url);
    else fail(`${url} does not match its pin`);
    typeIs(headers, TYPES.script, url);
    if (wanted) {
      for (const [good, line] of watchedLines(wanted, (name) => headers.get(name))) if (!good) fail(`${url}: ${line}`);
      for (const [, line] of strayHeaders(wanted, headers)) fail(`${url}: ${line}`);
    }
  }
  // Releases before 73 did not record it.
  const manifestHash = release?.files?.["manifest.webmanifest"];
  if (manifestHash) {
    const manifest = (await get(`${origin}/desktop/manifest.webmanifest`)).body;
    if (manifest && sha("sha256", manifest) === manifestHash) pass("/desktop/manifest.webmanifest");
    else if (manifest) fail("/desktop/manifest.webmanifest is not the one in the release");
  }

  // 5. No other page on the site runs a script. The live release's record
  // says which pages there are and the policy they carry; the newest's, when
  // the page is no release at all.
  const elsewhere = (release ?? newest).elsewhere;
  const probe = `/${randomBytes(8).toString("hex")}`;
  for (const where of [...(elsewhere?.pages ?? PAGES_BEFORE_RECORD), probe]) {
    const { headers } = await get(origin + where, where === probe ? 404 : undefined);
    const csp = headers.get("content-security-policy");
    const what = where === probe ? `${where} (no such page)` : where;
    if (elsewhere ? csp === elsewhere["content-security-policy"] && runsNoScript(csp) : runsNoScript(csp)) pass(`${what} runs no script`);
    else if (csp === null) fail(`${what} is served with no Content-Security-Policy`);
    else fail(`${what} is served with ${shown(csp)}, ${elsewhere ? "not the policy its release records" : "which lets a script run: it needs script-src 'none'"}`);
  }
  process.exit(ok ? 0 : 1);
}

// Run, unless imported for its checks (release.mjs, publish.mjs, test.mjs).
const same = (a, b) => (process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b);
if (process.argv[1] && same(path.resolve(process.argv[1]), fileURLToPath(import.meta.url))) await main();
