# Captry Desktop

The source of [captry.app/desktop](https://captry.app/desktop/), the web page that
pairs with the [Captry](https://captry.app/) Android app to read, search and send
captures from a computer.

It is published so anyone can check that the page captry.app serves them is this
code, byte for byte. The page decrypts your library in the browser, so it is the one
place where Captry's "we can't read your data" depends on code you run; this
repository is how that code can be read and checked.

## What is here

| Path | What it is |
| --- | --- |
| `desktop/` | The page exactly as deployed to captry.app/desktop/ |
| `desktop/releases.json` | The SHA-256 of every release, newest first |
| `_headers` | The site's HTTP headers, including the page's Content Security Policy |
| `verify.mjs` | Checks this source and the live site against `releases.json` |
| `.github/workflows/verify.yml` | Runs `verify.mjs` every hour, in public |

Each release is one commit, made when it is deployed. The history is the record,
and the account that owns this repository could rewrite it; with branch
protection on `main`, it would have to turn that off first. A rewrite does not
reach copies made before it: any clone or fork still has the old history, and
comparing them shows a release that was changed or removed.

## Check the live page

With Node 18 or later, nothing to install:

```
node verify.mjs
```

It checks that the source here is the newest release, that the live page is the
newest release (or the one before it, for 6 hours after the newest was sealed;
for releases that record only a date, until the end of the day after it), that
its headers are the ones its release records from `_headers`, with no other
header but those the host puts on every answer, and that every script the page
loads, and its manifest, match their pins. The `NEL` and `Report-To` headers
Cloudflare adds, so a browser that fails to reach the site can tell Cloudflare,
are let through only when they report to Cloudflare's own address. It also
checks that the site's other pages, and a page that does not exist, run no
script at all.

It also runs by itself: every hour, [a GitHub Actions check](../../actions/workflows/verify.yml)
does the same from GitHub's machines, and every run is public. If the page stops
matching, it opens an issue here, and closes it once the page matches again.

Or by hand: `curl -s https://captry.app/desktop/ | shasum -a 256` prints the same
hash as the newest `index` in `desktop/releases.json`. That one hash covers the
whole page: `index.html` pins every script it loads by its SHA-384, and the
browser refuses a script that doesn't match.

## What the check can't tell you

- It shows what was served to the machine that ran it, when it ran: GitHub's
  machines once an hour, or yours. Not what any one visitor was served. A host
  could serve something else to a visitor it singled out, and the right page to
  everyone checking. To check what you are served, run `node verify.mjs` or the
  `curl` line above from your own network.
- The site's other pages share the page's storage in the browser, where its key
  is kept. They are checked only for carrying no script, not for what they say.

## How the page protects your data

- Pairing exchanges keys with the phone (ECDH P-256), mixed with a secret the
  page shows as a QR code and never sends, so no one in between can join.
- Everything the page sends is sealed with AES-256-GCM before it leaves, and
  padded so its exact size does not show. The relay at api.captry.app holds only
  ciphertext, for at most 14 days.
- The key is kept in the browser as a non-extractable key, which no script can
  read back out.
- The Content Security Policy lets the page load scripts only from captry.app,
  pinned by hash, and talk only to api.captry.app.

The full account is in the [privacy policy](https://captry.app/privacy/).

## Keeping the check on

GitHub turns off a scheduled workflow in a public repository after 60 days with
no activity there. A release is activity; after a quieter spell, the owner turns
the check back on under Actions, and the gap shows in its list of runs.

## Reporting a problem

Security or privacy issues: support@captry.app.

The code is published to be read and checked. All rights reserved.
