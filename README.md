# Mathematical Visualization Studio

Interactive figures and animations for learning, teaching and exploring mathematics.

**54 tools in 10 modules:** function plotter, linear algebra, calculus, differential equations, numerical methods, probability and statistics, geometry, fractals, animation mode and research mode. Also: an AI tutor, guided lessons, a live classroom, saved projects, share links, voice, and export to PNG, SVG, PDF, CSV and LaTeX.

## What works without any account

| Feature | Needs |
|---|---|
| All 54 tools, lessons, exports, share links, voice, quizzes with checked answers | nothing |
| Projects saved in this browser, classes between tabs of one browser | nothing |
| Integrals, equation solving, limits and factoring in *Exact algebra* | the backend |
| AI tutor for open questions | the backend and an OpenAI API key |
| Projects in an account, classes across devices | a Supabase project |

## Run it on a computer

You need Node.js 22 or newer and Python 3.11 or newer.

```bash
# Terminal 1: the app, at http://localhost:3000
cd frontend
cp .env.example .env.local
npm install
npm run dev

# Terminal 2: the backend, at http://localhost:8000
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # put your OpenAI key in this file
uvicorn app.main:app --reload
```

Or, with Docker: `touch backend/.env && docker compose up --build`.

## Put it online

1. **Database (optional).** Create a Supabase project. Run `supabase/migrations/0001_init.sql` in its SQL editor. Under Authentication > URL Configuration, set the site address and add `https://your-site/*` to the redirect list.
2. **Backend.** Deploy `backend/` to any host that runs a Dockerfile. In the host's environment settings add the values from `backend/.env.example`. Set `ALLOWED_ORIGINS` to the address of your site. For a public site also set `REQUIRE_AUTH=true` and `SUPABASE_URL`, so strangers cannot spend your OpenAI credit.
3. **Frontend.** Deploy `frontend/` to any Next.js host, or build static files with `NEXT_OUTPUT=export npm run build`, which writes `out/`. Set the three `NEXT_PUBLIC_…` values from `frontend/.env.example` before building.

### GitHub Pages (free, without the backend)

`.github/workflows/pages.yml` tests, builds and publishes the site on every push to `main`. In the repository open Settings > Pages and set Source to **GitHub Actions**. The site then appears at `https://<account>.github.io/<repository>/`. GitHub Pages serves files only, so the AI tutor and exact integrals stay off until the backend runs elsewhere. To connect them later, add `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` under Settings > Secrets and variables > Actions > Variables.

### Keys

- The OpenAI key belongs only in the backend's environment settings. It never reaches the browser.
- Everything named `NEXT_PUBLIC_…` is visible to visitors. The Supabase anon key is made for that, and row-level security protects the data. The `service_role` key must never be used here.
- Set a monthly spending limit in your OpenAI account as well. `TUTOR_PER_DAY` is a second safety net.

## How the code is organised

```
frontend/src
  app/                 routes (Next.js App Router, all pages prerendered)
  modules/             one file per module; registry.ts lists every tool
  components/viz/      figure surfaces: Plot (Plotly), Board (SVG), Scene3D (Three.js), EscapeCanvas (workers)
  components/shell/    navigation, the shared Workbench layout, lessons, classroom, projects
  components/tutor/    tutor panel and quizzes
  lib/math/            pure maths, tested: expressions, numerics, linear algebra, statistics, geometry
  lib/                 state, theme, platform services, LaTeX export, lessons, classroom
backend/app
  tutor.py             prompts and streaming from the OpenAI Responses API
  parser.py            strict parser: network text never reaches eval
  algebra.py           SymPy jobs in killable processes with time and memory limits
  security.py          Supabase token checks and rate limits
supabase/migrations    tables, row-level security, class-code function
```

### Add a tool

1. Add an entry to `modules/registry.ts`. It appears in the navigation and gets its own page.
2. In the module's file, export a tool with the same id through `defineTool({ defaults, presets, limits, View })`. `View` receives the state `s` and `set`, and returns a `<Workbench>`.

Undo, autosave, share links, export, the presentation view, voice and tutor context then work without more code. Typed formulas go through `lib/math/expr.ts`, which compiles a checked syntax tree and never uses `eval`.

### Design notes

- Plotly, Three.js and the PDF writer load only when a figure needs them.
- State from links and storage is checked against each tool's defaults and limits before use.
- Rate limits live in the memory of one backend process. Use a shared store such as Redis before running several.

## Checks

```bash
cd frontend && npm run typecheck && npm test && npm run build
cd backend  && python -m pytest
```
