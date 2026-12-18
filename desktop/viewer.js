// The desktop page: pair with the phone, then read, search and send captures.
//
// The library comes from the phone at pairing and is kept up to date through
// the relay at api.captry.app, sealed all the way: it is opened in this tab
// and nowhere else. The page's Content-Security-Policy allows that one
// network destination, so that promise is enforced by the browser rather
// than by this code being careful.
//
// Organizing lives in library.js, which mirrors the app's Library and has no
// DOM in it, and keeping in step with the phone in sync.js, likewise. This
// file is only the page.

import { sealInbox, INBOX_MAX_BYTES, relayTokenFrom, openFeed, openSnapshotPart, computerKeys, snapshotStatus, snapshotPartFits, snapshotArrived, decodeCapture, scratchFromChange, scratchToKeep, scratchFromKept, foryouFromChange, foryouToKeep, foryouFromKept, sealChange, sealCache, openCache, importContentKey, decodeManifest, toBase64, unknownChange, keepUnknown, keptFrom } from "./library-format.js?v=105";
import {
  FILTERS,
  RANGES,
  SORTS,
  catalog,
  sources,
  query,
  titleOf,
  markdownLink,
  fileNameOf,
  typeName,
  sourceLabel,
  dateGroup,
  viewToHash,
  hashToView,
  sameView,
  viewTitle,
  describeRule,
  searchWords,
  own,
  forgetParsed,
  liveScratch,
  scratchMatches,
  scratchGroups,
  scratchClearing,
  scratchTimeLeft,
  SCRATCH_MAX,
  SCRATCH_IDS_MAX,
  SCRATCH_FILTERS,
  scratchEditOps,
  scratchUndoOps,
  overlayScratch,
  scratchFilterMatches,
  scratchFilterCounts,
  scratchLink,
  scratchEdited,
  scratchOneLine,
  versionOf,
  dueOf,
  dueChip,
  isMissed,
  checkUndo,
  listChip,
  checklistLayout,
  checklistCounts,
  checklistSummary,
  forYou,
  SNOOZE_CHOICES,
  snoozeTime,
  reminderOp,
  reminderUndo,
  afterReminderOp,
  todoList,
  isToDo,
  todoToggle,
} from "./library.js?v=105";
import * as lines from "./list-lines.js?v=105";
import * as markup from "./note-markup.js?v=105";
import { noteEditor } from "./note-editor.js?v=105";
import * as store from "./store.js?v=105";
import * as relay from "./relay.js?v=105";
import * as pair from "./pair.js?v=105";
import { qrModules, qrDotsPath, qrFinderPath } from "./qr.js?v=105";
import { createSync, pairedStart, cachedFeed, storedIsThis, safeMime, fromBase64 } from "./sync.js?v=105";

const PAGE = 150;
/** The longest note the phone takes from here (DesktopChanges.MAX_TEXT). */
const MAX_NOTE = 1_000_000;
let lastShownId = null;
const MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// --- icons -------------------------------------------------------------------
// Line icons on a 24 grid, drawn in the text's colour.
const ICONS = {
  pencil: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  infinity: "M9.8 9.2a4 4 0 1 0 0 5.6A10 10 0 0 0 12 12a10 10 0 0 1 2.2-2.8 4 4 0 1 1 0 5.6A10 10 0 0 1 12 12a10 10 0 0 0-2.2-2.8",
  note: "M6 4h9l3 3v13H6zM9 11h6M9 15h4",
  pin: "M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v5",
  archive: "M4 5h16v4H4zM6 9v10h12V9M10 13h4",
  folderPlus: "M3 8a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM12 11v5M9.5 13.5h5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  copy: "M9 9h10v11H9zM5 15V4h10",
  markdown: "M3 6h18v12H3zM6.5 15V9l2.5 3 2.5-3v6M17 9v6M15 13l2 2 2-2",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4",
  mic: "M12 4a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V7a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v3",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01",
  lines: "M5 7h14M5 12h14M5 17h9",
  inbox: "M4 13l2-8h12l2 8v6H4zM4 13h5l1 2h4l1-2h5",
  keyboard: "M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 10.5h.01M10.5 10.5h.01M14 10.5h.01M17 10.5h.01M8 14h8",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
  tag: "M4 4h7l9 9-7 7-9-9zM8 8h.01",
  doc: "M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  ticket: "M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM10 7v10",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0",
  check: "M5 12l4 4 10-10",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  x: "M6 6l12 12M18 6L6 18",
  clock: "M12 7v5l3 2M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18z",
  send: "M4 12l16-8-6 16-3-7z",
  done: "M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM8 12l3 3 5-6",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  refresh: "M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 3.5v5h-5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 20.5v-5h5",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13",
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",
  italic: "M10 5h8M6 19h8M14 5l-4 14",
  strike: "M5 12h14M16.5 7.5C15.8 6 14.2 5 12 5 9.5 5 8 6.3 8 8c0 1.5 1 2.4 2.6 3M8 16.5c.6 1.6 2.3 2.5 4.3 2.5 2.6 0 4.2-1.3 4.2-3.2 0-.7-.2-1.3-.6-1.8",
  bulletList: "M10 6h10M10 12h10M10 18h10M4.5 5.3a.7.7 0 1 0 0 1.4.7.7 0 1 0 0-1.4zM4.5 11.3a.7.7 0 1 0 0 1.4.7.7 0 1 0 0-1.4zM4.5 17.3a.7.7 0 1 0 0 1.4.7.7 0 1 0 0-1.4z",
  numberList: "M10 6h10M10 12h10M10 18h10M4 4.5l1.5-1V9M3.5 14.6c.3-.7.9-1.1 1.7-1.1.9 0 1.5.6 1.5 1.4 0 1.4-3.2 2.3-3.2 4.1h3.3",
  checklist: "M11 7h9M11 17h9M3.5 7l2 2 3.5-4M3.5 17l2 2 3.5-4",
  table: "M4 5h16v14H4zM4 10h16M4 15h16M10 5v14",
  plus: "M12 5v14M5 12h14",
  sum: "M17 5H7l5 7-5 7h10",
  tableRows: "M4 5h16v14H4zM4 12h16",
  tableColumns: "M4 5h16v14H4zM12 5v14",
  chevron: "M9 6l6 6-6 6",
  // The phone's For you tab (ic_tab_for_you, from Tabler Icons, MIT) and its Snooze.
  sparkles: "M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2-2a2 2 0 0 1-2-2a2 2 0 0 1-2 2zM16 6a2 2 0 0 1 2 2a2 2 0 0 1 2-2a2 2 0 0 1-2-2a2 2 0 0 1-2 2zM9 18a6 6 0 0 1 6-6a6 6 0 0 1-6-6a6 6 0 0 1-6 6a6 6 0 0 1 6 6z",
  snooze: "M5 13a7 7 0 1 0 14 0a7 7 0 1 0-14 0M10 11h4l-4 4h4M7 4L4.25 6M17 4l2.75 2",
};

