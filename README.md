# Contraction timer

A simple, offline contraction timer for labour. Tap one big button when a
contraction starts and again when it fades. The app shows how long contractions
last and how far apart they are, and tells you when the **5-1-1** pattern has
held for an hour (you can switch to 4-1-1 or 3-1-1). That pattern is a common
sign that active labour has started.

It's a timer, not medical advice: always follow your midwife's or doctor's guidance.

## Using it

- **Start / Stop**: one large button. The Space bar also works on a computer.
- **Status card**: says whether you're at 5-1-1 yet. If not, it says why
  (too far apart, or too short). When the pattern is holding, a progress
  bar counts up to the full hour.
- **Strength**: after each contraction you can mark it as mild, moderate or
  strong. This is optional.
- **History**: tap any row to fix the start time or how long it lasted
  (minutes and seconds), add a note or delete it. Use **Add a missed one** if you forgot to time a contraction.
- **Undo**: reverses the last action, including **Start over**.
- **Copy summary for midwife**: puts a short plain-text summary on the
  clipboard, ready to read out over the phone or paste.
- **Export CSV**: downloads the full log.

## Built to be reliable

- **Nothing is lost.** Every tap is saved straight away. Times are stored as
  real timestamps, so the timer stays correct if you lock the phone, switch
  apps, close the tab or the browser restarts.
- **Works offline.** A service worker caches the app on your first visit, so it
  opens with no signal.
- **Guards against slips.** A second tap within 0.7 s is ignored. A
  contraction under 5 seconds triggers a warning with an Undo button. A timer
  left running for over 3 minutes offers to stop it or set the real end time.
  Edits that make no sense, such as an end before the start, a time in the
  future or overlapping contractions, are rejected with a clear message.
- **Keeps the screen on** while the app is open, where the browser allows it.
- **Multiple tabs** stay in step with each other.
- When it runs as a Claude artifact, contractions are also backed up to the
  viewer's private storage there, so other devices signed in to the same account
  see them too.

### How 5-1-1 is judged

"Apart" is measured from the start of one contraction to the start of the
next. The rule is met when, over the last hour, the average gap is no more than
5 minutes and the average length is at least 1 minute, and that pattern has
held without a long break for 60 minutes. There is a small tolerance for
tapping latency: 15 seconds over the gap and 5 seconds under the minute. If no
contraction comes for more than two gaps, the status changes to "spaced out".

## Install on a phone

Host the folder on any static host (GitHub Pages, Netlify and so on). Open it in
Safari or Chrome, then choose **Add to Home Screen**. It opens full screen and
works offline.

To run it locally:

```sh
npm start        # serves on http://localhost:8000
npm test         # unit tests for the timing logic (Node 20+)
```

No build step and no dependencies.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | Page and styles |
| `js/labour.js` | Pure timing logic: intervals, averages, rule check, summary, CSV |
| `js/store.js` | localStorage persistence and merging by most recent edit |
| `js/sync.js` | Optional backup when running as a Claude artifact |
| `js/app.js` | User interface |
| `sw.js`, `manifest.webmanifest`, `icon*` | Offline support and install |
| `tests/` | `node --test` unit tests |

When you change any file, bump `VERSION` in `sw.js` so installed copies update.
