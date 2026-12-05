# Result fixtures (TASK-039)

Vendor-real result files for the QA Studio result readers (REQ-004 c1, c7, c15, c18; design §12, uncertainty
factor 2). Parsers may read only keys present in these files (ADR-005). QA Studio never runs these tools; the files
were generated once, outside the repository, from a copy of `../project`.

| File | Content |
| --- | --- |
| `allure-results/*-result.json` | 7 real Allure results + 1 hand-crafted malformed file |
| `bruno/bruno.json`, `bruno/bruno-junit.xml` | Bruno CLI JSON and JUnit reports, 2 requests, 1 failing assertion |
| `github/artifact-allure-results.zip` | The 8 Allure files zipped at the archive root, as a downloaded GitHub Actions artifact is |

## What the results contain

| Allure result | Status | Purpose |
| --- | --- | --- |
| `10d997b1-…` signs in with valid credentials (`@TC-001`) | passed | |
| `62aba8d2-…` rejects a wrong password (`@TC-002`) | passed | |
| `28727cd4-…`, `424a14d7-…`, `1380511c-…` shows the price of SKU-100/200/300 | failed | One signature: `expect(locator).toBeVisible()` timeout at `tests/e2e/catalog.spec.ts:7` (REQ-004 c15, c17) |
| `9e588faf-…`, `2338e279-…` lists stock for the main/outlet warehouse | failed | `net::ERR_CONNECTION_REFUSED` to one host, `127.0.0.1:4599`, at different lines (REQ-004 c18) |
| `0badf11e-0000-4000-8000-000000000000-result.json` | — | **Malformed (hand-crafted)**: the first 400 bytes of `10d997b1-…` with the uuid replaced; truncated JSON (REQ-004 c7) |

Bruno: `login.bru` (`TC-003`) passes both assertions; `session.bru` (`TC-901`) fails `res.status: eq 401`
(`expected 200 to equal 401`) because the stub accepts a request without a token.

## Tool versions

- Node 24.22.2, npm 11.19.1, macOS 27.0.1
- `@playwright/test` 1.49.1 (Chromium Headless Shell 131.0.6778.33, build v1148)
- `allure-playwright` 3.0.9
- `@usebruno/cli` 1.38.1
- Info-ZIP Zip 3.0

## How they were generated

1. Copy `tools/qa-studio/test/fixtures/project` to a scratch folder `$W/fixture-shop` (outside the repo). In the
   copy only:
   - `playwright.config.ts`: `baseURL: 'http://127.0.0.1:4173'`, `retries: 0`, `expect: { timeout: 2000 }`
     (reporter, testDir and testIdAttribute unchanged);
   - add `tests/e2e/catalog.spec.ts`: a loop over `SKU-100`, `SKU-200`, `SKU-300` that opens `/product/<sku>` and
     runs `await expect(page.getByTestId('price')).toBeVisible();` (line 7);
   - add `tests/e2e/inventory.spec.ts`: two tests that `page.goto('http://127.0.0.1:4599/stock/main|outlet')`
     (nothing listens on 4599).
2. Start a local server (Node `http`, 127.0.0.1 only): a static site on `127.0.0.1:4173` (`/login` form with
   `email`, `password`, `submit`, `login-error`, `account-menu` test ids; `/product/<sku>` without a price) and a stub
   API on `127.0.0.1:3000` (`POST /api/login` returns `{"token":"fixture-session-token"}`; `GET /api/session` returns
   200 instead of 401).
3. Install and run:

   ```sh
   cd $W/fixture-shop
   nvm exec 24.22.2 npm install --no-audit --no-fund
   PLAYWRIGHT_BROWSERS_PATH=$W/ms-playwright nvm exec 24.22.2 npx playwright install chromium
   PLAYWRIGHT_BROWSERS_PATH=$W/ms-playwright QA_LOGIN_EMAIL=qa@example.com QA_LOGIN_PASSWORD=fixture-password \
     nvm exec 24.22.2 npx playwright test --reporter=list,allure-playwright --grep-invert "forgot-password"
   mkdir -p reports && cd api-tests
   nvm exec 24.22.2 npx --prefix .. bru run --env local --env-var loginPassword=fixture-password \
     --reporter-json ../reports/bruno.json --reporter-junit ../reports/bruno-junit.xml
   ```

   The orphan test `shows the forgot-password link` is excluded so the run yields exactly 2 passed and 5 failed.
   Both servers were stopped afterwards.
4. Scrub values, never keys: the absolute path of the scratch copy became `/home/runner/work/fixture-shop/fixture-shop`
   and the machine hostname (Allure `host` label, JUnit `hostname`) became `ci-runner`. `qa@example.com`,
   `fixture-password` and `fixture-session-token` are synthetic sentinels, not real credentials; they stay so the
   readers can prove request/response bodies and headers never reach their output (REQ-006 c8).
5. Hand-craft the malformed file (step above) and zip the Allure folder from inside it:

   ```sh
   cd allure-results && zip -X -q ../github/artifact-allure-results.zip *-result.json
   ```