/** An icon as an element. The paths are fixed strings above, never data. */
function icon(name, size = 16) {
  const span = document.createElement("span");
  span.style.display = "contents";
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${name === "more" || name === "grip" ? 3 : name === "bold" ? 2.5 : 1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;
  return span.firstChild;
}

const TYPE_ICONS = { NOTE: "lines", ARTICLE: "doc", RECEIPT: "receipt", COUPON: "ticket", REMINDER: "bell", TODO: "check", TASK: "check", EVENT: "calendar", PRODUCT: "tag" };
const PLACE_ICONS = { captures: "inbox", scratch: "pencil", foryou: "sparkles", pinned: "pin", archive: "archive", private: "lock" };

// The phone's gradients (AccentColor.kt: relayGradientPalette and the order
// it hands them out in). The phone sends each collection's number with its
// captures, so a collection wears the same colours here as there.
const PALETTE = [
  ["#1B35FE", "#00FEF6"], ["#741CFE", "#01C1FE"], ["#1C88FE", "#00FEA3"], ["#0EB278", "#A9CB71"],
  ["#FF7C38", "#FEF566"], ["#FF4239", "#FFB839"], ["#D2092C", "#FF6C53"], ["#FF2E69", "#FE7493"],
  ["#751BFE", "#FB00FF"], ["#6052FB", "#EC3438"], ["#371CFE", "#9F40FE"], ["#00027B", "#0711DA"],
];
const PALETTE_ORDER = [0, 5, 8, 3, 10, 4, 7, 2, 9, 1, 6, 11];

/** The colour number the phone gave a collection, from any capture in it. */
function collectionColor(name) {
  const key = name.toLowerCase();
  for (const c of opened?.manifest.captures ?? []) {
    const m = c.collections.find((x) => Number.isInteger(x.color) && x.name.toLowerCase() === key);
    if (m) return m.color;
  }
  // Not sent yet (an older phone, or a library saved before it was): steady, not matched.
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return hash % PALETTE.length;
}

function collectionDot(name) {
  const i = ((collectionColor(name) % PALETTE_ORDER.length) + PALETTE_ORDER.length) % PALETTE_ORDER.length;
  const [a, b] = PALETTE[PALETTE_ORDER[i]];
  const dot = document.createElement("span");
  dot.className = "dot";
  dot.style.background = `linear-gradient(135deg, ${a}, ${b})`;
  dot.setAttribute("aria-hidden", "true");
  return dot;
}

function formatDuration(ms) {
  if (!ms) return "";
  const total = Math.round(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
const $ = (id) => document.getElementById(id);
const el = {
  again: $("again"),
  againName: $("again-name"),
  againOpen: $("again-open"),
  againForget: $("again-forget"),
  status: $("status"),
  opener: $("opener"),
  app: $("app"),
  close: $("close"),
  compose: $("compose"),
  newCapture: $("new-capture"),
  composeText: $("compose-text"),
  composeImage: $("compose-image"),
  composePreview: $("compose-preview"),
  composePick: $("compose-pick"),
  composeClearImage: $("compose-clear-image"),
  composeNote: $("compose-note"),
  composeFigure: $("compose-figure"),
  composeX: $("compose-x"),
  composeSave: $("compose-save"),
  composeCancel: $("compose-cancel"),
  composeChips: $("compose-chips"),
  composeCollection: $("compose-collection"),
  composeCollectionNames: $("compose-collection-names"),
  composeTodo: $("compose-todo"),
  composeRemind: $("compose-remind"),
  composePin: $("compose-pin"),
  composePrivate: $("compose-private"),
  composeMore: $("compose-more"),
  composeRemindRow: $("compose-remind-row"),
  composeRemindAt: $("compose-remind-at"),
  composeRepeat: $("compose-repeat"),
  composePinRow: $("compose-pin-row"),
  composePinWhere: $("compose-pin-where"),
  composeMoreRow: $("compose-more-row"),
  composeTitleInput: $("compose-title-input"),
  composeNoteInput: $("compose-note-input"),
  toast: $("toast"),
  sync: $("sync"),
  syncText: $("sync-text"),
  syncFull: $("sync-full"),
  syncDetail: $("sync-detail"),
  device: $("device"),
  deviceName: $("device-name"),
  filterButton: $("filter-button"),
  filterMenu: $("filter-menu"),
  filterCount: $("filter-count"),
  filterReset: $("filter-reset"),
  sourceField: $("source-field"),
  deviceMenu: $("device-menu"),
  deviceMenuName: $("device-menu-name"),
  keys: $("keys"),
  navToggle: $("nav-toggle"),
  splitNav: $("split-nav"),
  splitList: $("split-list"),
  side: $("side"),
  lightbox: $("lightbox"),
  lbStage: $("lb-stage"),
  lbCaption: $("lb-caption"),
  lbNote: $("lb-note"),
  lbCount: $("lb-count"),
  lbDownload: $("lb-download"),
  lbClose: $("lb-close"),
  lbPrev: $("lb-prev"),
  lbNext: $("lb-next"),
  exportMenu: $("export"),
  nav: $("nav"),
  viewSelect: $("view-select"),
  viewTitle: $("view-title"),
  viewDetail: $("view-detail"),
  search: $("search"),
  chips: $("chips"),
  range: $("range"),
  source: $("source"),
  sort: $("sort"),
  layoutList: $("layout-list"),
  layoutGrid: $("layout-grid"),
  count: $("count"),
  clear: $("clear"),
  scratchAdd: $("scratch-add"),
  scratchText: $("scratch-text"),
  scratchChips: $("scratch-chips"),
  list: $("list"),
  more: $("more"),
  detail: $("detail"),
};

document.getElementById("not-loaded").remove();

/**
 * What is open: the library, the content key, the relay token, a name to
 * show, and where it came from ({ kind: "paired", name: the phone }).
 */
let opened = null;

/** What is being looked at. Everything the list shows is worked out from this. */
const state = {
  view: { kind: "captures" },
  query: "",
  filter: "ALL",
  range: "ANY",
  source: "",
  sort: remembered("sort", "newest"),
  layout: remembered("layout", "list"),
  selectedId: null,
  // Scratch's own chips: All, Timed or Kept (SCRATCH_FILTERS).
  scratchFilter: "ALL",
};

let shown = []; // the list as filtered and ordered
let doneFrom = -1; // where a checklist's done items start in `shown`
let listsTo = 0; // how many of `shown` are a collection's lists, at the top
let rendered = 0; // how many of `shown` are on screen
let foldedAway = 0; // how many at the end of `shown` a checklist's closed Done keeps off screen
let checklist = null; // the checklist page's sections while a checklist collection is listed
let byId = new Map();

/** Object urls for pictures, kept until the library is closed. */
const fileUrls = new Map();
/** The file behind each of those urls. */
const urlBlobs = new Map();
/** The voice note playing, if one is. */
let playing = null;

// --- pairing with the phone -----------------------------------------------------------
//
// No files and no recovery code: the page shows a QR code, the person scans
// it with the phone, and once they tap Pair the phone sends the key (sealed
// for this tab) and then the library. The code carries a secret the relay is
// never told, so there is nothing for the person to compare.

// Remember this computer: on by default. Off, as on a shared computer,
// nothing about the pairing is kept once the tab is closed.
// The steps and Remember this computer, in one card under the button.
const startCard = document.getElementById("start-card");
const rememberBox = document.getElementById("remember-computer");
rememberBox.checked = remembered("rememberComputer", "1") === "1";
rememberBox.addEventListener("change", () => remember("rememberComputer", rememberBox.checked ? "1" : "0"));

const pairEl = {
  start: $("pair-start"),
  panel: $("pairing"),
  qr: $("pair-qr"),
  title: $("pair-title"),
  status: $("pair-status"),
  left: $("pair-left"),
  bar: $("pair-bar"),
  progress: $("pair-progress"),
  cancel: $("pair-cancel"),
};
// The name the phone will show for this computer, to check against.
$("pair-label").textContent = pair.browserLabel();
let pairing = null; // { code, cancelled }

const PAIR_CODE_MS = pair.PAIR_CODE_MS;
let pairCountdown = 0;

/** The code to scan; an empty square while there is none. */
function showPairCode(code, secret) {
  pairEl.qr.replaceChildren();
  if (!code) return;
  // Dark on white whatever the theme, with the quiet margin a scanner needs.
  const modules = qrModules(pair.pairQrText(code, secret));
  const quiet = 4;
  const across = modules.length + 2 * quiet;
  const make = (name, attrs) => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  const svg = make("svg", { viewBox: `0 0 ${across} ${across}` });
  svg.append(make("path", { d: qrDotsPath(modules, quiet) }), make("path", { d: qrFinderPath(modules.length, quiet), "fill-rule": "evenodd" }));
  pairEl.qr.append(svg);
}

function startPairCountdown(started) {
  stopPairCountdown();
  const tick = () => {
    const left = Math.max(0, PAIR_CODE_MS - (Date.now() - started));
    const s = Math.ceil(left / 1000);
    pairEl.left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} left`;
    pairEl.bar.firstElementChild.style.width = `${(left / PAIR_CODE_MS) * 100}%`;
  };
  tick();
  pairCountdown = setInterval(tick, 1000);
}

function stopPairCountdown() {
  clearInterval(pairCountdown);
}

pairEl.start.addEventListener("click", startPairing);
pairEl.cancel.addEventListener("click", () => {
  if (pairing) {
    pairing.cancelled = true;
    relay.pairDone(pairing.code, pairing.pageToken);
  }
  pairing = null;
  stopPairCountdown();
  showPairCode(null);
  pairEl.panel.hidden = true;
  pairEl.start.hidden = false;
  startCard.hidden = false;
});

async function startPairing() {
  say("");
  pairEl.start.hidden = true;
  startCard.hidden = true;
  pairEl.panel.hidden = false;
  pairEl.panel.dataset.stage = "code";
  pairEl.title.textContent = "Scan this with your phone";
  pairEl.progress.hidden = true;
  pairEl.status.textContent = "Getting a code…";
  pairEl.left.textContent = "";
  pairEl.bar.firstElementChild.style.width = "100%";
  showPairCode(null);
  // Remembered or not is decided now, before any picture is cached.
  const session = { cancelled: false, pageToken: relay.newPairToken(), ephemeral: !rememberBox.checked };
  pairing = session;
  // A busy relay is waited out, but not once Cancel is pressed.
  const stopped = () => session.cancelled;
  try {
    const keys = await pair.pairKeys();
    // Only on this screen: the relay is never told it, only the hash of a
    // value worked out from it, which the phone that scans it answers with.
    const scanSecret = pair.newPairSecret();
    let code;
    for (let i = 0; i < 5; i++) {
      code = pair.newPairCode();
      const { hash } = await pair.pairAnswerPass(code, scanSecret);
      if (await relay.pairOffer(code, keys.publicKey, pair.browserLabel(), session.pageToken, hash, stopped)) break;
      code = null;
    }
    if (!code) throw new Error("no code");
    session.code = code;
    showPairCode(code, scanSecret);
    pairEl.status.textContent = "Waiting for your phone…";

    const started = Date.now();
    startPairCountdown(started);
    let secret = null;
    let answeredAt = null;
    let phoneLabel = "your phone";
    let raw = null;
    while (!raw) {
      if (session.cancelled) return;
      const over = pair.pairWaitOver(Date.now(), started, answeredAt);
      if (over === "code") throw new relay.RelayError("The code expired. Start again.", 410);
      if (over === "key") throw new relay.RelayError("Pairing did not complete. Start again.", 0);
      // Every 3 seconds: the relay counts these, with the phone's, per network.
      await sleep(3000);
      const answer = await relay.pairAnswer(code, stopped);
      // A phone from before scanned and was turned away; the code stays open for it once updated.
      if (answer.outdated === true && !answer.phoneKey && !secret) pairEl.status.textContent = "Update Captry on your phone, then scan again.";
      if (answer.phoneKey && !secret) {
        const { phoneKey, proof } = pair.splitAnswer(answer.phoneKey);
        stopPairCountdown();
        // The proof shows the phone read the secret off this screen. An
        // answer without the right one came from somewhere else.
        secret = await pair.pairScanSecret(keys.privateKey, phoneKey, code, scanSecret, keys.publicKey, phoneKey);
        if (secret.proof !== proof) throw new relay.RelayError("Pairing did not work. Start again.", 0);
        answeredAt = Date.now();
        pairEl.panel.dataset.stage = "scanned";
        pairEl.title.textContent = "Scanned";
        pairEl.status.textContent = "Tap Pair on your phone to finish.";
        showPairCode(null);
      }
      if (answer.sealedKey && secret) {
        raw = await pair.openPairedKey(secret.key, answer.sealedKey);
        if (!raw) throw new relay.RelayError("Pairing did not complete. Start again.", 0);
        // Only the name the phone sealed: the plain one is the relay's to change.
        phoneLabel = friendlyPhone(await pair.openPhoneName(secret.key, answer.sealedLabel)) || phoneLabel;
      }
    }
    // The desktop key alone (a phone from before computer keys), or with this
    // computer's own key: then everything the phone sends is signed, and
    // everything sent from here is sealed again with its own key.
    const message = pair.keyMessage(raw);
    if (!message) throw new relay.RelayError("Pairing did not complete. Start again.", 0);
    const relayToken = await relayTokenFrom(message.key);
    const key = await importContentKey(message.key);
    const computer = message.computer ? await computerKeys(message.computer) : null;

    pairEl.panel.dataset.stage = "receive";
    pairEl.progress.hidden = false;
    pairEl.status.textContent = "Receiving your library…";
    // Only a status the phone could have caused is taken; anything else is
    // waited past, like the empty one before its first part.
    let status = null;
    const waitedFrom = Date.now();
    while (!status?.done) {
      if (session.cancelled) return;
      if (Date.now() - waitedFrom > 15 * 60_000) throw new relay.RelayError("Your library did not finish arriving. Pair again.", 0);
      await sleep(3000);
      status = snapshotStatus(await relay.pairSnapshot(code, stopped));
      if (status) pairEl.progress.firstElementChild.style.width = `${Math.round((status.have / status.total) * 50)}%`;
    }

    const captures = [];
    let smartCollections = [];
    // Scratch's lines, and whether the phone takes edits to them, from a
    // phone that sends them; none from one before.
    let scratch = {};
    // For you's checklists and edits, from a phone that says; none from one before.
    let foryou = {};
    // Changes this release does not know yet, kept for one that does (sync.js applyKept).
    let keptChanges = [];
    let at = Date.now();
    thumbOnly.clear();
    feedFiles.clear();
    const parts = {};
    for (let i = 0; i < status.total; i++) {
      if (session.cancelled) return;
      const body = await openSnapshotPart(key, await relay.pairSnapshotPart(code, i, stopped, session.pageToken), computer);
      // With computer keys, a part the phone did not sign is one it did not send.
      if (!body && computer) throw new relay.RelayError("Part of your library did not arrive. Pair again.", 0);
      if (!body) throw new relay.RelayError("Part of your library could not be opened. Pair again.", 0);
      // A part out of place, missing or from another library: not what the phone sent.
      // Sent for this pairing: the proof is this pairing's alone.
      if (!snapshotPartFits(body, i, status.total, parts, secret.proof)) throw new relay.RelayError("Part of your library did not arrive. Pair again.", 0);
      for (const change of body.changes) {
        if (unknownChange(change)) {
          keptChanges = keepUnknown(keptChanges, change);
        } else if (change.op === "snapshot") {
          at = change.at ?? at;
          smartCollections = decodeManifest({ format: 8, captures: [], smartCollections: change.smartCollections ?? [] }).smartCollections;
        } else if (change.op === "scratch") {
          scratch = scratchFromChange(change);
        } else if (change.op === "foryou") {
          foryou = foryouFromChange(change);
        } else if (change.op === "upsert" && change.capture) {
          const capture = decodeCapture(change.capture);
          if (!capture?.id) continue;
          captures.push(capture);
          for (const f of change.files ?? []) {
            if (!f.file || !f.data) continue;
            const bytes = fromBase64(f.data);
            const meta = (capture.files ?? []).find((item) => item.file === f.file);
            feedFiles.set(f.file, new Blob([bytes], { type: safeMime(meta?.mimeType) }));
            if (f.thumb) thumbOnly.add(f.file);
          }
        }
      }
      pairEl.progress.firstElementChild.style.width = `${50 + Math.round(((i + 1) / status.total) * 50)}%`;
    }
    // Never "Paired" on a library the phone did not send.
    if (!snapshotArrived(parts)) throw new relay.RelayError("Part of your library did not arrive. Pair again.", 0);
    await relay.pairDone(code, session.pageToken);
    captures.sort((a, b) => (b.capturedAt ?? 0) - (a.capturedAt ?? 0));

    const files = new Map(feedFiles);
    const thumbs = new Set(thumbOnly);
    closeOpened();
    // Captures sent before belong to the pairing they were sealed for; none
    // is shown, looked for on the relay or kept again under this one until
    // this pairing's own are read back below.
    sync.sentItems = [];
    for (const [name, blob] of files) feedFiles.set(name, blob);
    for (const name of thumbs) thumbOnly.add(name);
    const place = { kind: "paired", name: phoneLabel };
    // The phone's word on what it takes, and the place in the feed (pairedStart).
    const start = pairedStart(parts, at);
    opened = {
      kind: "paired",
      manifest: { captures, smartCollections, ...scratch, ...foryou },
      key,
      relayToken,
      name: `Paired with ${phoneLabel}`,
      place,
      ephemeral: session.ephemeral,
      phoneSaysTook: start.phoneSaysTook,
      keptChanges,
    };
    if (computer) opened.computer = computer;
    sync.feed = start.feed;
    // Not remembered: nothing about this pairing is written to the browser,
    // so closing the tab is the end of it on this computer.
    if (!session.ephemeral) await store.remember(place, key, relayToken, computer ? { computer } : {});
    // Kept: those this key opens are still on their way (the same phone
    // paired again); those it does not were another pairing's and are
    // dropped, as on any load. Not kept: the remembered pairing's are left
    // alone, as this tab writes none of its own.
    if (!session.ephemeral) sync.sentItems = await sync.loadSent(key);
    // Before the feed is read (showOpened); a later release may know these.
    sync.applyKept();
    // Its pictures are kept only now the pairing is: one that failed or was
    // cancelled leaves none behind to push real ones out of the cache.
    const target = opened;
    if (await sync.keptHere(target)) {
      for (const [name, blob] of files) {
        blob.arrayBuffer()
          .then((b) => sealCache(key, new Uint8Array(b)))
          .then((sealed) => opened === target && store.saveImage(name, sealed));
      }
    }
    pairing = null;
    pairEl.panel.hidden = true;
    pairEl.start.hidden = false;
    startCard.hidden = false;
    showOpened(null);
    persistLibrary();
    toast(`Paired with ${phoneLabel}`);
  } catch (e) {
    if (session.cancelled) return;
    console.error(e);
    stopPairCountdown();
    showPairCode(null);
    pairEl.panel.dataset.stage = "error";
    pairEl.status.textContent = e instanceof relay.RelayError ? e.message : "Pairing did not work. Start again.";
    pairEl.progress.hidden = true;
    if (session.code) relay.pairDone(session.code, session.pageToken);
    pairing = null;
    pairEl.start.hidden = false;
    startCard.hidden = false;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Pictures known only as a small copy, until the phone sends the full one. */
const thumbOnly = new Set();
const requestedFull = new Set();

/** Asks the phone, once, for the full-size copy of a picture. */
async function requestFull(c, name) {
  if (requestedFull.has(name) || !opened?.relayToken || !opened.key || opened.paused || opened.stale) return;
  requestedFull.add(name);
  try {
    const change = { format: 1, id: crypto.randomUUID(), at: Date.now(), capture: c.id, ops: [{ op: "want", file: name }] };
    await relay.send(opened.relayToken, await sealChange(opened.key, change, undefined, opened.computer ?? null));
  } catch (e) {
    requestedFull.delete(name);
  }
}

// --- remembered ------------------------------------------------------------

/**
 * Opens what this computer remembers from pairing, at once, from its cache.
 */
async function offerRemembered({ auto = true } = {}) {
  const saved = await store.recall();
  // Only a pairing is remembered now; anything older is left for Forget.
  if (!saved?.key || saved.kind !== "paired") {
    el.again.hidden = true;
    return;
  }
  el.again.hidden = false;
  el.againName.textContent = friendlyPhone(saved.name) || "your phone";
  sync.sentItems = await sync.loadSent(saved.key, saved.oldKey ?? null, saved);
  el.againOpen.onclick = () => openRemembered();
  if (auto) await openRemembered();
}

async function openRemembered() {
  // What is kept now: another tab may have moved it to a new key since.
  const saved = await store.recall();
  if (!saved?.key || saved.kind !== "paired") {
    el.again.hidden = true;
    return;
  }
  if (!opened) showSkeleton();
  if (await openFromCache(saved)) return;
  if (!opened) hideSkeleton();
  say("This computer's copy of your library is too old to bring up to date. Pair with your phone again.", "warn");
}

el.againForget.addEventListener("click", async () => {
  // Tabs showing the pairing kept here close with it; others stay as they are.
  const saved = await store.recall();
  const token = await tokenHash(saved?.relayToken);
  await store.forget();
  sync.sentItems = [];
  el.again.hidden = true;
  tellOtherTabs(token, saved?.computer?.cid);
  say("Forgotten on this computer.");
});

// --- opening and closing ---------------------------------------------------

function showOpened(previous) {
  say("");
  el.opener.hidden = true;
  el.app.hidden = false;
  el.close.hidden = false;
  el.newCapture.hidden = false;
  const phone = opened.place?.name ?? "your phone";
  el.deviceName.textContent = phone;
  el.deviceMenuName.textContent = phone;
  watchDelivery();
  sync.syncFeed();
  // A draft from last time comes back first, so a share arriving now adds to it.
  restoreDraft().finally(takeArrived);
  connectLive();
  mergeSent();
  updateSync();

  if (previous) {
    // A reload: same place, same words, same capture open if it still exists.
    Object.assign(state, previous);
    if (!viewExists(state.view)) state.view = { kind: "captures" };
    el.search.value = state.query;
    buildControls();
    renderNav();
    refresh({ keepSelection: true });
    return;
  }
  Object.assign(state, { query: "", filter: "ALL", range: "ANY", source: "", selectedId: null, scratchFilter: "ALL" });
  el.search.value = "";
  const fromHash = viewFromHash(location.hash);
  const exists = !!fromHash && viewExists(fromHash);
  hideNamedHash(fromHash, exists);
  state.view = exists ? fromHash : { kind: "captures" };

  buildControls();
  renderNav();
  refresh();
  el.search.focus();
}

/**
 * The browser tab says where you are. The browser's history keeps every
 * title, after Unlink too and wherever the browser syncs it, so a title never
 * names a capture, a collection or a source; not remembered, it says nothing.
 */
function setTabTitle() {
  if (!opened || opened.ephemeral) {
    document.title = "Captry Desktop";
    return;
  }
  const named = ["collection", "smart", "source"].includes(state.view.kind);
  const place = named ? "" : `${el.viewTitle.textContent || "Captures"} · `;
  if (picked.size > 1) document.title = `${picked.size} selected · ${place}Captry`;
  else document.title = `${place}Captry`;
}

function closeOpened() {
  document.title = "Captry Desktop";
  // A draft belongs to this pairing: nothing typed for one phone waits for another.
  if (el.compose.open) el.compose.close();
  resetCompose();
  // A Trash still in its Undo time, and edits not yet answered, belong to
  // the library being closed: dropped with it, not sent on its way out.
  toastExpire = null;
  clearTimeout(toastTimer);
  el.toast.hidden = true;
  trashPending.clear();
  pendingEdits.clear();
  scratchSaved.length = 0;
  scratchSending.clear();
  scratchSettled.length = 0;
  el.scratchText.value = "";
  fitField(el.scratchText);
  if (el.lightbox.open) el.lightbox.close();
  lb.items = [];
  el.lbCaption.textContent = "";
  el.lbCount.textContent = "";
  el.lbNote.textContent = "";
  el.lbStage.replaceChildren();
  el.lbDownload.removeAttribute("href");
  picked.clear();
  el.sync.hidden = true;
  thumbOnly.clear();
  requestedFull.clear();
  liveConnection?.stop();
  liveConnection = null;
  liveUp = false;
  // The place in the feed, the phone's word held for captures not kept yet,
  // and when it last changed anything.
  sync.closed();
  feedFiles.clear();
  for (const url of fileUrls.values()) URL.revokeObjectURL(url);
  fileUrls.clear();
  urlBlobs.clear();
  waves.clear();
  playing?.pause();
  playing = null;
  thumbObserver.disconnect();
  privateViews.length = 0;
  opened = null;
  shown = [];
  foldedAway = 0;
  checklist = null;
  byId = new Map();
  el.list.replaceChildren();
  el.detail.replaceChildren();
  el.nav.replaceChildren();
  // Nothing of the library's names or words is left in the page: the
  // pickers, New capture's suggestions (refilled above while it was still
  // open), the search box and the heading.
  el.viewSelect.replaceChildren();
  el.source.replaceChildren();
  el.composeCollectionNames.replaceChildren();
  el.search.value = "";
  el.viewTitle.textContent = "";
  el.viewDetail.textContent = "";
  el.viewDetail.hidden = true;
  Object.assign(state, { view: { kind: "captures" }, query: "", source: "", selectedId: null });
  // Nor in what was kept to draw the list again: notes as drawn, and the last search.
  noteFlat.cache?.clear();
  forgetParsed();
}

/** The phone reset its key, or removed this computer: forget this computer's copy and offer pairing. */
async function unpairedHere(oldToken, message = "Your phone reset its key. Pair again to keep using Captry here.") {
  closeOpened();
  el.app.hidden = true;
  el.opener.hidden = false;
  el.close.hidden = true;
  el.newCapture.hidden = true;
  history.replaceState(null, "", location.pathname);
  // Another tab may have paired again already: keep that one.
  const saved = await store.recall();
  if (!saved || saved.relayToken === oldToken) {
    await store.forget();
    sync.sentItems = [];
  }
  await offerRemembered({ auto: false });
  say(message, "warn");
}

// Unlinking forgets the pairing here: the library, its key and anything
// still queued. The phone keeps everything.
const unlinkDialog = document.getElementById("unlink");
el.close.addEventListener("click", () => {
  el.deviceMenu.hidePopover();
  document.getElementById("unlink-name").textContent = opened?.place?.name ?? "your phone";
  // Those not confirmed count too: the phone may not have them, and Unlink
  // forgets them here.
  const waiting = pendingEdits.size + trashPending.size + sync.sentItems.filter(relay.lostOnUnlink).length;
  const queued = document.getElementById("unlink-queued");
  queued.hidden = waiting === 0;
  queued.textContent = waiting === 1
    ? "1 change has not reached your phone yet and will be lost."
    : `${waiting} changes have not reached your phone yet and will be lost.`;
  unlinkDialog.returnValue = "";
  unlinkDialog.showModal();
});

unlinkDialog.addEventListener("close", async () => {
  if (unlinkDialog.returnValue !== "unlink") return;
  const relayToken = opened?.relayToken ?? null;
  const cid = opened?.computer?.cid ?? null;
  const token = await tokenHash(relayToken);
  closeOpened();
  el.app.hidden = true;
  el.opener.hidden = false;
  el.close.hidden = true;
  el.newCapture.hidden = true;
  history.replaceState(null, "", location.pathname);
  clearTimeout(persistTimer);
  // What this computer keeps is forgotten only when it is this pairing: a tab
  // not remembered, or one left over from before another pairing was kept,
  // leaves that other pairing and its draft alone.
  // The same computer kept at a newer key (another tab followed the phone) is this pairing too.
  const kept = await store.recall();
  if (storedIsThis(kept, relayToken) || (!!cid && kept?.computer?.cid === cid)) {
    await store.forget();
    sync.sentItems = [];
    el.again.hidden = true;
  } else {
    store.dropWrites();
    await offerRemembered({ auto: false });
  }
  tellOtherTabs(token, cid);
  say("Unlinked. Pair again to use Captry here.", "warn");
});

// Other tabs of this page hear of an Unlink or a Forget here and close the
// library too when it is the same pairing, so none of them keeps showing it,
// or writes it back to the storage just cleared. A tab paired with another
// phone, or not remembered and paired apart, carries on. Only a hash of the
// relay token goes between them; null matches only a library without one.
const tabs = (() => {
  try {
    return new BroadcastChannel("captry-desktop");
  } catch (e) {
    return null;
  }
})();

function tellOtherTabs(token, cid = null) {
  try {
    // The computer's id too: a tab not yet moved to the phone's new key has
    // another token, and is the same pairing all the same.
    tabs?.postMessage({ type: "unlinked", token, cid: cid ?? null });
  } catch (e) {}
}

// A tab that moved to the phone's new key says so; another tab still on the
// old mailbox reads it now, gets to the same note and follows by itself,
// with its own edits. What it keeps never goes back to the old key: the
// kept pairing holds the newer generation (pair.keepsNewer).
tabs?.addEventListener("message", async (event) => {
  if (event.data?.type !== "moved" || !opened?.computer) return;
  if (event.data.token === (await tokenHash(opened.relayToken))) sync.syncFeed();
});

tabs?.addEventListener("message", async (event) => {
  if (event.data?.type !== "unlinked") return;
  const mine = opened ? await tokenHash(opened.relayToken) : undefined;
  const closing = !!opened && (event.data.token === mine || (!!event.data.cid && event.data.cid === opened.computer?.cid));
  if (closing) {
    if (unlinkDialog.open) unlinkDialog.close();
    closeOpened();
    el.app.hidden = true;
    el.opener.hidden = false;
    el.close.hidden = true;
    el.newCapture.hidden = true;
    history.replaceState(null, "", location.pathname);
    clearTimeout(persistTimer);
    // What this tab was still writing may have landed after the other tab
    // cleared; cleared again, unless a new pairing is already kept.
    store.dropWrites();
    if (!(await store.recall())) await store.forget();
  }
  if (closing || !opened) {
    // What this computer keeps now, if anything: another pairing may still be.
    sync.sentItems = [];
    await offerRemembered({ auto: false });
    if (closing) say("Unlinked in another tab. Pair again to use Captry here.", "warn");
  }
});

/** What goes between tabs for a relay token: its hash, or null for none. */
async function tokenHash(relayToken) {
  return relayToken ? sha256Hex(new TextEncoder().encode(relayToken)) : null;
}

async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// --- sending a capture to the phone ------------------------------------------

let composeImage = null; // { mimeType, bytes, url }
// The collections New capture adds it to: [{ name, checklist }].
let composeCollections = [];

el.newCapture.addEventListener("click", () => openCompose());

/** Opens New capture, with words or a picture already in it when they came from somewhere. */
async function openCompose({ text = "", file = null } = {}) {
  if (!opened?.key || !opened.relayToken) {
    toast("Pair with your phone first, then send captures from here.");
    return;
  }
  if (opened.paused) {
    toast(PAUSED);
    return;
  }
  // Whatever was left in it last time is still there: a draft is only
  // dropped by sending it or by Discard.
  if (text) el.composeText.value = [el.composeText.value.trim(), text].filter(Boolean).join("\n");
  if (!el.compose.open) {
    describeDestination();
    renderComposeOptions();
    el.compose.showModal();
  }
  if (file) await takeImage(file);
  el.composeText.focus();
  el.composeText.setSelectionRange(el.composeText.value.length, el.composeText.value.length);
}

// --- arriving from elsewhere ----------------------------------------------------------------
//
// The bookmark button opens this page with #share?title=&text=&url=: after the
// #, so the words never reach the server. The share menu (the page installed
// as an app), and bookmark buttons dragged before that, send ?title=&text=&url=
// instead. Either is taken out of the address bar at once, so it is not left
// there to be bookmarked or copied, and kept until the library is open, then
// turned into a New capture. The browser has already loaded the address with
// the words in it, though, and may keep that in its own history; nothing
// here can take it out.

let arrived = (() => {
  const fromHash = location.hash.startsWith("#share?");
  const q = new URLSearchParams(fromHash ? location.hash.slice("#share?".length) : location.search);
  if (fromHash) {
    history.replaceState(null, "", location.pathname + location.search);
  } else if (["title", "text", "url"].some((k) => q.has(k))) {
    const rest = new URLSearchParams(location.search);
    for (const k of ["title", "text", "url"]) rest.delete(k);
    history.replaceState(null, "", location.pathname + (rest.toString() ? "?" + rest : "") + location.hash);
  }
  const title = q.get("title")?.trim() ?? "";
  const text = q.get("text")?.trim() ?? "";
  let url = q.get("url")?.trim() ?? "";
  // Some apps put the link in the text.
  if (!url && /^https?:\/\/\S+$/.test(text)) url = text;
  const body = text && text !== url ? text : "";
  const lines = [title && title !== url ? title : "", url, body].filter(Boolean);
  return lines.length ? lines.join("\n") : null;
})();

function takeArrived() {
  if (!arrived || !opened?.key) return;
  const text = arrived;
  arrived = null;
  // Any page can link here with words in it, so they are never added to a
  // kept draft unsaid; and nothing goes to the phone without Send.
  const draft = !!el.composeText.value.trim() || !!composeImage;
  openCompose({ text }).then(() => {
    if (draft && el.compose.open) toast("Shared text added to your draft.");
  });
}

// --- paste, drop and N ------------------------------------------------------------------------

function isTyping(target) {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement || target?.isContentEditable;
}

document.addEventListener("paste", (event) => {
  if (!opened || el.app.hidden || el.compose.open || isTyping(event.target)) return;
  const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
  const text = event.clipboardData?.getData("text/plain")?.trim() ?? "";
  if (!file && !text) return;
  event.preventDefault();
  openCompose({ text, file });
});

let dragDepth = 0;
const dropHint = document.getElementById("drop-hint");
const carriesSomething = (event) => [...(event.dataTransfer?.types ?? [])].some((t) => t === "Files" || t === "text/plain" || t === "text/uri-list");
document.addEventListener("dragenter", (event) => {
  if (!opened || el.app.hidden || el.compose.open || !carriesSomething(event)) return;
  dragDepth++;
  dropHint.hidden = false;
});
document.addEventListener("dragleave", () => {
  if (dragDepth && --dragDepth === 0) dropHint.hidden = true;
});
document.addEventListener("dragover", (event) => {
  if (opened && !el.app.hidden && !el.compose.open && carriesSomething(event)) event.preventDefault();
  // Over a note being written, a drop goes into the note, not to the phone.
  if (dragDepth) dropHint.hidden = !!event.target.closest?.(".note-editor");
});
document.addEventListener("drop", (event) => {
  dragDepth = 0;
  dropHint.hidden = true;
  if (!opened || el.app.hidden || el.compose.open || event.target.closest?.(".note-editor")) return;
  const file = [...(event.dataTransfer?.files ?? [])].find((f) => f.type.startsWith("image/"));
  const text = (event.dataTransfer?.getData("text/uri-list") || event.dataTransfer?.getData("text/plain") || "")
    .split("\n").filter((l) => l && !l.startsWith("#")).join("\n").trim();
  if (!file && !text) return;
  event.preventDefault();
  openCompose({ text, file });
});

// The bookmark button: a link to drag to the bookmarks bar, not one to click
// here (this page's own policy would refuse to run it anyway). What it carries
// goes after the #, and the page it ran on gets no handle on this tab.
const bookmarklet = document.getElementById("bookmarklet");
if (bookmarklet) {
  bookmarklet.href = "javascript:(()=>{const e=encodeURIComponent;window.open('" + location.origin +
    "/desktop/#share?title='+e(document.title)+'&url='+e(location.href)+'&text='+e(String(getSelection()).slice(0,4000)),'_blank','noopener')})()";
  bookmarklet.addEventListener("click", (event) => {
    event.preventDefault();
    toast("Drag it to your bookmarks bar, then click it on any page.");
  });
}

el.composeCancel.addEventListener("click", () => {
  resetCompose();
  el.compose.close();
  dropDraft();
});

function describeDestination() {
  el.composeNote.textContent = "End-to-end encrypted. Arrives when Captry opens on your phone.";
}

el.composeX.addEventListener("click", () => el.compose.close());
hotkey(el.composeSave, "Send to phone", MAC ? "⌘↵" : "Ctrl+↵");
el.composeSave.setAttribute("aria-keyshortcuts", MAC ? "Meta+Enter" : "Control+Enter");
el.compose.addEventListener("dragenter", () => el.compose.classList.add("dropping"));
el.compose.addEventListener("dragleave", (event) => {
  if (!el.compose.contains(event.relatedTarget)) el.compose.classList.remove("dropping");
});
el.compose.addEventListener("drop", () => el.compose.classList.remove("dropping"));

el.compose.addEventListener("close", () => {
  if (composeHasContent()) toast("Draft kept");
});
el.composePick.addEventListener("click", () => el.composeImage.click());
el.composeClearImage.addEventListener("click", () => setComposeImage(null));
el.composeImage.addEventListener("change", async () => {
  const file = el.composeImage.files?.[0];
  el.composeImage.value = "";
  if (file) await takeImage(file);
});
el.compose.addEventListener("paste", async (event) => {
  const file = [...(event.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
  if (!file) return;
  event.preventDefault();
  await takeImage(file);
});
el.compose.addEventListener("dragover", (event) => event.preventDefault());
el.compose.addEventListener("drop", async (event) => {
  const file = [...(event.dataTransfer?.files ?? [])].find((f) => f.type.startsWith("image/"));
  if (!file) return;
  event.preventDefault();
  await takeImage(file);
});
// Ctrl+Enter sends from anywhere in the dialog. A plain Enter in a one-line
// field does not: it adds a collection there, and does nothing elsewhere.
el.compose.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || event.isComposing) return;
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    el.composeSave.click();
  } else if (event.target instanceof HTMLInputElement) {
    event.preventDefault();
    if (event.target === el.composeCollection) addComposeCollection(el.composeCollection.value);
  }
});

// --- New capture's options -------------------------------------------------------------

const pressed = (b) => b.getAttribute("aria-pressed") === "true";

/** Every collection the library shows, by name. */
function knownCollections() {
  const names = new Map();
  for (const c of opened?.manifest.captures ?? []) for (const m of c.collections) names.set(m.name.toLowerCase(), m.name);
  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

/** The phone's to-do list: its starter checklist, under whatever spelling the library has. */
function todoName() {
  return knownCollections().find((n) => n.toLowerCase() === "to-do") ?? "To-do";
}

function addComposeCollection(raw) {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, 32);
  el.composeCollection.value = "";
  if (!name || composeCollections.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
  const known = knownCollections().find((n) => n.toLowerCase() === name.toLowerCase());
  composeCollections.push({ name: known ?? name, checklist: known ? isChecklist(known) : false });
  renderComposeOptions();
}

function removeComposeCollection(name) {
  composeCollections = composeCollections.filter((c) => c.name !== name);
  renderComposeOptions();
}

el.composeCollection.addEventListener("input", (event) => {
  const value = el.composeCollection.value;
  // A comma ends a name, and so does picking one from the suggestions (not
  // typing one out: "Home" may be on its way to "Homework").
  if (value.includes(",")) value.split(",").forEach(addComposeCollection);
  else if (!(event instanceof InputEvent) || event.inputType === "insertReplacementText") addComposeCollection(value);
});
el.composeCollection.addEventListener("keydown", (event) => {
  if (event.key === "Backspace" && !el.composeCollection.value && composeCollections.length) {
    removeComposeCollection(composeCollections.at(-1).name);
  }
});
el.composeCollection.addEventListener("blur", () => addComposeCollection(el.composeCollection.value));
el.composeChips.addEventListener("click", (event) => {
  if (event.target === el.composeChips) el.composeCollection.focus();
});

el.composeTodo.addEventListener("click", () => {
  const name = todoName();
  if (composeCollections.some((c) => c.name.toLowerCase() === name.toLowerCase())) removeComposeCollection(name);
  else {
    composeCollections.push({ name, checklist: true });
    renderComposeOptions();
  }
});

for (const b of [el.composeRemind, el.composePin, el.composePrivate, el.composeMore]) {
  b.addEventListener("click", () => {
    b.setAttribute("aria-pressed", String(!pressed(b)));
    if (b === el.composeRemind && pressed(b) && !el.composeRemindAt.value) el.composeRemindAt.value = localInput(presetTime("tomorrow"));
    renderComposeOptions();
    if (b === el.composeMore && pressed(b)) el.composeTitleInput.focus();
  });
}

el.composeRemindRow.addEventListener("click", (event) => {
  const when = event.target.closest("[data-when]")?.dataset.when;
  if (when) el.composeRemindAt.value = localInput(presetTime(when));
});

/** The time a reminder preset means, from now. */
function presetTime(when) {
  const d = new Date();
  d.setSeconds(0, 0);
  if (when === "tonight") d.setHours(20, 0);
  else if (when === "tomorrow") {
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0);
  } else {
    // A week from today in the morning, as the phone's Next week is.
    d.setDate(d.getDate() + 7);
    d.setHours(9, 0);
  }
  return d;
}

/** A date as a datetime-local field writes it, in local time. */
function localInput(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Draws the chips, the toggles and the rows they open from the current state. */
function renderComposeOptions() {
  el.composeChips.querySelectorAll(".cchip").forEach((n) => n.remove());
  for (const c of composeCollections) {
    const chip = document.createElement("span");
    chip.className = "cchip";
    const name = document.createElement("span");
    name.className = "cchip-name";
    name.textContent = c.name;
    const x = document.createElement("button");
    x.type = "button";
    x.className = "cchip-x";
    x.setAttribute("aria-label", `Remove ${c.name}`);
    x.append(icon("x", 13));
    x.addEventListener("click", () => {
      removeComposeCollection(c.name);
      el.composeCollection.focus();
    });
    chip.append(collectionDot(c.name), name, x);
    el.composeChips.insertBefore(chip, el.composeCollection);
  }
  el.composeCollection.placeholder = composeCollections.length ? "" : "Add to a collection";
  const taken = new Set(composeCollections.map((c) => c.name.toLowerCase()));
  el.composeCollectionNames.replaceChildren(...knownCollections().filter((n) => !taken.has(n.toLowerCase())).map((n) => option(n, n)));

  el.composeTodo.setAttribute("aria-pressed", String(taken.has(todoName().toLowerCase())));
  el.composeRemindRow.hidden = !pressed(el.composeRemind);
  el.composeRemindRow.querySelector('[data-when="tonight"]').hidden = new Date().getHours() >= 19;
  el.composeMoreRow.hidden = !pressed(el.composeMore);

  // Pinned everywhere, or only in one of the collections it goes in.
  const where = el.composePinWhere.value;
  el.composePinWhere.replaceChildren(option("", "Everywhere"), ...composeCollections.map((c) => option(c.name, `Only in ${c.name}`)));
  el.composePinWhere.value = composeCollections.some((c) => c.name === where) ? where : "";
  el.composePinRow.hidden = !pressed(el.composePin) || !composeCollections.length;
}

function composeHasContent() {
  return !!(el.composeText.value.trim() || composeImage || composeCollections.length || el.composeTitleInput.value.trim() ||
    el.composeNoteInput.value.trim() || [el.composeRemind, el.composePin, el.composePrivate].some(pressed));
}

// --- the draft, kept in this browser ------------------------------------------------
//
// Sealed with the library's key, like what was sent, so nothing typed sits
// readable in the browser's storage, and dropped with the pairing. Not kept
// at all for a pairing that is not remembered.

let draftTimer = 0;

function keepDraft() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 400);
}

async function saveDraft() {
  const target = opened;
  const key = target?.key;
  if (!key || target.ephemeral) return;
  el.newCapture.classList.toggle("has-draft", composeHasContent() && !el.compose.open);
  if (!composeHasContent()) {
    if (await sync.keptHere(target)) await store.saveDraft(null);
    return;
  }
  const draft = {
    text: el.composeText.value,
    image: composeImage ? { mimeType: composeImage.mimeType, data: toBase64(composeImage.bytes) } : null,
    collections: composeCollections,
    toggles: Object.fromEntries(["composeRemind", "composePin", "composePrivate", "composeMore"].map((k) => [k, pressed(el[k])])),
    remindAt: el.composeRemindAt.value,
    repeat: el.composeRepeat.value,
    pinWhere: el.composePinWhere.value,
    title: el.composeTitleInput.value,
    note: el.composeNoteInput.value,
  };
  const sealed = await sealCache(key, new TextEncoder().encode(JSON.stringify(draft)));
  // Unlinked meanwhile: nothing goes back into the storage just cleared. The
  // key last: one sealed before a move to a new key is not written.
  if (!(await sync.keptHere(target)) || opened?.key !== key) return;
  await store.saveDraft(sealed);
}

/**
 * Clears the kept draft after Discard or Send. A pairing not remembered never
 * kept one, and the draft there belongs to the pairing that is.
 */
async function dropDraft() {
  if (await sync.keptHere(opened)) store.saveDraft(null);
}

/**
 * [sealed], kept in this browser for [target], opened: with its key, or
 * while a move to a new key is being finished, with the old one.
 */
async function openKept(target, sealed) {
  const old = target.oldKey;
  return (await openCache(target.key, sealed)) ?? (old ? await openCache(old, sealed) : null);
}

/** Puts a kept draft back into New capture, without opening it. */
async function restoreDraft() {
  const key = opened?.key;
  if (!key || opened.ephemeral || composeHasContent()) return;
  const bytes = await openKept(opened, await store.loadDraft());
  if (!bytes) return;
  try {
    const d = JSON.parse(new TextDecoder().decode(bytes));
    el.composeText.value = d.text ?? "";
    if (d.image?.data) {
      const raw = fromBase64(d.image.data);
      setComposeImage({ mimeType: d.image.mimeType, bytes: raw, blob: new Blob([raw], { type: safeMime(d.image.mimeType) }) });
    }
    composeCollections = Array.isArray(d.collections) ? d.collections : [];
    for (const k of ["composeRemind", "composePin", "composePrivate", "composeMore"]) {
      if (d.toggles && Object.hasOwn(d.toggles, k)) {
        el[k]?.setAttribute("aria-pressed", String(!!d.toggles[k]));
      }
    }
    el.composeRemindAt.value = d.remindAt ?? "";
    el.composeRepeat.value = d.repeat ?? "";
    el.composeTitleInput.value = d.title ?? "";
    el.composeNoteInput.value = d.note ?? "";
    renderComposeOptions();
    el.composePinWhere.value = d.pinWhere ?? "";
    el.newCapture.classList.toggle("has-draft", composeHasContent());
  } catch (e) {
    if (await sync.keptHere(opened)) await store.saveDraft(null);
  }
}

el.compose.addEventListener("input", keepDraft);
el.compose.addEventListener("click", keepDraft);
el.compose.addEventListener("close", saveDraft);

/** Empties New capture: after sending, on Discard, and when the pairing closes. */
function resetCompose() {
  el.composeText.value = "";
  setComposeImage(null);
  composeCollections = [];
  el.composeCollection.value = "";
  for (const b of [el.composeRemind, el.composePin, el.composePrivate, el.composeMore]) b.setAttribute("aria-pressed", "false");
  el.composeRemindAt.value = "";
  el.composeRepeat.value = "";
  el.composePinWhere.value = "";
  el.composeTitleInput.value = "";
  el.composeNoteInput.value = "";
  renderComposeOptions();
  el.newCapture.classList.remove("has-draft");
}

/** What the options ask for, or a reason they can't be sent as they are. */
function composeChoices() {
  addComposeCollection(el.composeCollection.value);
  let remind = null;
  if (pressed(el.composeRemind)) {
    const at = el.composeRemindAt.value ? new Date(el.composeRemindAt.value).getTime() : NaN;
    if (!(at > Date.now())) return { problem: "Pick a reminder time that hasn't passed.", focus: el.composeRemindAt };
    remind = { at, repeat: el.composeRepeat.value || null };
  }
  const more = pressed(el.composeMore);
  const pin = pressed(el.composePin);
  const pinIn = pin && composeCollections.length ? el.composePinWhere.value || null : null;
  return {
    title: more ? el.composeTitleInput.value.trim() || null : null,
    note: more ? el.composeNoteInput.value.trim() || null : null,
    collections: composeCollections.map((c) => ({ ...c })),
    remind,
    pinned: pin && !pinIn,
    pinIn,
    private: pressed(el.composePrivate),
  };
}

async function takeImage(file) {
  if (file.size > INBOX_MAX_BYTES) {
    toast("That image is too large to send. The limit is 20 MB.");
    return;
  }
  const mimeType = file.type || "image/jpeg";
  const bytes = new Uint8Array(await file.arrayBuffer());
  // The page holds the bytes under a picture's type or none, never the file
  // as it came: an SVG or a page dropped in would open as one from here.
  setComposeImage({ mimeType, bytes, blob: new Blob([bytes], { type: safeMime(mimeType) }) });
}

function setComposeImage(image) {
  if (composeImage?.url) URL.revokeObjectURL(composeImage.url);
  composeImage = image;
  if (image) {
    image.url = URL.createObjectURL(image.blob);
    el.composePreview.src = image.url;
  } else {
    el.composePreview.removeAttribute("src");
  }
  el.composeFigure.hidden = !image;
  el.composePick.hidden = !!image;
}

el.compose.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = el.composeText.value.trim();
  if (!text && !composeImage) {
    el.composeText.focus();
    return;
  }
  // Paused while this was open: the words stay, as a draft.
  if (opened.paused || opened.stale) {
    toast(opened.stale ? STALE : PAUSED);
    return;
  }
  const choices = composeChoices();
  if (choices.problem) {
    toast(choices.problem);
    choices.focus.focus();
    return;
  }
  el.composeSave.disabled = true;
  try {
    const item = { id: crypto.randomUUID(), createdAt: Date.now(), text: text || null, image: composeImage ? { mimeType: composeImage.mimeType, bytes: composeImage.bytes } : null, ...choices };
    // The key it is sealed with, by generation: one moved past meanwhile is sent again (sync.resendStale).
    const computer = opened.computer ?? null;
    let relayId;
    try {
      relayId = await relay.send(opened.relayToken, await sealInbox(opened.key, item, undefined, computer));
    } catch (e) {
      // Nothing was sent: the dialog stays open with the words in it.
      toast(e.message ?? "That capture could not be sent. Try again.");
      return;
    }
    const record = {
      via: "relay",
      relayId,
      delivered: false,
      id: item.id,
      createdAt: item.createdAt,
      text: item.text,
      image: composeImage ? composeImage.blob : null,
      mimeType: composeImage?.mimeType ?? null,
      imageHash: composeImage ? await sha256Hex(composeImage.bytes) : null,
      ...choices,
    };
    if (computer) record.g = computer.g;
    // Kept with the captures sent, already on the phone if it said so meanwhile.
    await sync.keepSent(record);
    resetCompose();
    el.compose.close();
    dropDraft();
    mergeSent();
    renderNav();
    refresh();
    const c = byId.get("sent:" + item.id);
    if (c && shown.includes(c)) select(c);
    toast("Sent. It arrives when Captry opens on your phone.");
    watchDelivery();
  } catch (e) {
    console.error(e);
    toast("That capture could not be sent.");
  } finally {
    el.composeSave.disabled = false;
  }
});

/**
 * Checks the relay for what the phone has collected, while anything sent
 * through it is still out. Every few seconds while the page is in view, and
 * not at all once nothing is waiting, so an idle page costs the relay nothing.
 */
let deliveryTimer = 0;
const DELIVERY_MS = 8_000;

function watchDelivery(delay = DELIVERY_MS) {
  clearTimeout(deliveryTimer);
  const out = () => opened?.relayToken &&
    // An edit sent before a move is out until it is sent again.
    (sync.sentItems.some(relay.sentOut) || [...pendingEdits.values()].some((e) => !e.collected || e.g < (opened.computer?.g ?? 0)));
  if (!out()) return;
  deliveryTimer = setTimeout(async () => {
    if (document.visibilityState === "visible" && out()) {
      try {
        await sync.deliveryLook();
      } catch (e) {
        // Offline for a moment: the next look tries again.
      }
    }
    // The pill's words change as the wait grows (OPEN_PHONE_MS).
    updateSync();
    watchDelivery();
  }, delay);
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") watchDelivery();
});

const feedFiles = new Map(); // picture name -> Blob, as the phone sent it
const FEED_MS = 30_000;

// The phone's feed, its changes applied to the library, and the captures sent
// from here (sync.js). What it draws, says and keeps is the page's, below.
const sync = createSync({
  opened: () => opened,
  net: relay,
  store,
  openFeed,
  sealCache,
  openCache,
  sha256Hex,
  now: () => Date.now(),
  feedFiles,
  thumbOnly,
  updateSync,
  persistLibrary,
  redrawFeed() {
    mergeSent();
    renderNav();
    refresh({ keepSelection: true });
    // Not under someone typing: the panel is redrawn when they finish.
    const open = byId.get(state.selectedId);
    if (open && !editorOpen()) renderDetail(open);
  },
  redrawSent() {
    mergeSent();
    renderNav();
    refresh({ keepSelection: true });
    const open = byId.get(state.selectedId);
    if (open?.sent && !editorOpen()) renderDetail(open);
  },
  savedToPhone(count) {
    toast(count === 1 ? "Saved to your phone" : `${count} saved to your phone`);
  },
  pausedChanged(paused) {
    updateSync();
    toast(paused ? PAUSED : "Syncing with your phone again");
  },
  changesLost(kind) {
    toast(kind === "trimmed"
      ? "Some of your phone's changes did not reach this computer. Pair again to keep syncing."
      : "Some of your phone's changes are older than two weeks and were not kept. Pair again to see everything.");
  },
  unpaired: (relayToken) => unpairedHere(relayToken),
  removed: (relayToken) => unpairedHere(relayToken, "This computer was removed. Pair again to use Captry here."),
  moved(oldToken) {
    // Silent: the same library, through the phone's new mailbox.
    requestedFull.clear();
    connectLive();
    watchDelivery(0);
    tokenHash(oldToken).then((token) => {
      try {
        tabs?.postMessage({ type: "moved", token });
      } catch (e) {}
    });
  },
  libraryRecord,
  staleChanged() {
    updateSync();
  },
  unansweredEdits: () => [...pendingEdits.values()],
  // One tab at a time moves what this browser keeps. Without locks, or when
  // the request fails before the work starts, the work runs all the same.
  exclusive(work) {
    if (!navigator.locks) return work();
    let started = false;
    return navigator.locks.request("captry-desktop-move", () => {
      started = true;
      return work();
    }).catch((e) => {
      if (started) throw e;
      return work();
    });
  },
  settleEdit,
  editsOver,
  editsCollected(still) {
    // One sent before a move is waiting to go to the new mailbox, not collected.
    for (const edit of pendingEdits.values()) if (!edit.collected && edit.g === opened?.computer?.g && !still.has(edit.relayId)) edit.collected = true;
  },
  forgetPictureUrl(name) {
    const old = fileUrls.get(name);
    if (old) URL.revokeObjectURL(old);
    fileUrls.delete(name);
  },
  pictureArrived: lightboxArrived,
  scratchArrived() {
    // The phone's list now holds every line it said it added, and every
    // change to its lines it said it made.
    scratchSaved.length = 0;
    scratchSettled.length = 0;
  },
});

// --- paused ------------------------------------------------------------------------
//
// Pro ended on the phone: it says so through the feed (sync.js), and the
// page stops sending captures and edits until it says Pro is back.

const PAUSED = "Sync is paused. Captry Pro ended on your phone.";

// The phone's changes were dropped past this computer's place with nothing
// after them: it may have moved on to a new key without this computer
// (sync.js). Nothing is sent until it is paired again, or its next word comes.
const STALE = "Pair again to keep syncing.";

/**
 * For a copy of a capture the phone sent (sync.applyChanges): true when it
 * stays out of sight for now, else false, with this page's edits the phone
 * has not answered yet shown on top of it.
 */
function editsOver(capture) {
  // Waiting out its Undo in Trash: stays out of sight until that is settled.
  if (trashPending.has(capture.id)) return true;
  if ([...pendingEdits.values()].some((e) => e.captureId === capture.id && e.ops.some((o) => o.op === "trash"))) return true;
  // An edit the phone has not answered yet may be newer than this copy:
  // keep showing it on top.
  for (const [id, edit] of pendingEdits) {
    if (edit.captureId !== capture.id) continue;
    applyOpsHere(capture, edit.ops);
    capture.pendingEdit = id;
  }
  return false;
}

setInterval(() => {
  // While the live connection is up the relay says when to look; this is
  // only a safety net then. A look that did not reach the end (stopped at
  // the cap, cut off, or gone back) is carried on at this pace all the same.
  if (document.visibilityState !== "visible") return;
  if (liveUp && !sync.feed.short && Date.now() - sync.lastFeedLook < 5 * 60_000) return;
  sync.syncFeed();
}, FEED_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") sync.syncFeed();
});

// --- editing, applied on the phone -----------------------------------------------------
//
// An edit is shown here straight away and sent to the phone as a sealed
// instruction. The phone applies a title or note only if it is still what this
// page saw, never deletes past Trash, never touches private captures, and says
// how it went in the feed; the page then keeps or puts back what it showed.

/** Edits sent and not yet answered, by change id. A line for Scratch is one with no capture (captureId null). */
const pendingEdits = new Map();

/** Lines for Scratch the phone said it added, shown until its next list of lines comes. */
const scratchSaved = [];

/** Changes to Scratch's lines on their way to the relay, by change id: shown already, not yet taken. */
const scratchSending = new Map();

/** Changes to Scratch's lines the phone said it made, shown until its next list of lines comes. */
const scratchSettled = [];

/** Whether a rename, note or collection box is open in the capture panel. */
function editorOpen() {
  return !!el.detail.querySelector(".editor:not([hidden]), .inline-edit, .note-editor");
}

/**
 * Edits the title or the note where it is shown. Enter saves a title,
 * Ctrl or Cmd+Enter a note, and clicking away saves either; Esc puts it back.
 */
function inlineEdit(c, field) {
  if (!editable(c) || el.detail.querySelector(".inline-edit, .note-editor")) return;
  let host;
  if (field === "title") {
    host = el.detail.querySelector("h2");
  } else {
    host = el.detail.querySelector(".note-section .prose");
    if (!host) {
      // No note yet: a place for one, just under the tools and collections.
      const s = section("Your note", "");
      s.classList.add("note-section");
      const after = el.detail.querySelector(".cchips") ?? el.detail.querySelector(".edit-bar");
      after ? after.after(s) : el.detail.append(s);
      host = s.lastChild;
    }
  }
  if (!host) return;
  const start = field === "title" ? (c.title ?? titleOf(c)) : (c.note ?? "");
  let done = false;
  let read = () => "";
  const finish = (save) => {
    if (done) return;
    const value = read().trim();
    // The phone refuses words past DesktopChanges.MAX_TEXT; say so here rather than lose them there.
    if (save && field === "note" && value.length > MAX_NOTE) {
      toast("That note is too long to send.");
      return;
    }
    done = true;
    if (save && value !== start.trim()) {
      const from = field === "title" ? (c.title ?? null) : (c.note ?? null);
      sendChange(c, [{ op: field, from, to: value || null }]);
    } else {
      renderDetail(c);
    }
  };
  host.classList.remove("editable");
  if (field === "note") {
    // The phone's editor: the markup shown as it will look, its toolbar and its tables.
    const editor = noteEditor(start, {
      icon,
      mac: MAC,
      placeholder: "Why you saved this, or anything else",
      onSave: () => finish(true),
      onCancel: () => finish(false),
      onLeave: () => finish(true),
    });
    read = editor.value;
    host.replaceChildren(editor.element);
    const hint = document.createElement("p");
    hint.className = "inline-hint";
    hint.textContent = `${MAC ? "⌘" : "Ctrl"}+Enter to save · Esc to cancel`;
    host.after(hint);
    editor.focus();
    return;
  }
  const input = document.createElement("input");
  input.className = `inline-edit ${field}-edit`;
  input.value = start;
  input.setAttribute("aria-label", "Title");
  read = () => input.value;
  host.replaceChildren(input);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    } else if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    }
  });
  input.addEventListener("blur", () => finish(true));
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

/** A collection is a checklist if the phone says so, or anything in it was ever ticked. */
function isChecklist(name) {
  const key = name.toLowerCase();
  return opened.manifest.captures.some((c) =>
    c.collections.some((m) => m.name.toLowerCase() === key && (m.checklist || m.checked)));
}

function tickButton(c, name, className) {
  const membership = c.collections.find((m) => m.name.toLowerCase() === name.toLowerCase());
  const checked = !!membership?.checked;
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  b.setAttribute("role", "checkbox");
  b.setAttribute("aria-checked", String(checked));
  b.setAttribute("aria-label", `${checked ? "Untick" : "Tick"} in ${name}`);
  b.title = checked ? `Untick in ${name}` : `Tick off in ${name}`;
  const round = className === "check-tick";
  b.innerHTML = round
    ? roundTick(checked, 22)
    : checked
      ? `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--accent-ink, #fff)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      : `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  if (round) b.dataset.for = c.id;
  b.addEventListener("click", (event) => {
    event.stopPropagation();
    sendChange(c, [{ op: "check", name, value: !checked }]);
    // The list is drawn again at once; the item's tick keeps the focus while it is still shown.
    if (round) el.list.querySelector(`.check-tick[data-for="${CSS.escape(c.id)}"]`)?.focus();
  });
  return b;
}

/** A checklist row's round tick: an empty ring when open, filled with a check when done. Fixed markup, never data. */
function roundTick(checked, size) {
  return checked
    ? `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="currentColor"/><path d="M7.8 12.4l2.9 2.9 5.5-6" fill="none" stroke="var(--accent-ink, #fff)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><circle cx="12" cy="12" r="8.75" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}

const REPEAT_WORDS = { DAILY: "every day", WEEKLY: "every week", MONTHLY: "every month" };

/** A reminder's time, the day named when it is near. */
function reminderWhen(at) {
  const d = new Date(at);
  const today = new Date();
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow, ${time}`;
  return d.toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** A reminder's time of day, as "Went off at" has it. */
function reminderClock(at) {
  return new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/**
 * A reminder that has gone off and is not yet Done, as the phone's Reminders
 * shelf words it: missed on a day gone, otherwise the time it went off today.
 */
function firedWhen(at, now) {
  return isMissed(at, now) ? `Missed · ${reminderWhen(at)}` : `Went off at ${reminderClock(at)}`;
}

/**
 * Reminders that went off and are not yet Done, worded as the phone's shelf
 * has them (no x: the phone cancels only one still to come), then those still
 * to come, each with an x to cancel it on the phone.
 */
function remindersSection(c) {
  const s = document.createElement("section");
  const h = document.createElement("h3");
  h.append("Reminders");
  const ul = document.createElement("ul");
  ul.className = "reminders";
  const now = Date.now();
  for (const r of c.fired ?? []) {
    const li = document.createElement("li");
    const when = document.createElement("span");
    when.className = "when";
    when.append(firedWhen(r.at, now));
    if (own(REPEAT_WORDS, r.repeat)) {
      const rep = document.createElement("span");
      rep.className = "repeat";
      rep.textContent = ` · ${own(REPEAT_WORDS, r.repeat)}`;
      when.append(rep);
    }
    li.append(icon("bell"), when);
    ul.append(li);
  }
  for (const r of c.reminders ?? []) {
    const li = document.createElement("li");
    const when = document.createElement("span");
    when.className = "when";
    when.append(reminderWhen(r.at));
    if (own(REPEAT_WORDS, r.repeat)) {
      const rep = document.createElement("span");
      rep.className = "repeat";
      rep.textContent = ` · ${own(REPEAT_WORDS, r.repeat)}`;
      when.append(rep);
    }
    li.append(icon("bell"), when);
    if (editable(c)) {
      const x = document.createElement("button");
      x.type = "button";
      x.className = "cchip-x";
      x.append(icon("x", 13));
      x.setAttribute("aria-label", `Cancel the reminder for ${reminderWhen(r.at)}`);
      x.title = "Cancel this reminder";
      x.addEventListener("click", () => sendChange(c, [{ op: "unremind", at: r.at }]));
      li.append(x);
    }
    ul.append(li);
  }
  s.append(h, ul);
  return s;
}

/** Remind: a time (the usual three a click away) and how often, under the tools. */
function openReminder(c) {
  timeForm({ onSet: (when, repeat) => sendChange(c, [{ op: "remind", at: when, ...(repeat ? { repeat } : {}) }]) });
}

/**
 * The time form under the tools, in the panel's editor: a capture's reminder,
 * with how often, or a Scratch line's time, which comes back once ([once]),
 * starting from [start] when there is one. [onSet](at, repeat) gets a time to come.
 */
function timeForm({ onSet, once = false, start = null }) {
  const editor = el.detail.querySelector(".editor");
  if (!editor) return;
  editor.replaceChildren();
  editor.hidden = false;
  const form = document.createElement("form");
  form.className = "remind-form";
  const at = document.createElement("input");
  at.type = "datetime-local";
  at.className = "compose-field";
  at.setAttribute("aria-label", once ? "Time" : "Remind at");
  at.value = localInput(start > Date.now() ? new Date(start) : presetTime("tomorrow"));
  const presets = document.createElement("span");
  presets.className = "compose-presets";
  for (const [when, label] of [["tonight", "Tonight"], ["tomorrow", "Tomorrow"], ["week", "Next week"]]) {
    if (when === "tonight" && new Date().getHours() >= 19) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip-button";
    b.textContent = label;
    b.addEventListener("click", () => { at.value = localInput(presetTime(when)); });
    presets.append(b);
  }
  const repeat = document.createElement("select");
  repeat.className = "compose-field";
  repeat.setAttribute("aria-label", "Repeat");
  repeat.append(option("", "Once"), option("DAILY", "Every day"), option("WEEKLY", "Every week"), option("MONTHLY", "Every month"));
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "button small primary";
  save.textContent = "Set";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "button small";
  cancel.textContent = "Cancel";
  const close = () => {
    editor.hidden = true;
    editor.replaceChildren();
  };
  cancel.addEventListener("click", close);
  form.append(presets, at, ...(once ? [] : [repeat]), save, cancel);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const when = at.value ? new Date(at.value).getTime() : NaN;
    if (!(when > Date.now())) {
      toast(once ? "Pick a time that hasn't passed." : "Pick a reminder time that hasn't passed.");
      at.focus();
      return;
    }
    close();
    onSet(when, once ? null : repeat.value || null);
  });
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  editor.append(form);
  at.focus();
}

/**
 * [c]'s place in the collection [name] (the one on view, unless For you
 * names its block's) when it is kept there as a list, else null.
 */
function listHere(c, name = state.view.kind === "collection" ? state.view.name : null) {
  if (!name) return null;
  return c.collections.find((m) => m.list && m.name.toLowerCase() === name.toLowerCase()) ?? null;
}

/** A list's lines, as list-lines.js reads them from its note. */
const linesOfList = (c) => lines.listLines(c.note);

/** "5 of 12 left", the way a list says how it stands. */
function listCount(c) {
  const all = lines.listLines(c.note);
  const left = all.filter((l) => !l.checked).length;
  return !all.length ? "No items yet" : left ? `${left} of ${all.length} left` : "All done";
}

/**
 * A list's lines, to tick in place, take off, add to and reset. Read-only
 * when [c] can't be changed from here.
 */
function listPanel(c) {
  const box = document.createElement("section");
  box.className = "list-panel";
  const head = document.createElement("h3");
  head.append("List");
  const count = document.createElement("span");
  count.className = "list-count";
  count.textContent = listCount(c);
  head.append(count);
  box.append(head);
  const all = lines.listLines(c.note);
  const can = editable(c);
  const ul = document.createElement("ul");
  ul.className = "list-lines";
  for (const l of [...all.filter((x) => !x.checked), ...all.filter((x) => x.checked)]) {
    const li = document.createElement("li");
    li.className = l.checked ? "done" : "";
    const tick = document.createElement("button");
    tick.type = "button";
    tick.className = "cchip-tick list-tick";
    tick.setAttribute("role", "checkbox");
    tick.setAttribute("aria-checked", String(l.checked));
    tick.setAttribute("aria-label", `${l.checked ? "Untick" : "Tick"} ${l.text}`);
    tick.innerHTML = l.checked
      ? `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--accent-ink, #fff)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      : `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    tick.disabled = !can;
    tick.addEventListener("click", () => sendChange(c, [{ op: "line", index: l.index, text: l.text, value: !l.checked }], { quiet: true, redrawNow: true }));
    const words = document.createElement("span");
    words.className = "list-text";
    words.append(marked(l.text, searchWords(state.query)));
    li.append(tick, words);
    if (can) {
      // A double-click changes the words; Enter keeps them, Escape doesn't.
      words.title = "Double-click to change";
      words.addEventListener("dblclick", () => renameInPlace(c, l, words));
    }
    if (can && !l.checked) {
      // Open lines move by their grip, dragged or with the arrow keys.
      const grip = document.createElement("button");
      grip.type = "button";
      grip.className = "list-grip";
      grip.append(icon("grip", 14));
      grip.setAttribute("aria-label", `Move ${l.text}. Up or down arrow to move it.`);
      grip.title = "Drag to move";
      grip.draggable = true;
      grip.addEventListener("dragstart", (event) => {
        event.dataTransfer.setData(LINE_DRAG, String(l.index));
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setDragImage(li, 12, 12);
        li.classList.add("dragging");
      });
      grip.addEventListener("dragend", () => li.classList.remove("dragging"));
      grip.addEventListener("keydown", (event) => {
        const open = all.filter((x) => !x.checked);
        const here = open.indexOf(l);
        const to = event.key === "ArrowUp" ? open[here - 1] : event.key === "ArrowDown" ? open[here + 1] : null;
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          // Not the page's own arrows, which go to the next capture.
          event.preventDefault();
          event.stopPropagation();
        }
        if (!to) return;
        sendChange(c, [{ op: "moveline", index: l.index, text: l.text, to: to.index }], { quiet: true, redrawNow: true })
          .then(() => el.detail.querySelectorAll(".list-grip")[here + (event.key === "ArrowUp" ? -1 : 1)]?.focus());
      });
      li.addEventListener("dragover", (event) => {
        if (![...event.dataTransfer.types].includes(LINE_DRAG)) return;
        event.preventDefault();
        li.classList.add("drop-target");
      });
      li.addEventListener("dragleave", () => li.classList.remove("drop-target"));
      li.addEventListener("drop", (event) => {
        li.classList.remove("drop-target");
        const from = all[Number(event.dataTransfer.getData(LINE_DRAG))];
        if (!from || from === l) return;
        event.preventDefault();
        event.stopPropagation();
        sendChange(c, [{ op: "moveline", index: from.index, text: from.text, to: l.index }], { quiet: true, redrawNow: true });
      });
      li.prepend(grip);
    } else if (can) {
      // The grip's room kept, so a ticked line's box lines up with the open ones.
      const room = document.createElement("span");
      room.className = "list-grip";
      room.setAttribute("aria-hidden", "true");
      li.prepend(room);
    }
    if (can) {
      const x = document.createElement("button");
      x.type = "button";
      x.className = "cchip-x list-x";
      x.append(icon("x", 13));
      x.setAttribute("aria-label", `Take ${l.text} off the list`);
      x.title = "Take it off the list";
      x.addEventListener("click", () => sendChange(c, [{ op: "removeline", index: l.index, text: l.text }]));
      li.append(x);
    }
    ul.append(li);
  }
  box.append(ul);
  if (can) {
    const form = document.createElement("form");
    form.className = "list-add";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "editor-input";
    input.placeholder = "Add to the list";
    input.setAttribute("aria-label", "Add to the list");
    form.append(input);
    if (all.some((l) => l.checked)) {
      const reset = makeTool(all.every((l) => l.checked) ? "Reset for next time" : "Reset", "refresh", () => sendChange(c, [{ op: "reset" }]));
      form.append(reset);
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      input.value = "";
      // The panel is drawn again with the new line; the field there takes the focus back.
      sendChange(c, [{ op: "addline", text }], { quiet: true, redrawNow: true })
        .then(() => el.detail.querySelector(".list-add input")?.focus());
    });
    box.append(form);
  }
  return box;
}

/** A list line being dragged by its grip. Its own type, so the page's drop-to-capture leaves it alone. */
const LINE_DRAG = "application/x-captry-line";

/** The line's words as a field in place: Enter or leaving it keeps them, Escape puts them back. */
function renameInPlace(c, l, words) {
  const input = document.createElement("input");
  input.type = "text";
  input.className = "editor-input list-rename";
  input.value = l.text;
  input.setAttribute("aria-label", `Change ${l.text}`);
  let done = false;
  const finish = (keep) => {
    if (done) return;
    done = true;
    const to = input.value.replace(/\s+/g, " ").trim();
    if (keep && to && to !== l.text) {
      sendChange(c, [{ op: "renameline", index: l.index, text: l.text, to }], { quiet: true, redrawNow: true });
    } else {
      input.replaceWith(words);
    }
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); finish(true); }
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); finish(false); }
  });
  input.addEventListener("blur", () => finish(true));
  words.replaceWith(input);
  input.focus();
  input.select();
}

