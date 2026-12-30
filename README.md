# Wolfx | Gaming analytics

A read-only, single-page dashboard for Hamza's four gaming accounts. **The included numbers, daily history and video titles are fictional preview data.** They are not a report on the accounts. The page reads one file: `data/analytics.json`. There is no tracking script, social-media API, login or collector in this package.

## Preview and deploy

1. Extract the ZIP. In a terminal, open the directory containing `index.html`.
2. On Windows with Python installed, run `py -m http.server 8000 --bind 127.0.0.1`. On macOS/Linux use `python3 -m http.server 8000 --bind 127.0.0.1`.
3. Open `http://127.0.0.1:8000/`. Stop the local server with Ctrl+C. Opening the HTML by double-clicking may block the JSON request; use HTTP instead.

For production, copy the static page, its assets and the **data/** folder to the same directory on Muse's HTTPS server. Preserve their relative paths; this also works in a subdirectory. Set the site's directory index to `index.html`. No npm, bundler, database or browser API keys are needed. The dashboard is view-only, not an access-control layer: anyone allowed to read the hosting directory can fetch the JSON. Do not include credentials or other private data in it.

## Hourly handoff for Muse

Your server-side collector obtains data from accounts it is authorized to access and writes a complete UTF-8 JSON snapshot to `data/analytics.json`. It must run independently of the browser; the UI does not collect anything when it is open or closed. Write a temporary file **on the same filesystem**, validate it, then rename/replace the target atomically. On collection failure, keep the last good snapshot. Never advance `updated_at` for an unchanged, failed collection. Serve the endpoint as `application/json; charset=utf-8`, with `Cache-Control: no-cache, must-revalidate` or `no-store`; do not put a long CDN TTL on it.

The open page loads the file on startup and checks it again at the next clock hour. An overdue check can catch up when the tab becomes active again; a manual refresh requests the same file. “Last updated” comes from the snapshot, **not** the viewer's refresh time. If a refresh fails after a successful load, the existing view stays visible as the last good snapshot in that tab. No sample numbers substitute for a broken or empty live feed. For production, replace the example payload and **omit `dataset_mode`**. No HTML edits are required.

## JSON contract

The included JSON is a working example containing all four accounts, 30 date buckets and 16 illustrative videos. All additional metadata is optional; only the following data file is read.

| Top-level key | Meaning |
| --- | --- |
| `updated_at` | Snapshot time as an ISO 8601 timestamp with an explicit offset or `Z`; e.g. `2026-12-30T13:00:00+05:00`. |
| `platforms` | Object keyed by `tiktok`, `instagram`, `facebook`, `youtube`. The four account records are independent. |
| `videos` | Array of video records, one per platform publication. Use `[]` if none. |
| `daily_views` | Array of daily view records. Use one record per calendar date. |
| `dataset_mode` | Optional presentation marker: `"sample"` labels fictional preview data. Omit it for real data; it is not required by the base contract. |

**Account record:** `handle` (display string); `followers` (current followers, or YouTube subscribers); `views_24h`, `views_7d`, `views_30d`; `likes_7d` and optional `likes_30d`. Counters are nonnegative JSON integers, not formatted strings. Use `null` when a metric isn't supplied. Use numeric `0` only for a measured zero. The intended account identity for each key is:

| Key | Account |
| --- | --- |
| `tiktok` | Wolfx · `@tisii_gaming` |
| `instagram` | Wolfx · `@wolfxgamingxd` |
| `facebook` | `Tisii Gaming` profile |
| `youtube` | Wolfx · `@Wolfx-gaming-q8h` |

**Video record:** `platform` (one of the four lowercase keys), `title`, `url`, `published_at`, `views`, `likes`, `comments`. Use ISO 8601 timestamps with an explicit offset or `Z` for publish times. Supply an absolute HTTP(S) URL or `null`; the sample does not invent posts or link to unrelated videos. Video counts are per-post snapshot counters, not new counts within a rolling window. The videos array can be shorter than the full catalogue; do not derive account totals from it.

**Daily record:** `date` (real calendar date, `YYYY-MM-DD`) and `tiktok`, `instagram`, `facebook`, `youtube` (view counts for that date or `null`). Use Pakistan time (PKT, UTC+05:00) consistently for reporting buckets. The 30-day plot ends at the snapshot's PKT calendar date, or the latest valid daily date if no usable snapshot timestamp is present. A day or a platform may be missing; that means unavailable, not zero. The most recent day can be partial.

**Period semantics:** `views_24h` is the preceding rolling 24 hours, not views since midnight. `views_7d` and `views_30d` are source-reported totals for their respective windows. Likes in either time range are likes gained in that period when known. Daily buckets or delayed platform reports need not reproduce a rolling total exactly. For an easy preview cross-check, this sample sums its last seven and thirty daily buckets for the corresponding views figures.

**Combined metrics:** Sum the known values only. Partial coverage does not mean that unreported platforms contributed zero. If none of the four platforms reports a field, display **—**, not 0. Combined followers/subscribers and views are platform counts, not unique people across accounts; a person may follow or view on multiple platforms. Definitions of a view, reporting cutoffs, and delays can differ by service.
