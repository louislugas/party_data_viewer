# DPR RI Data Viewer — online version

Web port of `dpr_ri_viewer.py` (Pileg DPR RI 2019 & 2024). A fully static site
(SvelteKit + `@sveltejs/adapter-static`), made to be hosted on Netlify from a
GitHub repo. Works on Mac (Safari/Chrome/Firefox) and iPad (Safari); on iPad
"Share → Add to Home Screen" opens it like an app.

Tabs: Data Pileg 2019 · Data Pileg 2024 · Data Admin Pileg 2019 · Data Admin
Pileg 2024 · Analisa Partai · Analisa Data Admin (the desktop app's six), plus
three ranking tabs that only exist here:

- **Analisis Ranking Partai 2019** / **2024** - pick a dapil and a party: a top-5
  table for the dapil, every kab/kota and every kecamatan under it, with the
  party's rank shown even when it is outside the top 5.
- **Analisis Ranking Partai** - the two combined with "Analisa Partai": the same
  tables with both years side by side (rank, votes, share) and the difference
  (votes, % change, rank change ▲/▼), plus an arrow chart of the party's
  2019 → 2024 votes under every dapil and kab/kota card.

In the ranking tabs every card can be minimized (▾/▸), a whole level at once
(Dapil / Kab/Kota / Kecamatan: *Ciutkan* / *Bentangkan*), and each kab/kota can
minimize just its own kecamatan.

**Pengeluaran per kapita (BPS):** the dapil and kab/kota titles in the three
ranking tabs end with the BPS "Pengeluaran per Kapita Disesuaikan" figure, e.g.
`ACEH 01 - Rp9.603.000`, `ACEH 01 › ACEH SELATAN - Rp8.187.000`, and in the
combined tab `ACEH 01 - Rp9.603.000 (2019) - Rp10.811.000 (2024)`. A dapil takes
its province's figure (BALI → BALI 01); kecamatan have none. Hover the figure for
the unit - the BPS file says **ribu rupiah per orang per TAHUN**. A province BPS has
no figure for in a year (the four new Papua provinces in 2019) shows no figure.

**Kursi DPR RI (dapil cards only):** the dapil title ends with the seats won,
e.g. `BENGKULU 01 - Rp10.409.000 - total 4 kursi`, and the dapil table gets a
*Kursi* column next to the votes ranking (so the 5th party by votes can show 0).
In the combined tab the title says `total 4 kursi` when 2019 and 2024 agree and
`total 4 kursi (2019) & 5 kursi (2024)` when they differ, and the table adds
*Kursi 2019*, *Kursi 2024* and *Selisih Kursi* (▲/▼ = won more/fewer seats in
2024). In the combined tab's tables the 2019 columns are on the left and the
2024 columns on the right, then the differences; rows stay the top 5 by 2024 votes. A dapil whose 2019 votes are missing from the data still shows its 2019
seats, party by party. Kab/kota and kecamatan cards have no seat data. Papua and
Papua Barat were one dapil each in 2019 (the provinces before the 2022 split), so
their 2019 seats are not like for like with the smaller 2024 dapil - the card says so.

**Urutkan kab/kota** (top of the three ranking tabs) reorders the kota/kabupaten
cards below the dapil - each keeps its kecamatan - by: votes, rank, expenditure
per capita, change in votes (2019→2024), change in rank, or code (default). The
button next to it flips highest/lowest first (for rank, "highest" is #1). Votes,
rank and change are for the chosen party, so they unlock once a party is picked;
a region with no value for the chosen sort always goes last. The active value is
shown as a small badge on each card.

**Copying instead of exporting:** there is no CSV export. Every table has a
**Salin** / **Salin tabel** button (ranking tabs also **Salin semua**) that puts
tab-separated text on the clipboard - paste into Excel / Numbers / Google Sheets
as cells. Numbers are copied without thousands commas. Selecting table text and
pressing Ctrl/Cmd+C works too.

The desktop "View" menu is the **Tampilan** menu at the top right.

On a touch screen there is no double-click, so every row has a **›** button to
drill into the next level; the sidebar moves below the table on narrow screens.

## Deploy (Netlify via GitHub)

1. Put **this folder** in a GitHub repo (it is self-contained; `node_modules/`,
   `build/` and `.svelte-kit/` are git-ignored). **Commit
   `static/data/app-data.json`** — Netlify has no access to your source CSVs, so
   this pre-built data file must be in the repo.
2. Netlify → *Add new site → Import an existing project* → pick the repo.
   Settings are read from `netlify.toml` (build `npm run build`, publish `build`,
   Node 22); nothing to fill in.
3. Every push to the default branch redeploys.

> A Netlify site is public to anyone with the link. If the data shouldn't be
> public, add protection (Netlify site password on paid plans, or Cloudflare
> Access in front).

## Updating the data

The desktop app reads ~60 MB of CSV (incl. the 143 MB `dpr_ri_out.csv`); the
browser shouldn't. `npm run build-data` does that loading, roll-up and
validation once, offline — with the same logic as `dpr_ri_viewer.py` — and
writes the result to `static/data/app-data.json` (~6.5 MB, ~1 MB over the wire).

```bash
npm install            # first time only
npm run build-data     # reads the parent folder (A:\WORK\2026\pilkada)
# or: npm run build-data -- --source "A:\WORK\2026\pilkada"
git add static/data/app-data.json && git commit -m "Update data" && git push
```

The BPS expenditure files are not read from the source folder: they live in
`data-source/bps/` (`pengeluaran_per_kapita_2019.csv`, `..._2024.csv`, same
layout as the BPS download) and are joined to the hierarchy by `data-build/expense.ts`
- by name within the province block, then any same-name row with a number (needed
because the Papua provinces were split). The 14 names that differ between BPS and
the KPU hierarchy are listed by region code in `data-source/bps/bps_name_aliases.csv`.
`npm run build-data` prints how many matched (currently 514/514 kab/kota both years,
no conflicts); to update the figures replace the two CSVs and rerun it.

The seats are likewise shipped inside the project: `data-source/seats/kursi_dpr_per_dapil_2019.csv`
and `..._2024.csv` (columns `kode, dapil, <one short party name per column>, total_kursi`),
joined by dapil code in `data-build/seats.ts`. The build stops if a row's parties
don't add up to `total_kursi`, a party column is unknown, or a code repeats; it
prints how many dapil matched (80/80 in 2019 = 575 seats, 84/84 in 2024 = 580).

Source files it reads (relative to the source folder): `party_code.csv`,
`dpr_ri/_hierarchy_cache.csv`, `dpr_ri/_tps_lookup_cache.csv` (both written by
`dpr_ri_viewer.py` from `dpr_ri_out.csv`), and under `dpr_ri/read/`:
`2019/{prov,dapil,kab,kec}_dprRI_party_2019.csv`,
`2019/admin/admin_desa_dprri_initial_2019.csv`,
`2024/{prov,dapil,kab,kec}_dprRI_party.csv`,
`2024/admin/admin_tps_dprri_initial.csv`.
Run the desktop viewer once first if you changed `dpr_ri_out.csv`, so the two
cache files are refreshed.

## Develop locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # → build/
npm run preview    # serve the production build (restart it after each rebuild)
npm run check      # type-check
```

## Layout

| Path | What |
|---|---|
| `src/routes/+page.svelte` | tab shell, "Tampilan" menu |
| `src/lib/views/` | one view per tab (`RankingView` = ranking 2019/2024, `RankCompareView` = combined ranking) |
| `src/lib/components/` | table, level controls, sidebar panels, arrow chart |
| `src/lib/api.ts`, `src/lib/copy.ts` | browser replacements for the desktop OS bits: data fetch, log download, clipboard + copy toast |
| `shared/` | pure logic ported from the Python app (view building, validation, party matching) |
| `data-build/`, `scripts/build-data.ts` | offline data builder (incl. the BPS join) |
| `data-source/bps/` | BPS expenditure CSVs + name aliases |
| `data-source/seats/` | DPR RI seats won per dapil, 2019 + 2024 |
| `static/` | PWA manifest/icons, Netlify `_headers`, `data/app-data.json` |