function editable(c) {
  return !!(opened?.relayToken && opened.key && !c.sent && !c.private);
}

/**
 * The capture's tools in one row: the changes it can take, Open for a link,
 * and More for copying and searching.
 */
/** One button of a toolbar: an icon and a word, and its key when it has one. */
function makeTool(label, iconName, onClick, key, extra) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tool" + (extra ? ` ${extra}` : "");
  b.append(icon(iconName), document.createTextNode(label));
  if (key) hotkey(b, label, key);
  b.addEventListener("click", onClick);
  return b;
}

/**
 * What can be done to [c], in order. Those marked tool are the toolbar's
 * buttons; the rest are in its More menu. A null is a line in a menu.
 */
function captureItems(c, { menu = false } = {}) {
  const items = [];
  if (editable(c)) {
    // In a collection, Pin asks where; a right-click menu lists the choices in place.
    const pin = menu && c.collections.length
      ? [null, ...pinItems(c), null]
      : [{ tool: true, pin: true, label: !c.collections.length && c.pinned ? "Unpin" : "Pin", icon: "pin", key: "P", on: pinnedSomewhere(c), run: (event) => choosePin(c, event?.currentTarget) }];
    items.push(
      { tool: true, label: "Rename", icon: "pencil", key: "R", run: () => openEditor(c, "title") },
      { tool: true, label: c.note ? "Edit note" : "Note", icon: "note", key: "E", run: () => openEditor(c, "note") },
      ...pin,
      { tool: true, label: c.archived ? "Unarchive" : "Archive", icon: "archive", key: "A", run: () => sendChange(c, [{ op: "archive", value: !c.archived }]) },
      ...todoItems([c]),
      { tool: true, label: "Collection", icon: "folderPlus", key: "L", run: () => openEditor(c, "collection") },
      { tool: true, label: "Remind", icon: "bell", run: () => openReminder(c) },
    );
  }
  if (c.sourceUrl) items.push({ tool: true, label: "Open source", short: "Open", icon: "external", key: "O", href: c.sourceUrl, run: () => window.open(c.sourceUrl, "_blank", "noopener,noreferrer") });
  items.push(null);
  const inView = state.view.kind === "collection" && c.collections.find((m) => m.name.toLowerCase() === state.view.name.toLowerCase());
  if (editable(c) && inView && isChecklist(inView.name)) {
    items.push(inView.list
      ? { label: "Make it an item", icon: "check", run: () => sendChange(c, [{ op: "list", name: inView.name, value: false }]) }
      : { label: "Make it a list", icon: "lines", run: () => sendChange(c, [{ op: "list", name: inView.name, value: true }]) }, null);
  }
  const body = bodyText(c);
  if (body) items.push({ label: "Copy text", icon: "copy", key: "C", run: () => copyNow(body, "Copied the text") });
  items.push({ label: "Copy as Markdown", icon: "markdown", key: "M", run: () => copyNow(markdownOf(c), "Copied as Markdown") });
  if (c.sourceUrl) items.push({ label: "Copy Markdown link", icon: "link", run: () => copyNow(markdownLink(titleOf(c), c.sourceUrl), "Copied the link") });
  items.push({ label: "Search the web", icon: "search", run: () => window.open("https://www.google.com/search?q=" + encodeURIComponent(titleOf(c).slice(0, 200)), "_blank", "noopener,noreferrer") });
  if (editable(c)) items.push(null, { tool: true, label: "Trash", icon: "trash", key: DELETE_KEY, danger: true, run: () => trashWithUndo([c]) });
  return items;
}

/** A toolbar button made from an item; a link stays a link. */
function toolFrom(it) {
  let node;
  if (it.href) {
    node = document.createElement("a");
    node.className = "tool";
    node.href = it.href;
    node.target = "_blank";
    node.rel = "noopener noreferrer";
    node.append(icon(it.icon), document.createTextNode(it.short ?? it.label));
    hotkey(node, it.label, it.key);
  } else {
    node = makeTool(it.short ?? it.label, it.icon, it.run, it.key, [it.danger && "danger", it.on && "on"].filter(Boolean).join(" "));
    node.disabled = !!it.disabled;
  }
  node.dataset.fold = "";
  node.menuItem = it;
  return node;
}

/**
 * To-do for [list], on when all are still to do on it; none when the page knows of no
 * To-do list, as the phone would make the name a plain collection.
 */
function todoItems(list, disabled = false) {
  const todo = todoList(opened.manifest);
  if (!todo) return [];
  const on = list.length > 0 && list.every((c) => isToDo(c, todo.name));
  return [{ tool: true, disabled, label: on ? `Remove from ${todo.name}` : `Add to ${todo.name}`, short: todo.name, icon: "check", key: "D", on, run: () => toggleTodo(list) }];
}

/** Puts [list] on the To-do list, or takes them off when all are still to do on it, with Undo. */
function toggleTodo(list) {
  const todo = todoList(opened.manifest);
  list = list.filter(editable);
  if (!todo || !list.length) return;
  const { add, opsFor } = todoToggle(list, todo.name);
  const said = (n) => (add
    ? (n === 1 ? `Added to ${todo.name}` : `${n} added to ${todo.name}`)
    : (n === 1 ? `Removed from ${todo.name}` : `${n} removed from ${todo.name}`));
  if (list.length > 1) {
    bulkSend(list, opsFor, said);
    return;
  }
  const ops = opsFor(list[0]);
  if (ops) sendChange(list[0], ops, { message: said(1) });
}

function pinnedSomewhere(c) {
  return c.pinned || c.collections.some((m) => m.pinned);
}

/**
 * Pin's choices: everywhere, and only in each collection it is in. Seen in
 * one of those collections, that one comes first.
 */
function pinItems(c) {
  const here = state.view.kind === "collection" ? state.view.name.toLowerCase() : null;
  const inHere = (m) => m.name.toLowerCase() === here;
  const only = (m) => ({
    label: m.pinned ? `Unpin in ${m.name}` : `Pin only in ${m.name}`,
    icon: "pin",
    run: () => sendChange(c, [{ op: "pin", value: !m.pinned, collection: m.name }]),
  });
  const everywhere = { label: c.pinned ? "Unpin everywhere" : "Pin everywhere", icon: "pin", run: () => sendChange(c, [{ op: "pin", value: !c.pinned }]) };
  return [...c.collections.filter(inHere).map(only), everywhere, ...c.collections.filter((m) => !inHere(m)).map(only)];
}

// Where the pointer last went down, for a menu asked for from inside another one.
let lastPointer = { x: innerWidth / 2, y: innerHeight / 3 };
document.addEventListener("pointerdown", (event) => { lastPointer = { x: event.clientX, y: event.clientY }; }, true);

/** Pin, or the choice of where when [c] is in a collection: under [anchor], or where the pointer was. */
function choosePin(c, anchor) {
  if (!c.collections.length) {
    sendChange(c, [{ op: "pin", value: !c.pinned }]);
    return;
  }
  const box = anchor?.getBoundingClientRect?.();
  if (box?.width) contextMenu(box.left, box.bottom + 4, pinItems(c));
  else contextMenu(lastPointer.x, lastPointer.y, pinItems(c));
}

/** A toolbar from [items]: their tools in a row, then More with the rest. */
function itemsToolbar(items) {
  const bar = document.createElement("div");
  bar.className = "toolbar";
  for (const it of items) if (it?.tool) bar.append(toolFrom(it));
  const folded = () => [...bar.querySelectorAll(":scope > [data-fold][hidden]")].map((n) => n.menuItem);
  bar.append(...menuButton("More", () => {
    const gone = folded();
    return [...gone.filter((it) => !it.danger), null, ...items.filter((it) => !it?.tool), null, ...gone.filter((it) => it.danger)];
  }));
  fitToolbar(bar);
  return bar;
}

/** Keeps [bar] on one line: tools that don't fit go, from the end, into More. */
function fitToolbar(bar) {
  const fit = () => {
    const tools = [...bar.querySelectorAll(":scope > [data-fold]")];
    for (const t of tools) t.hidden = false;
    for (let i = tools.length - 1; i >= 0 && bar.scrollWidth > bar.clientWidth + 1; i--) tools[i].hidden = true;
  };
  new ResizeObserver(fit).observe(bar);
}

function detailToolbar(c) {
  return itemsToolbar(captureItems(c));
}

/** An empty menu: a popover, so Esc and a click outside close it. Up and down move in it. */
function newMenu() {
  const menu = document.createElement("div");
  menu.className = "menu";
  menu.popover = "auto";
  menu.setAttribute("role", "menu");
  menu.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    const items = [...menu.querySelectorAll(".menu-item:not(:disabled)")];
    const at = items.indexOf(document.activeElement);
    items[(at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  });
  return menu;
}

/** [items] into [menu]: a null is a line between groups, never at an end or twice. */
function fillMenu(menu, items) {
  menu.replaceChildren();
  for (const it of items) {
    if (!it) {
      if (menu.lastChild && !menu.lastChild.classList.contains("menu-sep")) {
        const sep = document.createElement("div");
        sep.className = "menu-sep";
        sep.setAttribute("role", "separator");
        menu.append(sep);
      }
      continue;
    }
    const mi = document.createElement("button");
    mi.type = "button";
    mi.className = "menu-item" + (it.danger ? " danger" : "");
    mi.setAttribute("role", "menuitem");
    mi.disabled = !!it.disabled;
    const name = document.createElement("span");
    name.textContent = it.label;
    mi.append(icon(it.icon), name);
    if (it.key) {
      const k = document.createElement("kbd");
      k.textContent = it.key;
      mi.append(k);
    }
    mi.addEventListener("click", () => {
      menu.hidePopover();
      it.run();
    });
    menu.append(mi);
  }
  if (menu.lastChild?.classList.contains("menu-sep")) menu.lastChild.remove();
}

/** A menu where the pointer is, for a right-click. */
function contextMenu(x, y, items, parent = document.body) {
  hideTip();
  const menu = newMenu();
  fillMenu(menu, items);
  if (!menu.childElementCount) return;
  parent.append(menu);
  menu.addEventListener("toggle", (event) => {
    if (event.newState === "closed") menu.remove();
  });
  menu.showPopover();
  const w = menu.offsetWidth;
  const h = menu.offsetHeight;
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
  menu.style.top = `${y + h + 8 > innerHeight ? Math.max(8, y - h) : y}px`;
  menu.querySelector(".menu-item:not(:disabled)")?.focus({ focusVisible: false });
}

/** A More button and its menu. [items] can be a function, asked each time it opens. */
function menuButton(label, items) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "tool";
  b.append(icon("more"), document.createTextNode(label));
  b.setAttribute("aria-haspopup", "menu");
  const menu = newMenu();
  menu.addEventListener("beforetoggle", (event) => {
    if (event.newState === "open") fillMenu(menu, typeof items === "function" ? items() : items);
  });
  b.addEventListener("click", () => {
    menu.togglePopover();
  });
  menu.addEventListener("toggle", (event) => {
    b.setAttribute("aria-expanded", String(event.newState === "open"));
    if (event.newState !== "open") return;
    const r = b.getBoundingClientRect();
    const w = menu.offsetWidth;
    const hgt = menu.offsetHeight;
    menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    menu.style.top = `${r.bottom + hgt + 6 > innerHeight ? Math.max(8, r.top - hgt - 6) : r.bottom + 6}px`;
    menu.querySelector(".menu-item")?.focus();
  });
  return [b, menu];
}

/**
 * How long an edit waits before the page says to open Captry: a phone with
 * Captry on screen answers in a few seconds, so past this it is asleep or
 * Captry is not in front, and it looks only once an hour then.
 */
const OPEN_PHONE_MS = 15_000;

/** What a capture or a line says while the phone has not answered its edit ([pending]) yet. */
function waitingNote(pending) {
  const note = document.createElement("p");
  note.className = "waiting";
  const waited = Date.now() - pending.at;
  note.textContent = pending.collected
    ? "Your phone is applying this."
    : waited > 3 * 60_000
      ? "Waiting for your phone. Turn on Captry on your computer in Captry > Settings > Network, then open Captry."
      : waited > OPEN_PHONE_MS
        ? "Open Captry on your phone."
        : "Queued for your phone.";
  return note;
}

function editBar(c) {
  const bar = document.createElement("div");
  bar.className = "edit-bar";
  const pending = c.pendingEdit ? pendingEdits.get(c.pendingEdit) : null;
  if (pending) bar.append(waitingNote(pending));
  bar.append(detailToolbar(c));
  const editor = document.createElement("div");
  editor.className = "editor";
  editor.hidden = true;
  bar.append(editor);
  return bar;
}

/** The title and note are edited in place; the bar under the toolbar only adds a collection. */
function openEditor(c, field) {
  if (field === "title" || field === "note") {
    inlineEdit(c, field);
    return;
  }
  const editor = el.detail.querySelector(".editor");
  if (!editor) return;
  editor.replaceChildren();
  editor.hidden = false;
  const form = document.createElement("form");
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Collection name";
  const list = document.createElement("datalist");
  list.id = "collection-names";
  const names = new Set();
  for (const other of opened.manifest.captures) for (const m of other.collections) names.add(m.name);
  for (const name of [...names].sort()) list.append(option(name, name));
  input.setAttribute("list", list.id);
  form.append(list);
  input.className = "editor-input";
  input.setAttribute("aria-label", "Collection");
  const save = document.createElement("button");
  save.type = "submit";
  save.className = "button small primary";
  save.textContent = "Add";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "button small";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", () => {
    editor.hidden = true;
    editor.replaceChildren();
    // Anything that changed while the editor was open shows now.
    const open = byId.get(state.selectedId);
    if (open) renderDetail(open);
  });
  const row = document.createElement("div");
  row.className = "editor-buttons";
  row.append(save, cancel);
  form.append(input, row);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (value && !c.collections.some((m) => m.name.toLowerCase() === value.toLowerCase())) {
      sendChange(c, [{ op: "collection", name: value, add: true }]);
    }
    editor.hidden = true;
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") cancel.click();
  });
  editor.append(form);
  input.focus();
}

/**
 * A capture's reminders as they were before a Done or a Snooze sent from For
 * you, by that change's id: what its Undo (reopen) shows until the phone
 * sends the capture again. Kept while the page is.
 */
const reopenBefore = new Map();

/** True once the relay has taken the change. [message] says it in place of "Queued for your phone". */
async function sendChange(c, ops, { quiet = false, undo = false, redrawNow = false, message = null } = {}) {
  if (!opened) return false;
  if (opened.paused || opened.stale) {
    toast(opened.stale ? STALE : PAUSED);
    return false;
  }
  const target = opened;
  const change = { format: 1, id: crypto.randomUUID(), at: Date.now(), capture: c.id, ops };
  const before = snapshotCapture(c);
  if (ops.some((o) => o.op === "done" || o.op === "snooze")) reopenBefore.set(change.id, { reminders: before.reminders, fired: before.fired });
  const trashing = ops.some((o) => o.op === "trash");
  // Shown at once, before the relay has it: put back if it cannot be sent,
  // or if the phone says otherwise.
  if (trashing) {
    opened.manifest.captures = opened.manifest.captures.filter((x) => x.id !== c.id);
  } else {
    applyOpsHere(c, ops);
    c.pendingEdit = change.id;
  }
  // Quiet: no message (a list's tick is not worth one), drawn again only if asked.
  if (!quiet || redrawNow) redraw();
  const computer = opened.computer ?? null;
  let relayId;
  try {
    relayId = await relay.send(opened.relayToken, await sealChange(opened.key, change, undefined, computer));
  } catch (e) {
    // The library was closed meanwhile: nothing of it to put back or say.
    if (opened !== target) return false;
    reopenBefore.delete(change.id);
    Object.assign(c, before);
    delete c.pendingEdit;
    c._hay = undefined;
    if (trashing && !opened.manifest.captures.includes(c)) opened.manifest.captures.push(c);
    redraw();
    toast(e.message ?? "That change could not be sent.");
    return false;
  }
  if (opened !== target) return false;
  pendingEdits.set(change.id, { id: change.id, relayId, captureId: c.id, before, ops, at: change.at, collected: false, ...(computer ? { g: computer.g } : {}) });
  // Sealed for the key before a move that came while it was being sent.
  if (computer && computer !== opened.computer) sync.resendStale();
  watchDelivery();
  updateSync();
  if (quiet) return true;
  const back = undo ? null : inverseOps(ops, before, change.id);
  toast(undo ? "Undone" : message ?? "Queued for your phone", back ? { label: "Undo", run: () => sendChange(c, back, { undo: true }) } : null);
  return true;
}

/** Shows [ops] on this page's copy of [c], as the phone will apply them. */
function applyOpsHere(c, ops) {
  for (const o of ops) {
    if (o.op === "title") c.title = o.to;
    if (o.op === "note") c.note = o.to;
    if (o.op === "pin" && !o.collection) c.pinned = o.value;
    if (o.op === "pin" && o.collection) {
      c.collections = c.collections.map((m) => (m.name.toLowerCase() === o.collection.toLowerCase() ? { ...m, pinned: o.value } : m));
    }
    if (o.op === "archive") c.archived = o.value;
    if (o.op === "list") {
      c.collections = c.collections.map((m) => (m.name.toLowerCase() === o.name.toLowerCase() ? { ...m, list: o.value, checked: o.value ? false : m.checked } : m));
      if (o.value) c.note = lines.linesFromPlain(c.note) || null;
    }
    if (o.op === "remind") c.reminders = [...(c.reminders ?? []), { at: o.at, repeat: o.repeat ?? null }].sort((a, b) => a.at - b.at);
    if (o.op === "unremind") c.reminders = (c.reminders ?? []).filter((r) => r.at !== o.at);
    if (o.op === "done" || o.op === "snooze") Object.assign(c, afterReminderOp(c, o));
    if (o.op === "reopen" && reopenBefore.has(o.undo)) Object.assign(c, reopenBefore.get(o.undo));
    if (o.op === "line") c.note = lines.tickLine(c.note, o.index, o.text, o.value) ?? c.note;
    if (o.op === "addline") {
      const count = lines.listLines(c.note).length;
      const added = lines.addLine(c.note, o.text, o.index ?? count);
      c.note = (o.value ? lines.tickLine(added, o.index ?? count, o.text.replace(/\s+/g, " ").trim(), true) : added) || null;
    }
    if (o.op === "removeline") c.note = lines.removeLine(c.note, o.index, o.text) ?? c.note;
    if (o.op === "renameline") c.note = lines.renameLine(c.note, o.index, o.text, o.to) ?? c.note;
    if (o.op === "moveline") c.note = lines.moveLine(c.note, o.index, o.text, o.to) ?? c.note;
    if (o.op === "reset") c.note = lines.resetLines(c.note);
    if (o.op === "check") {
      c.collections = c.collections.map((m) => (m.name.toLowerCase() === o.name.toLowerCase() ? { ...m, checked: o.value } : m));
    }
    if (o.op === "collection") {
      const has = c.collections.some((m) => m.name.toLowerCase() === o.name.toLowerCase());
      c.collections = o.add
        ? (has ? c.collections : [...c.collections, { name: o.name, checked: false }])
        : c.collections.filter((m) => m.name.toLowerCase() !== o.name.toLowerCase());
    }
  }
  c._hay = undefined;
}

