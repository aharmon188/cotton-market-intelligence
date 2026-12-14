# Cotton Market Intelligence

A prototype, not an official USDA application. React, TypeScript, Vite, the ArcGIS Maps SDK for JavaScript, and Recharts provide a public-oriented map and dashboard. Field observations in the supplied service are **synthetic** and are not representative market statistics.

The header loads the official USDA symbol directly from the AMS website. The symbol requires network access; obtain the necessary USDA branding approval before external distribution.

The Map and Dashboard navigation icons use Esri Calcite UI Icons. Their copyright notice and license terms are distributed at `esri-calcite-icons-LICENSE.md`; use is subject to the Esri Master License Agreement.

## Run locally

Requires Node.js 20.19+ or 22.12+.

```powershell
cd "$HOME\Desktop\cotton-market-intelligence-app"
npm install
npm run dev
npm test
npm run build
```

Run `npm run dev` from the project directory and keep that terminal open while using the app. Open `http://localhost:5173`, the registered development OAuth origin. If the server stops, reload the page after restarting it; the assistant cannot load its resources while the server is offline. Service URLs and the public OAuth application ID are centralized in `src/config.ts`; they are not credentials. The app does not use a local price snapshot as a live-data fallback.

## GitHub Pages hosting

The hosted demonstration is at https://aharmon188.github.io/cotton-market-intelligence/. Pushes to `main` run the tests and production build, then deploy `dist` through the GitHub Pages workflow. Repository Settings > Pages must use GitHub Actions as the build source. Production assets use the `/cotton-market-intelligence/` base path; local development still uses `/`.

For hosted AI chat, add `https://aharmon188.github.io/cotton-market-intelligence/` to the redirect URLs of the existing ArcGIS OAuth application `ABPVWUnbpse0vLxa`, retaining `http://localhost:5173/`. The app permits both origins, but ArcGIS must separately approve the exact hosted redirect URL. Public maps, dashboards, and printable reports do not require this sign-in registration. Hosting does not make this an officially endorsed USDA deployment.

## ArcGIS Online sharing

For anonymous public use, share the county layer and both report tables with Everyone, ideally through approved **read-only hosted views**; point the centralized configuration to those views. Also publish a reviewed, read-only survey view, restricting fields, attachments, and editing as appropriate. Confirm public query permissions for every referenced service and test the endpoints in a private browser. Survey narrative, locations, and other fields must be reviewed before sharing. Access to a web map alone does not grant access to its layers. All four configured endpoints were anonymously queryable at the last development check.

The map downloads the live county features and dissolves them in the browser into seven market polygons, without changing the hosted county layer or using the existing web map's fixed December 10 symbology. Disconnected areas remain parts of the same market. It queries live report and quotation tables, retrieves object IDs and fetches records in batches, rejecting incomplete responses. Loading, no-data, and service errors are surfaced in the interface.

## Behavior and limitations

