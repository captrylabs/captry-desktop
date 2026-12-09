// Pairing with the phone: the key exchange (DesktopPairing.kt is the other half).
//
//   page and phone each make an ECDH P-256 key pair and swap public keys
//   (SubjectPublicKeyInfo, base64) through a pairing slot on the relay;
//   shared = ECDH(own private, other public)            32 bytes, the x coordinate
//
// The page's QR code carries the slot's code and a secret the relay never
// sees ("CAPTRY:P1:" | code | ":" | secret, 26 characters of the code's
// alphabet), so only a phone that read this screen can finish:
//
//   okm    = HKDF-SHA256(shared, salt = the secret,
//                        info = "captry pair v2" | code | page key | phone key, 48 bytes)
//   key    = okm[0..32], an AES-256-GCM key
//   proof  = okm[32..48], base64: the phone answers with its key | "." | proof,
//            and the page goes no further without the right one
//
// The phone sends the content key only after the person taps Pair:
// sealedKey = nonce | AES-GCM(key, content key, aad = "CPTRYPK1"). A relay
// that swapped in keys of its own cannot open it, or make a proof the page
// takes, without the secret.
//
// So that knowing the code is not enough to answer in the phone's place, the
// page offers the relay a hash of a value only the QR code gives, and the
// relay takes the answer that brings the value itself:
//
//   pass   = HKDF-SHA256(the secret, salt = none, info = "captry pair answer v1" | code, 32 bytes)
//   offer  answerHash = base64url(SHA-256(pass));  answer  answerPass = base64url(pass)
//
// The secret is the key material there and the salt above, with no key
// between them, so the relay, which sees pass, learns nothing toward the key
// or the proof.
//
// The phone's name for this page comes sealed with the same key, so the relay
// cannot choose it: sealedLabel = nonce | AES-GCM(key, name as UTF-8,
// aad = "CPTRYPN1"). One that does not open is no name.
//
// The code alone was once enough, typed into the phone with six digits to
// compare on both screens. That went: the relay knows the code, and with
// nothing committing either side to its key before the digits showed, a
// relay swapping keys could try keys until the digits matched.

const enc = new TextEncoder();
const AAD = enc.encode("CPTRYPK1");
export const PAIR_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** The slot's name on the relay. Not a secret: the relay knows it. */
export function newPairCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => PAIR_ALPHABET[b & 31]).join("");
}

/** What the QR code adds to the code: 26 characters, 130 bits, shown and never sent. */
export function newPairSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(26));
  return [...bytes].map((b) => PAIR_ALPHABET[b & 31]).join("");
}

/** What the QR code says. Characters a QR code packs tightly, and nothing else. */
export function pairQrText(code, secret) {
  return `CAPTRY:P1:${code}:${secret}`;
}

export function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function unb64(text) {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** A fresh key pair; the private half cannot leave this tab. */
export async function pairKeys() {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  return { privateKey: pair.privateKey, publicKey: b64(new Uint8Array(await crypto.subtle.exportKey("spki", pair.publicKey))) };
}

/** The AES key and the proof the phone answers with, from either side's point of view. */
export async function pairScanSecret(privateKey, peerKeyB64, code, secret, pageKeyB64, phoneKeyB64) {
  const peer = await crypto.subtle.importKey("spki", unb64(peerKeyB64), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: peer }, privateKey, 256));
  const ikm = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveBits"]);
  const parts = [enc.encode(`captry pair v2${code}`), unb64(pageKeyB64), unb64(phoneKeyB64)];
  const info = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((at, p) => (info.set(p, at), at + p.length), 0);
  const okm = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: enc.encode(secret), info }, ikm, 48 * 8));
  shared.fill(0);
  const key = await crypto.subtle.importKey("raw", okm.subarray(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
  const proof = b64(okm.subarray(32, 48));
  okm.fill(0);
  return { key, proof };
}

const b64url = (bytes) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** { pass, hash }, base64url: what the phone answers with, and what the page offers the relay to check it by. */
export async function pairAnswerPass(code, secret) {
  const ikm = await crypto.subtle.importKey("raw", enc.encode(secret), "HKDF", false, ["deriveBits"]);
  const pass = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: enc.encode(`captry pair answer v1${code}`) }, ikm, 32 * 8));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", pass));
  return { pass: b64url(pass), hash: b64url(hash) };
}

const NAME_AAD = enc.encode("CPTRYPN1");

/** The phone's name, sealed as the phone seals it ([nonce] for tests). */
export async function sealPhoneName(key, name, nonce = crypto.getRandomValues(new Uint8Array(12))) {
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: NAME_AAD, tagLength: 128 }, key, enc.encode(name)));
  const out = new Uint8Array(12 + sealed.length);
  out.set(nonce, 0);
  out.set(sealed, 12);
  return b64(out);
}

/** The name the phone sealed with the pairing [key], or "" when there is none or it does not open. */
export async function openPhoneName(key, sealedB64) {
  try {
    if (typeof sealedB64 !== "string") return "";
    const bytes = unb64(sealedB64);
    if (bytes.length < 12 + 16) return "";
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: NAME_AAD, tagLength: 128 }, key, bytes.subarray(12));
    return new TextDecoder("utf-8", { fatal: true }).decode(plain);
  } catch (e) {
    return "";
  }
}

/** The phone's answer: its key, then the proof after a ".". */
export function splitAnswer(answer) {
  const [phoneKey, proof = ""] = String(answer).split(".");
  return { phoneKey, proof };
}