/**
 * The change that puts [ops] back, or null when there is none to send. [before]
 * is [c] as it was; [changeId] the change [ops] went in, which Undo of a tick names.
 */
function inverseOps(ops, before, changeId = null) {
  const back = [];
  for (const o of ops) {
    if (o.op === "list") {
      back.push({ op: "list", name: o.name, value: !o.value });
      continue;
    }
    if (o.op === "line") {
      back.push({ op: "line", index: o.index, text: o.text, value: !o.value });
      continue;
    }
    if (o.op === "remind") {
      back.push({ op: "unremind", at: o.at });
      continue;
    }
    if (o.op === "unremind") {
      const was = (before?.reminders ?? []).find((r) => r.at === o.at);
      back.push({ op: "remind", at: o.at, ...(was?.repeat ? { repeat: was.repeat } : {}) });
      continue;
    }
    if (o.op === "done" || o.op === "snooze") {
      // The change named, as a tick's Undo names it: the phone puts back what it did.
      const reopen = reminderUndo(changeId);
      if (!reopen) return null;
      back.push(reopen);
      continue;
    }
    if (o.op === "addline") {
      back.push({ op: "removeline", index: o.index ?? lines.listLines(before?.note).length, text: o.text.replace(/\s+/g, " ").trim() });
      continue;
    }
    if (o.op === "removeline") {
      const all = lines.listLines(before?.note);
      const gone = all.find((l) => l.index === o.index && l.text === o.text.trim()) ?? all.find((l) => l.text === o.text.trim());
      if (!gone) return null;
      back.push({ op: "addline", text: gone.text, index: gone.index, value: gone.checked });
      continue;
    }
    if (o.op === "reset") {
      for (const l of lines.listLines(before?.note)) if (l.checked) back.push({ op: "line", index: l.index, text: l.text, value: true });
      continue;
    }
    if (o.op === "renameline") {
      back.push({ op: "renameline", index: o.index, text: o.to.replace(/\s+/g, " ").trim(), to: o.text.trim() });
      continue;
    }
    if (o.op === "moveline") {
      const all = lines.listLines(before?.note);
      const was = all.find((l) => l.index === o.index && l.text === o.text.trim()) ?? all.find((l) => l.text === o.text.trim());
      if (!was) return null;
      back.push({ op: "moveline", index: o.to, text: was.text, to: was.index });
      continue;
    }
    if (o.op === "pin" && o.collection) back.push({ op: "pin", value: !o.value, collection: o.collection });
    else if (o.op === "pin" || o.op === "archive") back.push({ op: o.op, value: !o.value });
    else if (o.op === "check") back.push(checkUndo(o, changeId));
    else if (o.op === "collection") back.push({ op: "collection", name: o.name, add: !o.add });
    else if (o.op === "title" || o.op === "note") back.push({ op: o.op, from: o.to, to: o.from });
    else return null;
  }
  return back.length ? back : null;
}

/**
 * Trash with Undo: gone from here at once, sent to the phone only once the
 * Undo has gone, so Undo needs nothing from the phone at all.
 */
const trashPending = new Set();

function trashWithUndo(list) {
  list = list.filter(editable).slice(0, BULK_MAX);
  if (!list.length) return;
  const ids = new Set(list.map((c) => c.id));
  for (const id of ids) trashPending.add(id);
  opened.manifest.captures = opened.manifest.captures.filter((x) => !ids.has(x.id));
  for (const id of ids) picked.delete(id);
  quietRedraw();
  let settled = false;
  toast(list.length === 1 ? "Moved to Trash" : `Moved ${list.length} to Trash`, {
    label: "Undo",
    run: () => {
      if (settled) return;
      settled = true;
      for (const id of ids) trashPending.delete(id);
      opened.manifest.captures.push(...list);
      quietRedraw();
    },
    expire: async () => {
      if (settled) return;
      settled = true;
      for (const id of ids) trashPending.delete(id);
      const target = opened;
      for (const c of list) {
        if (opened !== target) return;
        await sendChange(c, [{ op: "trash" }], { quiet: true });
        if (list.length > 1) await new Promise((r) => setTimeout(r, 250));
      }
      if (opened !== target) return;
      redraw();
    },
  });
}

/** Lists and panel again, without saving: used while a change can still be undone. */
function quietRedraw() {
  mergeSent();
  renderNav();
  refresh({ keepSelection: true });
  const open = byId.get(state.selectedId);
  if (open) renderDetail(open);
  else if (picked.size > 1) renderBulk();
}

/** The phone's answer to an edit: keep what was shown, or put back what it did not apply. */
function settleEdit(result) {
  const edit = pendingEdits.get(result.id);
  if (!edit) return false;
  pendingEdits.delete(result.id);
  if (edit.captureId === null) {
    settleScratch(edit, result);
    updateSync();
    return true;
  }
  const conflicts = result.conflicts ?? [];
  const current = opened.manifest.captures.find((x) => x.id === edit.captureId);
  // Done, Snooze and their Undo that the phone passed over (nothing at that
  // time any more) come back with an empty `applied`, not a refusal: the row
  // comes back all the same.
  const passedOver = Array.isArray(result.applied) && !result.applied.length &&
    edit.ops.length > 0 && edit.ops.every((o) => o.op === "done" || o.op === "snooze" || o.op === "reopen");
  if (result.refused || passedOver) {
    // Nothing applied: back to how it was before the edit.
    if (!current) opened.manifest.captures.push(edit.before);
    else Object.assign(current, edit.before);
    toast(result.refused === "trashed" ? "Your phone has already moved that to Trash." : "Your phone did not apply that change.");
  } else if (conflicts.length && current) {
    for (const field of conflicts) {
      if (field === "title") current.title = edit.before.title;
      if (field === "note") current.note = edit.before.note;
    }
    current._hay = undefined;
    toast(`Kept the phone's ${conflicts.join(" and ")}: it was changed on the phone too.`);
  }
  if (current && current.pendingEdit === result.id) delete current.pendingEdit;
  updateSync();
  return true;
}

function snapshotCapture(c) {
  const copy = { ...c, collections: c.collections.map((m) => ({ ...m })) };
  delete copy._hay;
  delete copy.pendingEdit;
  return copy;
}

function redraw() {
  persistLibrary();
  mergeSent();
  renderNav();
  refresh({ keepSelection: true });
  const open = byId.get(state.selectedId);
  if (open) renderDetail(open);
}

// --- Scratch ------------------------------------------------------------------------------
//
// The phone's Scratch lines, sent whole whenever they change (DesktopScratch.kt),
// and a field to add one. A new line goes as an edit with no capture, sealed
// and answered like any other, and the phone adds it through its own field's
// path. A phone whose list says `edits` also takes changes to its lines
// from here (editing, keeping, times, clearing, and making captures or To-do
// items of them), which the page shows at once on top of the list; one that
// does not gets the list and the field only, as before. A phone from before
// sends no lines, and then Scratch is not in the sidebar at all.

/** Sends [raw] to the phone as a new line. True once the relay has it. */
async function addScratchLine(raw) {
  const text = scratchEdited(raw);
  if (!opened || !text) return false;
  if (opened.paused || opened.stale) {
    toast(opened.stale ? STALE : PAUSED);
    return false;
  }
  // The phone refuses a longer one (DesktopScratch.MAX_TEXT); said here rather than lost there.
  if (text.length > SCRATCH_MAX) {
    toast("That line is too long to send.");
    return false;
  }
  const target = opened;
  const computer = opened.computer ?? null;
  const change = { format: 1, id: crypto.randomUUID(), at: Date.now(), ops: [{ op: "scratch", text }] };
  let relayId;
  try {
    relayId = await relay.send(opened.relayToken, await sealChange(opened.key, change, undefined, computer));
  } catch (e) {
    if (opened !== target) return false;
    toast(e.message ?? "That line could not be sent.");
    return false;
  }
  if (opened !== target) return false;
  pendingEdits.set(change.id, { id: change.id, relayId, captureId: null, scratch: text, before: null, ops: change.ops, at: change.at, collected: false, ...(computer ? { g: computer.g } : {}) });
  // Sealed for the key before a move that came while it was being sent.
  if (computer && computer !== opened.computer) sync.resendStale();
  watchDelivery();
  updateSync();
  if (state.view.kind === "scratch") refresh({ keepSelection: true });
  return true;
}

/** The phone's answer to a line for Scratch: shown until its list has it, or gone with a word why. */
function settleScratch(edit, result) {
  if (edit.ops[0]?.do) {
    settleScratchChange(edit, result);
    return;
  }
  if (result.refused) {
    toast(result.refused === "large" ? "That line is too long to send." : "Your phone did not add that line.");
    return;
  }
  // Its list may have come first: then the line is in it already.
  if (!(opened.manifest.scratch ?? []).some((l) => l.text === edit.scratch)) {
    scratchSaved.push({ id: edit.id, text: edit.scratch, at: edit.at });
  }
}

/**
 * What the Scratch view lists: lines still on their way, newest first, then
 * the phone's own, each with a `key` for the list and the detail.
 */
function scratchLines(now) {
  const waiting = [...pendingEdits.values()]
    .filter((e) => e.captureId === null && !e.ops[0]?.do)
    .sort((a, b) => b.at - a.at)
    .map((e) => ({ key: `wait:${e.id}`, text: e.scratch, createdAt: e.at, waiting: e.collected ? "Your phone is adding this." : "Queued for your phone." }));
  const saved = scratchSaved.map((s) => ({ key: `wait:${s.id}`, text: s.text, createdAt: s.at, waiting: "Saved to your phone." }));
  const live = liveScratch(shownScratch(now), now).map((l) => ({ ...l, key: `line:${l.id}` }));
  return [...waiting, ...saved.reverse(), ...live];
}

/**
 * The phone's lines with this page's changes on top: those it said it made
 * until its next list comes, those it has not answered, and those still on
 * their way to the relay, oldest first.
 */
function shownScratch(now = Date.now()) {
  const changes = [
    ...scratchSettled.map((e) => ({ key: e.id, op: e.ops[0], before: e.before, at: e.at, pending: false })),
    ...[...pendingEdits.values(), ...scratchSending.values()]
      .filter((e) => e.captureId === null && e.ops[0]?.do)
      .map((e) => ({ key: e.id, op: e.ops[0], before: e.before, at: e.at, pending: true })),
  ].sort((a, b) => a.at - b.at);
  return overlayScratch(opened.manifest.scratch, changes, now);
}

function scratchLineFor(key) {
  if (!opened || !key) return null;
  return scratchLines(Date.now()).find((l) => l.key === key) ?? null;
}

/** The words searched for, marked as the phone marks them: the whole query, as typed. */
function scratchWords() {
  const q = state.query.trim().toLowerCase();
  return q ? [q] : [];
}

/** The lines the Scratch view lists, in the order it lists them: what J, K, Shift-click and Ctrl+A go by. */
let scratchShown = [];

/** Whether the phone takes changes to Scratch's lines from here: its list says `edits`. */
function scratchEditable() {
  return !!(opened?.relayToken && opened.key && opened.manifest.scratchEdits);
}

/** Whether [l] can be changed from here: one of the phone's lines, not one still on its way to it. */
function lineEditable(l) {
  return !!l && !l.waiting && Number.isSafeInteger(l.id) && scratchEditable();
}

function refreshScratch({ keepSelection = false } = {}) {
  const now = Date.now();
  // No captures here: keys and actions for captures find nothing to act on.
  shown = [];
  doneFrom = -1;
  listsTo = 0;
  foldedAway = 0;
  checklist = null;
  rendered = 0;
  const all = scratchLines(now);
  // The chips show once a line is timed or kept, as on the phone; without
  // them every line is shown.
  const chips = scratchFilterCounts(all);
  if (!chips.shown) state.scratchFilter = "ALL";
  renderScratchChips(chips);
  const list = all.filter((l) => scratchFilterMatches(l, state.scratchFilter) && scratchMatches(l.text, state.query));

  el.viewTitle.textContent = viewTitle(state.view, opened.manifest);
  el.viewDetail.textContent = "";
  el.viewDetail.hidden = true;
  filterBadge();
  const searched = !!state.query.trim();
  const narrowed = searched || state.scratchFilter !== "ALL";
  el.count.textContent = String(list.length);
  el.count.title = `${list.length} line${list.length === 1 ? "" : "s"}`;
  el.clear.hidden = !narrowed;
  el.count.classList.toggle("filtered", narrowed);
  el.list.className = "list";
  el.more.hidden = true;

  const frag = document.createDocumentFragment();
  const groups = scratchGroups(list, now);
  scratchShown = groups.flatMap((g) => g.lines);
  for (const group of groups) {
    frag.append(heading(group.label, group.lines.length));
    for (const l of group.lines) frag.append(scratchRow(l, now));
  }
  el.list.replaceChildren(frag);
  if (!list.length) {
    el.list.append(searched
      ? emptyState("search", "Nothing matches", "Try fewer words.", { label: "Clear search", run: () => el.clear.click() })
      : narrowed
        ? emptyState(state.scratchFilter === "KEPT" ? "infinity" : "bell", state.scratchFilter === "KEPT" ? "Nothing kept" : "Nothing timed", "", { label: "Show all", run: () => el.clear.click() })
        : emptyState("pencil", "Nothing on Scratch", "Jot something. Lines clear after 7 days."));
  }
  // Picked lines stay picked only while they are shown and can be changed.
  for (const key of [...picked]) if (!scratchShown.some((l) => l.key === key && lineEditable(l))) picked.delete(key);

  if (keepSelection && list.some((l) => l.key === state.selectedId)) {
    markSelected();
    // Not under someone editing a line or setting its time: drawn again when they finish.
    if (!editorOpen()) showLinePanel();
  } else if (list.length) {
    selectLine(list[0].key, { scroll: false });
  } else {
    state.selectedId = null;
    el.detail.replaceChildren(emptyState("inbox", "Nothing selected", ""));
    setTabTitle(null);
  }
}

/** The mark in front of a line, as the phone's: clearing soon first, then a time, then kept (ScratchList.mark). */
function scratchMark(l, now) {
  if (l.waiting) return "send";
  if (scratchClearing(l, now)) return "clock";
  if (l.returnAt) return "bell";
  if (l.kept) return "infinity";
  return "pencil";
}

/**
 * A line's row: its words with their breaks, up to three lines, or [oneLine]
 * its first line only (For you). A line with no break shows on one row, as it
 * always has (ScratchRules.rowMaxLines).
 */
function scratchRow(l, now, { oneLine = false } = {}) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "row";
  b.dataset.id = l.key;
  const tile = document.createElement("span");
  tile.className = "row-kind";
  tile.setAttribute("aria-hidden", "true");
  tile.append(icon(scratchMark(l, now)));
  const text = document.createElement("div");
  text.className = "row-text";
  const title = document.createElement("div");
  title.className = oneLine || !/[\r\n]/.test(l.text) ? "row-title" : "row-title line-title";
  title.append(marked(oneLine ? scratchOneLine(l.text) : l.text, scratchWords()));
  const meta = document.createElement("div");
  meta.className = "row-meta";
  meta.textContent = l.waiting
    ? l.waiting
    : [shortWhen(l.createdAt), l.returnAt ? reminderWhen(l.returnAt) : "", scratchClearing(l, now) ?? ""].filter(Boolean).join(" · ");
  text.append(title, meta);
  b.append(tile, text);
  b.addEventListener("click", (event) => onPickLine(l, event));
  return b;
}

/** A click on a line: Ctrl or Cmd adds or removes it, Shift takes a range, as for captures. */
function onPickLine(l, event) {
  // On For you a line is opened, never picked: what is picked there is captures.
  if (state.view.kind === "foryou") {
    picked.clear();
    selectLine(l.key);
    return;
  }
  if (lineEditable(l) && event.shiftKey && state.selectedId) {
    const keys = scratchShown.map((x) => x.key);
    const from = keys.indexOf(state.selectedId);
    const to = keys.indexOf(l.key);
    if (from >= 0 && to >= 0) {
      if (!event.ctrlKey && !event.metaKey) picked.clear();
      const [a, b] = from < to ? [from, to] : [to, from];
      for (const x of scratchShown.slice(a, b + 1)) if (lineEditable(x)) picked.add(x.key);
      showPicked();
      return;
    }
  }
  if (lineEditable(l) && (event.ctrlKey || event.metaKey)) {
    togglePickLine(l, { seed: true });
    return;
  }
  picked.clear();
  selectLine(l.key);
}

/** Adds or removes [l]; a Ctrl-click starts from the open line as well, as togglePick does. */
function togglePickLine(l, { seed = false } = {}) {
  if (seed && picked.size === 0 && state.selectedId && state.selectedId !== l.key && lineEditable(scratchLineFor(state.selectedId))) {
    picked.add(state.selectedId);
  }
  if (picked.has(l.key)) picked.delete(l.key);
  else picked.add(l.key);
  if (seed) state.selectedId = l.key;
  showPicked();
}

/** The lines picked, in the list's order. */
function pickedLines() {
  return scratchShown.filter((l) => picked.has(l.key) && lineEditable(l));
}

/** What a key or a tool acts on: every line picked, or the open one. */
function lineTargets() {
  if (picked.size) return pickedLines();
  const open = scratchLineFor(state.selectedId);
  return lineEditable(open) ? [open] : [];
}

/** The panel for what is picked: several lines' tools, or the open line. */
function showLinePanel() {
  if (picked.size > 1) {
    renderScratchBulk();
    return;
  }
  const open = scratchLineFor(state.selectedId);
  if (open) renderLine(open);
}

/** All, Timed and Kept, with how many each holds; built once and kept, so a chip keeps the focus. */
function renderScratchChips({ counts, shown: show }) {
  el.scratchChips.hidden = !show;
  if (!show) return;
  if (el.scratchChips.childElementCount !== SCRATCH_FILTERS.length) {
    el.scratchChips.replaceChildren(...SCRATCH_FILTERS.map((f) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip-button";
      b.dataset.filter = f.id;
      const n = document.createElement("span");
      n.className = "chip-count";
      b.append(document.createTextNode(`${f.label} `), n);
      b.addEventListener("click", () => {
        state.scratchFilter = state.scratchFilter === f.id && f.id !== "ALL" ? "ALL" : f.id;
        refresh();
      });
      return b;
    }));
  }
  for (const b of el.scratchChips.children) {
    b.setAttribute("aria-pressed", String(b.dataset.filter === state.scratchFilter));
    b.querySelector(".chip-count").textContent = String(counts[b.dataset.filter]);
  }
}