- The map visualizes a calculated arithmetic mean of valid Upland **reported** prices for a single quality, market, and reporting day. Null is excluded and zero is valid. Different qualities are never averaged together. Dissolved boundaries show market-wide values, not county-specific prices.
- Range change is the last valid daily mean minus the first within the inclusive range, requiring two distinct days. Actual endpoints appear in the change chart tooltip. No data and zero change are distinct. US Average is shown separately and is not mapped. Pima is not mapped or analyzed in this version. No bales are summed.
- The report selector contains actual parent report dates. A quote must have a unique matching parent report ID and matching report day, and the parent day must be unique; excluded quote records are flagged.
- Market names and boundary keys are copied exactly from the supplied `market_mapping.json`; unmatched names are not guessed.
- Survey records use submitted market as authority. A record with a `report_id` must match one parent whose day is unique; a conflicting or malformed calendar key invalidates the association. For submissions without a report ID, the app converts the form's `report_date` timestamp to the calendar day in `America/New_York` (including daylight saving time) and infers a match when exactly one report exists for that day. Time of day is ignored; the viewer's time zone and the separate calendar key do not change this inference. A date match is inferred in the app, not an actual service relationship. Missing dates and days with zero or multiple reports cannot be matched. Remaining unlinked submissions appear on the map and in observation lists regardless of the selected date, subject to the market filter, but are excluded from dated AI summaries and generated reports. Missing geometry prevents a map marker but does not remove a record from its list. On opening details, the app checks whether a point intersects mapped coverage and flags conflicting, outside, unknown, or unavailable checks; it never replaces the submitted market. Location checks require the county service to be accessible.
- In price mode matched observations follow the selected report date; in change mode they follow the selected range. Observations refresh automatically every 10 seconds while the app is open. The price-history chart always uses the range. The interface identifies potentially AI-derived classifications and provides the original narrative. The observations themselves are synthetic.
- The Map view's right-edge tab opens the Esri AI assistant (beta); it is unavailable on the Dashboard. Map and dashboard data remain available without signing in. Chat requires a member of the configured ArcGIS organization with the `portal:user:useAIAssistants` privilege, enabled organization AI assistant and beta settings, and Esri's service availability. OAuth uses the registered public application and authorization-code flow with PKCE. For another host, register its redirect URI in ArcGIS Online and update the configured allowed origin; never put tokens, client secrets, or provider credentials in client code.
- The assistant provides concise answers from tool results, with relevant dates, quality, observation references, and material limitations. It can retrieve prices, rank changes on common reporting dates, calculate single-market trends and two-market differences, summarize available quotation data, select markets, display observations, and open the dashboard. The report summary is not the full narrative report. Relative periods use the browser's local calendar; the last 14 days includes today. Memphis and other locations not explicitly mapped to a market require clarification. It does not modify hosted data or provide forecasts.
- Generate report in the header is publicly available without sign-in. Generate preview produces a deterministic report of the current markets, quotation quality, selected-day prices and US average, range-based price history and changes, and original field narratives (following the map's date/range mode). Missing prices, actual change endpoints, unlinked observations, excluded quotations, and source services are disclosed. It is not an AI-written summary or a full USDA narrative report. Print / Save as PDF opens the browser print dialog; choose Save as PDF. Reports are assembled in the browser without AI or Survey123 report-service calls. Generation is blocked while required live data is loading or unavailable.
- Field summaries send up to 50 date-matched observation narratives to Esri for synthesis, with observation IDs and linked report dates. If more match, the tool selects evenly spaced records ordered by report day and object ID; narratives longer than 1,800 characters are truncated. This is not a representative sample. Excluded ambiguous links, literal keyword searches, truncated narratives, and unverified intended local dates limit conclusions. Observation IDs appear in the app's lists and details. AI-generated summaries and citations can be incorrect and must be checked against the underlying narratives. The tool does not independently validate locations.
- Prompts and field evidence are processed by Esri. Use synthetic demonstration data only and do not enter sensitive information or credentials. Verify answers; AI tool selection can be incorrect.
- The layout has responsive styles, but ArcGIS map rendering and basemap availability depend on browser WebGL and network access. ArcGIS Online service or basemap access may be restricted by network or organization policy.

## New reports and observations

Add reports and quotation records to the existing report service, maintaining its native `reports.globalid` to `dashboard_quotes.report_id` relationship and matching report dates. Publish or update the approved read-only view with the needed fields. Add Survey123 responses to the existing survey service. A parent `report_id` creates an explicit association; the app can otherwise infer a unique report from a usable submitted calendar day, but does not write that association back to either service. Ambiguous or unusable links and dates are shown in the map and observation lists regardless of date, but are excluded from dated AI and generated-report results. Survey observations refresh every 10 seconds; reload or use Retry to fetch new report and quotation data.

Before deploying, validate the date convention with actual collection practices, review sharing and editing permissions, test accessible controls and authenticated AI behavior in target browsers, and obtain USDA and Esri approval for branding, hosting, data publication, and AI integration.
