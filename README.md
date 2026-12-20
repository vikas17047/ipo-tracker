# IPO Tracker

A Next.js app that tracks Indian mainboard and SME IPOs. Live IPO data is assembled from NSE feeds and cross-checked against IPO Watch, Chittorgarh, and IPO Central; RBI/SEBI news and RHP-based reviews are maintained by GitHub Actions.

## Requirements

- Node.js 22 or newer (the automated tests use Node's built-in TypeScript stripping)
- npm
- `pdftotext`/Poppler only when running the RHP review script locally with PDF input

## Local development

```bash
npm ci
npm run dev
```

Useful checks:

```bash
npm test       # unit tests for parsers and data calculations
npm run lint   # ESLint
npm run build  # production build
```

The home page and IPO detail pages fetch live data server-side and refresh cached data periodically. The `/api/ipos` endpoint serves the current data. The `/api/news` endpoint reads the committed `data/news.json` snapshot.

## Data and operations

- `lib/nse.ts` maps NSE feeds into the app's IPO model, derives statuses/dates, and fetches subscription and listing information.
- `lib/sources.ts` parses the external issue-size and lot-size sources. `lib/consensus.ts` only confirms values supported by the configured number of distinct sources.
- `data/manual.json` contains exceptional per-symbol overrides. Use the NSE symbol as the key; avoid adding an override unless source data is missing or demonstrably wrong.
- GMP is an indicative grey-market figure, not an exchange price or reliable forecast. Missing GMP is shown as unavailable.
- RHP review text and financial charts are AI-extracted from prospectus text. Treat them as informational, verify important figures against the linked RHP, and do not treat the risk score as investment advice.

### Automated workflows

The repository has two scheduled/on-demand workflows:

- **Update news** (`.github/workflows/news.yml`): fetches the SEBI and RBI RSS feeds and updates `data/news.json` every six hours. `GEMINI_API_KEY` is optional for this workflow; without it, items are saved without newly generated summaries.
- **Make IPO review** (`.github/workflows/rhp-review.yml`): processes PDF or link files placed in `rhp-inbox/`, writes `data/reviews/<slug>.json`, and removes successfully processed input files. It requires the repository secret `GEMINI_API_KEY`. For local PDF processing, install Poppler so `pdftotext` is available.

Use the instructions in [`rhp-inbox/README.md`](rhp-inbox/README.md) for filenames and accepted input formats. Failed jobs write an `ERROR-*.txt` message in the inbox; check the Actions run logs for full details.

The optional `IPO_DEBUG_TOKEN` server environment variable protects `/api/ipos?debug=1`. Send it as an `Authorization: Bearer …` header; debug requests are rejected if the token is unset or invalid. Keep this value private.

## Deployment

Deploy as a Next.js application (for example, on Vercel). Set `NEXT_PUBLIC_SITE_URL` to the canonical public origin so metadata, robots.txt, and the sitemap use the deployed domain. Configure `GEMINI_API_KEY` as a GitHub Actions repository secret to enable AI summaries and RHP reviews. No secrets belong in `NEXT_PUBLIC_*` variables.

The CI workflow runs tests, lint, and a production build on pull requests and pushes to `main`.