function selectLine(key, { scroll = true } = {}) {
  const line = scratchLineFor(key);
  if (!line) return;
  state.selectedId = key;
  markSelected();
  renderLine(line);
  if (scroll) el.list.querySelector(`[data-id="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
}

/** A line in the panel: its words, when it was written, and what the phone says of it. */
function renderLine(l) {
  const now = Date.now();
  const d = document.createDocumentFragment();
  const h = document.createElement("h2");
  h.className = "line-text";
  h.append(marked(l.text, scratchWords()));
  d.append(h);
  const meta = document.createElement("div");
  meta.className = "meta-row";
  const date = document.createElement("span");
  date.className = "meta-date";
  date.textContent = when(l.createdAt);
  meta.append(date);
  const chip = (label, iconName) => {
    const node = document.createElement("span");
    node.className = "meta-chip";
    node.append(icon(iconName), document.createTextNode(label));
    meta.append(node);
  };
  if (l.returnAt) chip(reminderWhen(l.returnAt), "bell");
  if (l.kept) chip("Kept", "infinity");
  else if (!l.waiting) chip(scratchTimeLeft(l, now), "clock");
  d.append(meta);
  if (l.waiting) {
    const p = document.createElement("p");
    p.className = "waiting";
    p.textContent = l.waiting;
    d.append(p);
  }
  if (lineEditable(l)) {
    // The tools and the time form, as a capture has them under its title.
    const bar = document.createElement("div");
    bar.className = "edit-bar";
    const pending = l.pending ? pendingEdits.get(l.pending) ?? scratchSending.get(l.pending) : null;
    if (pending) bar.append(waitingNote(pending));
    bar.append(itemsToolbar(lineItems(l)));
    const editor = document.createElement("div");
    editor.className = "editor";
    editor.hidden = true;
    bar.append(editor);
    d.append(bar);
    if (l.returnAt) d.append(lineTimeSection(l));
  }
  el.detail.replaceChildren(d);
  el.detail.scrollTop = 0;
  setTabTitle(null);
}

/** The line's time, with an x to remove it, as a capture's reminders have. */
function lineTimeSection(l) {
  const s = document.createElement("section");
  const h = document.createElement("h3");
  h.append("Time");
  const ul = document.createElement("ul");
  ul.className = "reminders";
  const li = document.createElement("li");
  const at = document.createElement("span");
  at.className = "when";
  at.append(reminderWhen(l.returnAt));
  const x = document.createElement("button");
  x.type = "button";
  x.className = "cchip-x";
  x.append(icon("x", 13));
  x.setAttribute("aria-label", `Remove the time, ${reminderWhen(l.returnAt)}`);
  x.title = "Remove time";
  x.addEventListener("click", () => setLineTime(l, null));
  li.append(icon("bell"), at, x);
  ul.append(li);
  s.append(h, ul);
  return s;
}

/** What can be done to a line, in the shape captureItems has: tools first, the rest in More. */
function lineItems(l) {
  if (!lineEditable(l)) return [];
  const link = scratchLink(l.text);
  const items = [
    { tool: true, label: "Edit", icon: "pencil", key: "E", run: () => editLine(l) },
    { tool: true, label: l.kept ? "Stop keeping" : "Keep", icon: "infinity", key: "P", on: l.kept, run: () => keepLines([l], !l.kept) },
    { tool: true, label: "Remind", icon: "bell", key: "T", run: () => timeLine(l) },
  ];
  if (link) items.push({ tool: true, label: "Open link", short: "Open", icon: "external", key: "O", href: link, run: () => window.open(link, "_blank", "noopener,noreferrer") });
  items.push(
    { tool: true, label: "Convert to capture", short: "Capture", icon: "note", key: "S", run: () => convertLines([l]) },
    { tool: true, label: "Send to To-do", short: "To-do", icon: "check", key: "D", run: () => todoLines([l]) },
    null,
    { label: "Copy text", icon: "copy", key: "C", run: () => copyNow(l.text, "Copied the text") },
  );
  if (l.returnAt) items.push({ label: "Remove time", icon: "x", run: () => setLineTime(l, null) });
  items.push(null, { tool: true, label: "Clear", icon: "trash", key: DELETE_KEY, danger: true, run: () => clearLines([l]) });
  return items;
}

/** What can be done to several lines at once; the same shape. */
function scratchBulkItems(list) {
  const allKept = list.length > 0 && list.every((l) => l.kept);
  const mergeable = list.length >= 2 && list.length <= SCRATCH_IDS_MAX;
  return [
    { tool: true, label: allKept ? "Stop keeping" : "Keep", icon: "infinity", key: "P", on: allKept, run: () => keepLines(list, !allKept) },
    { tool: true, label: "Convert to captures", short: "Convert", icon: "note", key: "S", run: () => convertLines(list) },
    { tool: true, label: "Merge into one capture", short: "Merge", icon: "lines", key: "G", disabled: !mergeable, run: () => mergeLines(list) },
    { tool: true, label: "Send to To-do", short: "To-do", icon: "check", key: "D", run: () => todoLines(list) },
    null,
    { label: "Copy text", icon: "copy", key: "C", run: () => copyNow(list.map((l) => l.text).join("\n"), `Copied ${list.length} lines`) },
    null,
    { tool: true, label: `Clear ${list.length}`, icon: "trash", key: DELETE_KEY, danger: true, run: () => clearLines(list) },
  ];
}

/** Several lines picked: how many, and what can be done to all of them, as renderBulk has it for captures. */
function renderScratchBulk() {
  const list = pickedLines();
  const d = document.createElement("div");
  d.className = "bulk";
  const head = document.createElement("div");
  head.className = "bulk-head";
  const h = document.createElement("h2");
  h.textContent = `${list.length} selected`;
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "clear";
  clear.textContent = "Clear";
  clear.setAttribute("aria-keyshortcuts", "Escape");
  clear.addEventListener("click", () => clearPicked());
  head.append(h, clear);
  const hint = document.createElement("p");
  hint.className = "bulk-note";
  hint.textContent = list.length > SCRATCH_IDS_MAX
    ? `Changes are made on your phone. Merge takes up to ${SCRATCH_IDS_MAX} lines.`
    : "Changes are made on your phone.";
  d.append(head, hint, itemsToolbar(scratchBulkItems(list)));
  el.detail.replaceChildren(d);
  el.detail.scrollTop = 0;
  setTabTitle(null);
}

/**
 * The open line's words as a field in place, growing with them: Enter or
 * leaving it keeps them, Shift+Enter is a new line, Escape puts them back.
 */
function editLine(l) {
  if (!lineEditable(l) || el.detail.querySelector(".inline-edit")) return;
  const host = el.detail.querySelector("h2");
  if (!host) return;
  const input = document.createElement("textarea");
  input.className = "inline-edit title-edit";
  input.rows = 1;
  input.value = l.text;
  input.setAttribute("aria-label", "Line");
  let done = false;
  const finish = (save, { refocus = false } = {}) => {
    if (done) return;
    const text = scratchEdited(input.value);
    // The phone refuses a longer one (DesktopScratch.MAX_TEXT); said here rather than lost there.
    if (save && text.length > SCRATCH_MAX) {
      toast("That line is too long to send.");
      return;
    }
    done = true;
    // Out of the way first, so the panel is drawn again under nobody's typing.
    host.replaceChildren(marked(l.text, scratchWords()));
    // Nothing left is no edit, as on the phone: the line stays as it was.
    if (save && text && text !== l.text) {
      sendScratch(scratchEditOps("edit", { id: l.id, text }), () => "Edited", { refocus });
    } else {
      showLinePanel();
      if (refocus) focusOpenLine();
    }
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish(false, { refocus: true });
    } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      finish(true, { refocus: true });
    }
  });
  input.addEventListener("input", () => fitField(input, Infinity));
  input.addEventListener("blur", () => finish(true));
  host.replaceChildren(input);
  fitField(input, Infinity);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

/**
 * A field that starts one line tall grows with its words up to [rows] lines,
 * then scrolls; an open line's field has no such end and its panel scrolls instead. Empty, or not on screen, it goes back to its one line.
 */
function fitField(field, rows = 12) {
  field.style.height = "";
  field.style.overflowY = "";
  if (!field.value || !field.clientWidth) return;
  const css = getComputedStyle(field);
  const edges = parseFloat(css.borderTopWidth) + parseFloat(css.borderBottomWidth);
  const line = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2;
  const most = line * rows + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom) + edges;
  const wants = field.scrollHeight + edges;
  if (wants <= field.offsetHeight) return;
  field.style.height = `${Math.min(wants, most)}px`;
  if (wants > most) field.style.overflowY = "auto";
}

/** Remind: the time form captures use, without how often, since a line comes back once. */
function timeLine(l) {
  if (!lineEditable(l)) return;
  timeForm({ once: true, start: l.returnAt, onSet: (at) => setLineTime(l, at) });
}

function setLineTime(l, at) {
  if (!lineEditable(l)) return;
  sendScratch(scratchEditOps("time", { id: l.id, at }), () => (at === null ? "Time removed" : "Time set"));
}

function keepLines(list, value) {
  const ids = list.filter((l) => lineEditable(l) && l.kept !== value).map((l) => l.id);
  if (!ids.length) return;
  sendScratch(scratchEditOps("keep", { ids, value }), (n) => (value
    ? (n === 1 ? "Kept" : `${n} kept`)
    : (n === 1 ? "No longer kept" : `${n} no longer kept`)));
}

function clearLines(list) {
  list = list.filter(lineEditable);
  if (!list.length) return;
  moveOffLines(list);
  sendScratch(scratchEditOps("clear", { ids: list.map((l) => l.id) }), (n) => (n === 1 ? "Cleared" : `${n} cleared`));
}

function convertLines(list) {
  list = list.filter(lineEditable);
  if (!list.length) return;
  moveOffLines(list);
  sendScratch(scratchEditOps("convert", { ids: list.map((l) => l.id) }), (n) => (n === 1 ? "Made a capture" : `Made ${n} captures`));
}

function todoLines(list) {
  list = list.filter(lineEditable);
  if (!list.length) return;
  moveOffLines(list);
  sendScratch(scratchEditOps("todo", { ids: list.map((l) => l.id) }), (n) => (n === 1 ? "Sent to To-do" : `${n} sent to To-do`));
}

function mergeLines(list) {
  list = list.filter(lineEditable);
  if (list.length < 2) {
    toast("Select two or more lines to merge.");
    return;
  }
  if (list.length > SCRATCH_IDS_MAX) {
    toast(`Merge takes up to ${SCRATCH_IDS_MAX} lines.`);
    return;
  }
  moveOffLines(list);
  sendScratch(scratchEditOps("merge", { ids: list.map((l) => l.id) }), () => "Merged into one capture");
}

/**
 * Before [list] leaves the view: the open line becomes the one after them, or
 * the one before when they were last, and nothing stays picked.
 */
function moveOffLines(list) {
  const gone = new Set(list.map((l) => l.key));
  picked.clear();
  if (!gone.has(state.selectedId)) return;
  const keys = scratchShown.map((l) => l.key);
  const last = Math.max(...keys.map((k, i) => (gone.has(k) ? i : -1)));
  const after = keys.slice(last + 1).find((k) => !gone.has(k));
  const before = keys.slice(0, last).reverse().find((k) => !gone.has(k));
  state.selectedId = after ?? before ?? null;
}

/** The open line's row takes the focus, so J, K and the keys carry on from it. */
function focusOpenLine() {
  if (state.selectedId) el.list.querySelector(`[data-id="${CSS.escape(state.selectedId)}"]`)?.focus();
}

/** Refusals from the phone, in words; one not listed reads as the general one. */
const SCRATCH_REFUSED = {
  nolist: "Couldn't send. No To-do list on your phone.",
  large: "That line is too long to send.",
  missing: "That line is already gone from your phone.",
};

/**
 * Sends [ops] (scratchEditOps), each as an edit of its own, a moment apart
 * for the relay's pace. Each shows at once on top of the phone's list, and is
 * taken back if the relay cannot take it or the phone refuses it. [before] is
 * lines no longer shown that an op names (an Undo of Clear brings them back).
 * Says [message](lines sent), with Undo when every op sent has one. True once
 * the relay has taken at least one.
 */
async function sendScratch(ops, message, { undo = false, before = [], refocus = null } = {}) {
  if (!opened || !ops.length) return false;
  if (opened.paused || opened.stale) {
    toast(opened.stale ? STALE : PAUSED);
    return false;
  }
  const target = opened;
  // Whether the person was at the list or the panel: the focus goes back to
  // the open line there. An edit says for itself, since leaving its field
  // for somewhere else saves it too.
  const atList = refocus ?? (el.list.contains(document.activeElement) || el.detail.contains(document.activeElement) || document.activeElement === document.body);
  const lines = new Map([...before, ...liveScratch(shownScratch(), Date.now())].map((l) => [l.id, l]));
  const sent = [];
  for (const op of ops) {
    if (sent.length) await sleep(250);
    if (opened !== target) return false;
    const ids = Number.isSafeInteger(op.id) ? [op.id] : op.ids;
    const was = ids.map((id) => lines.get(id)).filter(Boolean).map(({ pending, key, ...l }) => l);
    const computer = opened.computer ?? null;
    const change = { format: 1, id: crypto.randomUUID(), at: Date.now(), ops: [op] };
    const entry = { id: change.id, captureId: null, ops: change.ops, before: was, at: change.at, collected: false };
    scratchSending.set(change.id, entry);
    redrawScratch(atList);
    let relayId;
    try {
      relayId = await relay.send(opened.relayToken, await sealChange(opened.key, change, undefined, computer));
    } catch (e) {
      // The library was closed meanwhile: nothing of it to put back or say.
      if (opened !== target) return false;
      scratchSending.delete(change.id);
      redrawScratch(atList);
      toast(e.message ?? "That change could not be sent.");
      break;
    }
    if (opened !== target) return false;
    scratchSending.delete(change.id);
    pendingEdits.set(change.id, { ...entry, relayId, ...(computer ? { g: computer.g } : {}) });
    // Sealed for the key before a move that came while it was being sent.
    if (computer && computer !== opened.computer) sync.resendStale();
    sent.push(entry);
  }
  if (!sent.length) return false;
  watchDelivery();
  updateSync();
  redrawScratch(atList);
  if (undo) {
    toast("Undone");
    return true;
  }
  const count = sent.reduce((n, e) => n + (e.ops[0].ids?.length ?? 1), 0);
  const said = message(count) + (sent.length < ops.length ? ". Some were not sent." : "");
  const backs = sent.map((e) => scratchUndoOps(e.ops[0], e.before, Date.now()));
  const back = backs.every((b) => b?.length) ? backs.flat() : null;
  toast(said, back ? { label: "Undo", run: () => sendScratch(back, message, { undo: true, before: sent.flatMap((e) => e.before) }) } : null);
  return true;
}

/** The sidebar's count and, on Scratch, the list and its panel, drawn again; the focus back on the open line when it was there. */
function redrawScratch(refocus = false) {
  if (!opened) return;
  renderNav();
  // For you lists Scratch's lines coming back today.
  if (state.view.kind !== "scratch" && state.view.kind !== "foryou") return;
  refresh({ keepSelection: true });
  if (refocus && !editorOpen()) focusOpenLine();
}

/** The phone's answer to a change to its lines: kept as shown until its next list, or taken back with a word why. */
function settleScratchChange(edit, result) {
  if (result.refused) {
    toast(own(SCRATCH_REFUSED, result.refused) ?? "Your phone did not apply that change.");
    return;
  }
  scratchSettled.push(edit);
}

el.scratchAdd.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = el.scratchText.value;
  if (!text.trim()) return;
  el.scratchText.value = "";
  fitField(el.scratchText);
  addScratchLine(text).then((sent) => {
    // Not sent: the words come back to the field rather than being lost.
    if (!sent && !el.scratchText.value) {
      el.scratchText.value = text;
      fitField(el.scratchText);
    }
  });
});
// Enter adds the line and Shift+Enter starts a new one in it; Down goes to the list from its last line.
el.scratchText.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.stopPropagation();
    if (el.scratchText.value) {
      el.scratchText.value = "";
      fitField(el.scratchText);
    } else el.scratchText.blur();
  } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    el.scratchAdd.requestSubmit();
  } else if (event.key === "ArrowDown" && !el.scratchText.value.slice(el.scratchText.selectionEnd).includes("\n")) {
    event.preventDefault();
    focusRow(0);
  }
});
el.scratchText.addEventListener("input", () => fitField(el.scratchText));

// A line whose time is up leaves the list within the minute, as on the phone
// (ScratchRepository.observeLive), not at the next change from it.
let scratchLiveCount = -1;
setInterval(() => {
  if (!opened || document.visibilityState !== "visible" || !Array.isArray(opened.manifest.scratch)) return;
  const live = liveScratch(opened.manifest.scratch, Date.now()).length;
  if (live === scratchLiveCount) return;
  scratchLiveCount = live;
  renderNav();
  if (state.view.kind === "scratch") refresh({ keepSelection: true });
}, 60_000);

// For you moves with the clock, as the phone's does each minute: a reminder
// due today is missed after midnight, a line's time comes round. Drawn again
// only when what it shows has changed, and not under someone typing.
let forYouCount = -1;
setInterval(() => {
  if (!opened || document.visibilityState !== "visible") return;
  const now = Date.now();
  const page = forYouNow(now);
  if (page.count !== forYouCount) {
    forYouCount = page.count;
    renderNav();
  }
  if (state.view.kind !== "foryou" || editorOpen() || forYouSignature(page, now) === forYouDrawn) return;
  refresh({ keepSelection: true });
}, 60_000);

// --- live updates ---------------------------------------------------------------------------

let liveConnection = null;
let liveToken = null;
let liveUp = false;

function connectLive() {
  if (!opened?.relayToken) return;
  if (liveConnection && liveToken === opened.relayToken) return;
  liveConnection?.stop();
  liveToken = opened.relayToken;
  liveConnection = relay.live(
    opened.relayToken,
    (message) => {
      if (message.type === "feed") sync.syncFeed();
      if (message.type === "items") watchDelivery(0);
    },
    (up) => {
      liveUp = up;
      updateSync();
      // Catch up on anything said while the connection was down.
      if (up) sync.syncFeed();
    },
  );
}

// --- the library, kept between visits ------------------------------------------------------
//
// The paired library (with the phone's changes applied) is sealed with the
// remembered key and kept in this browser. A reload shows it at once and
// carries on from the same place in the phone's changes.

let persistTimer = 0;

function persistLibrary() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(writeLibrary, 1500);
}

/** Keeps the library now; resolves once it is written, or is not to be. */
async function writeLibrary() {
  clearTimeout(persistTimer);
  const target = opened;
  const key = target?.key;
  const record = await libraryRecord(target);
  // The key last: sealed before a move to a new one, it is not written.
  if (!record || opened !== target || !(await sync.keptHere(target)) || target.key !== key) return;
  await store.saveLibrary(record);
}

/** [target]'s library as the store keeps it, sealed with its key now; null for one not kept. */
async function libraryRecord(target) {
  const key = target?.key;
  if (!key || !target.place || target.ephemeral) return null;
  const captures = target.manifest.captures
    .filter((c) => !c.sent)
    .map((c) => {
      const copy = { ...c };
      delete copy._hay;
      delete copy.pendingEdit;
      return copy;
    });
  const payload = {
    v: 1,
    name: target.name,
    smartCollections: target.manifest.smartCollections,
    captures,
    ...scratchToKeep(target.manifest),
    ...foryouToKeep(target.manifest),
    feed: { seq: sync.feed.seq, since: sync.feed.since, n: sync.feed.n, ...(Number.isFinite(sync.feed.refusedFrom) ? { refusedFrom: sync.feed.refusedFrom } : {}), ...(Number.isFinite(sync.feed.heardAt) ? { heardAt: sync.feed.heardAt } : {}) },
    thumbs: [...thumbOnly],
    paused: !!target.paused,
    phoneSaysTook: !!target.phoneSaysTook,
    // Changes this release does not know yet, sealed here with the rest.
    keptChanges: target.keptChanges ?? [],
    // true, or "refused" (sync.js afterLook), which a look reaching the end clears.
    stale: target.stale || false,
  };
  const sealed = await sealCache(key, new TextEncoder().encode(JSON.stringify(payload)));
  return { name: target.name, placeKind: target.place.kind, sealed, savedAt: Date.now(), paused: !!target.paused };
}

/** Shows the kept library at once, if there is one that fits. True when it did. */
async function openFromCache(saved) {
  const record = await store.loadLibrary();
  if (!record?.sealed || record.placeKind !== "paired") return false;
  // Older than the relay keeps the phone's changes: pair again. Not while
  // paused: the phone sent nothing to miss, and what is here stays readable.
  if (!record.paused && Date.now() - record.savedAt > 13 * 24 * 60 * 60_000) return false;
  // A move a reload cut short: a library only the old key opens was kept
  // before the move, at the old mailbox's place (sync.js keepMoved).
  let plain = await openCache(saved.key, record.sealed);
  const beforeMove = !plain && !!saved.oldKey;
  if (beforeMove) plain = await openCache(saved.oldKey, record.sealed);
  if (!plain) return false;
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(plain));
  } catch (e) {
    return false;
  }
  if (payload?.v !== 1 || !Array.isArray(payload.captures)) return false;
  closeOpened();
  const place = { kind: "paired", name: friendlyPhone(saved.name) || "your phone" };
  thumbOnly.clear();
  for (const name of payload.thumbs ?? []) thumbOnly.add(name);
  opened = {
    kind: "paired",
    manifest: {
      captures: payload.captures,
      smartCollections: payload.smartCollections ?? [],
      // Kept only once the phone sent its lines: a library from before has none.
      ...scratchFromKept(payload),
      // Likewise For you's word, only once the phone said it.
      ...foryouFromKept(payload),
    },
    key: saved.key,
    relayToken: saved.relayToken ?? null,
    name: payload.name,
    place,
    cached: true,
    paused: !!payload.paused,
    phoneSaysTook: !!payload.phoneSaysTook,
    keptChanges: keptFrom(payload.keptChanges),
  };
  if (saved.computer) opened.computer = saved.computer;
  if (saved.computer && payload.stale) opened.stale = payload.stale === "refused" ? "refused" : true;
  if (saved.computer && saved.oldKey) opened.oldKey = saved.oldKey;
  sync.feed = cachedFeed(payload.feed, { beforeMove });
  sync.sentItems = await sync.loadSent(saved.key, saved.oldKey ?? null, saved);
  await sync.settleSent();
  // Those this release now knows, before anything newer from the feed (showOpened reads it).
  sync.applyKept();
  showOpened(null);
  // Everything still sealed with the old key is sealed again, and what the
  // phone had not confirmed goes to the new mailbox.
  sync.finishMove().catch((e) => console.warn("Captry: the move to the new key is not finished", e));
  return true;
}

/** Puts what is still waiting into the list as captures, marked as sent. */
function mergeSent() {
  if (!opened) return;
  opened.manifest.captures = opened.manifest.captures.filter((c) => !c.sent);
  for (const item of sync.sentItems) {
    const url = (item.text ?? "").match(/https?:\/\/\S+/)?.[0] ?? null;
    opened.manifest.captures.push({
      id: "sent:" + item.id,
      sent: true,
      delivered: !!item.delivered,
      unconfirmed: !item.delivered && !!item.unconfirmed,
      via: item.via ?? null,
      type: null,
      source: "DESKTOP",
      sourceApp: null,
      sourceUrl: url,
      sourceHost: null,
      text: item.text,
      title: item.title ?? null,
      summary: null,
      note: item.note ?? null,
      capturedAt: item.createdAt,
      createdAt: item.createdAt,
      pinned: !!item.pinned,
      archived: false,
      private: !!item.private,
      entities: [],
      files: item.image ? [{ file: "sent:" + item.id, type: "IMAGE", mimeType: item.mimeType, blob: item.image }] : [],
      collections: (item.collections ?? []).map((m) => ({ name: m.name, checked: false, checklist: !!m.checklist, ...(m.name === item.pinIn ? { pinned: true } : {}) })),
      links: [],
      highlights: [],
      reminders: item.remind ? [{ at: item.remind.at, repeat: item.remind.repeat ?? null }] : [],
    });
  }
  opened.manifest.captures.sort((a, b) => (b.capturedAt ?? 0) - (a.capturedAt ?? 0));
  byId = new Map(opened.manifest.captures.map((c) => [c.id, c]));
}

let toastTimer = 0;
let toastExpire = null;

/**
 * A short message, with an optional action such as Undo. `expire` runs when
 * the message goes without the action being taken, or another replaces it.
 */
function toast(message, action = null) {
  flushToast();
  const trouble = /could not|couldn't|too large|nothing to|first,|did not|already|can't/i.test(message);
  const mark = document.createElement("span");
  mark.className = "toast-icon";
  mark.append(icon(trouble ? "bell" : "done"));
  el.toast.replaceChildren(mark, document.createTextNode(message));
  el.toast.hidden = true;
  void el.toast.offsetWidth;
  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "toast-action";
    b.textContent = action.label;
    b.addEventListener("click", () => {
      toastExpire = null;
      clearTimeout(toastTimer);
      el.toast.hidden = true;
      action.run();
    });
    el.toast.append(b);
    toastExpire = action.expire ?? null;
  }
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.hidden = true;
    flushToast();
  }, action ? 7000 : 3500);
}

function flushToast() {
  const run = toastExpire;
  toastExpire = null;
  run?.();
}

// A Trash still waiting out its Undo goes now if the page is left.
addEventListener("pagehide", flushToast);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushToast();
});


// --- the controls above the list -------------------------------------------

function buildControls() {
  el.chips.replaceChildren(
    ...FILTERS.map((f) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip-button";
      b.dataset.filter = f.id;
      b.textContent = f.label;
      b.setAttribute("aria-pressed", String(state.filter === f.id));
      b.addEventListener("click", () => {
        state.filter = state.filter === f.id && f.id !== "ALL" ? "ALL" : f.id;
        refresh();
      });
      return b;
    }),
  );

  el.range.replaceChildren(...RANGES.map((r) => option(r.id, r.label)));
  el.sort.replaceChildren(...SORTS.map((s) => option(s.id, s.label)));

  const all = sources(opened.manifest.captures);
  el.source.replaceChildren(option("", "Any source"), ...all.map((s) => option(s.id, `${s.label} (${s.count})`)));
  el.sourceField.hidden = all.length === 0;
  requestAnimationFrame(chipFades);
}

/** The chips fade out at an edge only where there are more past it. */
function chipFades() {
  const c = el.chips;
  c.style.setProperty("--fade-l", c.scrollLeft > 2 ? "28px" : "0px");
  c.style.setProperty("--fade-r", c.scrollLeft + c.clientWidth < c.scrollWidth - 2 ? "28px" : "0px");
}
el.chips.addEventListener("scroll", chipFades, { passive: true });
new ResizeObserver(chipFades).observe(el.chips);
// A mouse wheel scrolls them sideways.
el.chips.addEventListener("wheel", (event) => {
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || el.chips.scrollWidth <= el.chips.clientWidth) return;
  event.preventDefault();
  el.chips.scrollLeft += event.deltaY;
}, { passive: false });

el.filterButton.addEventListener("click", () => el.filterMenu.togglePopover());
el.filterMenu.addEventListener("toggle", (event) => {
  el.filterButton.setAttribute("aria-expanded", String(event.newState === "open"));
  if (event.newState !== "open") return;
  const r = el.filterButton.getBoundingClientRect();
  const w = el.filterMenu.offsetWidth;
  el.filterMenu.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
  el.filterMenu.style.top = `${r.bottom + 6}px`;
});
el.filterReset.addEventListener("click", () => {
  Object.assign(state, { range: "ANY", source: "" });
  refresh({ keepSelection: true });
  el.filterMenu.hidePopover();
});

function filterBadge() {
  const n = (state.range !== "ANY" ? 1 : 0) + (state.source ? 1 : 0);
  el.filterCount.textContent = String(n);
  el.filterCount.hidden = !n;
  el.filterButton.classList.toggle("active", n > 0);
  el.filterButton.setAttribute("aria-label", n ? `Filter and sort, ${n} on` : "Filter and sort");
  el.filterReset.hidden = !n;
}

el.search.addEventListener("input", () => {
  state.query = el.search.value;
  refresh({ keepSelection: true });
});
el.search.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && el.search.value) {
    event.stopPropagation();
    el.search.value = "";
    state.query = "";
    refresh({ keepSelection: true });
  } else if (event.key === "ArrowDown" || event.key === "Enter") {
    event.preventDefault();
    focusRow(0);
  }
});
el.range.addEventListener("change", () => {
  state.range = el.range.value;
  refresh({ keepSelection: true });
});
el.source.addEventListener("change", () => {
  state.source = el.source.value;
  refresh({ keepSelection: true });
});
el.sort.addEventListener("change", () => {
  state.sort = el.sort.value;
  remember("sort", state.sort);
  refresh({ keepSelection: true });
});
el.layoutList.addEventListener("click", () => setLayout("list"));
el.layoutGrid.addEventListener("click", () => setLayout("grid"));
el.clear.addEventListener("click", () => {
  Object.assign(state, { query: "", filter: "ALL", range: "ANY", source: "", scratchFilter: "ALL" });
  el.search.value = "";
  refresh({ keepSelection: true });
});
el.viewSelect.addEventListener("change", () => {
  const view = hashToView(el.viewSelect.value);
  if (view) go(view);
});

function setLayout(layout) {
  state.layout = layout;
  remember("layout", layout);
  refresh({ keepSelection: true });
}

// --- the sidebar -----------------------------------------------------------

function renderNav() {
  const now = Date.now();
  // Scratch counted as shown: a line cleared from here is gone from the count at once.
  const manifest = Array.isArray(opened.manifest.scratch) ? { ...opened.manifest, scratch: shownScratch(now) } : opened.manifest;
  const cat = catalog(manifest, now, linesOfList);
  const groups = [
    { heading: null, items: cat.places },
    { heading: "Your collections", items: cat.collections },
    { heading: "Smart collections", items: cat.smart },
    { heading: "Browse by type", items: cat.types },
  ].filter((g) => g.items.length);

  const frag = document.createDocumentFragment();
  el.viewSelect.replaceChildren();
  for (const group of groups) {
    const section = document.createElement("div");
    section.className = "nav-group";
    const optgroup = document.createElement("optgroup");
    optgroup.label = group.heading ?? "Places";
    if (group.heading) {
      const h = document.createElement("h2");
      h.textContent = group.heading;
      section.append(h);
    }
    for (const item of group.items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "nav-item";
      b.dataset.hash = viewToHash(item.view);
      if (item.detail) b.title = item.detail;
      const lead = document.createElement("span");
      lead.className = "nav-icon";
      if (item.view.kind === "collection") lead.append(collectionDot(item.view.name));
      else if (item.view.kind === "smart") lead.append(icon("sparkle"));
      else if (item.view.kind === "type") lead.append(icon(own(TYPE_ICONS, item.view.type) ?? "tag"));
      else lead.append(icon(PLACE_ICONS[item.view.kind] ?? "inbox"));
      b.append(lead);
      const name = document.createElement("span");
      name.className = "nav-name";
      name.textContent = item.label;
      const n = document.createElement("span");
      n.className = "nav-count";
      n.textContent = item.count;
      b.append(name, n);
      b.addEventListener("click", () => go(item.view));
      dropTarget(b, item.view);
      section.append(b);
      optgroup.append(option(viewToHash(item.view), `${item.label} (${item.count})`));
    }
    frag.append(section);
    el.viewSelect.append(optgroup);
  }
  // The shortcuts, a click away for anyone who never presses ?: a quiet row
  // at the sidebar's foot, below everything that is a place to go.
  const foot = document.createElement("div");
  foot.className = "nav-foot";
  const keys = document.createElement("button");
  keys.type = "button";
  keys.className = "nav-item";
  const keysIcon = document.createElement("span");
  keysIcon.className = "nav-icon";
  keysIcon.append(icon("keyboard"));
  const keysName = document.createElement("span");
  keysName.className = "nav-name";
  keysName.textContent = "Shortcuts";
  const keysKey = document.createElement("kbd");
  keysKey.textContent = "?";
  keysKey.setAttribute("aria-hidden", "true");
  keys.setAttribute("aria-label", "Keyboard shortcuts");
  keys.setAttribute("aria-keyshortcuts", "?");
  keys.append(keysIcon, keysName, keysKey);
  keys.addEventListener("click", () => openKeys());
  foot.append(keys);
  frag.append(foot);
  el.nav.replaceChildren(frag);
  markNav();
}

function markNav() {
  const hash = viewToHash(state.view);
  for (const b of el.nav.querySelectorAll(".nav-item")) {
    const on = b.dataset.hash === hash;
    b.classList.toggle("current", on);
    if (on) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  }
  el.viewSelect.value = hash;
}

function viewExists(view) {
  const cat = catalog(opened.manifest, Date.now());
  // A source is not in the sidebar, so it is looked for among the library's
  // own; any other name, from a link, would only title an empty view.
  if (view.kind === "source") return sources(opened.manifest.captures).some((s) => s.id === view.source);
  return [...cat.places, ...cat.collections, ...cat.smart, ...cat.types].some((i) => sameView(i.view, view));
}

/** Moves to a view, as a new history entry so Back returns. */
function go(view) {
  if (sameView(view, state.view)) return;
  history.pushState(null, "", historyHash(view));
  showView(view);
}

// A collection's or a source's name stays out of the browser's history, which
// keeps every address after Unlink too and wherever the browser syncs it: the
// address bar gets a number that only this tab can turn back into the view,
// so Back still works and the history holds nothing. A reload or a bookmark
// of one comes back to Captures.
const privateViews = [];

const NAMED_VIEWS = ["collection", "smart", "source"];

function historyHash(view) {
  const hash = viewToHash(view);
  if (!NAMED_VIEWS.includes(view.kind)) return hash;
  let i = privateViews.findIndex((v) => sameView(v, view));
  if (i < 0) i = privateViews.push(view) - 1;
  return `#view/${i}`;
}

/**
 * An address from before, or typed, that names a view ([view], read from
 * location.hash) is read, then put back as the number, or as no view when
 * the library has none of that name ([exists] false): the name is not left
 * in the address bar to be kept again.
 */
function hideNamedHash(view, exists) {
  if (!view || !NAMED_VIEWS.includes(view.kind) || location.hash.startsWith("#view/")) return;
  history.replaceState(null, "", location.pathname + location.search + (exists ? historyHash(view) : ""));
}

function viewFromHash(hash) {
  if (!hash.startsWith("#view/")) return hashToView(hash);
  return privateViews[Number(hash.slice("#view/".length))] ?? null;
}

function showView(view) {
  state.view = view;
  // A new place starts unfiltered, as the app's shelves do. The words stay:
  // someone searching across views is looking for one thing.
  Object.assign(state, { filter: "ALL", range: "ANY", source: "", scratchFilter: "ALL" });
  markNav();
  refresh();
  el.list.scrollTop = 0;
}

window.addEventListener("hashchange", () => {
  if (!opened) return;
  const view = viewFromHash(location.hash);
  const exists = !!view && viewExists(view);
  hideNamedHash(view, exists);
  if (exists && !sameView(view, state.view)) showView(view);
});

// --- the list --------------------------------------------------------------

function refresh({ keepSelection = false } = {}) {
  const scratchView = state.view.kind === "scratch";
  // Scratch has its own field instead of the chips and the list's tools.
  el.side.classList.toggle("scratch-view", scratchView);
  el.side.classList.toggle("foryou-view", state.view.kind === "foryou");
  el.scratchAdd.hidden = !scratchView;
  if (!scratchView) el.scratchChips.hidden = true;
  if (scratchView) {
    refreshScratch({ keepSelection });
    return;
  }
  if (state.view.kind === "foryou") {
    refreshForYou({ keepSelection });
    return;
  }
  const now = Date.now();
  ({ list: shown, doneFrom, listsTo } = query(opened.manifest, state, now));
  // A checklist collection, listed, as the phone's checklist page: its own
  // order and sections, and its done ones folded away unless opened.
  checklist = null;
  foldedAway = 0;
  if (state.layout !== "grid" && state.view.kind === "collection" && isChecklist(state.view.name)) {
    checklist = checklistLayout(shown, state.view.name, now);
    ({ list: shown, doneFrom } = checklist);
    listsTo = 0;
    if (!doneOpen.has(state.view.name.toLowerCase())) foldedAway = checklist.doneCount;
    // How it stands counts the whole collection, not just what a search shows.
    const whole = query(opened.manifest, { ...state, query: "", filter: "ALL", range: "ANY", source: "" }, now).list;
    checklist.counts = checklistCounts(whole, state.view.name, (c) => lines.listLines(c.note));
  }

  el.viewTitle.textContent = viewTitle(state.view, opened.manifest);
  const smart = state.view.kind === "smart"
    ? opened.manifest.smartCollections.find((s) => s.name === state.view.name)
    : null;
  el.viewDetail.textContent = smart ? describeRule(smart.rule) : "";
  el.viewDetail.hidden = !smart;

  for (const b of el.chips.children) b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter));
  el.range.value = state.range;
  el.source.value = state.source;
  el.sort.value = state.sort;
  filterBadge();
  el.chips.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  el.layoutList.setAttribute("aria-pressed", String(state.layout === "list"));
  el.layoutGrid.setAttribute("aria-pressed", String(state.layout === "grid"));
  el.list.className = state.layout;

  const narrowed = state.query.trim() || state.filter !== "ALL" || state.range !== "ANY" || state.source;
  el.count.textContent = String(shown.length);
  el.count.title = `${shown.length} capture${shown.length === 1 ? "" : "s"}`;
  el.clear.hidden = !narrowed;
  el.count.classList.toggle("filtered", !!narrowed);

  el.list.replaceChildren();
  if (checklist?.counts.all) el.list.append(checklistProgress(checklist.counts));
  rendered = 0;
  renderMore();

  if (!shown.length) el.list.append(emptyList(narrowed));
  // Keep what is open only while it is still in the list; a search that
  // drops it should not leave the detail describing something not shown.
  // One ticked and folded away under Done stays open, as it was.
  const drawn = drawnCaptures();
  if (picked.size) {
    const visible = new Set(drawn.map((c) => c.id));
    for (const id of [...picked]) if (!visible.has(id)) picked.delete(id);
  }
  const keep = keepSelection && shown.some((c) => c.id === state.selectedId);
  if (keep) {
    markSelected();
    remark(el.detail, searchWords(state.query));
  } else if (drawn.length) {
    select(drawn[0], { scroll: false });
  } else {
    state.selectedId = null;
    el.detail.replaceChildren(emptyState("inbox", "Nothing selected", ""));
    setTabTitle(null);
  }
}

/** The captures drawn in the list, or that "Show more" draws: all of `shown` but a closed Done. */
function drawnCaptures() {
  return foldedAway ? shown.slice(0, shown.length - foldedAway) : shown;
}

function renderMore() {
  if (checklist) {
    renderChecklistMore();
    return;
  }
  const from = rendered;
  const slice = shown.slice(from, from + PAGE);
  const dated = state.sort !== "title";
  let lastGroup = from > 0 && dated ? dateGroup(shown[from - 1].capturedAt, Date.now()) : null;
  const now = Date.now();
  // How many under each heading, over the whole list, not just this page of it.
  const groupCounts = new Map();
  if (dated && doneFrom < 0 && !listsTo) for (const x of shown) {
    const g = dateGroup(x.capturedAt, now);
    groupCounts.set(g, (groupCounts.get(g) ?? 0) + 1);
  }
  const frag = document.createDocumentFragment();

  slice.forEach((c, i) => {
    const index = from + i;
    if (listsTo && index === 0) {
      frag.append(heading("Lists", listsTo));
    } else if (listsTo && index === listsTo && index !== doneFrom) {
      frag.append(heading("Items", (doneFrom >= 0 ? doneFrom : shown.length) - listsTo));
    }
    if (index === doneFrom) {
      frag.append(heading("Done", shown.length - doneFrom));
      lastGroup = null;
    } else if (dated && doneFrom < 0 && !listsTo) {
      const group = dateGroup(c.capturedAt, now);
      if (group !== lastGroup) {
        frag.append(heading(group, groupCounts.get(group)));
        lastGroup = group;
      }
    }
    const done = index >= doneFrom && doneFrom >= 0;
    frag.append(state.layout === "grid" ? card(c) : row(c, done));
  });
  el.list.append(frag);
  rendered = from + slice.length;

  const rest = shown.length - rendered;
  el.more.hidden = rest <= 0;
  el.more.textContent = rest > 0 ? `Show ${Math.min(rest, PAGE)} more` : "";
  markSelected();
}

el.more.addEventListener("click", () => renderMore());

function row(c, done) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "row" + (done ? " done" : "");
  b.dataset.id = c.id;

  const text = document.createElement("div");
  text.className = "row-text";
  const words = searchWords(state.query);
  const title = document.createElement("div");
  title.className = "row-title";
  title.append(marked(titleOf(c), words));

  const meta = document.createElement("div");
  meta.className = "row-meta";
  const voice = c.files.find((f) => f.type === "AUDIO" || f.mimeType?.startsWith("audio/"));
  // A list says how it stands wherever it shows, as on the phone, not its markup.
  const asList = listHere(c) || c.collections.some((m) => m.list);
  meta.textContent = asList
    ? listCount(c)
    : [shortWhen(c.capturedAt), voice ? formatDuration(voice.durationMs) : "", c.title && !voice ? typeName(c.type) : "", c.sourceHost ?? sourceLabel(c.sourceApp)]
      .filter(Boolean)
      .join(" · ");
  const picture = c.files.find(isImage);
  b.append(picture ? thumb(picture, "row-thumb") : kindTile(c));
  text.append(title, meta);
  const s = asList ? null : snippet(c, 140, words);
  if (s) {
    const snip = document.createElement("div");
    snip.className = "row-snippet";
    snip.append(s);
    text.append(snip);
  }
  b.append(text, rowFlags(c));
  draggableCapture(b, c);

  b.addEventListener("click", (event) => onPick(c, event));
  return b;
}

// --- a checklist collection's list ---------------------------------------------
//
// As the phone's checklist page: compact rows with a round tick and the
// reminder's time, open ones under Today, Upcoming and Anytime, done ones
// under a Done heading that opens and closes, and a list's lines opened in
// place under its row. Ordered in library.js (checklistLayout).

/** Checklist collections whose Done is open, by lower-case name; kept while the page is. */
const doneOpen = new Set();
/** Lists whose lines are open under their row, by capture id; kept while the page is. */
const openLists = new Set();

function renderChecklistMore() {
  const end = shown.length - foldedAway;
  const from = rendered;
  const slice = shown.slice(from, Math.min(end, from + PAGE));
  const now = Date.now();
  const frag = document.createDocumentFragment();
  slice.forEach((c, i) => {
    const index = from + i;
    const section = checklist.sections.find((s) => s.from === index);
    if (section?.heading) frag.append(heading(section.label, section.count));
    if (index === doneFrom) frag.append(doneHeading());
    frag.append(checklistRow(c, doneFrom >= 0 && index >= doneFrom, now));
  });
  rendered = from + slice.length;
  // A closed Done is its heading alone, after the last open row.
  if (foldedAway && rendered === end && !el.list.querySelector(".done-fold")) frag.append(doneHeading());
  el.list.append(frag);

  const rest = end - rendered;
  el.more.hidden = rest <= 0;
  el.more.textContent = rest > 0 ? `Show ${Math.min(rest, PAGE)} more` : "";
  markSelected();
}

/** "Done" and how many, a button that opens and closes them. */
function doneHeading() {
  const key = state.view.name.toLowerCase();
  const open = doneOpen.has(key);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "list-heading done-fold";
  b.setAttribute("aria-expanded", String(open));
  b.append("Done");
  const n = document.createElement("span");
  n.className = "heading-count";
  n.textContent = String(checklist.doneCount);
  b.append(n, icon("chevron", 14));
  b.addEventListener("click", () => {
    if (open) doneOpen.delete(key);
    else doneOpen.add(key);
    refresh({ keepSelection: true });
    el.list.querySelector(".done-fold")?.focus();
  });
  return b;
}

/** "3 left · 1 done" and a thin line for how much is done, above the rows. */
function checklistProgress(counts) {
  const box = document.createElement("div");
  box.className = "check-progress";
  const words = document.createElement("div");
  words.textContent = checklistSummary(counts);
  const bar = document.createElement("div");
  bar.className = "check-progress-bar";
  bar.setAttribute("aria-hidden", "true");
  const fill = document.createElement("span");
  fill.style.width = `${(counts.done / counts.all) * 100}%`;
  bar.append(fill);
  box.append(words, bar);
  return box;
}

/**
 * One row of a checklist: the round tick over its first slot (a list's mark
 * for a list, which is never done itself), the title, and at the right a
 * list's count and the reminder's time; a list's chevron opens its lines
 * under it. The row itself opens the capture, as any row does. [name] is
 * the checklist's: the one on view, or a For you block's.
 */
