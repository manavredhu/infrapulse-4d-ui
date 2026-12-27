# InfraPulse 4D Studio

A minimal, futuristic, interactive scientific frontend for the separate **InfraPulse 2.0** Python/SQL analytics repository. It reads its actual exports—never generates benchmark numbers in the UI. The bundled dataset is a **controlled simulation**, not production telemetry; all fault scenarios are read-only replays.

![Actual WebGL topology preview](docs/topology-preview.png)

[4D ribbon preview](docs/ribbon-preview.png)

## Start locally

Node.js 24 recommended (minimum 22.12); dependencies pinned by package-lock.json.

```sh
npm ci --strict-peer-deps
npm run dev
```

Open the localhost URL printed by Vite. No backend/API key required. Do not open index.html with file://; browser hashing needs localhost or HTTPS. Production:

```sh
npm test
npm run build
npm run preview
```

Deploy the `dist/` output to a static host (build command npm run build, publish directory dist). Initial install needs registry access; runtime has no third-party network calls. All JSON files are bundled, and only the explicit attribution link navigates externally.

## Features
- Interactive reference topology with service pods, orbit, zoom and selective hover. Colour encodes the current normalized score, not a claimed fault propagation.
- Exploded stack and time-score ribbon, with scroll-triggered view changes, GSAP camera interpolation, pointer-draggable threshold plane, and keyboard-accessible slider. Time playback is the fourth dimension.
- Scenario, method, and service selectors; actual metric values; live score and threshold trace; exact held-out metrics; ROC, PR, scenario F1 heatmap, measured timing and RSS.
- Data-quality gate, source provenance, SHA-256 checks, actual SQL queries with copy, and downloadable audit.
- Lite mode and reduced-motion preference use a 2D SVG fallback instead of keeping a WebGL context running. WebGL failure also shows fallback. Timeline and analysis remain usable.
- The canvas uses an idle demand render loop and capped pixel density. Render quality is bounded; no remote images, sound, fonts, or assets necessary.

## Refresh the data

Copy **all** files from the core repository's new `outputs/run/exports/` to `public/exports/` (including performance.sha256.json). Reload. Do not manually edit metrics or hashes. The browser verifies stable export digests plus the runtime checksum. A hash validates byte integrity relative to the manifest, not cryptographic authorship. Runtime is separate because it varies by hardware.

## Stack
React 19.3, Vite 7, TypeScript, Tailwind CSS 4, React Three Fiber 9, Drei 10, Three 0.186, GSAP/ScrollTrigger, Motion. See exact pinned versions in package.json and package-lock.json. No cloud credentials, login, database server, or write API.

## Tests
```sh
npm test
npm run build
npx playwright install chromium
node tools/browser-smoke.mjs
```
Tests compare browser calculations against actual Python exports and check scenario counts, monotonic threshold, abstentions, schema, and integrity. Browser smoke includes WebGL, selections, timeline, modes, lite fallback, mobile, download and tampered-export rejection. Software WebGL is slower than a real GPU; runtime analytics timings are measured separately on Python, not the frontend.

## Limitations
The graph is explicitly a documented reference topology. Decorative packets indicate source rate where available, not real trace locations. Ribbon height clips at 4× for visibility; operating point uses the unclipped scores. The pinned fixture's labels and results cannot justify production claims. Three.js and Fiber may emit an upstream Clock deprecation warning. The optional audio cues were omitted to keep the interface quiet and professional. No fault actuator is included.
