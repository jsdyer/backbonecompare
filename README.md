# Backbone Compare

Compare the public evidence for two networks: observed BGP neighbours, listed Internet exchanges and listed facilities.

**Use it:** https://coolcode.ca/backbonecompare/ · **Source:** https://github.com/jsdyer/backbonecompare

<!-- coolcode:guide -->
Start with TELUS and Rogers in Toronto. Select TorIX to see the address families each provider lists there. Follow another provider to change one side of the diagram, or open IX Ledger for historical membership. Switch to facilities to compare buildings, or neighbours to see which network numbers appear beside each provider in routing announcements. Each line represents a public record. Shared listings alone cannot tell you where a packet travelled or whether a backup line will survive an outage.
<!-- /coolcode:guide -->

The [published ISP comparisons](https://coolcode.ca/backbonecompare/records/) show shared BGP neighbours, exchanges and facilities for selected Canadian ASNs. The offline builder uses Node and the app’s comparison model to render the same evidence in HTML and generates the project sitemap. Edit the selected pairs in `scripts/build_results.mjs`. A link in each report opens the same pair in the interactive tool.

## Explore the diagram

Try [Toronto with TELUS and Rogers](https://coolcode.ca/backbonecompare/?a=852&b=812&show=exchanges&record=24#explore), [Halifax with TekSavvy and Eastlink](https://coolcode.ca/backbonecompare/?a=5645&b=11260&show=exchanges&record=906#explore), or [Hurricane Electric beside TELUS and Bell](https://coolcode.ca/backbonecompare/?a=852&b=577&show=bgp&record=6939#explore). Choose Both, A only or B only to narrow the diagram. Search by city, name or number. Shared records come first, then A only, then B only. Within each group the diagram puts records found for more other providers in the published sample first. Line length and thickness have no bandwidth meaning.

“Who else appears here?” looks through the other published captures under the same filters. Selecting a provider keeps the side with the record (A if both match) and uses the published capture for the new side. Save notes before switching pairs. The diagram uses the current pair, including imported evidence, which can have different dates. Compare the dates on both sides. If one provider lacks a PeeringDB listing, try Network neighbours. An empty or missing listing cannot establish absence.

“Link to this diagram” keeps the ASNs, evidence type, side filter, selected ID and family and uncertainty settings. It omits typed search text, notes and private evidence. The recipient sees the available data and may need to request an uncaptured pair. Links to IX Ledger use the same PeeringDB exchange ID. Its city labels come from the [December 1, 2026 directory snapshot](https://coolcode.ca/ix-ledger/data/2026-12-01.json). An exchange can span multiple sites. The diagram gives no physical route or traffic measurements.

## Use the evidence

1. Type a name or alias in either network field. Choose a suggestion, or submit a unique match directly. For ambiguous names, choose **Use as A/B** from the matching directory entries. Expand **Browse providers or search PeeringDB** for the optional public search. Search results are bounded to 25 per field; narrow a broad query. A brand may have multiple ASNs. Enter AS numbers with or without `AS`. The 12 captured networks and local provider names are starting points; arbitrary valid 32-bit ASNs can be looked up directly.
2. Each overlap bar represents the union of distinct records for one evidence type. Its lengths show the shares within that row. Select A only, Shared or B only to inspect the corresponding records. Search and pagination work over the full evidence set, including large networks.
3. Choose IPv4 or IPv6. For BGP, this requires positive `v4_peers` / `v6_peers` observation counts. For exchange listings, it requires a listed address. Facilities are independent of this filter.
4. Save a private comparison name, notes and evidence in this browser, or export it. JSON captures retain each source's observation and check dates. CSV exports both full source-record sets using the current family and uncertainty filters; it includes both networks' source records so comparisons can be independently checked. Importing or restoring does not silently replace evidence with newer results.

## What the results mean

RIPE RIS is an observation point, not a complete map of the Internet. Its `left` / `right` labels describe positions in AS paths, not commercial relationships. Its `uncertain` label identifies observations that may arise from RIS's own peering; the comparison excludes them by default. Multiple observation rows for one ASN collapse into one neighbour with retained path-position labels.

PeeringDB records are participant-maintained. Multiple LAN memberships collapse by exchange ID. Facilities match by facility ID. Shared memberships do not establish direct peering, active connectivity, common fibres or independent outage domains. Empty records mean no captured evidence. A source error is not treated as zero overlap, and failed refreshes retain prior evidence with an explicit error and original dates.

**Useful next step:** ask providers about last-mile routes, common ducts, shared facilities, upstream design and failover testing. This tool supplies questions and dated evidence, not a diversity certification.

## Sources and privacy

The daily refresh uses the [RIPE NCC AS names list](https://ftp.ripe.net/ripe/asnames/asn.txt) to label numbered rows in the existing evidence. Only matching labels are retained. PeeringDB or configured provider names take precedence. When the optional name file fails, earlier matching labels keep their own check date. Unknown names fall back to AS numbers. Labels aid reading and searching and can differ from historical names. Matching, saved evidence, shared links and raw exports retain the underlying numbers.

- RIPEstat neighbours API: `https://stat.ripe.net/data/asn-neighbours/data.json?resource=AS852`
- Semantics: https://stat.ripe.net/docs/data-api/api-endpoints/asn-neighbours.html
- PeeringDB API: `https://www.peeringdb.com/api/net?asn__in=852&depth=2&limit=1`
- API specifications: https://docs.peeringdb.com/api_specs/

`checked_at` records a successful fetch; RIPE's `query_starttime` is displayed separately as “Observed”. PeeringDB's network and membership `updated` dates describe directory edits. A newly checked source can still contain older observations. No source date is replaced with the build date.

Published defaults are fetched from this site. The Search PeeringDB button sends the entered name/alias query to PeeringDB (typing alone remains local). New ASN lookups and explicit refreshes send each ASN separately to RIPEstat and PeeringDB; those services receive normal request metadata including the visitor's IP address. Notes, pair labels and imports remain local. Save is explicit, using `coolcode:backbonecompare:pairs` in localStorage. The standard CoolCode aggregate visit counter also runs. No secret is sent to the visitor's browser.

## Optional key: exact location

In **this repository**, open **Settings → Secrets and variables → Actions → New repository secret**:

| Secret name | Value | Used by |
| --- | --- | --- |
| `PEERINGDB_API_KEY` | Your PeeringDB API key | Scheduled baseline collector only |

Direct link: https://github.com/jsdyer/backbonecompare/settings/secrets/actions

The key is optional: public GET requests work without it. It is sent as `Authorization: Api-Key ...` only to PeeringDB's official API host. The Actions workflow reads it only in the trusted main-branch source-refresh step. Never add the key to repository files, `web/`, variables exposed to the browser, generated JSON or this README. Visitor lookups use PeeringDB's public CORS-enabled API and need no login. An invalid key fails visibly; it is not silently ignored.

## Expand or customize

Edit `web/explorer-settings.mjs` to change diagram page size, add a starting example as two captured ASNs, evidence type, record ID and label, or update the city lookup from a reviewed IX Ledger snapshot. Only add exchanges that have a matching historical page. Update the source date alongside the lookup. An example appears only while both captures support it. Run the ordinary build, tests and publication steps below after edits.

Edit `config/watchlist.json`:

- `asns`: baseline ASN integers (currently TELUS, Bell, Rogers, Shaw, Eastlink, Bell Aliant, TekSavvy, SaskTel, Vidéotron, Cogeco and two Northwestel ASNs). Add another valid ASN here; no frontend enumeration or hardcoded count must change. The collector validates each returned ASN. A valid ASN may have no observed neighbours or no directory listing.
- `directory_asns`: lightweight PeeringDB name/alias entries, independent of the larger evidence baseline. Add verified ASN integers here, up to 100; returned fields are validated and contact data is excluded. Arbitrary public name search remains available without editing this list.
- `default_pair`: two distinct ASNs present in the baseline.
- `max_saved_pairs`: local saved-pair limit (default 20, bounded to 50).
- `request_timeout_seconds`: source timeout (default 75; browser bounds 15–120).
- `request_interval_seconds`: collector interval between networks, minimum 3.1 seconds to respect guest rate limits.
- `peering_api_base`: browser public API base. The collector always uses the fixed official API endpoints and never sends credentials to a configured host.

Run `python3 scripts/refresh.py`, then the checks below. All sources must pass shape, ASN and record validation before the snapshot and its status probe are replaced. A malformed or unavailable source fails the workflow and preserves the last successful deployment. The collector strips contact records, private notes and unrelated metadata; only necessary public evidence is published. The API key is never part of output.

Commit configuration, `web/data/`, code and tests. Push to main or run **Browser tool · Check and publish** manually. PRs use the committed capture offline. Main builds refresh the sources, run all checks, commit captured data and publish GitHub Pages. Pages source must be GitHub Actions. No CNAME belongs in this repository.

## Schedule and watchdog

`.github/workflows/pages.yml` collects daily at **08:53 UTC**, on main pushes and manually. `.github/workflows/schedule-guard.yml` renews only that workflow and itself. Register both with the independent CoolCode watchdog; the guard does not demonstrate data freshness.

Small probe: `https://coolcode.ca/backbonecompare/data/status.json`, fields `checked_at`, `count` and `sha256` of the network JSON. Expected cadence 24 hours; alert after 72 hours, count below 1, failed workflow or bad HTTP response. Also probe `data/networks.json` and verify source observation dates independently of collection freshness.

## Development

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
CHROMIUM_PATH=/usr/bin/google-chrome python3 tests/browser_smoke.py
```

The offline builder applies one deterministic content version to local scripts, module imports, CSS and the published capture fetch. A normal refresh therefore loads matching provider code and data instead of mixing a new page with cached modules. Captured JSON bytes and unversioned watchdog probe URLs remain unchanged.

CI uses Ubuntu 24.04's installed Google Chrome. Browser tests exercise arbitrary ASNs outside the presets, safe source text, IPv6 filtering, saved dated pairs, JSON download, partial-source failure preservation and mobile layout. Build output `dist/` is ignored. Follow `AGENTS.md` and the hub's tool lifecycle for catalogue, sitemap, Worker and watchdog integration.

## Comparing IPv4 and IPv6 evidence

The shared-family table partitions each distinct shared BGP neighbour ASN or PeeringDB exchange ID into four exclusive groups. An address family qualifies only when both networks have a positive reading for it. For BGP the reading is a positive collector peer count. For exchanges it is at least one listed address of the family for each ASN at the exchange. Two networks may list different LANs within an exchange. Missing indicators and opposite-family records share a “No common family shown” group. Facilities have no address-family test. The table always covers all families and follows the RIS-uncertain switch.

Select a positive count to inspect that group. “Share network pair and evidence settings” retains the ASN pair, section, side, address-family filters and uncertainty setting. Saved evidence, notes, names and free-text searches stay local. A recipient opening an uncaptured pair chooses Compare networks before either ASN is requested from an external service. Links reopen the available capture, so totals may change after a refresh.

The [Vidéotron and Cogeco](https://coolcode.ca/backbonecompare/records/videotron-vs-cogeco/), [Northwestel and TELUS](https://coolcode.ca/backbonecompare/records/northwestel-vs-telus/) and [SaskTel and Shaw](https://coolcode.ca/backbonecompare/records/sasktel-vs-shaw/) pages publish the dated breakdown in static HTML. The comparison covers entire ASNs. A shared directory ID does not locate a customer’s service or establish a direct session.

The [Northwestel AS6058 and AS22573 comparison](https://coolcode.ca/backbonecompare/records/northwestel-networks/) separates two ASNs registered to the same operator. The optional registered_names configuration supplies verified ARIN names for captured ASNs without a PeeringDB listing. [Northwestel AS6058](https://rdap.arin.net/registry/autnum/6058) retains its RIPE observations independently of missing directory coverage.