function checklistRow(c, done, now, name = state.view.name) {
  const asList = !!listHere(c, name);
  const all = asList ? lines.listLines(c.note) : null;
  const line = document.createElement("div");
  line.className = "check-line";

  const b = document.createElement("button");
  b.type = "button";
  b.className = "row check-row" + (done ? " done" : "") + (asList && all.length ? " has-lines" : "");
  b.dataset.id = c.id;
  const slot = document.createElement("span");
  slot.className = "check-slot";
  slot.setAttribute("aria-hidden", "true");
  const text = document.createElement("div");
  text.className = "row-text";
  const title = document.createElement("div");
  title.className = "row-title";
  title.append(marked(titleOf(c), searchWords(state.query)));
  text.append(title);
  const chips = document.createElement("span");
  chips.className = "check-chips";
  if (asList) {
    const count = document.createElement("span");
    count.className = "check-chip";
    count.title = listCount(c);
    count.textContent = listChip(all);
    chips.append(count);
  }
  const due = dueOf(c);
  if (due) chips.append(dueChipFor(due, now));
  b.append(slot, text, rowFlags(c, { bell: false }), chips);
  draggableCapture(b, c);
  b.addEventListener("click", (event) => onPick(c, event));
  line.append(b);

  if (asList) {
    const mark = document.createElement("span");
    mark.className = "check-tick list-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.append(icon("lines", 18));
    line.append(mark);
  } else {
    const tick = tickButton(c, name, "check-tick");
    tick.disabled = !editable(c);
    line.append(tick);
  }
  if (asList && all.length) {
    const open = openLists.has(c.id);
    const chevron = document.createElement("button");
    chevron.type = "button";
    chevron.className = "check-chevron";
    chevron.dataset.for = c.id;
    chevron.setAttribute("aria-expanded", String(open));
    chevron.setAttribute("aria-label", `${open ? "Hide" : "Show"} the lines of ${titleOf(c)}`);
    chevron.title = open ? "Hide the lines" : "Show the lines";
    chevron.append(icon("chevron"));
    chevron.addEventListener("click", () => {
      if (open) openLists.delete(c.id);
      else openLists.add(c.id);
      refresh({ keepSelection: true });
      el.list.querySelector(`.check-chevron[data-for="${CSS.escape(c.id)}"]`)?.focus();
    });
    line.append(chevron);
    if (open) line.append(checklistLines(c, all));
  }
  return line;
}

/** The reminder's time as a small chip, in the danger colour once missed, with the repeat mark when it repeats. */
function dueChipFor(due, now) {
  const { text, missed } = dueChip(due.at, now);
  const repeat = own(REPEAT_WORDS, due.repeat);
  const chip = document.createElement("span");
  chip.className = "check-chip" + (missed ? " missed" : "");
  // One gone off reads as the phone's shelf words it, never as one to come.
  chip.title = `${due.fired || missed ? firedWhen(due.at, now) : `Reminder: ${reminderWhen(due.at)}`}${repeat ? ` · ${repeat}` : ""}`;
  chip.append(text);
  if (repeat) {
    const mark = document.createElement("span");
    mark.className = "check-repeat";
    mark.setAttribute("role", "img");
    mark.setAttribute("aria-label", repeat);
    mark.append(icon("refresh", 12));
    chip.append(mark);
  }
  return chip;
}

/** A list's lines under its row, open ones first, each ticked in place as the list panel ticks it. */
function checklistLines(c, all) {
  const can = editable(c);
  const ul = document.createElement("ul");
  ul.className = "list-lines check-sub";
  for (const l of [...all.filter((x) => !x.checked), ...all.filter((x) => x.checked)]) {
    const li = document.createElement("li");
    li.className = l.checked ? "done" : "";
    const tick = document.createElement("button");
    tick.type = "button";
    tick.className = "cchip-tick list-tick";
    tick.dataset.for = c.id;
    tick.dataset.line = String(l.index);
    tick.setAttribute("role", "checkbox");
    tick.setAttribute("aria-checked", String(l.checked));
    tick.setAttribute("aria-label", `${l.checked ? "Untick" : "Tick"} ${l.text}`);
    tick.innerHTML = roundTick(l.checked, 18);
    tick.disabled = !can;
    tick.addEventListener("click", () => {
      sendChange(c, [{ op: "line", index: l.index, text: l.text, value: !l.checked }], { quiet: true, redrawNow: true });
      el.list.querySelector(`.list-tick[data-for="${CSS.escape(c.id)}"][data-line="${l.index}"]`)?.focus();
    });
    const words = document.createElement("span");
    words.className = "list-text";
    words.append(marked(l.text, searchWords(state.query)));
    li.append(tick, words);
    ul.append(li);
  }
  return ul;
}

// --- For you ------------------------------------------------------------------------
//
// The phone's For you tab, in its order (library.js forYou): reminders missed
// or due today, each with Snooze and Done for a phone whose `foryou` says it
// takes them, Scratch lines coming back today, and the open to-dos of each
// checklist shown there. Its rows are their places' own rows, so picking,
// the panel, the keys and the menus work on them as they do there.

/** For you as it was last drawn, for the minute's look at whether the day moved it. */
let forYouDrawn = "";

/** For you now, with this page's changes to Scratch on top, narrowed by the search. */
function forYouNow(now = Date.now()) {
  const manifest = Array.isArray(opened.manifest.scratch) ? { ...opened.manifest, scratch: shownScratch(now) } : opened.manifest;
  return forYou(manifest, now, linesOfList, state.query);
}

function forYouSignature(page, now) {
  return JSON.stringify([
    new Date(now).toDateString(),
    page.reminders.map((r) => [r.capture.id, r.due.at, r.missed]),
    page.scratch.map((l) => l.id),
    page.lists.map((b) => [b.name, b.left, b.rows.map((c) => c.id)]),
  ]);
}

/** Whether Done and Snooze of [c]'s reminder can be sent: the phone's `foryou` says `edits`. */
function forYouEditable(c) {
  return (opened?.manifest.foryou?.edits ?? 0) >= 1 && editable(c);
}

function refreshForYou({ keepSelection = false } = {}) {
  const now = Date.now();
  const page = forYouNow(now);
  forYouDrawn = forYouSignature(page, now);
  // The captures, once each, in the order shown: what Ctrl+A, Shift-click and
  // several picked go by. The lines are Scratch's, as on Scratch.
  const once = new Set();
  shown = [...page.reminders.map((r) => r.capture), ...page.lists.flatMap((b) => b.rows)]
    .filter((c) => !once.has(c.id) && once.add(c.id));
  doneFrom = -1;
  listsTo = 0;
  foldedAway = 0;
  checklist = null;
  rendered = shown.length;
  scratchShown = page.scratch.map((l) => ({ ...l, key: `line:${l.id}` }));

  el.viewTitle.textContent = viewTitle(state.view, opened.manifest);
  el.viewDetail.textContent = "";
  el.viewDetail.hidden = true;
  filterBadge();
  const searched = !!state.query.trim();
  const rows = page.reminders.length + page.scratch.length + page.lists.reduce((n, b) => n + b.rows.length, 0);
  el.count.textContent = String(rows);
  el.count.title = `${rows} shown`;
  el.clear.hidden = !searched;
  el.count.classList.toggle("filtered", searched);
  el.list.className = "list";
  el.more.hidden = true;

  const frag = document.createDocumentFragment();
  if (page.reminders.length) {
    frag.append(heading("Reminders", page.missed ? "Missed and due today" : "Due today"));
    for (const r of page.reminders) frag.append(reminderRow(r, now));
  }
  if (page.scratch.length) {
    frag.append(seeAll(heading("Scratch today", page.scratch.length === 1 ? "1 line" : `${page.scratch.length} lines`), "Scratch", { kind: "scratch" }));
    for (const l of scratchShown) frag.append(scratchRow(l, now, { oneLine: true }));
  }
  for (const b of page.lists) {
    frag.append(seeAll(heading(b.name, `${b.left} left`), b.name, { kind: "collection", name: b.name }));
    for (const c of b.rows) frag.append(checklistRow(c, false, now, b.name));
  }
  el.list.replaceChildren(frag);
  if (!rows) {
    el.list.append(searched
      ? emptyState("search", "Nothing matches", "Try fewer words.", { label: "Clear search", run: () => el.clear.click() })
      : emptyState("sparkles", "Nothing for today", "Reminders, Scratch lines and to-dos for today show up here."));
  }

  const visible = new Set(shown.map((c) => c.id));
  for (const id of [...picked]) if (!visible.has(id)) picked.delete(id);
  const line = scratchShown.find((l) => l.key === state.selectedId);
  if (keepSelection && line) {
    markSelected();
    // Not under someone editing the line or setting its time: drawn again when they finish.
    if (!editorOpen()) renderLine(scratchLineFor(line.key) ?? line);
  } else if (keepSelection && visible.has(state.selectedId)) {
    markSelected();
    remark(el.detail, searchWords(state.query));
  } else {
    const first = el.list.querySelector("[data-id]");
    const c = first && byId.get(first.dataset.id);
    if (c) select(c, { scroll: false });
    else if (first) selectLine(first.dataset.id, { scroll: false });
    else {
      state.selectedId = null;
      el.detail.replaceChildren(emptyState("inbox", "Nothing selected", ""));
      setTabTitle(null);
    }
  }
}

/** A block's heading with See all, to the place [view] it is the first few of. */
function seeAll(h, name, view) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "heading-link";
  b.textContent = "See all";
  b.setAttribute("aria-label", `See all in ${name}`);
  b.addEventListener("click", () => go(view));
  h.append(b);
  return h;
}

/**
 * A capture's row in Reminders: its usual row, with the reminder's time as
 * the panel words one gone off ("Missed · …", "Went off at …") or the time it
 * is due today, and Snooze and Done where the phone takes them.
 */
function reminderRow({ capture: c, due, missed }, now) {
  const box = document.createElement("div");
  box.className = "due-line";
  const b = row(c, false);
  const when = document.createElement("div");
  when.className = "row-meta row-when" + (missed ? " missed" : "");
  const repeat = own(REPEAT_WORDS, due.repeat);
  when.append(icon("bell"), document.createTextNode(`${due.fired || missed ? firedWhen(due.at, now) : reminderClock(due.at)}${repeat ? ` · ${repeat}` : ""}`));
  b.querySelector(".row-meta").after(when);
  box.append(b);
  if (forYouEditable(c)) {
    box.classList.add("has-actions");
    const actions = document.createElement("div");
    actions.className = "due-actions";
    const action = (label, iconName, run) => {
      const a = document.createElement("button");
      a.type = "button";
      a.className = "due-action";
      a.title = label;
      a.setAttribute("aria-label", `${label}: ${titleOf(c)}`);
      a.append(icon(iconName, 20));
      a.addEventListener("click", (event) => {
        event.stopPropagation();
        run(a);
      });
      return a;
    };
    const snooze = action("Snooze", "snooze", (a) => snoozeMenu(c, due, a));
    snooze.setAttribute("aria-haspopup", "menu");
    actions.append(snooze, action("Done", "check", () => reminderDone(c, due)));
    box.append(actions);
  }
  return box;
}

/** Done of [c]'s reminder at [due]: gone from Reminders at once, with Undo. */
function reminderDone(c, due) {
  const op = reminderOp("done", { at: due.at });
  if (op) sendChange(c, [op], { message: "Done" });
}

/** Snooze of [c]'s reminder at [due] to [to]: back in Reminders if that is still today. */
function reminderSnooze(c, due, to) {
  const op = reminderOp("snooze", { at: due.at, to }, Date.now());
  if (!op) {
    toast("Pick a time that hasn't passed.");
    return;
  }
  sendChange(c, [op], { message: `Snoozed until ${reminderWhen(to)}` });
}

/** The phone's snooze choices, under [anchor]; Pick a time is the panel's time form. */
function snoozeMenu(c, due, anchor) {
  const items = [
    ...SNOOZE_CHOICES.map((choice) => ({ label: choice.label, icon: "clock", run: () => reminderSnooze(c, due, snoozeTime(choice.id, Date.now())) })),
    {
      label: "Pick a time",
      icon: "calendar",
      run: () => {
        if (state.selectedId !== c.id || picked.size) {
          picked.clear();
          select(c, { scroll: false });
        }
        timeForm({ once: true, onSet: (at) => reminderSnooze(c, due, at) });
      },
    },
  ];
  const box = anchor.getBoundingClientRect();
  contextMenu(box.left, box.bottom + 4, items);
}

function card(c) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "card";
  b.dataset.id = c.id;
  draggableCapture(b, c);
  const image = c.files.find(isImage);
  if (image) {
    b.append(thumb(image, "card-thumb"));
  } else {
    const words = document.createElement("div");
    const said = snippet(c, 200, searchWords(state.query));
    // Nothing to read: the kind, large and centred, instead of an empty box.
    words.className = "card-words" + (said ? "" : " bare");
    words.append(kindTile(c));
    if (said) words.append(said);
    b.append(words);
  }
  const title = document.createElement("div");
  title.className = "card-title";
  title.append(marked(titleOf(c), searchWords(state.query)));
  const meta = document.createElement("div");
  meta.className = "row-meta";
  const voice = c.files.find((f) => f.type === "AUDIO" || f.mimeType?.startsWith("audio/"));
  meta.textContent = [shortWhen(c.capturedAt), voice ? formatDuration(voice.durationMs) : typeName(c.type)].filter(Boolean).join(" · ");
  b.append(title, meta, rowFlags(c));
  b.addEventListener("click", (event) => onPick(c, event));
  return b;
}

function markSelected() {
  const nodes = [...el.list.querySelectorAll("[data-id]")];
  // What sits directly in the list: a row, or a checklist line holding one.
  const slot = (node) => (node.parentElement === el.list ? node : node.closest("#list > *"));
  nodes.forEach((node, i) => {
    const isPicked = picked.has(node.dataset.id);
    node.classList.toggle("picked", isPicked);
    node.classList.toggle("selected", !isPicked && picked.size < 2 && node.dataset.id === state.selectedId);
    // Picked rows that touch read as one block: no rounded corners between them.
    const joins = (other) => other && picked.has(other.dataset.id) && state.layout === "list";
    const prev = nodes[i - 1];
    const next = nodes[i + 1];
    node.classList.toggle("join-up", isPicked && joins(prev) && slot(node).previousElementSibling === slot(prev));
    node.classList.toggle("join-down", isPicked && joins(next) && slot(node).nextElementSibling === slot(next));
  });
}

// --- several at once ---------------------------------------------------------
//
// Ctrl or Cmd-click adds and removes, Shift-click takes a range of what is
// shown, X does either from the keyboard. With two or more picked, the panel
// on the right acts on all of them.

/** Ids of the captures picked; one or none means the ordinary single view. */
const picked = new Set();
const BULK_MAX = 50;

function onPick(c, event) {
  if (event.shiftKey && state.selectedId) {
    const ids = drawnCaptures().map((x) => x.id);
    const from = ids.indexOf(state.selectedId);
    const to = ids.indexOf(c.id);
    if (from >= 0 && to >= 0) {
      if (!event.ctrlKey && !event.metaKey) picked.clear();
      const [a, b] = from < to ? [from, to] : [to, from];
      for (const id of ids.slice(a, b + 1)) picked.add(id);
      showPicked();
      return;
    }
  }
  if (event.ctrlKey || event.metaKey) {
    togglePick(c, { seed: true });
    return;
  }
  picked.clear();
  select(c);
}

/**
 * Adds or removes [c]. A Ctrl-click starts from the open capture as well, the
 * way a file manager does; X picks just the one it is on.
 */
function togglePick(c, { seed = false } = {}) {
  // Only a capture: on For you the open row can be a Scratch line.
  if (seed && picked.size === 0 && state.selectedId && state.selectedId !== c.id && byId.has(state.selectedId)) picked.add(state.selectedId);
  if (picked.has(c.id)) picked.delete(c.id);
  else picked.add(c.id);
  if (seed) state.selectedId = c.id;
  showPicked();
}

function showPicked() {
  markSelected();
  if (state.view.kind === "scratch") showLinePanel();
  else if (picked.size > 1) renderBulk();
  else {
    const open = byId.get(state.selectedId);
    if (open) renderDetail(open);
  }
}

function clearPicked() {
  if (!picked.size) return false;
  picked.clear();
  markSelected();
  if (state.view.kind === "scratch") {
    showLinePanel();
    return true;
  }
  const open = byId.get(state.selectedId);
  if (open) renderDetail(open);
  return true;
}

function pickedCaptures() {
  return shown.filter((c) => picked.has(c.id));
}

/** What a key or a bulk button acts on: everything picked, or the open capture. */
function targets() {
  if (picked.size) return pickedCaptures();
  const open = byId.get(state.selectedId);
  return open ? [open] : [];
}

/** What can be done to everything picked; the same shape as captureItems. */
function bulkItems(list, changeable) {
  const off = !changeable.length;
  const allPinned = changeable.length && changeable.every((c) => c.pinned);
  const allArchived = changeable.length && changeable.every((c) => c.archived);
  return [
    { tool: true, disabled: off, label: allPinned ? "Unpin" : "Pin", icon: "pin", key: "P", run: () => bulkToggle("pin") },
    { tool: true, disabled: off, label: allArchived ? "Unarchive" : "Archive", icon: "archive", key: "A", run: () => bulkToggle("archive") },
    ...todoItems(changeable, off),
    { tool: true, disabled: off, label: "Collection", icon: "folderPlus", key: "L", run: () => el.detail.querySelector(".bulk form input")?.focus() },
    null,
    { label: "Copy as Markdown", icon: "markdown", key: "M", run: () => copyNow(list.map(markdownOf).join("\n\n---\n\n"), `Copied ${list.length} as Markdown`) },
    { label: "Download Markdown", icon: "download", run: () => downloadList(list, "md", `${list.length} captures`) },
    { label: "Download CSV", icon: "download", run: () => downloadList(list, "csv", `${list.length} captures`) },
    null,
    { tool: true, disabled: off, label: "Trash", icon: "trash", key: DELETE_KEY, danger: true, run: () => bulkTrash() },
  ];
}

// A right-click on a row: its menu, or the selection's when it is one of them.
el.list.addEventListener("contextmenu", (event) => {
  const node = event.target.closest("[data-id]");
  // On Scratch, a line's own menu, only where lines can be changed from here.
  const line = node && (state.view.kind === "scratch" || state.view.kind === "foryou") ? scratchLineFor(node.dataset.id) : null;
  const c = node && !line && byId.get(node.dataset.id);
  if (!c && !lineEditable(line)) return;
  event.preventDefault();
  let { clientX: x, clientY: y } = event;
  if (!x && !y) {
    const r = node.getBoundingClientRect();
    x = r.left + 24;
    y = r.bottom - 6;
  }
  // Where the menu comes on the press (a Mac), it waits for the release, which would close it.
  const show = (items) => {
    if (event.buttons) addEventListener("pointerup", () => setTimeout(() => contextMenu(x, y, items)), { once: true });
    else contextMenu(x, y, items);
  };
  if (line) {
    if (picked.size > 1 && picked.has(line.key)) {
      show(scratchBulkItems(pickedLines()));
      return;
    }
    if (picked.size || state.selectedId !== line.key) {
      picked.clear();
      selectLine(line.key, { scroll: false });
    }
    show(lineItems(line));
    return;
  }
  if (picked.size > 1 && picked.has(c.id)) {
    const list = pickedCaptures();
    show(bulkItems(list, list.filter(editable)));
    return;
  }
  if (picked.size || state.selectedId !== c.id) {
    picked.clear();
    select(c, { scroll: false });
  }
  show(captureItems(c, { menu: true }));
});

function renderBulk() {
  const list = pickedCaptures();
  const changeable = list.filter(editable);
  const d = document.createElement("div");
  d.className = "bulk";
  const head = document.createElement("div");
  head.className = "bulk-head";
  const h = document.createElement("h2");
  h.textContent = `${list.length} selected`;
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "clear";
  clear.textContent = "Clear";
  clear.setAttribute("aria-keyshortcuts", "Escape");
  clear.addEventListener("click", () => clearPicked());
  head.append(h, clear);
  const hint = document.createElement("p");
  hint.className = "bulk-note";
  const skipped = list.length - changeable.length;
  hint.textContent = [
    skipped ? `${skipped} can't be changed from here (private, or not on your phone yet).` : "",
    changeable.length > BULK_MAX ? `Changes go ${BULK_MAX} at a time.` : "",
  ].filter(Boolean).join(" ") || "Changes are made on your phone.";
  d.append(head, hint);

  d.append(itemsToolbar(bulkItems(list, changeable)));

  const form = document.createElement("form");
  const input = document.createElement("input");
  input.type = "text";
  input.className = "editor-input";
  input.placeholder = "Add to a collection";
  input.setAttribute("aria-label", "Add to a collection");
  const names = new Set();
  for (const other of opened.manifest.captures) for (const m of other.collections) names.add(m.name);
  const datalist = document.createElement("datalist");
  datalist.id = "bulk-collection-names";
  for (const name of [...names].sort()) datalist.append(option(name, name));
  input.setAttribute("list", datalist.id);
  const save = makeTool("Add", "folderPlus", () => {});
  save.type = "submit";
  save.disabled = !changeable.length;
  form.append(datalist, input, save);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (name) bulkCollection(name);
  });
  d.append(form);

  el.detail.replaceChildren(d);
  el.detail.scrollTop = 0;
  setTabTitle(null);
}

/** Sends the same kind of change to several captures, a few at a time. */
async function bulkSend(list, opsFor, message, { undo = false } = {}) {
  const work = list.filter(editable).map((c) => [c, opsFor(c)]).filter(([, ops]) => ops?.length).slice(0, BULK_MAX);
  if (!work.length) {
    toast("Nothing to change.");
    return;
  }
  // Only what the relay took is counted, and only that is undone. The first
  // refusal stops the rest, as the next would most likely be refused too;
  // when nothing went, the refusal's own message is the one left showing.
  const target = opened;
  const sent = [];
  for (const [c, ops] of work) {
    if (!(await sendChange(c, ops, { quiet: true }))) break;
    sent.push([c, ops]);
    // The relay takes a limited number of requests a minute per pairing.
    if (work.length > 1) await new Promise((r) => setTimeout(r, 250));
  }
  if (opened !== target || !sent.length) return;
  redraw();
  updateSync();
  const left = work.length - sent.length;
  const said = message(sent.length) + (left ? `. ${left} not sent.` : "");
  if (undo) {
    toast(said);
    return;
  }
  const backs = new Map(sent.map(([c, ops]) => [c, inverseOps(ops)]));
  toast(said, {
    label: "Undo",
    run: () => bulkSend([...backs.keys()], (c) => backs.get(c), (n) => (n === 1 ? "Undone" : `Undid ${n}`), { undo: true }),
  });
}

function bulkToggle(field) {
  const list = targets().filter(editable);
  const value = !list.every((c) => c[field === "pin" ? "pinned" : "archived"]);
  const key = field === "pin" ? "pinned" : "archived";
  const verb = field === "pin" ? (value ? "Pinning" : "Unpinning") : (value ? "Archiving" : "Unarchiving");
  bulkSend(list, (c) => (c[key] === value ? null : [{ op: field, value }]), (n) => `${verb} ${n} on your phone`);
}

function bulkTrash() {
  trashWithUndo(targets());
}

function bulkCollection(name) {
  const key = name.toLowerCase();
  bulkSend(targets(), (c) => (c.collections.some((m) => m.name.toLowerCase() === key) ? null : [{ op: "collection", name, add: true }]),
    (n) => `Adding ${n} to ${name} on your phone`);
}

function select(c, { scroll = true } = {}) {
  state.selectedId = c.id;
  markSelected();
  renderDetail(c);
  if (scroll) el.list.querySelector(`[data-id="${CSS.escape(c.id)}"]`)?.scrollIntoView({ block: "nearest" });
}

function focusRow(index) {
  const nodes = [...el.list.querySelectorAll("[data-id]")];
  const node = nodes[Math.max(0, Math.min(index, nodes.length - 1))];
  if (!node) return;
  node.focus();
  const c = byId.get(node.dataset.id);
  // On For you a capture can be listed twice: the row moved to keeps the place.
  if (c) select(c, { scroll: state.view.kind !== "foryou" });
  else if (state.view.kind === "scratch" || state.view.kind === "foryou") selectLine(node.dataset.id);
}

// Up and down move through the list, / goes to the search box, and single
// letters act on the open capture, or on everything picked. ? lists them.
document.addEventListener("keydown", (event) => {
  if (!opened || event.defaultPrevented || event.altKey) return;
  // Anywhere text is being written, including a note box and the New
  // capture dialog, keys are letters, not shortcuts. Nor under Unlink or an
  // open menu: a key there is meant for what is in front.
  const target = event.target;
  const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement || target?.isContentEditable || el.compose.open || el.keys.open || el.lightbox.open ||
    unlinkDialog.open || !!document.querySelector(".menu:popover-open, .device-menu:popover-open");
  if (event.ctrlKey || event.metaKey) {
    // On Scratch, every line shown, where lines can be changed from here.
    if ((event.key === "a" || event.key === "A") && !typing && state.view.kind === "scratch") {
      if (!scratchEditable()) return;
      event.preventDefault();
      picked.clear();
      for (const l of scratchShown) if (lineEditable(l)) picked.add(l.key);
      if (picked.size < 2) picked.clear();
      showPicked();
      return;
    }
    if ((event.key === "a" || event.key === "A") && !typing && drawnCaptures().length) {
      event.preventDefault();
      picked.clear();
      for (const c of drawnCaptures()) picked.add(c.id);
      if (picked.size < 2) picked.clear();
      showPicked();
    }
    return;
  }
  if (!typing && shortcut(event)) {
    event.preventDefault();
    return;
  }
  if ((event.key === "n" || event.key === "N") && !typing) {
    event.preventDefault();
    // On Scratch, a new line, as the phone's Scratch has its field for one.
    if (state.view.kind === "scratch") el.scratchText.focus();
    else openCompose();
    return;
  }
  if (event.key === "/" && !typing) {
    event.preventDefault();
    el.search.focus();
    el.search.select();
    return;
  }
  if (typing) return;
  const keys = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 };
  const step = keys[event.key];
  if (!step) return;
  const nodes = [...el.list.querySelectorAll("[data-id]")];
  // The row with the focus when it is the open one (For you can list a capture twice), else the first.
  const focused = nodes.indexOf(document.activeElement);
  const at = focused >= 0 && nodes[focused].dataset.id === state.selectedId ? focused : nodes.findIndex((n) => n.dataset.id === state.selectedId);
  if (step > 0 && at === nodes.length - 1 && !el.more.hidden) renderMore();
  event.preventDefault();
  focusRow(at + step);
});

/** Single-letter actions. Returns true when the key was one of them. */
function shortcut(event) {
  const key = event.key;
  if (key === "?") {
    openKeys();
    return true;
  }
  if (key === "[") {
    toggleNav();
    return true;
  }
  if (key === "Escape") return clearPicked();
  if (state.view.kind === "scratch") return scratchShortcut(key);
  // On For you, a Scratch line open takes Scratch's keys, but X: a line is not picked there.
  if (state.view.kind === "foryou" && !picked.size && scratchLineFor(state.selectedId)) {
    return key.toLowerCase() === "x" ? false : scratchShortcut(key);
  }
  const list = targets();
  if (!list.length) return false;
  // Several picked act together; renaming and notes are for the open one.
  const one = list.length === 1 ? list[0] : null;
  const open = byId.get(state.selectedId);
  const canChange = (c) => {
    if (editable(c)) return true;
    toast(c.private ? "Private captures can't be changed from here." : "That one isn't on your phone yet.");
    return false;
  };
  switch (key.length === 1 ? key.toLowerCase() : key) {
    case "x":
      if (open) togglePick(open);
      return !!open;
    case "e":
      if (open && picked.size < 2 && canChange(open)) openEditor(open, "note");
      return !!open;
    case "r":
      if (open && picked.size < 2 && canChange(open)) openEditor(open, "title");
      return !!open;
    case "l":
      if (one && picked.size < 2) {
        if (canChange(one)) openEditor(one, "collection");
      } else {
        el.detail.querySelector(".bulk input")?.focus();
      }
      return true;
    case "p":
      if (one) {
        if (canChange(one)) choosePin(one, [...el.detail.querySelectorAll(".tool")].find((n) => n.menuItem?.pin && !n.hidden));
      } else bulkToggle("pin");
      return true;
    case "a":
      if (one) {
        if (canChange(one)) sendChange(one, [{ op: "archive", value: !one.archived }]);
      } else bulkToggle("archive");
      return true;
    case "d":
      if (!todoList(opened.manifest)) return false;
      if (one) {
        if (canChange(one)) toggleTodo([one]);
      } else toggleTodo(list);
      return true;
    case "Delete":
    case "Backspace":
      if (!one || canChange(one)) bulkTrash();
      return true;
    case "c": {
      const body = open ? bodyText(open) : null;
      if (body) copyNow(body, "Copied the text");
      return !!open;
    }
    case "m":
      copyNow(list.map(markdownOf).join("\n\n---\n\n"), list.length > 1 ? `Copied ${list.length} as Markdown` : "Copied as Markdown");
      return true;
    case "o":
      if (open?.sourceUrl) window.open(open.sourceUrl, "_blank", "noopener,noreferrer");
      return !!open?.sourceUrl;
    case " ": {
      const button = el.detail.querySelector(".player-play");
      button?.click();
      return !!button;
    }
    case "v": {
      const f = open?.files.find(isImage);
      if (f) openLightbox(open, f);
      return !!f;
    }
    default:
      return false;
  }
}

/**
 * Single letters on Scratch. A line is always copied; the rest only where the
 * phone takes changes to its lines, on the open line or every line picked,
 * with the capture's key where the meaning is the same.
 */
function scratchShortcut(key) {
  const open = scratchLineFor(state.selectedId);
  const k = key.length === 1 ? key.toLowerCase() : key;
  if (k === "c") {
    const list = picked.size > 1 ? pickedLines() : open ? [open] : [];
    if (list.length) copyNow(list.map((l) => l.text).join("\n"), list.length > 1 ? `Copied ${list.length} lines` : "Copied the text");
    return !!list.length;
  }
  if (!scratchEditable()) return false;
  const list = lineTargets();
  const one = picked.size < 2 && lineEditable(open) ? open : null;
  switch (k) {
    case "x":
      if (lineEditable(open)) togglePickLine(open);
      return lineEditable(open);
    case "e":
      if (one) editLine(one);
      return !!one;
    case "t":
      if (one) timeLine(one);
      return !!one;
    case "o": {
      const link = one ? scratchLink(one.text) : null;
      if (link) window.open(link, "_blank", "noopener,noreferrer");
      return !!link;
    }
    case "p":
      if (list.length) keepLines(list, !list.every((l) => l.kept));
      return !!list.length;
    case "Delete":
    case "Backspace":
      clearLines(list);
      return !!list.length;
    case "s":
      convertLines(list);
      return !!list.length;
    case "g":
      if (list.length) mergeLines(list);
      return !!list.length;
    case "d":
      todoLines(list);
      return !!list.length;
    default:
      return false;
  }
}

/** Copies [text], a string or { plain, html }; the html where the browser can, the plain words otherwise. */
async function copyNow(text, done) {
  try {
    if (typeof text === "string") {
      await navigator.clipboard.writeText(text);
    } else {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([text.plain], { type: "text/plain" }),
            "text/html": new Blob([text.html], { type: "text/html" }),
          }),
        ]);
      } catch (e) {
        await navigator.clipboard.writeText(text.plain);
      }
    }
    toast(done);
  } catch (e) {
    toast("Could not copy.");
  }
}

/** Which release this is, from the page's own address; releases.json has its hash. */
const RELEASE = new URL(import.meta.url).searchParams.get("v");
// Shown beside the page's name as a version, the name releases.json lists
// it by too.
const versionLink = document.getElementById("version");
if (versionLink && RELEASE) {
  versionLink.textContent = versionOf(RELEASE);
  versionLink.title = `Check ${versionOf(RELEASE)} is a published version`;
  versionLink.setAttribute("aria-label", `Version ${versionOf(RELEASE).slice(1)}`);
  versionLink.hidden = false;
}

function openKeys() {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  for (const k of el.keys.querySelectorAll("kbd.mod")) k.textContent = mac ? "⌘" : "Ctrl";
  for (const k of el.keys.querySelectorAll("kbd.del")) k.textContent = mac ? "⌫" : "Delete";
  el.keys.showModal();
}

// --- sync status -----------------------------------------------------------
//
// The paired phone and a dot in the header: up to date, changes queued,
// waiting on a phone that has not looked in a while, or offline.

