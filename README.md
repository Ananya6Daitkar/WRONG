# WrongGate · One QR, two gates

![Illustrative concourse with two entrances](app/story/concourse.webp)

**What if a working QR code sends you to the wrong entrance?**

[Open the live demo](https://wronggate-venue-audit.bronzyvine1024.chatgpt.site/#demo) · [Judge walkthrough](SUBMISSION.md) · [Recorded Produck run](evidence/produck-live.json) · [Test results](evidence/tests.txt)

| Default rehearsal, 100 synthetic tickets | Correct | Wrong | Held |
| --- | ---: | ---: | ---: |
| Original links | 30 | 60 | 10 |
| Redirect every affected editable link east | 60 | 30 | 10 |
| WrongGate, assuming accurate answers | 90 | 0 | 10 |

These counts measure decisions on a synthetic fixture. The 10 holds lack an approved entrance.


WrongGate rehearses a proposed directions change across already-issued tickets. An organizer can see which previously correct tickets would break, then test a direct route or a one-question selection page. The program withholds a recommendation if neither works. This is a read-only synthetic pilot. It has no authority over admissions and does not publish changes or send notices.

## The cinematic application

Start the server and open [WrongGate](http://127.0.0.1:4180/). The page opens with the two gates and a guided story. The running frontend uses a read-only server endpoint to check 100 fictional slips. The agent is a deterministic policy planner. It uses no text generation to select a gate.

- **Try live demo** starts with B-021 incorrectly sent east. Choose **Test WrongGate**, then Afternoon. Next select B-001 and Morning. Try the wrong answer to see the limit of self-selection.
- **Gate change** offers six cases. The extra ticket control reverses a single assignment in group B. Select B-003 in the first case, then inspect the agent's decisions for the conflicting answers. The impact chart shows matches, errors and unresolved tickets separately.
- **Check with Produck** runs a live city and detour check using a server-side router key. It does not submit anything. The credentials are optional for local simulation. See the setup below. An unavailable hosted check is visibly labeled and cannot verify the local result.
- **Open audit** opens the original PDF and CSV checker. Use only synthetic input during judging.

The ready-to-serve React bundle is included. Browser assets, fonts and the hero image are local. To modify the frontend, run `npm ci` and edit the JSX and styles in `src/`. Then run `npm run build` and refresh the page. React manages the simulation, GSAP coordinates the scroll sequence, Framer Motion handles ticket switching and chart transitions, and Tailwind provides layout utilities. The interface honors reduced-motion preferences. The fictional concourse was generated for this project. It is not an actual venue.

### How the routes work

The GET endpoint `/api/plan?change=session&flip=B-003` calls the same planner as the tests. The change is one of session, zone, all, ambiguous, static or incomplete. Omit flip for the base case. The endpoint never stores overrides, contacts production services or changes issued links. The separate GET endpoint `/api/rescue` is the hosted pilot with a second independent replay in the browser.

### Design references

The [Resn and VanMoof case study](https://assets.awwwards.com/awards/gallery/2020/10/resn-vanmoof.pdf) informed the focus on a single opening scene. [The Pudding](https://pudding.cool/process/scrollytelling-sticky/) describes the sticky-graphic pattern used in the three narrative scenes. [W3C motion guidance](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions) informed the optional tour and reduced-motion path. All graphics and copy were developed for WrongGate.

## Start here

Use Node.js 22.16 or newer with a recent browser. The local server and built-in test suite have no install step.

```sh
node --test test/*.test.js
node --env-file-if-exists=.env server/local.js
```

Open [the interactive rehearsal](http://127.0.0.1:4180/rescue.html) and select **Judging brief** for the strategy, sources, scorecard and 110-second demonstration. The [original ticket audit](http://127.0.0.1:4180/audit.html) is a separate workspace for CSV and PDF tests. To build a single-file offline rehearsal run `node scripts/rescue-portable.js WrongGate-Rehearsal.html`. The portable version intentionally omits the hosted check. No API key belongs in HTML.

## The test a judge can repeat

1. Switch to B-021, the afternoon slip. Look at the result of redirecting every affected editable link to East.
2. Click **Test WrongGate**. Choose Afternoon. Try B-001 and choose Morning. Both slips contain the same directions QR. The choice comes from the session printed on the slip, not the current time.
3. Choose **Only Amber moves east**. The agent now selects zone. Choose **One ticket breaks the rule** and retest. B-001 and B-003 both show Morning and Amber, but need different gates. Group B must be held.
4. Try a missing ticket, a unanimous assignment and a fixed map pin. Save the proposed plan as JSON. No route goes live.

The default fixture has 40 A slips moving east, 20 B slips moving east, 30 B slips staying north and 10 C slips without approval. The broad change creates 30 new errors. The one-question plan resolves 90 in replay under truthful answers. C stays on hold. A hand-built chooser could also achieve those counts. No claim about operator time, real arrivals or human answer accuracy has been tested.

## Evidence and reproduction

- `app/rescue.js` groups by registered destination and permits only stable session or zone fields. A group needs at most one question, or goes to review. The minimum is over those two approved fields, not all conceivable forms. The full inventory is checked. The visitor receives no ID-based personalized lookup.
- `test/rescue.test.js` includes an independent 256-pattern oracle for two gates and eight slips, fault injection and a 10,000-row repetition. That is a structured record test only.
- `app/examples/shared-1.pdf`, `shared-2.pdf` and `shared-3.pdf` contain 40, 30 and 30 synthetic slips. All QR payloads use a reserved .invalid domain. They cannot load a public web page. No documents are needed to play the interactive structured demo. In the Node integration test the bundled PDF.js renders real pages and the reader checks all 100 decoded QRs and printed fields against known fixtures. The original audit takes a different schema, so use the test below for shared slips.
- The optional PDF integration test needs the @napi-rs/canvas package. To reproduce run `npm install --no-save --package-lock=false @napi-rs/canvas`, then `node scripts/verify-rescue.mjs`. To regenerate the shared PDFs with Python and ReportLab run `python3 scripts/print-rescue.py`, then rebuild the portable page. Test results are in the evidence folder.
- `test/pilot.test.js` mocks the hosted MCP transport. It checks that the approved commit drives the GitHub read, that changed approvals stop the run and that changing the move list changes decisions. `test/services.test.js` covers the earlier city evidence workflow including rate limits, errors and authentication. The core workflow has a separate live run in the evidence folder. Production quotas and issuer access remain untested.
- The original PDF importer supports labeled digital slips, at most 40 pages per batch, and a fallback for pristine version 3-M symbols in the provided layout. The CSV ceiling is 500 rows. The app does not provide general OCR. City coordinates cannot establish the correct physical entrance.

## Live Produck workflow

Run `cp -n .env.example .env` and put **your own** Produck key in the local `PRODUCK_API_KEY` field. Leave all three optional issuer fields blank. Run `npm start` and use **Check with Produck** below the ticket. Never commit the local file. No key is required to inspect the [recorded result](evidence/produck-live.json).

The browser sends the scenario and optional synthetic ticket override to `GET /api/journey`. The server first checks inventory completeness. It initializes the hosted router at `https://agentic.tryproduck.com/mcp`, checks the tools list and uses `search` and `execute` with a fixed read-only provider and path allowlist. It uses the route IDs returned during that run.

1. Open-Meteo Geocoding resolves Bengaluru in India. The returned city selects a Wikipedia article. Its coordinates must agree with the region before the walk can proceed.
2. The planner determines which direction a misrouted person would have to walk. If the bulk plan has no wrong routes the agent skips the walking call. Otherwise GraphHopper estimates a foot route between two illustrative sample points, and the server checks the snapped endpoints.
3. The browser independently replays the decisions. It shows the trace and estimated walk only after the checks succeed. No ticket content is included in public map queries. Rate limits and transient failures have bounded retries. Missing permission, bad coordinates or conflicting responses withhold the estimate.

The captured example returned 458 metres and 347 seconds. Multiplying unrounded walking time by 30 hypothetical trips gives about 174 person-minutes of potential exposure. This is a model of what could happen if every misdirected visitor walked back. The points are illustrative and the estimate is not a measured saving. [Open-Meteo](https://open-meteo.com/) · [Wikipedia](https://en.wikipedia.org/wiki/Bangalore) · [GraphHopper](https://www.graphhopper.com/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

### Public deployment

The hosted demo uses the server-side Produck secret for the allowlisted public lookups. Each Worker instance reuses validated route or city data for up to five minutes and starts at most eight fresh lookups per minute. This per-instance limit is not a global quota. Each ticket change runs the planner again. Cached route evidence is labeled with its original time. The hosted Worker excludes private issuer connections.

## Optional local issuer pilot with Notion and GitHub

Setting any optional issuer field switches the main Produck check to this separate pilot. All three fields and both provider connections are required. This pilot has passed mocked contract tests only. Check the actual Produck catalog and request shapes first. Use a dedicated test project and synthetic page. The review path needs the following.

1. A GitHub repository with the exact supplied `data/westbridge.json` at a known 40-character commit. For this controlled test the inventory must match the sample, including property order. The inventory omits the approved target gate. Keep credentials and any identifying data out of the repo.
2. A Notion database row readable by the connected integration. The literal property names are Event (title, a single plain text span reading westbridge), Approved (checkbox), Edition (number, 4), Commit (rich text, the Git commit) and Moves (rich text, the exact ranges below). Group C always lacks an approval in this pilot. Each approved A/B slip listed moves east. Other A/B slips stay north.
3. Server-side environment variables named in `.env.example`. Make a private `.env` in the project root if absent. Use the Produck router key as PRODUCK_API_KEY, the Notion row ID as WG_APPROVAL_PAGE, and repository owner and name as WG_GITHUB_OWNER and WG_GITHUB_REPO. Connect required providers in Produck with read access. Never commit or share the key. The included blank template is safe to distribute.
4. Choose **Check via Produck**. Discovery should find a Notion page GET followed by GitHub repository contents GET with a commit ref. The agent rereads Notion for changes before returning a plan. It stops on a changed version, missing permission, unknown response or inventory mismatch. Authentication failures stop immediately. Read operations retry transient failures at most twice, with a bounded delay. Test against the hosted router before claiming live success. A missing connection returns a review and clearly labeled local example.

| Example Moves value | Expected result |
| --- | --- |
| `A-001..A-040,B-001..B-020` | Ask session for B |
| `A-001..A-040,B-001..B-002,B-004..B-020` | Hold B for a conflict |
| `A-001..A-040,B-001..B-050` | Direct B east |

The local pilot returns only derived decisions and synthetic moved IDs. The app compares server and local replay results. There is no write operation. Future real release would need a fresh approval at write time, ownership verification, alias reconciliation, rollback and a fallback for people who never scan. No real integrations, attendance data, or commercial outcomes are claimed.

## Third-party code

PDF.js, its standard font resources and Lucide icons are bundled for the original audit. See the accompanying license texts in app/vendor and app/vendor/fonts.
