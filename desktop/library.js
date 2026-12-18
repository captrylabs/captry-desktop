// How the desktop page organizes captures, mirroring the app's Library.
//
// No DOM here, so node can test it. Every rule below is the app's rule
// written again, and each one names where it came from, so a change on the
// phone has an obvious place to follow it here.

/** The places to look, in the order the sidebar shows them. */
export const PLACES = [
  { id: "captures", label: "Captures" },
  // Next to Captures, as the phone's tab is. Only for a phone that sends its
  // lines (data.scratch is then a list), and then even with none.
  { id: "scratch", label: "Scratch" },
  // After Scratch, as the phone's tabs are. Always there, even with nothing for today.
  { id: "foryou", label: "For you" },
  { id: "pinned", label: "Pinned" },
  { id: "archive", label: "Archive" },
  { id: "private", label: "Private" },
  { id: "sent", label: "Sent from here" },
];

/** CaptureFilter.kt: the chips under the search box, short labels. */
export const FILTERS = [
  { id: "ALL", label: "All" },
  { id: "IMAGES", label: "Images" },
  { id: "VOICE", label: "Voice" },
  { id: "LINKS", label: "Links" },
  { id: "NOTES", label: "Notes" },
  { id: "PINNED", label: "Pinned" },
];

/** CaptureFilters.kt DateRange: rolling windows, not calendar boundaries. */
export const RANGES = [
  { id: "ANY", label: "Any time", days: null },
  { id: "DAY", label: "Last 24 hours", days: 1 },
  { id: "WEEK", label: "Last 7 days", days: 7 },
  { id: "MONTH", label: "Last 30 days", days: 30 },
  { id: "YEAR", label: "Last year", days: 365 },
];

export const SORTS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "title", label: "Title" },
];

/** LibraryViewModels.kt CaptureType.label(): what a type is called in the Library. */
const TYPE_LABELS = {
  PRODUCT: "Products",
  PLACE: "Places",
  PERSON: "People",
  TASK: "Tasks",
  IDEA: "Ideas",
  ARTICLE: "Articles",
  VIDEO: "Videos",
  EVENT: "Events",
  RECEIPT: "Receipts",
  RETURN_CODE: "Return codes",
  PURCHASE: "Purchases",
  CONFIRMATION: "Orders",
  INSTRUCTIONS: "How-tos",
  RECIPE: "Recipes",
  RECOMMENDATION: "Picks",
  REFERENCE: "Reference",
  COUPON: "Coupons",
  TRACKING: "Tracking",
  MODEL_NUMBER: "Models",
  TROUBLESHOOTING: "Fixes",
  TRAVEL: "Travel",
  TEMPORARY_INFO: "Temp info",
  NOTE: "Notes",
  UNCLASSIFIED: "Unsorted",
};

/**
 * [table]'s own entry for [key], or undefined. The keys come from the phone,
 * so "constructor" or "__proto__" must not find what every object inherits.
 */
export function own(table, key) {
  return typeof key === "string" && Object.hasOwn(table, key) ? table[key] : undefined;
}

export function typeLabel(type) {
  if (!type) return "";
  type = String(type);
  return own(TYPE_LABELS, type) ?? type.charAt(0) + type.slice(1).toLowerCase().replace(/_/g, " ");
}

/** The singular, for a line under a title. "Receipt", not "Receipts". */
export function typeName(type) {
  if (!type || type === "UNCLASSIFIED") return "";
  const special = { PERSON: "Person", CONFIRMATION: "Order", INSTRUCTIONS: "How-to", RECOMMENDATION: "Pick", TROUBLESHOOTING: "Fix", MODEL_NUMBER: "Model", TEMPORARY_INFO: "Temp info", REFERENCE: "Reference", TRAVEL: "Travel", TRACKING: "Tracking" };
  if (own(special, type)) return special[type];
  const plural = typeLabel(type);
  return plural.endsWith("s") ? plural.slice(0, -1) : plural;
}

/**
 * A friendlier name for a source app's package.
 *
 * The phone asks its package manager; a browser cannot, so the common ones
 * are written out and the rest are guessed from the package's last word.
 */
const KNOWN_APPS = {
  "com.android.chrome": "Chrome",
  "org.mozilla.firefox": "Firefox",
  "com.brave.browser": "Brave",
  "com.microsoft.emmx": "Edge",
  "com.sec.android.app.sbrowser": "Samsung Internet",
  "com.google.android.youtube": "YouTube",
  "com.reddit.frontpage": "Reddit",
  "com.twitter.android": "X",
  "com.instagram.android": "Instagram",
  "com.facebook.katana": "Facebook",
  "com.zhiliaoapp.musically": "TikTok",
  "com.google.android.gm": "Gmail",
  "com.google.android.apps.maps": "Maps",
  "com.google.android.apps.photos": "Photos",
  "com.google.android.keep": "Keep",
  "com.whatsapp": "WhatsApp",
  "org.telegram.messenger": "Telegram",
  "com.google.android.apps.messaging": "Messages",
  "com.amazon.mShop.android.shopping": "Amazon",
  "com.ebay.mobile": "eBay",
  "com.spotify.music": "Spotify",
  "com.linkedin.android": "LinkedIn",
  "com.pinterest": "Pinterest",
  "com.captry": "Captry",
};