function updateSync() {
  if (!opened?.relayToken) {
    el.sync.hidden = true;
    return;
  }
  el.sync.hidden = false;
  const now = Date.now();
  const edits = [...pendingEdits.values()];
  const sending = sync.sentItems.filter(relay.sentOut);
  const waiting = edits.length + sending.length;
  const oldest = Math.min(...edits.map((e) => e.at), ...sending.map((i) => i.createdAt ?? now), now);
  const changes = waiting === 1 ? "1 change" : `${waiting} changes`;
  // Short words for the pill; the whole sentence for its menu.
  let state, short, full, detail;
  if (opened.stale) {
    [state, short, full, detail] = ["stuck", "Pair again", "Not syncing", STALE];
  } else if (opened.paused) {
    [state, short, full, detail] = ["stuck", "Paused", "Sync is paused",
      "Captry Pro ended on your phone. Turn it back on there to sync again."];
  } else if (!navigator.onLine) {
    [state, short, full, detail] = ["off", "Offline", waiting ? `Offline, ${changes} queued` : "Offline",
      "Changes wait here and go when you're back online."];
  } else if (waiting && now - oldest > 3 * 60_000) {
    [state, short, full, detail] = ["stuck", "Waiting", `${changes} waiting for your phone`,
      "Open Captry on your phone, with Captry on your computer turned on in Settings > Network."];
  } else if (waiting && now - oldest > OPEN_PHONE_MS) {
    [state, short, full, detail] = ["saving", "Open Captry", `${changes} waiting for your phone`,
      "Open Captry on your phone. It takes changes while it is on screen."];
  } else if (waiting) {
    [state, short, full, detail] = ["saving", `${waiting} queued`, `${changes} queued`,
      "Your phone applies them the next time it checks in."];
  } else if (liveUp && relay.feedUpToDate(sync.feed.short, sync.feedRunning, sync.lastFeedLook, now)) {
    [state, short, full] = ["ok", "Synced", "Up to date"];
    detail = sync.lastPhoneAt ? `Last change ${ago(sync.lastPhoneAt, now)}` : "Connected to your phone";
  } else {
    [state, short, full, detail] = ["off", "Connecting", "Connecting…", "Reaching Captry's relay."];
  }
  el.sync.dataset.state = state;
  el.syncText.textContent = short;
  el.syncFull.textContent = full;
  el.syncDetail.textContent = detail;
  el.device.title = `${opened.place?.name ?? "Your phone"}: ${full}`;
  el.device.setAttribute("aria-label", `${opened.place?.name ?? "Your phone"}. ${full}. ${detail}`);
}

// The pill's menu opens under it, flush with its right edge.
el.deviceMenu.addEventListener("beforetoggle", (e) => {
  const open = e.newState === "open";
  el.device.setAttribute("aria-expanded", String(open));
  if (!open) return;
  updateSync();
  const r = el.device.getBoundingClientRect();
  el.deviceMenu.style.top = `${r.bottom + 8}px`;
  el.deviceMenu.style.right = `${Math.max(8, innerWidth - r.right)}px`;
});

function ago(at, now = Date.now()) {
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(at).toLocaleDateString();
}

addEventListener("online", updateSync);
addEventListener("offline", updateSync);
setInterval(updateSync, 30_000);

// --- dragging onto the sidebar ------------------------------------------------
//
// A capture, or everything picked, dragged onto a collection files it there;
// onto Pinned pins it, onto Archive archives it, onto Captures unarchives it.

const DRAG_TYPE = "application/x-captry-captures";

function draggableCapture(node, c) {
  node.draggable = true;
  node.addEventListener("dragstart", (event) => {
    const ids = picked.size > 1 && picked.has(c.id) ? pickedCaptures().map((x) => x.id) : [c.id];
    event.dataTransfer.clearData();
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
    event.dataTransfer.effectAllowed = "copyMove";
    const ghost = document.createElement("div");
    ghost.className = "drag-ghost";
    ghost.textContent = ids.length === 1 ? titleOf(c) : `${ids.length} captures`;
    document.body.append(ghost);
    event.dataTransfer.setDragImage(ghost, 12, 12);
    setTimeout(() => ghost.remove());
  });
}

function dropTarget(node, view) {
  const act = dropAction(view);
  if (!act) return;
  const ours = (event) => [...(event.dataTransfer?.types ?? [])].includes(DRAG_TYPE);
  node.addEventListener("dragover", (event) => {
    if (!ours(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    node.classList.add("drop-target");
  });
  node.addEventListener("dragleave", () => node.classList.remove("drop-target"));
  node.addEventListener("drop", (event) => {
    node.classList.remove("drop-target");
    if (!ours(event)) return;
    event.preventDefault();
    event.stopPropagation();
    let ids = [];
    try {
      ids = JSON.parse(event.dataTransfer.getData(DRAG_TYPE));
    } catch (e) {
      return;
    }
    const list = ids.map((id) => byId.get(id)).filter(Boolean);
    if (list.length) bulkSend(list, act.ops, act.message);
  });
}

/** What dropping on a place does, or null where nothing should. */
function dropAction(view) {
  if (view.kind === "collection") {
    const key = view.name.toLowerCase();
    return {
      ops: (c) => (c.collections.some((m) => m.name.toLowerCase() === key) ? null : [{ op: "collection", name: view.name, add: true }]),
      message: (n) => `Added ${n === 1 ? "it" : n} to ${view.name}`,
    };
  }
  if (view.kind === "pinned") return { ops: (c) => (c.pinned ? null : [{ op: "pin", value: true }]), message: (n) => `Pinned ${n === 1 ? "it" : n}` };
  if (view.kind === "archive") return { ops: (c) => (c.archived ? null : [{ op: "archive", value: true }]), message: (n) => `Archived ${n === 1 ? "it" : n}` };
  if (view.kind === "captures") return { ops: (c) => (c.archived ? [{ op: "archive", value: false }] : null), message: (n) => `Moved ${n === 1 ? "it" : n} out of Archive` };
  return null;
}

// --- download ----------------------------------------------------------------
//
// What is shown, or what is picked, as a Markdown or CSV file. Made here; it
// goes nowhere but this computer's Downloads.

el.exportMenu.addEventListener("click", (event) => {
  const format = event.target.closest("button[data-format]")?.dataset.format;
  if (!format || !opened) return;
  el.exportMenu.open = false;
  const several = picked.size > 1;
  downloadList(several ? pickedCaptures() : shown, format, several ? `${picked.size} captures` : el.viewTitle.textContent || "Captures");
});
document.addEventListener("click", (event) => {
  if (el.exportMenu.open && !el.exportMenu.contains(event.target)) el.exportMenu.open = false;
});

function downloadList(list, format, name) {
  if (!list.length) {
    toast("Nothing to download.");
    return;
  }
  const day = new Date().toISOString().slice(0, 10);
  const file = `${name} ${day}`.replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").trim().slice(0, 80);
  if (format === "csv") download(`${file}.csv`, "text/csv;charset=utf-8", csvOf(list));
  else download(`${file}.md`, "text/markdown;charset=utf-8", `# ${name}\n\n` + list.map(markdownOf).join("\n---\n\n"));
  toast(list.length === 1 ? "Downloaded 1 capture" : `Downloaded ${list.length} captures`);
}

function csvOf(list) {
  // A cell a spreadsheet would read as a formula starts with a quote mark instead.
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["Title", "Type", "Captured", "Collections", "Pinned", "Archived", "Source", "Note", "Text"];
  const rows = list.map((c) => [
    titleOf(c),
    typeName(c.type),
    c.capturedAt ? new Date(c.capturedAt).toISOString() : "",
    c.collections.map((m) => m.name).join("; "),
    c.pinned ? "yes" : "",
    c.archived ? "yes" : "",
    c.sourceUrl ?? "",
    c.note ?? "",
    bodyText(c),
  ]);
  return "\uFEFF" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// --- pictures, full screen ----------------------------------------------------
//
// Every picture in what is shown, in order: arrows move through them, a click
// or + and - zoom, dragging moves a zoomed picture. A small copy is shown
// until the phone sends the full one, asked for once.

const lb = { items: [], at: 0, zoom: 0, natural: null };

function isImage(f) {
  return f.type === "IMAGE" || f.mimeType?.startsWith("image/");
}

// A right-click on a picture saves it under the capture's name, which the
// browser's Save image as cannot: a picture here has no file name of its own.
// Shift and right-click still opens the browser's menu.
function pictureMenu(img, c, f, { full = true } = {}) {
  img.addEventListener("contextmenu", (event) => {
    if (event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    const items = [
      { label: "Save picture", icon: "download", run: () => savePicture(c, f) },
      { label: "Copy picture", icon: "copy", run: () => copyPicture(f) },
    ];
    if (full) items.push({ label: "View full screen", icon: "image", run: () => openLightbox(c, f) });
    // Inside the full-screen view, so the menu is not behind it and out of reach.
    const show = () => contextMenu(event.clientX, event.clientY, items, el.lightbox.open ? el.lightbox : document.body);
    if (event.buttons) addEventListener("pointerup", () => setTimeout(show), { once: true });
    else show();
  });
}

async function savePicture(c, f) {
  if (thumbOnly.has(f.file)) {
    requestFull(c, f.file);
    toast("Full picture on its way. Try again in a moment.");
    return;
  }
  const url = await fileUrl(f);
  if (!url) {
    toast("This picture has not arrived yet.");
    return;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = fileNameOf(c, f);
  document.body.append(a);
  a.click();
  a.remove();
}

function copyPicture(f) {
  // The clipboard takes PNG. It is handed a promise so the write starts while
  // the click still counts as one.
  const png = (async () => {
    const img = new Image();
    img.src = await fileUrl(f);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, 0, 0);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject()), "image/png"));
  })();
  navigator.clipboard
    .write([new ClipboardItem({ "image/png": png })])
    .then(() => toast("Picture copied"))
    .catch(() => toast("Couldn't copy this picture."));
}

function imageButton(img, c, f) {
  fadeIn(img);
  pictureMenu(img, c, f);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "img-button";
  hotkey(b, "View full screen", "V");
  b.append(img);
  b.addEventListener("click", () => openLightbox(c, f));
  return b;
}

function openLightbox(c, f) {
  lb.items = [];
  for (const x of shown) for (const file of x.files) if (isImage(file)) lb.items.push({ c: x, f: file });
  lb.at = lb.items.findIndex((i) => i.c.id === c.id && i.f.file === f.file);
  if (lb.at < 0) {
    lb.items.unshift({ c, f });
    lb.at = 0;
  }
  if (!el.lightbox.open) el.lightbox.showModal();
  showLightbox();
}

async function showLightbox() {
  const item = lb.items[lb.at];
  if (!item) return;
  const { c, f } = item;
  lb.zoom = 0;
  el.lbStage.classList.remove("zoomed");
  el.lbCaption.textContent = titleOf(c);
  el.lbCount.textContent = lb.items.length > 1 ? `${lb.at + 1} of ${lb.items.length}` : "";
  el.lbPrev.hidden = lb.at === 0;
  el.lbNext.hidden = lb.at >= lb.items.length - 1;
  const url = await fileUrl(f);
  if (lb.items[lb.at] !== item) return;
  const small = thumbOnly.has(f.file);
  if (!url || small) requestFull(c, f.file);
  el.lbNote.textContent = small ? "Small copy, full picture on its way" : "";
  el.lbDownload.hidden = !url;
  if (url) {
    el.lbDownload.href = url;
    el.lbDownload.download = fileNameOf(c, f);
  }
  if (!url) {
    const wait = document.createElement("p");
    wait.className = "lb-wait";
    wait.textContent = c.sent ? "This picture has not arrived yet." : "Waiting for your phone to send this.";
    el.lbStage.replaceChildren(wait);
    return;
  }
  const img = document.createElement("img");
  img.alt = f.textInImage ? "Capture image" : "";
  img.draggable = false;
  img.src = url;
  pictureMenu(img, c, f, { full: false });
  img.addEventListener("click", (event) => {
    if (lb.dragged) return;
    zoomTo(lb.zoom ? 0 : Math.max(1, fitScale(img) * 2), event);
  });
  el.lbStage.replaceChildren(img);
}

/** The scale the picture is shown at when fitted to the screen. */
function fitScale(img) {
  const stage = el.lbStage.getBoundingClientRect();
  if (!stage.width || !stage.height) return 1;
  return Math.min(1, stage.width / (img.naturalWidth || 1), stage.height / (img.naturalHeight || 1));
}

/** 0 fits the screen; anything else is a scale of the picture's own size. */
function zoomTo(scale, event) {
  const img = el.lbStage.querySelector("img");
  if (!img || !img.naturalWidth) return;
  const stage = el.lbStage;
  const box = img.getBoundingClientRect();
  // Keep the point under the pointer (or the middle) where it is.
  const px = event?.clientX ?? box.left + box.width / 2;
  const py = event?.clientY ?? box.top + box.height / 2;
  const rx = (px - box.left) / box.width;
  const ry = (py - box.top) / box.height;
  lb.zoom = scale <= fitScale(img) ? 0 : Math.min(scale, 8);
  stage.classList.toggle("zoomed", !!lb.zoom);
  img.style.width = lb.zoom ? `${img.naturalWidth * lb.zoom}px` : "";
  if (lb.zoom) {
    const s = stage.getBoundingClientRect();
    stage.scrollLeft = rx * img.naturalWidth * lb.zoom - (px - s.left);
    stage.scrollTop = ry * img.naturalHeight * lb.zoom - (py - s.top);
  }
}

function stepZoom(factor) {
  const img = el.lbStage.querySelector("img");
  if (!img) return;
  zoomTo((lb.zoom || fitScale(img)) * factor);
}

function moveLightbox(step) {
  const next = lb.at + step;
  if (next < 0 || next >= lb.items.length) return;
  lb.at = next;
  showLightbox();
}

/** A full picture arrived from the phone: show it if it is the one open. */
function lightboxArrived(name) {
  if (el.lightbox.open && lb.items[lb.at]?.f.file === name) showLightbox();
}

el.lbClose.addEventListener("click", () => el.lightbox.close());
el.lbPrev.addEventListener("click", () => moveLightbox(-1));
el.lbNext.addEventListener("click", () => moveLightbox(1));
el.lightbox.addEventListener("close", () => {
  el.lbStage.replaceChildren();
  // Back to the list on the capture last looked at.
  const c = lb.items[lb.at]?.c;
  if (c && byId.has(c.id) && c.id !== state.selectedId && picked.size < 2) select(c);
});
el.lightbox.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") moveLightbox(-1);
  else if (event.key === "ArrowRight") moveLightbox(1);
  else if (event.key === "+" || event.key === "=") stepZoom(1.5);
  else if (event.key === "-" || event.key === "_") stepZoom(1 / 1.5);
  else if (event.key === "0") zoomTo(0);
  else return;
  event.preventDefault();
});
// Dragging a zoomed picture moves it.
el.lbStage.addEventListener("pointerdown", (event) => {
  if (!lb.zoom || event.button !== 0) return;
  const stage = el.lbStage;
  const start = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
  lb.dragged = false;
  stage.classList.add("panning");
  stage.setPointerCapture(event.pointerId);
  const move = (e) => {
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) lb.dragged = true;
    stage.scrollLeft = start.left - dx;
    stage.scrollTop = start.top - dy;
  };
  const up = () => {
    stage.classList.remove("panning");
    stage.removeEventListener("pointermove", move);
    stage.removeEventListener("pointerup", up);
    stage.removeEventListener("pointercancel", up);
    // A drag is not a click on the picture.
    setTimeout(() => (lb.dragged = false));
  };
  stage.addEventListener("pointermove", move);
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);
});

// --- a capture's kind, voice notes, empty and loading ----------------------------

/** Pinned, waiting on the phone or on it: small icons, the word on hover. */
function rowFlags(c, { bell = true } = {}) {
  const flags = document.createElement("span");
  flags.className = "row-flags";
  const flag = (iconName, label, cls) => {
    const f = document.createElement("span");
    if (cls) f.className = cls;
    f.title = label;
    f.setAttribute("aria-label", label);
    f.setAttribute("role", "img");
    f.append(icon(iconName));
    flags.append(f);
  };
  if (c.pendingEdit) flag("clock", "Queued for your phone");
  if (bell && c.reminders?.length) flag("bell", `Reminder: ${reminderWhen(c.reminders[0].at)}`);
  if (c.sent && c.delivered) flag("done", "On your phone");
  else if (c.sent && c.unconfirmed) flag("x", "Not confirmed");
  else if (c.sent) flag("send", "Waiting for your phone");
  const pinnedHere = state.view.kind === "collection" &&
    c.collections.some((m) => m.pinned && m.name.toLowerCase() === state.view.name.toLowerCase());
  if ((c.pinned && state.view.kind !== "pinned") || pinnedHere) flag("pin", c.pinned ? "Pinned" : "Pinned here", "pinned");
  return flags;
}

/** The little tile at the start of a row: a site's letter, or the kind's icon. */
function kindTile(c) {
  const tile = document.createElement("span");
  tile.className = "row-kind";
  tile.setAttribute("aria-hidden", "true");
  const audio = c.files.some((f) => f.type === "AUDIO" || f.mimeType?.startsWith("audio/"));
  const host = (c.sourceHost ?? "").replace(/^www\./, "");
  if (audio) tile.append(icon("mic"));
  else if (c.sourceUrl && host) tile.textContent = host.charAt(0).toUpperCase();
  else if (c.private) tile.append(icon("lock"));
  else if (c.files.some(isImage)) tile.append(icon("image"));
  else tile.append(icon(own(TYPE_ICONS, c.type) ?? "lines"));
  return tile;
}

/** Play, a position bar and the time, in the page's colours. */
const SPEEDS = [1, 1.5, 2];
const BARS = 72;
/** A voice note's loudness in BARS steps, 0 to 1, once worked out. */
const waves = new Map();

async function wavePeaks(f, url) {
  if (waves.has(f.file)) return waves.get(f.file);
  const blob = urlBlobs.get(url);
  if (!blob || typeof OfflineAudioContext === "undefined") return null;
  try {
    const sound = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await blob.arrayBuffer());
    const data = sound.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / BARS));
    const levels = [];
    for (let i = 0; i < BARS; i++) {
      let sum = 0;
      const end = Math.min(data.length, (i + 1) * step);
      for (let j = i * step; j < end; j++) sum += data[j] * data[j];
      levels.push(Math.sqrt(sum / step));
    }
    const top = Math.max(...levels) || 1;
    const peaks = levels.map((v) => Math.max(0.1, Math.pow(v / top, 0.8)));
    waves.set(f.file, peaks);
    return peaks;
  } catch (e) {
    return null;
  }
}

function voicePlayer(url, f) {
  const wrap = document.createElement("div");
  wrap.className = "player";
  const audio = new Audio();
  audio.preload = "metadata";
  audio.src = url;
  const wave = document.createElement("div");
  wave.className = "player-wave";
  const base = document.createElement("div");
  base.className = "wave-bars";
  const lit = document.createElement("div");
  lit.className = "wave-bars lit";
  const draw = (peaks) => {
    for (const layer of [base, lit]) {
      layer.replaceChildren(...peaks.map((p) => {
        const s = document.createElement("span");
        s.style.height = `${Math.round(p * 100)}%`;
        return s;
      }));
    }
  };
  draw(Array(BARS).fill(0.14));
  wavePeaks(f, url).then((peaks) => peaks && draw(peaks));
  const speed = document.createElement("button");
  speed.type = "button";
  speed.className = "player-speed";
  const setRate = (r) => {
    audio.defaultPlaybackRate = r;
    audio.playbackRate = r;
    speed.textContent = `${r}×`;
    speed.classList.toggle("fast", r !== 1);
    speed.setAttribute("aria-label", `Speed ${r} times`);
    speed.title = "Speed";
  };
  setRate(SPEEDS.includes(Number(remembered("voiceSpeed", "1"))) ? Number(remembered("voiceSpeed", "1")) : 1);
  speed.addEventListener("click", () => {
    const next = SPEEDS[(SPEEDS.indexOf(audio.playbackRate) + 1) % SPEEDS.length] ?? 1;
    setRate(next);
    remember("voiceSpeed", String(next));
  });
  const play = document.createElement("button");
  play.type = "button";
  play.className = "player-play";
  const bar = document.createElement("input");
  bar.type = "range";
  bar.className = "player-bar";
  bar.min = "0";
  bar.max = "1000";
  bar.value = "0";
  bar.setAttribute("aria-label", "Position");
  const time = document.createElement("span");
  time.className = "player-time";
  const PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>';
  const length = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (f.durationMs ?? 0) / 1000);
  const show = () => {
    const total = length();
    const at = audio.currentTime || 0;
    const p = total ? Math.min(1, at / total) : 0;
    bar.value = String(Math.round(p * 1000));
    wave.style.setProperty("--p", `${p * 100}%`);
    time.textContent = `${formatDuration(at * 1000) || "0:00"} / ${formatDuration(total * 1000) || "0:00"}`;
    play.innerHTML = audio.paused ? PLAY : PAUSE;
    play.setAttribute("aria-label", audio.paused ? "Play" : "Pause");
  };
  play.addEventListener("click", () => (audio.paused ? audio.play() : audio.pause()));
  bar.addEventListener("input", () => {
    const total = length();
    if (total) audio.currentTime = (Number(bar.value) / 1000) * total;
    show();
  });
  for (const e of ["timeupdate", "play", "pause", "loadedmetadata", "durationchange"]) audio.addEventListener(e, show);
  audio.addEventListener("ended", () => {
    audio.currentTime = 0;
    show();
  });
  // Gone from the page, it stops; and one voice note plays at a time.
  audio.addEventListener("timeupdate", () => {
    if (!wrap.isConnected) audio.pause();
  });
  audio.addEventListener("play", () => {
    if (playing && playing !== audio) playing.pause();
    playing = audio;
  });
  wave.append(base, lit, bar);
  wrap.append(play, wave, time, speed);
  show();
  return wrap;
}

/** A quiet icon, a line saying what this is, a hint, and maybe one way out. */
function emptyState(iconName, title, hint, action) {
  const box = document.createElement("div");
  box.className = "empty";
  const i = document.createElement("span");
  i.className = "empty-icon";
  i.append(icon(iconName, 24));
  const t = document.createElement("div");
  t.className = "empty-title";
  t.textContent = title;
  box.append(i, t);
  if (hint) {
    const p = document.createElement("div");
    p.className = "empty-hint";
    p.textContent = hint;
    box.append(p);
  }
  if (action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "button small";
    b.textContent = action.label;
    b.addEventListener("click", action.run);
    box.append(b);
  }
  return box;
}

function emptyList(narrowed) {
  if (narrowed) {
    return emptyState("search", "Nothing matches", "Try fewer words, or clear the filters.", { label: "Clear filters", run: () => el.clear.click() });
  }
  const v = state.view;
  if (v.kind === "pinned") return emptyState("pin", "Nothing pinned", "Pin a capture to keep it here.");
  if (v.kind === "archive") return emptyState("archive", "Nothing archived", "Archived captures rest here.");
  if (v.kind === "collection") return emptyState("folderPlus", `Nothing in ${v.name}`, "Drag captures here, or press L on one.");
  if (v.kind === "smart") return emptyState("sparkle", "Nothing matches yet", "Captures that fit this smart collection show up here.");
  if (v.kind === "private") return emptyState("lock", "Nothing private", "");
  return emptyState("inbox", "Nothing here yet", "New captures from your phone show up here.");
}

/** Grey shapes where the library will be, while it opens. */
function showSkeleton() {
  el.opener.hidden = true;
  el.app.hidden = false;
  const bar = (w, extra = "") => Object.assign(document.createElement("div"), { className: `skeleton ${extra}`.trim(), style: `width:${w}` });
  const rows = [];
  for (let i = 0; i < 8; i++) {
    const r = document.createElement("div");
    r.className = "skeleton-row";
    const lines = document.createElement("div");
    lines.className = "s-lines";
    lines.append(bar(`${55 + ((i * 17) % 35)}%`, "s-line"), bar(`${30 + ((i * 11) % 25)}%`, "s-line"));
    r.append(bar("32px", "s-kind"), lines);
    rows.push(r);
  }
  el.list.replaceChildren(...rows);
  el.nav.replaceChildren(...[70, 55, 60, 45, 65, 50].map((w) => {
    const r = bar(`${w}%`, "s-line");
    r.style.margin = "12px 12px";
    r.style.height = "12px";
    return r;
  }));
  el.detail.replaceChildren(bar("60%", "s-line"), bar("35%", "s-line"));
  for (const n of el.detail.children) {
    n.style.height = n === el.detail.firstChild ? "26px" : "14px";
    n.style.marginBottom = "12px";
  }
}

function hideSkeleton() {
  el.list.replaceChildren();
  el.nav.replaceChildren();
  el.detail.replaceChildren();
  el.app.hidden = true;
  el.opener.hidden = false;
}

// --- the layout: pane widths and the sidebar --------------------------------------
//
// Drag a divider to resize, double-click it to reset, or use the arrow keys on
// it. [ or the sidebar button hides the sidebar. Kept in this browser only.

const LAYOUT_DEFAULT = { nav: 232, list: 360, navHidden: false };
const layout = { ...LAYOUT_DEFAULT };
try {
  Object.assign(layout, JSON.parse(localStorage.getItem("captry.layout") ?? "{}"));
} catch (e) {
  // No storage here: the defaults it is.
}

function saveLayout() {
  try {
    localStorage.setItem("captry.layout", JSON.stringify(layout));
  } catch (e) {
    // Fine: it just will not be remembered.
  }
}

function applyLayout() {
  layout.nav = Math.min(380, Math.max(180, layout.nav));
  layout.list = Math.min(680, Math.max(280, layout.list));
  el.app.style.setProperty("--nav-w", `${layout.nav}px`);
  el.app.style.setProperty("--list-w", `${layout.list}px`);
  el.app.classList.toggle("nav-hidden", !!layout.navHidden);
  el.navToggle.setAttribute("aria-label", layout.navHidden ? "Show the sidebar" : "Hide the sidebar");
  el.navToggle.setAttribute("aria-pressed", String(!layout.navHidden));
}

function toggleNav() {
  layout.navHidden = !layout.navHidden;
  applyLayout();
  saveLayout();
}

function splitter(node, key) {
  node.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const start = { x: event.clientX, width: layout[key] };
    node.setPointerCapture(event.pointerId);
    node.classList.add("dragging");
    document.body.classList.add("resizing");
    const move = (e) => {
      layout[key] = start.width + (e.clientX - start.x);
      applyLayout();
    };
    const up = () => {
      node.classList.remove("dragging");
      document.body.classList.remove("resizing");
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerup", up);
      node.removeEventListener("pointercancel", up);
      saveLayout();
    };
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
  });
  node.addEventListener("dblclick", () => {
    layout[key] = LAYOUT_DEFAULT[key];
    applyLayout();
    saveLayout();
  });
  node.addEventListener("keydown", (event) => {
    const step = event.key === "ArrowLeft" ? -16 : event.key === "ArrowRight" ? 16 : 0;
    if (!step) return;
    event.preventDefault();
    layout[key] += step;
    applyLayout();
    saveLayout();
  });
}

splitter(el.splitNav, "nav");
splitter(el.splitList, "list");
el.navToggle.addEventListener("click", toggleNav);
applyLayout();

// --- key hints ------------------------------------------------------------------
//
// Hovering, or tabbing to, a button that has a shortcut shows its name and the
// key, drawn as a key cap. One tooltip for the page, moved to whichever button.

const DELETE_KEY = MAC ? "⌫" : "Del";
const tip = { node: $("tip"), label: $("tip-label"), key: $("tip-key"), timer: 0, target: null };

/** Marks [node] as having the shortcut [key]. Returns it, to chain. */
function hotkey(node, label, key) {
  node.dataset.tip = label;
  node.dataset.key = key;
  node.removeAttribute("title");
  const aria = { "⌫": "Backspace", Del: "Delete", Esc: "Escape", "←": "ArrowLeft", "→": "ArrowRight" }[key] ?? key;
  node.setAttribute("aria-keyshortcuts", aria);
  return node;
}

function showTip(target) {
  tip.target = target;
  // The button already says what it does; only a picture or an icon needs it said.
  tip.label.textContent = target.textContent.trim() ? "Shortcut" : target.dataset.tip;
  tip.key.textContent = target.dataset.key;
  tip.node.classList.remove("shown");
  if (!tip.node.matches(":popover-open")) tip.node.showPopover();
  // Above the button, or below it when there is no room; never off screen.
  const r = target.getBoundingClientRect();
  const t = tip.node.getBoundingClientRect();
  const above = r.top - t.height - 8;
  const top = above >= 8 ? above : r.bottom + 8;
  const left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2));
  tip.node.style.top = `${top}px`;
  tip.node.style.left = `${left}px`;
  requestAnimationFrame(() => tip.node.classList.add("shown"));
}

function hideTip() {
  clearTimeout(tip.timer);
  tip.target = null;
  if (tip.node.matches(":popover-open")) tip.node.hidePopover();
  tip.node.classList.remove("shown");
}

document.addEventListener("pointerover", (event) => {
  if (event.pointerType === "touch") return;
  const target = event.target.closest?.("[data-key]");
  if (target === tip.target) return;
  hideTip();
  if (!target) return;
  tip.target = target;
  tip.timer = setTimeout(() => tip.target === target && target.isConnected && showTip(target), 450);
});
document.addEventListener("focusin", (event) => {
  const target = event.target.closest?.("[data-key]");
  if (target && target.matches(":focus-visible")) showTip(target);
});
document.addEventListener("focusout", hideTip);
document.addEventListener("pointerdown", hideTip, true);
document.addEventListener("keydown", hideTip, true);
addEventListener("scroll", hideTip, true);
addEventListener("blur", hideTip);

// --- thumbnails ------------------------------------------------------------

/**
 * Images are inflated only once they scroll into view. A year of captures is
 * a lot of photos, and nobody looking for one note needs them all decoded.
 */
const thumbObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      thumbObserver.unobserve(entry.target);
      const img = entry.target;
      fileUrl({ file: img.dataset.file, mimeType: img.dataset.mime }).then((url) => {
        if (url) img.src = url;
        else img.classList.add("missing");
      });
    }
  },
  { root: null, rootMargin: "300px" },
);

/** Fades [img] in once it has loaded, rather than popping in. */
function fadeIn(img) {
  img.classList.add("fade");
  if (img.complete && img.naturalWidth) img.classList.add("loaded");
  else img.addEventListener("load", () => img.classList.add("loaded"), { once: true });
  img.addEventListener("error", () => img.classList.add("missing"), { once: true });
  return img;
}

function thumb(file, className) {
  const img = document.createElement("img");
  img.className = className;
  img.draggable = false;
  fadeIn(img);
  img.alt = "";
  img.loading = "lazy";
  img.decoding = "async";
  img.dataset.file = file.file;
  if (file.mimeType) img.dataset.mime = file.mimeType;
  thumbObserver.observe(img);
  return img;
}

/** An object url for a picture, from what the phone sent or the cache. */
async function fileUrl(f) {
  if (fileUrls.has(f.file)) return fileUrls.get(f.file);
  if (feedFiles.has(f.file)) {
    const blob = feedFiles.get(f.file);
    const url = URL.createObjectURL(blob);
    fileUrls.set(f.file, url);
    urlBlobs.set(url, blob);
    return url;
  }
  if (f.blob) {
    const url = URL.createObjectURL(f.blob);
    fileUrls.set(f.file, url);
    urlBlobs.set(url, f.blob);
    return url;
  }
  const target = opened;
  if (!target) return null;
  const bytes = target.key ? await openKept(target, await store.loadImage(f.file)) : null;
  if (!bytes || opened !== target) return null;
  const blob = new Blob([bytes], { type: safeMime(f.mimeType) });
  const url = URL.createObjectURL(blob);
  fileUrls.set(f.file, url);
  urlBlobs.set(url, blob);
  return url;
}

// --- the detail ------------------------------------------------------------