/**
 * The key message the phone sent, or null if it does not open or is neither
 * kind: 32 bytes, the desktop key alone (a phone from before computer keys),
 * or KEY_MESSAGE_V2 bytes starting with 2 (keyMessage reads it).
 */
export async function openPairedKey(key, sealedB64) {
  let bytes;
  try {
    bytes = unb64(sealedB64);
  } catch (e) {
    return null;
  }
  if (bytes.length < 12 + 32 + 16) return null;
  try {
    const raw = new Uint8Array(await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12), additionalData: AAD, tagLength: 128 },
      key,
      bytes.subarray(12),
    ));
    if (raw.length === 32 || (raw.length === KEY_MESSAGE_V2 && raw[0] === 2)) return raw;
    raw.fill(0);
    return null;
  } catch (e) {
    return null;
  }
}

// A phone with computer keys sends more than the desktop key:
//   0x02 | K(32) | CK(32) | g (4 bytes, big-endian) | cid (16 ASCII) | spki (91)
// CK is this computer's own key (DesktopPairing.kt derives it from the content
// key and cid), g the generation of K, spki the phone's signing key. The page
// then needs signed feed entries, and seals what it sends again with a key made from CK.
export const KEY_MESSAGE_V2 = 176;

/**
 * [bytes] (from openPairedKey) as { key, computer }: computer is null for the
 * 32-byte message, else { ck, g, cid, spki }. Null for anything else. [bytes]
 * is zeroed either way; the copies returned are the caller's to zero.
 */
export function keyMessage(bytes) {
  try {
    if (!(bytes instanceof Uint8Array)) return null;
    if (bytes.length === 32) return { key: bytes.slice(), computer: null };
    if (bytes.length !== KEY_MESSAGE_V2 || bytes[0] !== 2) return null;
    const g = new DataView(bytes.buffer, bytes.byteOffset + 65, 4).getUint32(0);
    const cid = String.fromCharCode(...bytes.subarray(69, 85));
    if (g < 1 || !/^[A-Za-z0-9_-]{16}$/.test(cid)) return null;
    return { key: bytes.slice(1, 33), computer: { ck: bytes.slice(33, 65), g, cid, spki: bytes.slice(85, 176) } };
  } finally {
    if (bytes instanceof Uint8Array) bytes.fill(0);
  }
}

/**
 * Whether [kept], the pairing this browser keeps, is a newer generation of
 * the same computer than [record]: then [record] is an old key and is never
 * written over it, whichever tab asks.
 */
export function keepsNewer(kept, record) {
  const a = kept?.computer;
  const b = record?.computer;
  return !!a && !!b && a.cid === b.cid && Number.isSafeInteger(a.g) && a.g > b.g;
}

/** The phone's side of sealing, for tests: nonce | AES-GCM(key, content key). */
export async function sealPairedKey(key, contentKey, nonce = crypto.getRandomValues(new Uint8Array(12))) {
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, additionalData: AAD, tagLength: 128 }, key, contentKey));
  const out = new Uint8Array(12 + sealed.length);
  out.set(nonce, 0);
  out.set(sealed, 12);
  return b64(out);
}

/** "Chrome on Windows", for the phone to show who is asking. */
/** How long the relay keeps a code open for a phone to answer (OFFER_TTL_MS in worker/feedback/src/pairing.js). */
export const PAIR_CODE_MS = 10 * 60_000;

/**
 * How long to wait for the sealed key once the phone has answered: the time
 * for the person to read the computer's name and tap Pair, and for the phone
 * to measure the library first. As long again as the code was open, which is
 * plenty, and well inside the hour the relay keeps the slot.
 */
export const PAIR_KEY_MS = 10 * 60_000;

/**
 * Whether the wait for the phone is over at [now]: "code" when no phone
 * answered within PAIR_CODE_MS of [started], "key" when one answered at
 * [answeredAt] but its key has not come within PAIR_KEY_MS, else null.
 */
export function pairWaitOver(now, started, answeredAt) {
  if (answeredAt === null) return now - started > PAIR_CODE_MS ? "code" : null;
  return now - answeredAt > PAIR_KEY_MS ? "key" : null;
}

export function browserLabel() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "A browser";
  const os = /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "a Mac" : /CrOS/.test(ua) ? "a Chromebook" : /Linux/.test(ua) ? "Linux" : "a computer";
  return `${browser} on ${os}`;
}

/**
 * The longest phone name kept: 40 characters, as the phone keeps a
 * computer's (MAX_LABEL in DesktopPairing.kt). A name people give a phone,
 * or its model, fits; the relay passes the name on and could send any length.
 */
export const PHONE_NAME_MAX = 40;

/**
 * The phone's name as it opened (openPhoneName), as it may be shown: text only,
 * control and formatting characters and line breaks made spaces, spaces run
 * together, and no longer than PHONE_NAME_MAX. "" for anything that is not
 * text, so the page says "your phone" as it does when there is no name.
 * cleanLabel in DesktopPairing.kt does the same to the computer's.
 */
export function phoneName(raw) {
  if (typeof raw !== "string") return "";
  const flat = raw.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").replace(/[ \t\n\v\f\r]+/g, " ").trim();
  if (flat.length <= PHONE_NAME_MAX) return flat;
  // Not through the middle of a character made of two.
  const end = /[\uD800-\uDBFF]/.test(flat[PHONE_NAME_MAX - 2]) ? PHONE_NAME_MAX - 2 : PHONE_NAME_MAX - 1;
  return flat.slice(0, end).trimEnd() + "…";
}