export function sourceLabel(source) {
  if (!source) return "";
  source = String(source);
  if (own(KNOWN_APPS, source)) return KNOWN_APPS[source];
  if (!source.includes(".") || /\.[a-z]{2,}$/.test(source) && !/^(com|org|net|io|app)\./.test(source)) {
    return source; // a host such as example.com
  }
  const last = source.split(".").filter((p) => p !== "android" && p !== "app").pop() ?? source;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

/** CaptureFilter.matches, over the page's own capture shape. */
export function matchesFilter(c, filter) {
  const image = hasImage(c);
  const audio = hasAudio(c);
  switch (filter) {
    case "IMAGES":
      return image;
    case "VOICE":
      return audio;
    case "LINKS":
      return !!c.sourceUrl;
    case "NOTES":
      return !image && !audio && !c.sourceUrl;
    case "PINNED":
      return c.pinned;
    default:
      return true;
  }
}

export function hasImage(c) {
  return c.files.some((f) => f.type === "IMAGE" || f.mimeType?.startsWith("image/"));
}

export function hasAudio(c) {
  return c.files.some((f) => f.type === "AUDIO" || f.mimeType?.startsWith("audio/"));
}

export function matchesRange(c, range, now) {
  const days = RANGES.find((r) => r.id === range)?.days;
  if (!days) return true;
  return (c.capturedAt ?? 0) >= now - days * 86400000;
}

/** Either side, as the search chip does: a page shared from Chrome is filed under both. */
export function matchesSource(c, source) {
  if (!source) return true;
  return c.sourceApp === source || c.sourceHost === source;
}

/** Everything a search looks through, lowercased once and kept. */
export function haystack(c) {
  if (c._hay === undefined) {
    c._hay = [
      c.title,
      c.text,
      c.note,
      c.summary,
      c.sourceUrl,
      typeLabel(c.type),
      ...c.collections.map((m) => m.name),
      ...c.entities.map((e) => e.value),
      ...c.files.map((f) => f.textInImage),
      ...c.files.map((f) => f.transcript),
      ...c.highlights.map((h) => h.quote),
      ...c.highlights.map((h) => h.note),
    ]
      .filter(Boolean)
      .join("\n")
      .toLowerCase();
  }
  return c._hay;
}

/**
 * A search, split into words and filters:
 *   type:image (or voice, link, note, or a type such as receipt)
 *   in:groceries, or in:"save for later"
 *   from:amazon, the site or app it came from
 *   is:pinned
 *   -word, to leave out captures that have it
 * The last one asked for is kept, since every capture asks again.
 */
let parsedFor = null;
let parsed = null;

/** Drops the search kept, with the library it was typed for. */
export function forgetParsed() {
  parsedFor = null;
  parsed = null;
}

export function parseQuery(query) {
  if (query === parsedFor) return parsed;
  const out = { words: [], not: [], types: [], ins: [], froms: [], pinned: false };
  for (const m of (query ?? "").matchAll(/(-?)(?:(type|in|from|is):)?(?:"([^"]*)"?|(\S+))/gi)) {
    const neg = m[1] === "-";
    const key = m[2]?.toLowerCase();
    const value = (m[3] ?? m[4] ?? "").toLowerCase().trim();
    if (!value) continue;
    if (!key) (neg ? out.not : out.words).push(value);
    else if (neg) out.not.push(`${key}:${value}`);
    else if (key === "type") out.types.push(value);
    else if (key === "in") out.ins.push(value);
    else if (key === "from") out.froms.push(value);
    else if (key === "is" && value === "pinned") out.pinned = true;
    else out.words.push(`${key}:${value}`);
  }
  parsedFor = query;
  parsed = out;
  return out;
}

/** The plain words of a search, for marking where they were found. */
export function searchWords(query) {
  return parseQuery(query).words;
}

function matchesType(c, word) {
  switch (word) {
    case "image": case "images": case "photo": case "photos": case "picture": case "pictures":
      return hasImage(c);
    case "voice": case "audio":
      return hasAudio(c);
    case "link": case "links":
      return !!c.sourceUrl;
    case "note": case "notes":
      return matchesFilter(c, "NOTES");
    default:
      return (c.type ?? "").toLowerCase() === word || typeLabel(c.type).toLowerCase().startsWith(word);
  }
}

/** Every word somewhere in the capture, in any order, and every filter met. */
export function matchesWords(c, query) {
  const q = parseQuery(query);
  if (q.pinned && !c.pinned) return false;
  if (!q.types.every((t) => matchesType(c, t))) return false;
  if (!q.ins.every((name) => c.collections.some((m) => m.name.toLowerCase().startsWith(name)))) return false;
  if (!q.froms.every((from) => [c.sourceHost, c.sourceApp, c.sourceApp && sourceLabel(c.sourceApp)]
    .some((s) => s && s.toLowerCase().includes(from)))) return false;
  if (!q.words.length && !q.not.length) return true;
  const hay = haystack(c);
  return q.words.every((w) => hay.includes(w)) && !q.not.some((w) => hay.includes(w));
}

/** CollectionRule.matches plus its words. */
export function matchesRule(c, rule, now) {
  if (c.private) return false;
  if (c.archived && !rule.includeArchived) return false;
  return (
    matchesFilter(c, rule.filter) &&
    matchesRange(c, rule.dateRange, now) &&
    matchesSource(c, rule.source) &&
    matchesWords(c, rule.query)
  );
}

/** A rule in words, for the line under a smart collection's name. */
export function describeRule(rule) {
  const parts = [];
  if (rule.query) parts.push(`"${rule.query}"`);
  if (rule.filter !== "ALL") parts.push(FILTERS.find((f) => f.id === rule.filter)?.label ?? rule.filter);
  if (rule.dateRange !== "ANY") parts.push(RANGES.find((r) => r.id === rule.dateRange)?.label ?? rule.dateRange);
  if (rule.source) parts.push("from " + sourceLabel(rule.source));
  if (rule.includeArchived) parts.push("archived too");
  return parts.join(" · ");
}

/**
 * Where a capture can be found, before any chip or word narrows it.
 *
 * Private captures appear only under Private, as on the phone, where they
 * sit behind their own door and never in a list someone glances at.
 */
export function inView(c, view, data, now) {
  // Sent from this page and not yet in the library: only where a person would
  // look for something they just made, and where they sent it.
  if (c.sent) {
    if (view.kind === "sent") return true;
    if (c.private) return view.kind === "private";
    if (view.kind === "pinned") return c.pinned;
    if (view.kind === "collection") return c.collections.some((m) => m.name === view.name);
    return view.kind === "captures";
  }
  if (view.kind === "sent") return false;
  switch (view.kind) {
    case "captures":
      return !c.private && !c.archived;
    case "pinned":
      return !c.private && c.pinned;
    case "archive":
      return !c.private && c.archived;
    case "private":
      return c.private;
    case "collection":
      return !c.private && c.collections.some((m) => m.name === view.name);
    case "smart": {
      const smart = data.smartCollections.find((s) => s.name === view.name);
      return !!smart && matchesRule(c, smart.rule, now);
    }
    case "type":
      return !c.private && !c.archived && c.type === view.type;
    case "source":
      return !c.private && matchesSource(c, view.source);
    default:
      return false;
  }
}

/**
 * The sidebar: each place, collection, smart collection and type, with its
 * count. [linesOf](c) gives a list's lines as list-lines.js reads them, for
 * For you's count of what is left.
 */
export function catalog(data, now, linesOf = () => []) {
  const all = data.captures;
  const count = (view) => all.reduce((n, c) => n + (inView(c, view, data, now) ? 1 : 0), 0);

  const places = PLACES.map((p) => ({
    view: { kind: p.id },
    label: p.label,
    count: p.id === "scratch"
      ? liveScratch(data.scratch, now).length
      : p.id === "foryou" ? forYou(data, now, linesOf).count : count({ kind: p.id }),
  }))
    .filter((p) => p.view.kind === "captures" || p.view.kind === "foryou" || (p.view.kind === "scratch" ? Array.isArray(data.scratch) : p.count > 0));

  const names = new Map();
  for (const c of all) {
    if (c.private) continue;
    for (const m of c.collections) names.set(m.name.toLowerCase(), names.get(m.name.toLowerCase()) ?? m.name);
  }
  const collections = [...names.values()]
    .map((name) => ({ view: { kind: "collection", name }, label: name, count: count({ kind: "collection", name }) }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));

  const smart = data.smartCollections.map((s) => ({
    view: { kind: "smart", name: s.name },
    label: s.name,
    detail: describeRule(s.rule),
    count: count({ kind: "smart", name: s.name }),
  }));

  const typeCounts = new Map();
  for (const c of all) {
    if (c.private || c.archived || !c.type) continue;
    typeCounts.set(c.type, (typeCounts.get(c.type) ?? 0) + 1);
  }
  // The Library puts the fullest shelves first and Unsorted last.
  const types = [...typeCounts.entries()]
    .map(([type, n]) => ({ view: { kind: "type", type }, label: typeLabel(type), count: n }))
    .sort((a, b) => (a.view.type === "UNCLASSIFIED") - (b.view.type === "UNCLASSIFIED") || b.count - a.count || a.label.localeCompare(b.label));

  return { places, collections, smart, types };
}

/** Every source in the library, busiest first, for the source picker. */
export function sources(captures) {
  const counts = new Map();
  for (const c of captures) {
    if (c.private) continue;
    for (const s of new Set([c.sourceApp, c.sourceHost].filter(Boolean))) counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([id, count]) => ({ id, label: sourceLabel(id), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** The view, then the chips, then the words, then the order. */
export function query(data, state, now) {
  const list = data.captures.filter(
    (c) =>
      inView(c, state.view, data, now) &&
      matchesFilter(c, state.filter) &&
      matchesRange(c, state.range, now) &&
      matchesSource(c, state.source) &&
      matchesWords(c, state.query),
  );
  sortCaptures(list, state.sort);

  // A checklist collection keeps its done items at the end, as the shelf does,
  // what is pinned in this collection only at the top of the open ones, and
  // its lists (never done) above all of them, by name.
  if (state.view.kind === "collection") {
    const here = (c) => c.collections.find((m) => m.name === state.view.name);
    const lists = list.filter((c) => here(c)?.list)
      .sort((a, b) => titleOf(a).localeCompare(titleOf(b), undefined, { sensitivity: "base" }));
    const items = list.filter((c) => !here(c)?.list);
    const done = (c) => here(c)?.checked ?? false;
    const open = items.filter((c) => !done(c));
    const pinned = open.filter((c) => here(c)?.pinned);
    const finished = items.filter(done);
    return {
      list: lists.concat(pinned, open.filter((c) => !here(c)?.pinned), finished),
      doneFrom: finished.length ? lists.length + open.length : -1,
      listsTo: lists.length,
    };
  }
  return { list, doneFrom: -1, listsTo: 0 };
}

// --- A checklist's page -----------------------------------------------------
//
// The phone's checklist page, for a collection shown as a checklist: open
// rows under Today, Upcoming and Anytime by their reminder, each section's
// lists above its items, the done ones folded away at the end, and a line
// saying how many are left.

function dayStart(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * The reminder a checklist row goes by (ChecklistOrder.due): the earliest
 * one still open, whether still to come or gone off and not yet Done, the
 * latter marked fired; or null.
 */
export function dueOf(c) {
  let first = null;
  for (const r of c.reminders ?? []) if (Number.isFinite(r?.at) && (!first || r.at < first.at)) first = r;
  for (const r of c.fired ?? []) if (Number.isFinite(r?.at) && (!first || r.at < first.at)) first = { ...r, fired: true };
  return first;
}

/**
 * Due on a day already gone (ChecklistOrder.isMissed). One that went off
 * earlier today is not missed: the phone shows it in the normal colour, by
 * its time.
 */
export function isMissed(at, now) {
  return dayStart(at) < dayStart(now);
}

/**
 * Where an open row sits (ChecklistOrder.section): Today when its reminder
 * is due today or before (a missed one too, which is still to be done),
 * Upcoming after today, Anytime with none.
 */
export function checklistSection(c, now) {
  const due = dueOf(c);
  if (!due) return "Anytime";
  const tomorrow = dayStart(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return due.at < tomorrow.getTime() ? "Today" : "Upcoming";
}

/**
 * The due chip's words for a reminder at [at] (ChecklistOrder.dueText): the
 * time when it is today, the weekday within the next 6 days, and otherwise
 * the short date with no year, a missed one included. Missed when due on a
 * day already gone ([isMissed]).
 */
export function dueChip(at, now) {
  // Rounded, since a day across a clock change is not 24 hours.
  const days = Math.round((dayStart(at) - dayStart(now)) / DAY_MS);
  const d = new Date(at);
  const kind = days === 0 ? "time" : days > 0 && days <= 6 ? "weekday" : "date";
  const text = kind === "time"
    ? d.toLocaleTimeString(undefined, { timeStyle: "short" })
    : kind === "weekday"
      ? d.toLocaleDateString(undefined, { weekday: "short" })
      : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { kind, text, missed: isMissed(at, now) };
}

/**
 * The change that undoes a tick or an untick [op] sent in the change
 * [changeId]. Undoing a tick names that change, so a phone that kept what the
 * tick moved on (a repeating reminder's occurrence) puts it back too, as its
 * own Undo would; a phone from before reads the plain untick it always sent.
 */
export function checkUndo(op, changeId) {
  return { op: "check", name: op.name, value: !op.value, ...(op.value && changeId ? { undo: changeId } : {}) };
}

/** A list's chip: its ticked lines of all its lines. [lines] as list-lines.js reads them. */
export function listChip(lines) {
  return lines.length ? `${lines.filter((l) => l.checked).length} of ${lines.length}` : "Empty";
}

/**
 * [list] (as query gives it for the collection [name]) in the checklist
 * page's order, and where each part starts: the open ones in sections, each
 * section's lists first, Today and Upcoming by their reminder (the earliest
 * first, ties as they came), Anytime in the order dragged on the phone; then
 * the done ones as they came. A section with nothing in it is left out, and
 * when Anytime is the only one it has no heading. A list is never done: its
 * lines are.
 *
 * Anytime's items as the phone's stored order has them (CollectionDao's
 * list): what is pinned in this collection first and what no drag has
 * placed yet (one added since) after it, both as they came, then those a
 * drag placed, by their place. From a phone that sends no places, that is
 * as they came.
 */
export function checklistLayout(list, name, now) {
  const key = name.toLowerCase();
  const here = (c) => c.collections.find((m) => m.name.toLowerCase() === key);
  const isList = (c) => !!here(c)?.list;
  const isDone = (c) => !isList(c) && !!here(c)?.checked;
  const by = new Map(CHECKLIST_SECTIONS.map((s) => [s, []]));
  for (const c of list) if (!isDone(c)) by.get(checklistSection(c, now)).push(c);
  for (const s of ["Today", "Upcoming"]) by.get(s).sort((a, b) => dueOf(a).at - dueOf(b).at);
  const placeOf = (c) => (isList(c) || here(c)?.pinned || !Number.isSafeInteger(here(c)?.order) ? null : here(c).order);
  const anytime = by.get("Anytime");
  by.set("Anytime", anytime.filter((c) => placeOf(c) === null)
    .concat(anytime.filter((c) => placeOf(c) !== null).sort((a, b) => placeOf(a) - placeOf(b))));
  const ordered = [];
  const sections = [];
  for (const label of CHECKLIST_SECTIONS) {
    const rows = by.get(label);
    if (!rows.length) continue;
    sections.push({ label, from: ordered.length, count: rows.length });
    ordered.push(...rows.filter(isList), ...rows.filter((c) => !isList(c)));
  }
  const headed = !(sections.length === 1 && sections[0].label === "Anytime");
  for (const s of sections) s.heading = headed;
  const done = list.filter(isDone);
  const doneFrom = done.length ? ordered.length : -1;
  return { list: ordered.concat(done), sections, doneFrom, doneCount: done.length };
}

const CHECKLIST_SECTIONS = ["Today", "Upcoming", "Anytime"];

/**
 * How a checklist stands: left is the open items and the lists with a line
 * still to tick; done is the ticked items and the lists with every line
 * ticked. A list with no lines yet is neither. [linesOf](c) gives a list's
 * lines as list-lines.js reads them.
 */
export function checklistCounts(list, name, linesOf) {
  const key = name.toLowerCase();
  let left = 0;
  let done = 0;
  for (const c of list) {
    const m = c.collections.find((x) => x.name.toLowerCase() === key);
    if (!m) continue;
    if (m.list) {
      const lines = linesOf(c);
      if (lines.some((l) => !l.checked)) left++;
      else if (lines.length) done++;
    } else if (m.checked) done++;
    else left++;
  }
  return { left, done, all: left + done };
}

/** "3 left · 1 done", the line above a checklist. */
export function checklistSummary({ left, done }) {
  return `${left} left · ${done} done`;
}

export function sortCaptures(list, sort) {
  if (sort === "oldest") list.sort((a, b) => (a.capturedAt ?? 0) - (b.capturedAt ?? 0));
  else if (sort === "title") list.sort((a, b) => titleOf(a).localeCompare(titleOf(b), undefined, { sensitivity: "base" }));
  else list.sort((a, b) => (b.capturedAt ?? 0) - (a.capturedAt ?? 0));
  return list;
}

export function titleOf(c) {
  if (c.title) return c.title;
  const first = (c.text ?? "").split("\n").map((s) => s.trim()).find(Boolean);
  if (first) return first.length > 80 ? first.slice(0, 77) + "…" : first;
  if (c.sourceUrl) return c.sourceHost ?? c.sourceUrl;
  return typeName(c.type) || "Capture";
}

/**
 * A Markdown link: [title](url). In the title a backslash and either bracket
 * are escaped; in the address the parentheses are percent-encoded, which
 * encodeURIComponent does not do.
 */
export function markdownLink(title, url) {
  const text = title.replace(/[\\\[\]]/g, "\\$&");
  const href = url.replace(/[()]/g, (ch) => ({ "(": "%28", ")": "%29" })[ch]);
  return `[${text}](${href})`;
}

/**
 * What a file is saved as: the capture's title and when it was captured,
 * as 2026-11-02 1743 (no colon: Windows refuses one), not the phone's stored
 * name. A second picture in one capture gets " (2)" and so on.
 */
export function fileNameOf(c, f) {
  const base = titleOf(c)
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.]+|[\s.]+$/g, "")
    .slice(0, 80)
    .trim() || "Capture";
  const same = c.files.filter((x) => x.type === f.type);
  const n = same.length > 1 ? ` (${same.findIndex((x) => x.file === f.file) + 1})` : "";
  const at = c.capturedAt ? new Date(c.capturedAt) : null;
  const pad = (v) => String(v).padStart(2, "0");
  const day = at ? ` ${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}${pad(at.getMinutes())}` : "";
  const ext = /\.([a-z0-9]{1,5})$/i.exec(f.file ?? "")?.[1] ?? own(MIME_EXT, f.mimeType) ?? "";
  return `${base}${day}${n}${ext ? "." + ext.toLowerCase() : ""}`;
}

const MIME_EXT = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic",
  "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/ogg": "ogg", "application/pdf": "pdf",
};

/**
 * The heading a capture sits under in a date-ordered list.
 *
 * Calendar days in the viewer's own time zone, which is what "Today" means to
 * a person reading it, then months, then years.
 */
export function dateGroup(ms, now) {
  if (!ms) return "Undated";
  const d = new Date(ms);
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const days = Math.round((today - day) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  if (d.getFullYear() === today.getFullYear()) return d.toLocaleString(undefined, { month: "long" });
  return d.toLocaleString(undefined, { month: "long", year: "numeric" });
}

/** The same view written as a URL hash, so Back and a bookmark both work. */
export function viewToHash(view) {
  switch (view.kind) {
    case "collection":
      return "#collection/" + encodeURIComponent(view.name);
    case "smart":
      return "#smart/" + encodeURIComponent(view.name);
    case "type":
      return "#type/" + view.type;
    case "source":
      return "#source/" + encodeURIComponent(view.source);
    default:
      return "#" + view.kind;
  }
}

export function hashToView(hash) {
  const [kind, ...rest] = hash.replace(/^#/, "").split("/");
  // A hand-edited or truncated bookmark can carry a lone %, which
  // decodeURIComponent throws on. That is no view, not a broken page.
  let arg;
  try {
    arg = decodeURIComponent(rest.join("/"));
  } catch (e) {
    return null;
  }
  switch (kind) {
    case "pinned":
    case "archive":
    case "private":
    case "sent":
    case "scratch":
    case "foryou":
      return { kind };
    case "collection":
      return arg ? { kind, name: arg } : null;
    case "smart":
      return arg ? { kind, name: arg } : null;
    case "type":
      return arg ? { kind, type: arg } : null;
    case "source":
      return arg ? { kind, source: arg } : null;
    case "captures":
      return { kind };
    default:
      return null;
  }
}

// --- Scratch -----------------------------------------------------------------
//
// ScratchRules.kt and ScratchList.kt, written again for the lines the phone
// sends whole (DesktopScratch.kt). The page shows them and adds new ones, and
// changes them for a phone that says it takes that (below).

/** ScratchRules.isGone: the lines still on Scratch at [now], newest first. A kept line never goes. */
export function liveScratch(lines, now) {
  if (!Array.isArray(lines)) return [];
  return lines.filter((l) => l.kept || l.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
}

/** ScratchRules.matches: the words typed, outer spaces dropped and case ignored, somewhere in the line. */
export function scratchMatches(text, query) {
  const wanted = (query ?? "").trim().toLowerCase();
  return !wanted || String(text ?? "").toLowerCase().includes(wanted);
}

/**
 * ScratchList.groups: the day each line was written, here, then the kept ones
 * at the bottom, since they are not going anywhere. In that order, each
 * keeping the order its lines came in; an empty one is left out.
 */
export function scratchGroups(lines, now) {
  const day = (ms) => {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const today = day(now);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const order = ["Today", "Yesterday", "Earlier", "Kept"];
  const by = new Map(order.map((g) => [g, []]));
  for (const l of lines) {
    const written = day(l.createdAt);
    // A clock set back can leave a line written "tomorrow".
    const group = l.kept ? "Kept" : written >= today ? "Today" : written === yesterday.getTime() ? "Yesterday" : "Earlier";
    by.get(group).push(l);
  }
  return order.filter((g) => by.get(g).length).map((g) => ({ label: g, lines: by.get(g) }));
}

/** ScratchRules.timeLeft: how long a line has, counted in calendar days here. */
export function scratchTimeLeft(line, now) {
  const day = (ms) => {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    return d;
  };
  // Rounded, since a day across a clock change is not 24 hours.
  const days = Math.round((day(line.expiresAt) - day(now)) / 86400000);
  if (days <= 0) return "Clears today";
  if (days === 1) return "Clears tomorrow";
  return `${days} days left`;
}

/**
 * ScratchRules.clearingSoon: those words only for a line that clears today
 * or tomorrow; null with longer to go, and for a kept line, which never
 * clears.
 */
export function scratchClearing(line, now) {
  if (line.kept) return null;
  const words = scratchTimeLeft(line, now);
  return words.startsWith("Clears") ? words : null;
}

// --- Scratch, changed from here ----------------------------------------------
//
// A phone whose list says `edits` takes these too, each as an edit with no
// capture and one op: {op: "scratch", do, ...}. What follows builds them, shows
// them on the phone's list before it answers, and works out their Undo, with
// the phone's own rules (ScratchRules.kt, ScratchSnooze.kt) for what a change
// does to a line's clearing time.

/** The longest line the phone takes from here (DesktopScratch.MAX_TEXT). */
export const SCRATCH_MAX = 10_000;

/** The most lines one edit names: the phone's limit for ops in one change. */
export const SCRATCH_IDS_MAX = 100;

const DAY_MS = 86_400_000;
const SCRATCH_LIFETIME_MS = 7 * DAY_MS;

/** The chips over the list, as the phone has them: shown once a line is timed or kept. */
export const SCRATCH_FILTERS = [
  { id: "ALL", label: "All" },
  { id: "TIMED", label: "Timed" },
  { id: "KEPT", label: "Kept" },
];

/**
 * ScratchRules.lineOf: a line's words as they are saved, new or edited. Every
 * break becomes "\n", spaces at the end of each row go, blank rows at the
 * start and end go, and a run of blank rows inside is one at most. Nothing
 * left is no line at all ("").
 */
export function scratchEdited(text) {
  return String(text ?? "")
    .split(/\r\n|\r|\n/)
    .map((s) => s.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** ScratchRules.firstLine: a line's words where one line is shown, its first row with words in it, and "…" when more follows. */
export function scratchOneLine(text) {
  const parts = String(text ?? "").split(/\r\n|\r|\n/);
  const at = parts.findIndex((s) => s.trim());
  if (at < 0) return "";
  const first = parts[at].trim();
  return parts.slice(at + 1).some((s) => s.trim()) ? `${first}…` : first;
}

/** Whole, distinct line ids, in the order given. */
function lineIds(ids) {
  return [...new Set((ids ?? []).filter((id) => Number.isSafeInteger(id)))];
}

/** [ids] in edits of at most SCRATCH_IDS_MAX. */
function chunked(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += SCRATCH_IDS_MAX) out.push(ids.slice(i, i + SCRATCH_IDS_MAX));
  return out;
}

/**
 * The ops for one change to Scratch, each to go as an edit of its own, or
 * none when there is nothing that the phone would take:
 *   edit {id, text}, time {id, at} (a time to come, or null to remove it),
 *   clear, unclear, convert, todo {ids}, keep {ids, value}, merge {ids}.
 * Ids past SCRATCH_IDS_MAX go in further edits; a merge is one capture, so it
 * takes two to SCRATCH_IDS_MAX lines and is never split.
 */
export function scratchEditOps(what, { id, ids, text, at, value } = {}, now = Date.now()) {
  switch (what) {
    case "edit": {
      const words = scratchEdited(text);
      if (!Number.isSafeInteger(id) || !words || words.length > SCRATCH_MAX) return [];
      return [{ op: "scratch", do: "edit", id, text: words }];
    }
    case "time":
      if (!Number.isSafeInteger(id)) return [];
      if (at !== null && !(Number.isSafeInteger(at) && at > now)) return [];
      return [{ op: "scratch", do: "time", id, at }];
    case "keep":
      if (typeof value !== "boolean") return [];
      return chunked(lineIds(ids)).map((part) => ({ op: "scratch", do: "keep", ids: part, value }));
    case "merge": {
      const all = lineIds(ids);
      return all.length >= 2 && all.length <= SCRATCH_IDS_MAX ? [{ op: "scratch", do: "merge", ids: all }] : [];
    }
    case "clear":
    case "unclear":
    case "convert":
    case "todo":
      return chunked(lineIds(ids)).map((part) => ({ op: "scratch", do: what, ids: part }));
    default:
      return [];
  }
}

/**
 * The ops that put [op] back, given the lines it named as they were before
 * ([before]), or null when it has no Undo here: Convert, To-do and Merge make
 * captures, which are the phone's to take back. A time that has passed since
 * is not set again; the line goes back to having none.
 */
export function scratchUndoOps(op, before, now = Date.now()) {
  if (op?.op !== "scratch") return null;
  const was = (id) => (before ?? []).find((l) => l.id === id);
  switch (op.do) {
    case "clear":
      return scratchEditOps("unclear", { ids: op.ids }, now);
    case "unclear":
      return scratchEditOps("clear", { ids: op.ids }, now);
    case "keep":
      return scratchEditOps("keep", { ids: op.ids, value: !op.value }, now);
    case "time": {
      const line = was(op.id);
      if (!line) return null;
      const at = line.returnAt > now ? line.returnAt : null;
      return at === op.at ? null : scratchEditOps("time", { id: op.id, at }, now);
    }
    case "edit": {
      const line = was(op.id);
      return line && line.text !== op.text ? scratchEditOps("edit", { id: op.id, text: line.text }, now) : null;
    }
    default:
      return null;
  }
}

/** ScratchRules.expiresAt: seven days from [from], or a day past a time that falls after that. */
function scratchExpiry(from, returnAt) {
  const usual = from + SCRATCH_LIFETIME_MS;
  return returnAt != null && returnAt >= usual ? returnAt + DAY_MS : usual;
}

/**
 * The phone's lines with the page's own changes shown on top, as the phone
 * will apply them, oldest change first. [changes] are { key, op, before,
 * pending }: before is the lines the op named as they were, which a line put
 * back (unclear) comes back from. A line a pending change touched carries that
 * change's key as `pending`, so the page can say it is waiting. Lines are
 * copied, never changed in place.
 */
export function overlayScratch(lines, changes, now) {
  if (!Array.isArray(lines)) return lines;
  let out = lines.map((l) => ({ ...l }));
  for (const { key, op, before, pending } of changes ?? []) {
    if (op?.op !== "scratch" || !op.do) continue;
    const ids = new Set(Number.isSafeInteger(op.id) ? [op.id] : op.ids ?? []);
    if (op.do === "clear" || op.do === "convert" || op.do === "todo" || op.do === "merge") {
      out = out.filter((l) => !ids.has(l.id));
      continue;
    }
    if (op.do === "unclear") {
      // ScratchRules.putBack: a time gone by is dropped, and a line whose
      // days ran out while cleared has seven again.
      for (const was of before ?? []) {
        if (!ids.has(was.id) || out.some((l) => l.id === was.id)) continue;
        const returnAt = was.returnAt > now ? was.returnAt : null;
        const gone = !was.kept && was.expiresAt <= now;
        const back = { ...was, returnAt, expiresAt: gone ? scratchExpiry(now, returnAt) : was.expiresAt };
        delete back.pending;
        if (pending) back.pending = key;
        out.push(back);
      }
      continue;
    }
    for (const l of out) {
      if (!ids.has(l.id)) continue;
      if (op.do === "edit") l.text = op.text;
      if (op.do === "keep") {
        // ScratchRules.expiresAtUnkept: let go of, an old line has seven days again.
        if (!op.value && l.kept && l.expiresAt <= now) l.expiresAt = scratchExpiry(now, l.returnAt);
        l.kept = op.value;
      }
      if (op.do === "time") {
        // ScratchSnooze.expiresAt: a time past the line's end keeps it a day beyond.
        if (op.at !== null && !l.kept && op.at >= l.expiresAt) l.expiresAt = op.at + DAY_MS;
        l.returnAt = op.at;
      }
      if (pending) l.pending = key;
    }
  }
  return out;
}

/** Whether [line] is under [filter], one of SCRATCH_FILTERS: Timed has a time, Kept is kept. */
export function scratchFilterMatches(line, filter) {
  if (filter === "TIMED") return line.returnAt != null;
  if (filter === "KEPT") return !!line.kept;
  return true;
}

/** How many of [lines] each chip holds, and whether the chips show at all. */
export function scratchFilterCounts(lines) {
  const counts = Object.fromEntries(SCRATCH_FILTERS.map((f) => [f.id, lines.filter((l) => scratchFilterMatches(l, f.id)).length]));
  return { counts, shown: counts.TIMED > 0 || counts.KEPT > 0 };
}

/**
 * The first web address in a line's words, or null. Only http and https: a
 * line is the phone's, and a link the page opens is never javascript: or
 * file:. Punctuation that ends a sentence is not part of it.
 */
export function scratchLink(text) {
  for (const m of String(text ?? "").matchAll(/\bhttps?:\/\/[^\s<>"]+/gi)) {
    const candidate = m[0].replace(/[.,;:!?'")\]]+$/, "");
    try {
      const url = new URL(candidate);
      if ((url.protocol === "http:" || url.protocol === "https:") && url.host) return candidate;
    } catch (e) {
      // Not an address after all: look on.
    }
  }
  return null;
}

// --- For you -----------------------------------------------------------------
//
// The phone's For you tab, the blocks of it the page has, in its order:
// reminders missed or due today (its Reminders block, read from the Reminders
// shelf, ReminderShelf.kt), Scratch lines coming back today (ScratchToday.kt),
// and the open to-dos of each checklist shown there (ForYouTodos.kt).

/** ForYouTodos.ROW_LIMIT: a checklist's rows before See all takes over. */
export const FORYOU_ROW_LIMIT = 5;

/** ScratchToday.MAX. */
export const SCRATCH_TODAY_MAX = 5;

/** The start of the day after [now]'s, here. */
function tomorrowStart(now) {
  const d = dayStart(now);
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

/**
 * ForYouTodos.isToDoName: "To-do", "todo" and "To do" alike, letters and
 * digits only (Kotlin's isLetterOrDigit: any letter, any decimal digit), any case.
 */
export function isToDoName(name) {
  return String(name ?? "").toLowerCase().replace(/[^\p{L}\p{Nd}]/gu, "") === "todo";
}

/**
 * The Reminders block (arrangeReminderShelf's missed + today): each capture
 * once, under its soonest open reminder ([dueOf]: to come, or gone off and not
 * yet Done), when that falls today or on a day gone; soonest first, so the
 * missed ones lead. Private ones never (the shelf leaves them out), archived
 * ones too (an archived capture's reminder still rings); none sent from here
 * and not yet on the phone. Each is { capture, due, missed }.
 */
export function forYouReminders(captures, now) {
  const end = tomorrowStart(now);
  const out = [];
  for (const c of captures) {
    if (c.private || c.sent) continue;
    const due = dueOf(c);
    if (due && due.at < end) out.push({ capture: c, due, missed: isMissed(due.at, now) });
  }
  return out.sort((a, b) => a.due.at - b.due.at);
}

/**
 * ScratchToday.pick: the live lines whose time falls on today's date, a time
 * already past today included, soonest first (the id settling a tie), at most
 * SCRATCH_TODAY_MAX.
 */
export function scratchToday(lines, now) {
  const start = dayStart(now).getTime();
  const end = tomorrowStart(now);
  return liveScratch(lines, now)
    .filter((l) => l.returnAt != null && l.returnAt >= start && l.returnAt < end)
    .sort((a, b) => a.returnAt - b.returnAt || a.id - b.id)
    .slice(0, SCRATCH_TODAY_MAX);
}

/**
 * The checklists For you shows, by the page's spelling of their names. The
 * phone's own choice when it has said (data.foryou.lists, in its order; a
 * name the page has nothing in is left out), else ForYouTodos.defaultIds: the
 * checklists whose name isToDoName accepts, by name. A checklist is a
 * collection the phone says is one, or with anything in it ever ticked.
 */
export function forYouListNames(data) {
  const names = new Map();
  const checklists = new Set();
  for (const c of data.captures) {
    if (c.private) continue;
    for (const m of c.collections) {
      const key = m.name.toLowerCase();
      if (!names.has(key)) names.set(key, m.name);
      if (m.checklist || m.checked) checklists.add(key);
    }
  }
  const chosen = data.foryou?.lists;
  if (Array.isArray(chosen)) return chosen.map((n) => names.get(String(n).toLowerCase())).filter(Boolean);
  return [...checklists].map((key) => names.get(key)).filter(isToDoName)
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/**
 * The phone's To-do list, for putting captures on it: a collection whose name
 * isToDoName accepts and that is a checklist, as { name }, or null when the
 * page knows of none. A plain one is not it, on the phone either (ToDoList).
 * Its names come from the captures'
 * collections and from the checklists For you shows (data.foryou.lists), there
 * even with nothing in them. None is made up: the phone makes a name it has
 * not got a plain collection (DesktopChanges' addToCollection).
 */
export function todoList(data) {
  const found = new Map();
  const note = (name, checklist) => {
    if (typeof name !== "string" || !name.trim() || !isToDoName(name)) return;
    const key = name.toLowerCase();
    const was = found.get(key);
    found.set(key, { name: was?.name ?? name, checklist: !!(was?.checklist || checklist) });
  };
  for (const c of data?.captures ?? []) for (const m of c.collections ?? []) note(m.name, m.checklist || m.checked);
  for (const name of Array.isArray(data?.foryou?.lists) ? data.foryou.lists : []) note(name, true);
  const list = [...found.values()]
    .filter((l) => l.checklist)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))[0];
  return list ? { name: list.name } : null;
}

/** [c]'s place in the collection named [name], in any case, as the phone matches it. */
const placeIn = (c, name) => c.collections.find((m) => m.name.toLowerCase() === name.toLowerCase());

/** Whether [c] is still to do on the list named [name]: on it, and not ticked off. */
export function isToDo(c, name) {
  const place = placeIn(c, name);
  return !!place && !place.checked;
}

/**
 * To-do for [list]: when every one is still to do on the list named [name],
 * each is taken off; otherwise those not on it are added, as Pin does for
 * several, and one ticked off is unticked, being wanted again.
 * { add, opsFor(c) }, opsFor null for one already as it would be.
 */
export function todoToggle(list, name) {
  const add = !list.every((c) => isToDo(c, name));
  return {
    add,
    opsFor: (c) => {
      if (isToDo(c, name) === add) return null;
      return add && placeIn(c, name) ? [{ op: "check", name, value: false }] : [{ op: "collection", name, add }];
    },
  };
}

/**
 * One checklist's block (ForYouTodos.block): its open rows in the order its
 * page lists them ([checklistLayout], newest first going in, as the page's own
 * default), Today, Upcoming and Anytime, each with its lists above its items;
 * a list only while it has a line left to tick. Private ones never, nor one
 * sent from here and not yet on the phone. { name, left, rows }, every open
 * row in rows; left counts them all.
 */
export function forYouTodos(data, name, now, linesOf) {
  const key = name.toLowerCase();
  const here = (c) => c.collections.find((m) => m.name.toLowerCase() === key);
  const members = sortCaptures(data.captures.filter((c) => !c.private && !c.sent && here(c)), "newest");
  const page = checklistLayout(members, name, now);
  const open = (page.doneFrom < 0 ? page.list : page.list.slice(0, page.doneFrom))
    .filter((c) => !here(c).list || linesOf(c).some((l) => !l.checked));
  return { name, left: open.length, rows: open };
}

/**
 * For you as the page shows it: { count, reminders, missed, scratch, lists }.
 * Scratch only for a phone that sends its lines. A block with nothing in it is
 * left out. [query] narrows the rows each block shows, as each row's own
 * place searches; a checklist then shows at most FORYOU_ROW_LIMIT. The count
 * (the sidebar's) is never narrowed: reminders and Scratch lines shown, and
 * every to-do left.
 */
export function forYou(data, now, linesOf = () => [], query = "") {
  const reminders = forYouReminders(data.captures, now);
  const scratch = Array.isArray(data.scratch) ? scratchToday(data.scratch, now) : [];
  const lists = forYouListNames(data).map((name) => forYouTodos(data, name, now, linesOf)).filter((b) => b.left > 0);
  const count = reminders.length + scratch.length + lists.reduce((n, b) => n + b.left, 0);
  const shownReminders = reminders.filter((r) => matchesWords(r.capture, query));
  return {
    count,
    reminders: shownReminders,
    // The block's line, as the phone has it: "Missed and due today", or "Due today".
    missed: shownReminders.some((r) => r.missed),
    scratch: scratch.filter((l) => scratchMatches(l.text, query)),
    lists: lists
      .map((b) => ({ ...b, rows: b.rows.filter((c) => matchesWords(c, query)).slice(0, FORYOU_ROW_LIMIT) }))
      .filter((b) => b.rows.length),
  };
}

// --- For you's reminders, changed from here ------------------------------------
//
// A phone whose `foryou` says `edits` takes Done and Snooze of a capture's
// reminder, named by its time, in a capture's change ({op: "done", at},
// {op: "snooze", at, to}), and their Undo ({op: "reopen", undo: the change's
// id}), as the check op's Undo names its change.

/** ReminderSnooze's choices, as the phone's menu words them. Pick a time is the page's time form. */
export const SNOOZE_CHOICES = [
  { id: "hour", label: "In 1 hour" },
  { id: "morning", label: "Tomorrow morning" },
];

/** ReminderSnooze.triggerAt: an hour from [now], or nine in the morning of the next calendar day, even early today. */
export function snoozeTime(choice, now) {
  if (choice === "hour") return now + 3_600_000;
  const d = dayStart(now);
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d.getTime();
}

/**
 * The op for Done ("done", { at }) or Snooze ("snooze", { at, to }) of the
 * reminder at [at], or null when there is none to send: a time is a whole
 * number, and a snooze goes to a time to come.
 */
export function reminderOp(what, { at, to } = {}, now = Date.now()) {
  if (!Number.isSafeInteger(at)) return null;
  if (what === "done") return { op: "done", at };
  if (what === "snooze" && Number.isSafeInteger(to) && to > now && to !== at) return { op: "snooze", at, to };
  return null;
}

/** The Undo of a done or a snooze sent in the change [changeId]: that change, named. */
export function reminderUndo(changeId) {
  return changeId ? { op: "reopen", undo: changeId } : null;
}

/**
 * [c]'s reminders once [op] (done or snooze) is applied, as the phone will
 * send them, as new lists: { reminders, fired }. Done takes the one at its
 * time away (a repeating one's next comes from the phone); Snooze moves it to
 * come at its new time, its repeat kept. Applied again to a copy the phone
 * already changed, it changes nothing more.
 */
export function afterReminderOp(c, op) {
  const all = [...(c.reminders ?? []), ...(c.fired ?? [])];
  let reminders = (c.reminders ?? []).filter((r) => r.at !== op.at);
  const fired = (c.fired ?? []).filter((r) => r.at !== op.at);
  if (op.op === "snooze") {
    const was = all.find((r) => r.at === op.at);
    if (was) {
      reminders = reminders.filter((r) => r.at !== op.to).concat({ at: op.to, repeat: was.repeat ?? null }).sort((a, b) => a.at - b.at);
    }
  }
  return { reminders, fired };
}

/**
 * The version a person sees for a release number: its tens and ones after
 * "1.", so release 92 reads v1.9.2 and release 105 reads v1.10.5. The plain
 * number stays what the address, releases.json and the tools use.
 */
export function versionOf(release) {
  const n = Number(release);
  return `v1.${Math.floor(n / 10)}.${n % 10}`;
}

export function sameView(a, b) {
  return a.kind === b.kind && a.name === b.name && a.type === b.type && a.source === b.source;
}

export function viewTitle(view, data) {
  switch (view.kind) {
    case "collection":
    case "smart":
      return view.name;
    case "type":
      return typeLabel(view.type);
    case "source":
      return sourceLabel(view.source);
    default:
      return PLACES.find((p) => p.id === view.kind)?.label ?? "Captures";
  }
}
