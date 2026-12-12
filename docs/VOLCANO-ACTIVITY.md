# Refreshed USGS volcano status

## Follow a report on Earth

Choose **Locate on Earth** in a USGS status or Smithsonian weekly report. Tap the label on the globe to reopen it. The USGS label shows the date of the successful check in UTC, then the ground alert and aviation code in that order. The weekly label shows the individual report’s publication date. Open the report to check the full notice and source dates.

The raised, rotating rim and pulse highlight fresh records. Their size, movement and brightness have no physical units. They do not indicate eruption intensity or an affected area. Historical, reduced-motion and scientific views use static symbols. An old weekly publication remains static even after a successful download.

At launch, wake and reconnect, enabled layers read the latest saved checks. The host can request another check after 15 minutes for USGS or two hours for Smithsonian, or retry a failed check. Paired viewers only read saved results. An unchanged source keeps the current selection. When the source snapshot changes, select the report again to review the new evidence.

## NASA EONET

**Layers → NASA volcano events** reads the [NASA EONET open volcano feed](https://eonet.gsfc.nasa.gov/api/v3/events?category=volcanoes&status=open). The [event definitions](https://eonet.gsfc.nasa.gov/docs/v3) distinguish an event's closing date from its dated locations. Open entries may be old. A point date can have day-level precision even when the response supplies a midnight UTC timestamp. No eruption duration, current alert level or seismic cause is inferred.

The host checks at startup when due and every two hours. Owners can request another check after 30 seconds. The local archive stores the original JSON by SHA-256 and records each successful or failed check separately. **Original NASA JSON** downloads the complete saved response, independent of the search and date filters. A failed check leaves the last good snapshot available. Replay selects only snapshots received by the cutoff. The map uses the latest valid point dated on or before each receipt. Records without an eligible point are counted separately.

Violet markers use the last 30 days by default. The date filter can also show nine days, one year or all open entries. A pulse indicates a point dated within nine days while the feed is live and the last check succeeded within four hours. Errors, historical views, reduced motion and scientific presentation suppress animation. These are application settings. The NASA layer is independent of Smithsonian publication age and USGS ground alerts.

**Explore 3D terrain** uses the selected coordinates and holds the source record fixed. **Replay** steps through nearby earthquake times in the current cut, with simultaneous entries grouped together. These are catalog times, independent of when each entry arrived. The terrain sweep, a change of cut or **Reset** restores the complete visible subset. The time slider works without automatic movement in scientific and reduced-motion views. Proximity alone cannot establish a volcanic origin.

## Activity history

Open **Activity history** from the volcano directory or a source detail panel. The list combines USGS status checks, Smithsonian weekly reports and NASA locations by exact Global Volcanism Program number. A NASA record must link to a single unambiguous GVP number to join that site's history. Without a GVP number, USGS history uses the observatory code and NASA history uses the exact EONET event ID. Similar names and nearby locations never establish a match.

**NASA locations** shows the first saved appearance of each open event and changes in its eligible point or source details. SeismoSphere rechecks the geometry against each receipt time even when the JSON is unchanged. A repeated check with the same eligible record adds no frame. If an event disappears from a successful snapshot and returns, its return is retained. Failed checks leave continuity intact. The point date describes the location. The receipt time determines what can appear in replay.

**Status changes** shows differences between observations in the ground alert, aviation color or both. The first saved observation provides a baseline. Updated notices with unchanged status appear in **All**. Repeated identical checks are omitted. Returning to an earlier status produces a new entry. **Weekly reports** preserves revisions and excludes reports that had not been published by the check time.

Expand an entry to download the archived source. **Replay on Earth** opens that entry paused. When two or more mapped observations are available, **Play** starts with the oldest record in the selected filter. Drag the colored slider to jump to a record, or use the arrows to move one saved observation at a time. Pause during a load to stop after the requested frame. **Restart** returns to the first observation. Use **Go live** to leave replay.

Each frame uses the time of the local check, which can be later than the source publication. Earth loads strict earthquake observation history at that instant. The replay waits 3.5 seconds after each frame loads. The spacing between frames has no physical meaning. Reports without coordinates and observations whose publication dates are later than their receipt times are excluded from playback. Gaps in local polling and absence from a weekly report cannot establish inactivity.

The white ring marks the saved location. USGS triangles use the aviation color, with a separate ground alert in the inspector. Weekly reports have a teal triangle and retain the source category and period. NASA locations use violet. The selection stays visible when a layer filter would hide the underlying volcano. These symbols do not model lava flow or plume height.

**3D depths** opens the outlined 104 km square. The terrain comes from ETOPO 2022. The earthquake catalog retains the replay cutoff and active filters. Nearby earthquakes alone do not establish a volcanic cause.

![Mobile replay of a saved USGS status change at Kilauea](images/volcano-replay-mobile.png)

**Layers → Volcano activity** displays the official U.S. Volcano Hazards Program status feed. The app checks it on startup when due and every 15 minutes while running. The inspector shows the latest successful check, source notice publication, original date strings, ground alert and aviation code separately. A manual check is available, with a 30-second minimum between attempts. The last valid snapshot remains available after a failed request and is marked stale after 30 minutes without a successful check.

The initial actual feed contains 161 U.S. volcanoes. Four match elevated ground or aviation status: Great Sitkin and Kilauea are WATCH/ORANGE; Shishaldin and Ahyi Seamount are ADVISORY/YELLOW. These are values in the saved September 13, 2026 snapshot, not timeless status assertions. The source may change on subsequent polls.

Search, elevated/all/unassigned filters, source inspection, mouse/touch selection, source downloads and both AI backends are implemented. Triangles use the aviation color, with white for the selected volcano. Ground alerts remain explicit text because the two classifications may differ. Symbols follow terrain displacement and cutaway clipping. Publication and recording evidence include the exact displayed source records and successful-check timestamp. A source refresh changes the recording context and ends the clip while preserving the earlier evidence.

## Source and meaning

- [USGS Volcano API documentation](https://volcanoes.usgs.gov/vsc/api/volcanoApi/).
- [Original status GeoJSON endpoint](https://volcanoes.usgs.gov/vsc/api/volcanoApi/geojson).
- [Official ground-alert and aviation-code definitions](https://www.usgs.gov/programs/VHP/volcanic-alert-levels-characterize-conditions-us-volcanoes).

The API covers U.S. volcanoes, including some with insufficient monitoring information. UNASSIGNED does not mean normal, inactive or safe. NVEWS threat is a long-term threat classification, distinct from current activity. Notice synopses are attributed USGS source text; they are not forecasts by SeismoSphere. A notice's relative terms such as “today” refer to its publication context, not the application's retrieval time. A successful poll does not establish that a new notice has been issued or that the source describes every current condition.

USGS volcano codes are the stable identities in this feed. Folsoms Bluff (`ak102`) has no supplied Smithsonian number; it is retained with a missing number, not dropped or given an invented association. A timezone-qualified date can be extracted from a notice identifier. The API's separate `alertDate` and `colorDate` strings lack time zones and are preserved verbatim without guessed UTC conversion. Absent notice text, dates and long-term threat values remain missing.

This layer is separate from the [pinned Smithsonian Holocene reference](VOLCANOES.md) and the now-integrated [global weekly report feed](WEEKLY-VOLCANOES.md). The U.S. status layer must not be described as comprehensive global activity. The separate weekly inspector preserves its source publication dates and explicitly marks older reports; reporting categories are not USGS status codes.

## Persistence and historical isolation

The native SQLite tables `volcano_status_records` and `volcano_status_checks` preserve source bodies and successful polls with update/delete rejection triggers. A record identity hashes the source text plus parser version. Unchanged responses reuse their first source receipt and add a successful-check record; changed responses create new immutable records. Failed requests update the live connection state without replacing a good snapshot. Raw GeoJSON and saved receipts are downloadable.

Historical Earth selects the most recent successful check at or before its cutoff. Before the first receipt, no activity markers or source explanations are available. Future hypotheses do not display current volcano status. Delayed AI responses are withheld after an incompatible cutoff or source change. Server-side AI requests reject mixed evidence, unknown volcano codes, missing source identities, unsupported modes, and later receipts/notices. The models receive readable ISO UTC receipt/check times, explicit missing fields, the dated synopsis and coverage limitations.

Initial saved source:

- Record: `6332e898fe4667578dffef24472a7d58f62b9b534b38fc97f2c04cb1a30e6d0b`.
- Original SHA-256: `05cef0b7d9f3213577ef1879e0bd6951d531391177941fc854b425e913ff3b75`.
- Original length: 116,598 bytes.
- First receipt: `2026-09-13T15:04:21.934Z`.
- A second actual check at `2026-09-13T15:11:10.968Z` reused that same source record.

## Verification and limits

The complete suite passed 64 tests. Focused tests preserve missing identifiers, independent alert systems and timezone-qualified notice dates; reject duplicate or invalid observations; preserve historical snapshots after changes/failures; and reject SQL rewrites. The shared source downloader supports cancellation without adding a package dependency. Record reads also compare normalized values against the retained raw source; controlled corruption is rejected. A clean restart preserved both successful checks, the original receipt and the valid unchanged 282-record forecast ledger. The existing static-volcano workflow passed again in eight fresh browser contexts.

`scripts/volcano-activity-check.mjs` passed eight fresh Chrome/WebKit desktop, phone and landscape contexts. It exercises filters, Folsoms Bluff's missing number, actual mouse/touch selection, source download hashes, cutaway clipping, matching figure evidence and withholding a controlled delayed response after switching to 2011. A real refresh ended a Chrome recording while preserving its original source/check evidence. Controlled mobile failure and staleness checks retain the earlier data, enable retry, show the stale label and clear selections after an empty search.

`scripts/volcano-activity-ai-check.mjs` uses the actual UI and local Qwen plus ChatGPT-authenticated Astra. Both retain WATCH/ORANGE for the saved Kilauea notice and UNASSIGNED/UNASSIGNED for Folsoms Bluff. Their source dates are separate from retrieval dates. Invalid HTTP contexts are rejected. This verification does not make AI explanations independently authoritative.

No waveform analysis, magma geometry, causal earthquake association or forecast-engine factor is inferred from these statuses. Continuous observatory telemetry, physical-phone acceptance and the rest of the full project brief remain open.

## Globe activity animation

USGS status and Smithsonian weekly-report layers now load and show automatically. Fresh elevated USGS ground or aviation status receives a four-second expanding attention ring using the supplied aviation color; weekly-report markers use teal without a severity scale. Separate animation controls preserve static triangles. Pulses stop for stale/failed checks, old or undated weekly publications, historical/future cutoffs, scientific mode and reduced-motion presentation. These are symbolic source-status animations, not simulated lava flows, ash heights, eruption rates or ground motion. Alert status alone cannot establish an eruption is occurring; see https://www.usgs.gov/programs/VHP/alert-level-system.

Figure evidence records animation policy and source freshness. Changing animation settings also changes recording context. Five focused policy/source tests and desktop/phone browser checks passed, covering actual fresh USGS data, motion, toggles, reduced motion, stale static markers and the retained old weekly publication. Source values and dates remain unchanged.