function renderDetail(c) {
  if (picked.size > 1) {
    renderBulk();
    return;
  }
  const d = document.createDocumentFragment();

  const words = searchWords(state.query);
  const h = document.createElement("h2");
  h.append(marked(titleOf(c), words));
  if (editable(c)) {
    h.classList.add("editable");
    h.title = "Click to rename";
    h.addEventListener("click", () => inlineEdit(c, "title"));
  }
  d.append(h);

  // The facts under the title are ways into the rest of the library: the type
  // opens its shelf, the source opens everything from the same place.
  const meta = document.createElement("div");
  meta.className = "meta-row";
  const date = document.createElement("span");
  date.className = "meta-date";
  date.textContent = when(c.capturedAt);
  meta.append(date);
  const chip = (label, iconName, view, extra) => {
    const node = view ? viewLink(label, view) : document.createElement("span");
    node.className = "meta-chip" + (extra ? ` ${extra}` : "");
    node.textContent = "";
    node.append(icon(iconName), document.createTextNode(label));
    meta.append(node);
  };
  if (c.type && c.type !== "UNCLASSIFIED" && !c.private && !c.archived && !c.sent) {
    chip(typeName(c.type), own(TYPE_ICONS, c.type) ?? "tag", { kind: "type", type: c.type });
  }
  const source = c.sourceApp || c.sourceHost;
  if (source && !c.private && !c.sent) chip(sourceLabel(source), c.sourceUrl ? "link" : "inbox", { kind: "source", source });
  if (c.pinned) chip("Pinned", "pin", null, "accent");
  for (const m of c.collections) if (m.pinned) chip(`Pinned in ${m.name}`, "pin", { kind: "collection", name: m.name });
  if (c.archived) chip("Archived", "archive");
  if (c.private) chip("Private", "lock");
  d.append(meta);
  d.append(editBar(c));
  if (c.sent) {
    const waiting = document.createElement("p");
    waiting.className = "waiting";
    const minutes = (Date.now() - (c.createdAt ?? Date.now())) / 60_000;
    waiting.textContent = c.delivered
      ? "Saved to your phone. "
      : c.unconfirmed
        ? "Not confirmed by your phone. Check there, or send it again. "
        : c.via === "relay" && minutes > 3
          ? "Not collected yet. On the phone, turn on Captry on your computer in Captry > Settings > Network, then open Captry. "
          : c.via === "relay"
            ? "Sent. It arrives when Captry opens on your phone. "
            : "Sent from this computer. ";
    const letGo = document.createElement("button");
    letGo.type = "button";
    letGo.className = "link-button";
    letGo.textContent = "Stop showing this";
    letGo.title = "Hides it on this computer. It does not take it back from the phone.";
    letGo.addEventListener("click", async () => {
      const id = c.id.replace(/^sent:/, "");
      sync.sentItems = sync.sentItems.filter((i) => i.id !== id);
      await sync.removeSent([id]);
      mergeSent();
      renderNav();
      refresh();
    });
    waiting.append(letGo);
    d.append(waiting);
  }

  if (c.collections.length && !c.private) {
    const chips = document.createElement("div");
    chips.className = "cchips";
    for (const m of c.collections) {
      const chip = document.createElement("span");
      chip.className = "cchip" + (m.checked ? " done" : "") + (editable(c) ? "" : " plain");
      // A list has no box: it is never done in that collection.
      if (editable(c) && isChecklist(m.name) && !m.list) chip.append(tickButton(c, m.name, "cchip-tick"));
      else chip.append(collectionDot(m.name));
      const name = viewLink(m.name, { kind: "collection", name: m.name });
      name.className = "cchip-name";
      if (m.checked) name.title = "Ticked off in this list";
      chip.append(name);
      if (editable(c)) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "cchip-x";
        remove.append(icon("x", 13));
        remove.setAttribute("aria-label", `Remove from ${m.name}`);
        remove.title = `Remove from ${m.name}`;
        remove.addEventListener("click", () => sendChange(c, [{ op: "collection", name: m.name, add: false }]));
        chip.append(remove);
      }
      chips.append(chip);
    }
    d.append(chips);
  }

  if (c.reminders?.length || c.fired?.length) d.append(remindersSection(c));
  if (c.collections.some((m) => m.list)) {
    d.append(listPanel(c));
  } else if (c.note) {
    // Copied as it is shown, not with its asterisks and pipes.
    const s = section("Your note", c.note, () => noteCopy(c.note));
    s.classList.add("note-section");
    s.lastChild.replaceChildren(noteBody(c, words));
    if (editable(c)) {
      s.lastChild.classList.add("editable");
      s.lastChild.title = "Click to edit";
      s.lastChild.addEventListener("click", () => inlineEdit(c, "note"));
    }
    d.append(s);
  }
  if (c.summary) d.append(section("Summary", c.summary));
  // A capture that is only its title (an item typed into a list, a list's
  // name) would say it twice.
  if (c.text && c.text.trim() !== titleOf(c).trim()) d.append(section("Text", c.text));
  if (c.sourceUrl) {
    const s = section("Source", "");
    const card = document.createElement("a");
    card.className = "link-card";
    card.href = c.sourceUrl;
    card.target = "_blank";
    card.rel = "noopener noreferrer";
    const tile = kindTile({ ...c, files: [] });
    const text = document.createElement("span");
    text.className = "link-text";
    const t = document.createElement("span");
    t.className = "link-title";
    t.append(marked(c.title || (c.sourceHost ?? "").replace(/^www\./, "") || c.sourceUrl, words));
    const u = document.createElement("span");
    u.className = "link-url";
    u.append(marked(c.sourceUrl.replace(/^https?:\/\//, ""), words));
    text.append(t, u);
    card.append(tile, text, icon("external", 18));
    s.lastChild.replaceChildren(card);
    d.append(s);
  }

  if (c.highlights.length) {
    const s = section("Highlights", "");
    s.lastChild.replaceChildren();
    for (const hl of c.highlights) {
      const q = document.createElement("blockquote");
      q.append(marked(hl.quote, words));
      if (hl.note) {
        const p = document.createElement("p");
        p.append(marked(hl.note, words));
        q.append(p);
      }
      s.lastChild.append(q);
    }
    d.append(s);
  }

  const linked = c.links.map((id) => byId.get(id)).filter((o) => o && (!o.private || c.private));
  if (linked.length) {
    const s = section("Linked captures", "");
    const list = document.createElement("div");
    list.className = "linked";
    for (const other of linked) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "linked-row";
      const picture = other.files.find(isImage);
      const words = document.createElement("span");
      words.className = "linked-text";
      const t = document.createElement("span");
      t.className = "linked-title";
      t.textContent = titleOf(other);
      const m = document.createElement("span");
      m.className = "linked-meta";
      m.textContent = [shortWhen(other.capturedAt), typeName(other.type)].filter(Boolean).join(" · ");
      words.append(t, m);
      b.append(picture ? thumb(picture, "row-thumb") : kindTile(other), words);
      b.addEventListener("click", () => openCapture(other));
      list.append(b);
    }
    s.lastChild.replaceChildren(list);
    d.append(s);
  }

  if (c.entities.length) {
    const s = section("Found in it", "");
    const list = document.createElement("div");
    list.className = "entities";
    for (const e of c.entities) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "entity";
      b.title = "Copy";
      const type = document.createElement("span");
      type.className = "entity-type";
      type.textContent = entityLabel(e.type);
      const value = document.createElement("span");
      value.className = "entity-value";
      value.append(marked(e.value, words));
      b.append(type, value, icon("copy"));
      b.addEventListener("click", () => copyNow(e.value, `Copied ${entityLabel(e.type).toLowerCase()}`));
      list.append(b);
    }
    s.lastChild.replaceChildren(list);
    d.append(s);
  }

  for (const f of c.files) d.append(fileBlock(f, c));

  el.detail.replaceChildren(d);
  el.detail.scrollTop = 0;
  setTabTitle(c);
  // Opened from a search, the first match below the fold is brought into view.
  const match = c.id !== lastShownId && words.length ? el.detail.querySelector("mark") : null;
  if (match) {
    const below = match.getBoundingClientRect().top - el.detail.getBoundingClientRect().top;
    if (below > el.detail.clientHeight * 0.7) el.detail.scrollTop = below - el.detail.clientHeight / 3;
  }
  // Only a different capture moves; an update to the same one stays still.
  if (c.id !== lastShownId) {
    el.detail.classList.remove("settle");
    void el.detail.offsetWidth;
    el.detail.classList.add("settle");
    lastShownId = c.id;
  }
}

/**
 * Shows a capture that may not be in the current list, as a linked one often
 * is not. Captures is the widest place it can be in, so that is where it opens.
 */
function openCapture(c) {
  if (!shown.includes(c)) {
    const home = c.private ? { kind: "private" } : c.archived ? { kind: "archive" } : { kind: "captures" };
    state.query = "";
    el.search.value = "";
    history.pushState(null, "", viewToHash(home));
    state.view = home;
    Object.assign(state, { filter: "ALL", range: "ANY", source: "" });
    markNav();
    refresh();
    while (!el.list.querySelector(`[data-id="${CSS.escape(c.id)}"]`) && rendered < shown.length) renderMore();
  }
  select(c);
}

function fileBlock(f, c) {
  const wrap = document.createElement("div");
  wrap.className = "file";
  const slot = document.createElement("div");
  slot.className = "file-slot";
  slot.textContent = "Loading…";
  wrap.append(slot);
  if (f.textInImage) wrap.append(section("Text in image", f.textInImage));
  if (f.transcript) wrap.append(section("Transcript", f.transcript));

  fileUrl(f)
    .then((url) => {
      if (!url) {
        // Never sent: ask the phone for it, as for a full-size picture.
        if (!c.sent) requestFull(c, f.file);
        slot.textContent = c.sent ? "This picture has not arrived yet. Open Captry on your phone." : "Waiting for your phone to send this.";
        slot.className = "file-slot muted";
        return;
      }
      if ((f.type === "IMAGE" || f.mimeType?.startsWith("image/")) && thumbOnly.has(f.file)) {
        // A thumbnail now, the full picture when the
        // phone next looks, asked for once.
        requestFull(c, f.file);
        const img = document.createElement("img");
        img.src = url;
        img.alt = "";
        img.className = "thumb-only";
        const wrap = document.createElement("div");
        wrap.className = "img-wrap";
        const label = document.createElement("span");
        label.className = "img-badge";
        label.textContent = "Small copy";
        wrap.title = "The full picture comes from your phone the next time Captry opens there.";
        wrap.append(imageButton(img, c, f), label);
        slot.replaceChildren(wrap);
      } else if (f.type === "IMAGE" || f.mimeType?.startsWith("image/")) {
        const img = document.createElement("img");
        img.src = url;
        img.alt = f.textInImage ? "Capture image" : "";
        if (f.width && f.height) {
          img.width = f.width;
          img.height = f.height;
        }
        slot.replaceChildren(imageButton(img, c, f));
      } else if (f.type === "AUDIO" || f.mimeType?.startsWith("audio/")) {
        slot.replaceChildren(voicePlayer(url, f));
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = fileNameOf(c, f);
        a.textContent = `Save ${f.file}`;
        slot.replaceChildren(a);
      }
    })
    .catch(() => {
      slot.textContent = "This file could not be read.";
      slot.className = "file-slot muted";
    });
  return wrap;
}

// --- small helpers -----------------------------------------------------------

/**
 * A few words of [c] for its row or card, marked where [words] are in them,
 * or null when there is nothing to show but the title.
 */
function snippet(c, max = 140, words = []) {
  const s = snippetParts(c, max, words);
  if (!s) return null;
  if (!s.runs) return marked(s.text, words);
  // A note's words drawn as the open note draws them, all at one size.
  const frag = document.createDocumentFragment();
  const hits = markRanges(s.text, words);
  const cuts = new Set([0, s.text.length]);
  for (const r of s.runs) cuts.add(r.start).add(r.end);
  for (const [from, to] of hits) cuts.add(from).add(to);
  const points = [...cuts].sort((a, b) => a - b);
  for (let k = 0; k < points.length - 1; k++) {
    const [from, to] = [points[k], points[k + 1]];
    const text = s.text.slice(from, to);
    let piece = document.createTextNode(text);
    if (hits.some(([a, b]) => a <= from && to <= b)) {
      const m = document.createElement("mark");
      m.append(piece);
      piece = m;
    }
    const run = s.runs.find((r) => r.start <= from && to <= r.end);
    const classes = run ? [run.bold && "nm-b", run.italic && "nm-i", run.strike && "nm-s"].filter(Boolean) : [];
    if (classes.length) {
      const span = document.createElement("span");
      span.className = classes.join(" ");
      span.append(piece);
      piece = span;
    }
    frag.append(piece);
  }
  return frag;
}

/**
 * The snippet's words: { text, runs } with runs [{ start, end, bold, italic,
 * strike }] over text when the words are the note's, null for any other
 * field, or null for the whole when there is nothing to show.
 */
function snippetParts(c, max = 140, words = []) {
  const plain = (t) => ({ text: t.replace(/\s+/g, " ").trim(), styles: null });
  const fields = [
    c.note && noteFlat(c.note),
    ...[c.summary, c.text, ...c.files.map((f) => f.textInImage), ...c.files.map((f) => f.transcript)].filter(Boolean).map(plain),
  ].filter(Boolean);
  // Searching: the part that has the words in it, not just the start.
  const hit = words.length ? fields.find((f) => words.some((w) => f.text.toLowerCase().includes(w))) : null;
  const field = hit ?? fields[0];
  const body = field?.text ?? "";
  if (!body || body === titleOf(c)) return null;
  // [from, to) of the body, with "…" before and after as asked.
  const cut = (from, to, before, after) => {
    const text = (before ? "…" : "") + body.slice(from, to) + (after ? "…" : "");
    if (!field.styles) return { text, runs: null };
    const styles = [...(before ? [0] : []), ...field.styles.slice(from, to), ...(after ? [0] : [])];
    return { text, runs: styleRuns(styles) };
  };
  if (hit) {
    const at = Math.min(...words.map((w) => body.toLowerCase().indexOf(w)).filter((i) => i >= 0));
    if (at > max / 2) {
      const from = body.lastIndexOf(" ", at - 30) + 1 || at - 30;
      const long = body.length - from > max - 1;
      return cut(from, long ? from + max - 4 : body.length, true, long);
    }
  }
  return body.length > max ? cut(0, max - 3, false, true) : cut(0, body.length, false, false);
}

const SNIP_BOLD = 1;
const SNIP_ITALIC = 2;
const SNIP_STRIKE = 4;

/**
 * A note flat on one line, its markup drawn: { text, styles }, a style
 * (SNIP_ bits) for each character of text. A heading is bold at the size of
 * the rest; a table is its cells as shown, one after another.
 */
function noteFlat(note) {
  // Every redraw of the list asks again, so the last few hundred are kept.
  const cache = (noteFlat.cache ??= new Map());
  const known = cache.get(note);
  if (known) return known;
  let raw = "";
  const rawStyles = [];
  const add = (source) => {
    const { display, spans } = markup.layout(source);
    const styles = new Array(display.length).fill(0);
    for (const s of spans) {
      const bits = (s.bold || s.heading ? SNIP_BOLD : 0) | (s.italic ? SNIP_ITALIC : 0) | (s.strike ? SNIP_STRIKE : 0);
      for (let i = Math.max(0, s.start); i < Math.min(s.end, display.length); i++) styles[i] |= bits;
    }
    raw += display;
    for (const s of styles) rawStyles.push(s);
  };
  const gap = (text) => {
    raw += text;
    for (const _ of text) rawStyles.push(0);
  };
  for (const block of markup.parseBlocks(note)) {
    gap(" ");
    if (block.type !== "table") {
      add(note.slice(block.start, block.end));
      continue;
    }
    // A sum shows its result, as it does in the open note.
    const results = markup.TableMath.evaluate(block.rows.map((row) => row.map((cell) => cell.text)));
    let first = true;
    block.rows.forEach((row, r) =>
      row.forEach((cell, col) => {
        const result = results[r]?.[col] ?? null;
        if (result == null && !cell.text.trim()) return;
        if (!first) gap(" · ");
        first = false;
        if (result != null) gap(String(result));
        else add(cell.text);
      }),
    );
  }
  // Without the editor's zero-width spaces, every run of space one space.
  let text = "";
  const styles = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "​") continue;
    if (/\s/.test(ch)) {
      if (text.endsWith(" ")) continue;
      text += " ";
    } else {
      text += ch;
    }
    styles.push(rawStyles[i]);
  }
  const start = text.length - text.trimStart().length;
  const end = text.trimEnd().length;
  const flat = { text: text.slice(start, end), styles: styles.slice(start, end) };
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(note, flat);
  return flat;
}

/** [styles], one for each character, as runs of the same style that has any. */
function styleRuns(styles) {
  const runs = [];
  for (let i = 0; i < styles.length; ) {
    let j = i;
    while (j < styles.length && styles[j] === styles[i]) j++;
    if (styles[i]) {
      runs.push({ start: i, end: j, bold: !!(styles[i] & SNIP_BOLD), italic: !!(styles[i] & SNIP_ITALIC), strike: !!(styles[i] & SNIP_STRIKE) });
    }
    i = j;
  }
  return runs;
}

/**
 * A note to copy, its markup drawn rather than written: { plain, html }.
 * plain is line by line with bullets as "• ", boxes as "☐ " or "☑ ", a
 * table's cells joined by tabs and a sum as its result; html has the same
 * in bold, italic, strike, headings, lists and a table, for pasting into a
 * document or an email.
 */
function noteCopy(note) {
  const escape = (s) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  // The shown characters of [source] after its first [marker] stored ones:
  // the editor's zero-width spaces dropped, a box's em space too, any other
  // em space a space; and the same as html, with its bold, italic and strike.
  const shown = (source, marker = 0, headingBold = false) => {
    const { display, spans, originalToDisplay } = markup.layout(source);
    const from = originalToDisplay[marker];
    const text = (i) => {
      const ch = display[i];
      if (ch === "\u200b") return "";
      if (ch === "\u2003") return i >= 2 && display[i - 1] === " " && /[☐☑]/.test(display[i - 2]) ? "" : " ";
      return ch;
    };
    const cuts = new Set([from, display.length]);
    for (const s of spans) for (const at of [s.start, s.end]) if (at > from && at < display.length) cuts.add(at);
    const points = [...cuts].sort((a, b) => a - b);
    let plain = "";
    let html = "";
    for (let k = 0; k < points.length - 1; k++) {
      let piece = "";
      for (let i = points[k]; i < points[k + 1]; i++) piece += text(i);
      if (!piece) continue;
      plain += piece;
      const on = spans.filter((s) => s.start <= points[k] && points[k + 1] <= s.end);
      let out = escape(piece);
      if (on.some((s) => s.strike)) out = `<s>${out}</s>`;
      if (on.some((s) => s.italic)) out = `<em>${out}</em>`;
      if (on.some((s) => s.bold || (headingBold && s.heading))) out = `<strong>${out}</strong>`;
      html += out;
    }
    return { plain, html };
  };
  const plainLines = [];
  const html = [];
  // The list or paragraph being written: { kind, start, items }.
  let open = null;
  const close = () => {
    if (!open) return;
    const items = open.items.map((item) => `<li>${item}</li>`).join("");
    if (open.kind === "bullet") html.push(`<ul>${items}</ul>`);
    else if (open.kind === "ordered") html.push(`<ol start="${open.start}">${items}</ol>`);
    else if (open.kind === "checklist") html.push(`<ul style="list-style:none;padding-left:0">${items}</ul>`);
    else html.push(`<p>${open.items.join("<br>")}</p>`);
    open = null;
  };
  const add = (kind, item, start) => {
    if (open?.kind !== kind) {
      close();
      open = { kind, start, items: [] };
    }
    open.items.push(item);
  };
  const cell = "border:1px solid #bbb;padding:4px 8px";
  // A cell pasted into a spreadsheet as a formula would run there: one that
  // starts as a formula does and is not a number (-5 is) gets an apostrophe,
  // which a spreadsheet takes as "this is text" and does not show. Only in
  // table cells, which go to spreadsheets; lines pasted into mail stay as written.
  const asText = (plain) => (/^[=+\-@]/.test(plain) && !markup.TableMath.isNumber(plain) ? `'${plain}` : plain);
  const blocks = markup.parseBlocks(note);
  blocks.forEach((block, b) => {
    if (block.type === "table") {
      close();
      const cols = Math.max(1, markup.widestRow(block.rows));
      const results = markup.TableMath.evaluate(block.rows.map((row) => row.map((c) => c.text)));
      const rows = block.rows.map((row, r) => {
        const cells = [];
        for (let col = 0; col < cols; col++) {
          const text = row[col]?.text ?? "";
          const result = results[r]?.[col] ?? null;
          if (result != null) {
            cells.push({ plain: String(result), html: `<strong>${escape(String(result))}</strong>`, right: true });
          } else {
            const s = shown(text, 0, true);
            const total = text.trim().toLowerCase() === "total";
            cells.push({ plain: s.plain, html: total ? `<strong>${s.html}</strong>` : s.html, right: markup.TableMath.isNumber(text) });
          }
        }
        plainLines.push(cells.map((c) => asText(c.plain)).join("\t"));
        return `<tr>${cells.map((c) => `<td style="${cell}${c.right ? ";text-align:right" : ""}">${c.html}</td>`).join("")}</tr>`;
      });
      html.push(`<table style="border-collapse:collapse"><tbody>${rows.join("")}</tbody></table>`);
      return;
    }
    // Lines before a table end in the break the table starts on.
    let text = note.slice(block.start, block.end);
    if (b < blocks.length - 1 && text.endsWith("\n")) text = text.slice(0, -1);
    for (const line of text.split("\n")) {
      const prefix = markup.parsePrefix(line);
      const s = shown(line, prefix.markerLength);
      if (prefix.kind === "heading") {
        close();
        plainLines.push(s.plain);
        html.push(`<h${prefix.level}>${s.html}</h${prefix.level}>`);
      } else if (prefix.kind === "bullet") {
        plainLines.push(`• ${s.plain}`);
        add("bullet", s.html);
      } else if (prefix.kind === "ordered") {
        plainLines.push(`${prefix.n}. ${s.plain}`);
        add("ordered", s.html, prefix.n);
      } else if (prefix.kind === "checklist") {
        const box = prefix.checked ? "☑" : "☐";
        plainLines.push(`${box} ${s.plain}`);
        add("checklist", `${box} ${s.html}`);
      } else if (!line.trim()) {
        close();
        plainLines.push("");
      } else {
        plainLines.push(s.plain);
        add("p", s.html);
      }
    }
  });
  close();
  return { plain: plainLines.join("\n"), html: html.join("") };
}

/** Where the open capture's words are marked, so a changed search can mark them again. */
const MARKED = "h2, .prose, blockquote, .link-title, .link-url, .entity-value, .list-text";

/** Marks [words] afresh in what is already shown under [root], without building it again. */
function remark(root, words) {
  for (const m of root.querySelectorAll("mark")) m.replaceWith(m.textContent);
  for (const host of root.querySelectorAll(MARKED)) {
    host.normalize();
    if (!words.length) continue;
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const frag = marked(node.data, words);
      if (frag.childNodes.length > 1) node.replaceWith(frag);
    }
  }
}

/** [text] with every search word in it marked. */
function marked(text, words) {
  const frag = document.createDocumentFragment();
  if (!words?.length || !text) {
    frag.append(text ?? "");
    return frag;
  }
  let at = 0;
  for (const [from, to] of markRanges(text, words)) {
    frag.append(text.slice(at, from));
    const m = document.createElement("mark");
    m.textContent = text.slice(from, to);
    frag.append(m);
    at = to;
  }
  frag.append(text.slice(at));
  return frag;
}

/** Where [words] are in [text]: [from, to) pairs in order, none overlapping. */
function markRanges(text, words) {
  if (!words?.length || !text) return [];
  const lower = text.toLowerCase();
  const spans = [];
  for (const w of words) {
    for (let i = lower.indexOf(w); i >= 0 && w; i = lower.indexOf(w, i + w.length)) spans.push([i, i + w.length]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const kept = [];
  let at = 0;
  for (const [from, to] of spans) {
    if (from < at) continue;
    kept.push([from, to]);
    at = to;
  }
  return kept;
}

function bodyText(c) {
  return [c.text, c.files.map((f) => f.textInImage).find(Boolean), c.files.map((f) => f.transcript).find(Boolean)]
    .filter(Boolean)
    .join("\n");
}

function markdownOf(c) {
  const lines = [`## ${titleOf(c)}`, ""];
  const facts = [when(c.capturedAt), typeName(c.type), c.collections.map((m) => m.name).join(", ")].filter(Boolean);
  if (facts.length) lines.push(`_${facts.join(" · ")}_`, "");
  if (c.sourceUrl) lines.push(`Source: <${c.sourceUrl}>`, "");
  if (c.note) lines.push(c.note, "");
  if (c.summary) lines.push(c.summary, "");
  const body = bodyText(c);
  if (body) lines.push(body, "");
  for (const h of c.highlights) lines.push(`> ${h.quote.replace(/\n/g, "\n> ")}`, ...(h.note ? ["", h.note] : []), "");
  return lines.join("\n").trim() + "\n";
}

const ENTITY_LABELS = {
  URL: "Link",
  TRACKING_NUMBER: "Tracking",
  ORDER_NUMBER: "Order",
  MODEL_NUMBER: "Model",
  PRODUCT_NAME: "Product",
};

function entityLabel(type) {
  return own(ENTITY_LABELS, type) ?? type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, " ");
}

function when(ms) {
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/** Time for today, the day otherwise: the list's headings already carry the rest. */
function shortWhen(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString(undefined, { timeStyle: "short" });
  if (d.getFullYear() === today.getFullYear()) return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

/**
 * The note the way the phone shows it: its markup drawn rather than its
 * asterisks and pipes. A checklist box ticks its line on the phone, the way
 * a list's line does, when [c] can be changed from here.
 */
function noteBody(c, words) {
  const note = c.note ?? "";
  // A box is named as list-lines.js names a line: its place among the
  // note's checklist lines, and its words.
  const all = lines.listLines(note);
  const lineAt = new Map();
  let at = 0;
  for (const line of note.split("\n")) {
    if (markup.parsePrefix(line).kind === "checklist") lineAt.set(at, all[lineAt.size]);
    at += line.length + 1;
  }
  const frag = document.createDocumentFragment();
  const blocks = markup.parseBlocks(note);
  blocks.forEach((block, i) => {
    if (block.type === "table") {
      frag.append(noteTable(block, words));
      return;
    }
    // Lines before a table end in the break the table starts on, which the
    // table's own box already makes.
    let shown = note.slice(block.start, block.end);
    if (i < blocks.length - 1 && shown.endsWith("\n")) shown = shown.slice(0, -1);
    const div = document.createElement("div");
    div.className = "nm-text";
    div.append(markupText(shown, words, (box) => noteTick(c, lineAt.get(block.start + box.lineStart), box.checked)));
    frag.append(div);
  });
  return frag;
}

/**
 * [source] with its markup drawn as the phone's toSpanStyle draws it: bold at
 * the heaviest weight, italic slanted, strike through, a heading larger and
 * bold. [tick] makes the control for a checklist box; without one the box
 * stays its glyph, as it does in a table cell on the phone.
 */
function markupText(source, words, tick) {
  const { display, spans } = markup.layout(source);
  const boxes = new Map(tick ? markup.checklistBoxes(source).map((b) => [b.displayIndex, b]) : []);
  const cuts = new Set([0, display.length]);
  for (const s of spans) cuts.add(s.start).add(s.end);
  // A box is its glyph, a space and an em space; the control takes all three.
  for (const at of boxes.keys()) cuts.add(at).add(at + 3);
  const points = [...cuts].sort((a, b) => a - b);
  const frag = document.createDocumentFragment();
  for (let k = 0; k < points.length - 1; k++) {
    const [from, to] = [points[k], points[k + 1]];
    if (boxes.has(from)) {
      frag.append(tick(boxes.get(from)));
      continue;
    }
    // The zero-width space only keeps a caret slot in the phone's editor.
    const text = display.slice(from, to).replaceAll("\u200b", "");
    if (!text) continue;
    const on = spans.filter((s) => s.start <= from && to <= s.end);
    const level = on.find((s) => s.heading)?.heading;
    const classes = [
      on.some((s) => s.bold) && "nm-b",
      on.some((s) => s.italic) && "nm-i",
      on.some((s) => s.strike) && "nm-s",
      level && `nm-h${level}`,
    ].filter(Boolean);
    if (!classes.length) {
      frag.append(marked(text, words));
      continue;
    }
    const span = document.createElement("span");
    span.className = classes.join(" ");
    span.append(marked(text, words));
    frag.append(span);
  }
  return frag;
}

/** A checklist line's box in a note: [l] is its line as listLines has it. */
function noteTick(c, l, checked) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "note-tick";
  b.setAttribute("role", "checkbox");
  b.setAttribute("aria-checked", String(checked));
  // Named by the words as shown, not their asterisks; the change names the line as stored.
  if (l) b.setAttribute("aria-label", `${checked ? "Untick" : "Tick"} ${markup.layout(l.text).display.replaceAll("\u200b", "")}`);
  b.innerHTML = checked
    ? `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--accent-ink, #fff)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    : `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
  b.disabled = !l || !editable(c);
  b.addEventListener("click", (event) => {
    // A tick, not the click on the note that opens it for editing.
    event.stopPropagation();
    sendChange(c, [{ op: "line", index: l.index, text: l.text, value: !checked }], { quiet: true, redrawNow: true });
  });
  return b;
}

/**
 * A note's table as the phone draws it: A B C over the columns and 1 2 3
 * down the side (the names its sums use), numbers to the right, a sum
 * showing its result in bold, and a "Total" label in bold.
 */
function noteTable(block, words) {
  const cols = Math.max(1, markup.widestRow(block.rows));
  const results = markup.TableMath.evaluate(block.rows.map((row) => row.map((cell) => cell.text)));
  // The labels are drawn by CSS, so a search does not mark them.
  const label = (text) => {
    const th = document.createElement("th");
    th.dataset.label = text;
    return th;
  };
  const head = document.createElement("tr");
  head.append(label(""), ...Array.from({ length: cols }, (_, i) => label(markup.TableMath.columnName(i))));
  const thead = document.createElement("thead");
  thead.append(head);
  const tbody = document.createElement("tbody");
  block.rows.forEach((row, r) => {
    const tr = document.createElement("tr");
    tr.append(label(String(r + 1)));
    for (let col = 0; col < cols; col++) {
      const text = row[col]?.text ?? "";
      const result = results[r][col] ?? null;
      const td = document.createElement("td");
      const cell = document.createElement("div");
      cell.className = "nm-cell";
      if (result != null) {
        td.className = "num sum";
        cell.append(marked(result, words));
      } else {
        if (text.trim().toLowerCase() === "total") td.className = "total";
        else if (markup.TableMath.isNumber(text)) td.className = "num";
        cell.append(markupText(text, words));
      }
      td.append(cell);
      tr.append(td);
    }
    tbody.append(tr);
  });
  const table = document.createElement("table");
  table.className = "nm-table";
  table.append(thead, tbody);
  const wrap = document.createElement("div");
  wrap.className = "nm-table-wrap";
  wrap.append(table);
  return wrap;
}

/** A titled section of [body], its Copy button copying [copied]() when given, [body] otherwise. */
function section(heading, body, copied = () => body) {
  const s = document.createElement("section");
  const h = document.createElement("h3");
  h.append(heading);
  if (body) {
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "copy-section";
    copy.append(icon("copy"), "Copy");
    copy.setAttribute("aria-label", `Copy ${heading.toLowerCase()}`);
    copy.addEventListener("click", () => copyNow(copied(), `Copied ${heading.toLowerCase()}`));
    h.append(copy);
  }
  const div = document.createElement("div");
  div.className = "prose";
  div.append(marked(body, searchWords(state.query)));
  s.append(h, div);
  return s;
}

function heading(textContent, count) {
  const h = document.createElement("div");
  h.className = "list-heading";
  h.append(textContent);
  if (count) {
    const n = document.createElement("span");
    n.className = "heading-count";
    n.textContent = String(count);
    h.append(n);
  }
  return h;
}

function note(textContent) {
  const p = document.createElement("p");
  p.className = "muted list-note";
  p.textContent = textContent;
  return p;
}

function badge(textContent) {
  const b = document.createElement("span");
  b.className = "badge";
  b.textContent = textContent;
  return b;
}

function text(value) {
  return document.createTextNode(value);
}

function option(value, label) {
  const o = document.createElement("option");
  o.value = value;
  o.textContent = label;
  return o;
}

function viewLink(label, view) {
  const a = document.createElement("a");
  // The same address go() gives it, so a link opened in a new tab or copied
  // carries no name when the computer is not remembered.
  a.href = historyHash(view);
  a.textContent = label;
  a.addEventListener("click", (event) => {
    event.preventDefault();
    go(view);
  });
  return a;
}

function copyButton(label, value) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "button";
  b.textContent = label;
  b.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(value());
      b.textContent = "Copied";
    } catch (e) {
      b.textContent = "Could not copy";
    }
    setTimeout(() => (b.textContent = label), 1200);
  });
  return b;
}

function say(message, kind) {
  el.status.textContent = message;
  el.status.className = kind ?? "";
  // The status line lives on the opening screen. With the library open, say it
  // where it can be seen.
  if (message && !el.app.hidden) toast(message);
}

/** Small per-browser preferences. Never captures, never keys. */
/**
 * A phone's name as people say it: an emulator, or a bare model code, reads
 * as one. "" when there is none, or none that is text (pair.phoneName), and
 * the page then says "your phone". Only ever shown as text.
 */
function friendlyPhone(name) {
  const n = pair.phoneName(name);
  if (/^(sdk_|generic)|emulator|_x86/i.test(n)) return "Android emulator";
  if (n.includes("_") && !/\s/.test(n)) return "Android phone";
  return n;
}

function remembered(key, fallback) {
  try {
    return localStorage.getItem("captry.desktop." + key) ?? fallback;
  } catch (e) {
    return fallback;
  }
}

function remember(key, value) {
  try {
    localStorage.setItem("captry.desktop." + key, value);
  } catch (e) {
    // Private window or storage blocked: the default next time is fine.
  }
}

// For checking the page with a fixture, without a file picker in the way.
window.captryViewer = { state: () => ({ cached: !!opened?.cached, live: liveUp, seq: sync.feed.seq, paused: !!opened?.paused }) };

offerRemembered();
