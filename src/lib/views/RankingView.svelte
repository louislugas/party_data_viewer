<script lang="ts">
	// "Analisis Ranking Partai 2019" / "... 2024" (port of PartyRankingTab in
	// dpr_ri_viewer.py, generalized to either year): pick a dapil and a party, get
	// one top-5 table for the whole dapil, one for every kota/kabupaten under it
	// and one for every kecamatan under those, each titled with a breadcrumb
	// ("BALI 01 › TABANAN › KEDIRI"). The dapil and kab/kota titles also carry the
	// BPS expenditure per capita for that year ("BALI 01 › TABANAN - Rp14.608.000";
	// a dapil takes its province's figure). Each table shows the party's suara and
	// its share of that region's total suara (the sum of every party's votes = suara
	// sah partai) and - when the chosen party isn't in the top 5 - an extra
	// highlighted row with its rank (ties share a rank).
	//
	// The dapil card (and only the dapil card) also carries the DPR RI seats won:
	// "BALI 01 - Rp14.608.000 - total 9 kursi" and a "Kursi" column in its table. A
	// dapil whose votes are missing that year still shows its seats, party by party.
	//
	// "Urutkan kab/kota" reorders the kota/kabupaten cards below the dapil (votes,
	// rank, expenditure, change since the other year, or code - default). Every card
	// can be minimized (▾/▸), a whole level at once with "Ciutkan"/"Bentangkan", and
	// each kab/kota can minimize just its own kecamatan. Copying: "Salin" on each
	// card, "Salin semua" for the whole tab, or select table text and Ctrl/Cmd+C.
	import { PARTY_MATCH } from "../../../shared/partyConfig";
	import { buildView } from "../../../shared/view";
	import type { DapilSeats, ExpenseBundle, HierarchyBundle, SeatsBundle, StoreBundle } from "../../../shared/types";
	import FoldBar from "../components/FoldBar.svelte";
	import RankCard from "../components/RankCard.svelte";
	import SortBar from "../components/SortBar.svelte";
	import { copyTsv, tsv } from "../copy";
	import { EXPENSE_HINT, expenseOf, expenseSuffix, toRupiah } from "../expense";
	import { Fold, foldKey, type FoldLevel } from "../fold.svelte";
	import { partyInRegion, rankRegion, SEP, TOP_N, type RankedParty } from "../ranking";
	import { SEATS_HINT, seatCount, seatsOf, seatsTitle } from "../seats";
	import { chipText, defaultDir, emptyMetrics, sortByKey, sortOptionsFor, type KabMetrics, type SortDir, type SortKey } from "../ranksort";

	let {
		hierarchy,
		store,
		otherStore,
		year,
		expense,
		seats,
	}: {
		hierarchy: HierarchyBundle;
		store: StoreBundle; // this tab's year
		otherStore: StoreBundle; // the other year - only used for the "change since" sorts
		year: "2019" | "2024";
		expense?: ExpenseBundle;
		seats?: SeatsBundle;
	} = $props();

	const HEADER = $derived(["Peringkat", "Partai", `Suara ${year}`, "% Total Suara"]);
	const LONG_COLUMNS = $derived(["level", "wilayah", "dapil", "kota_kabupaten", "kecamatan", "kode", "peringkat", "partai", `suara_${year}`, "persen_total", "total_suara", `pengeluaran_per_kapita_${year}_rp`, `kursi_${year}`, `total_kursi_${year}`]);

	type Level = "Dapil" | "Kota/Kabupaten" | "Kecamatan";
	interface RankTable {
		level: Level;
		fold: FoldLevel;
		key: string; // fold key
		path: string[];
		code: string;
		suffix: string; // " - Rp9.603.000" (dapil and kab/kota only)
		exp: number | null; // BPS expenditure per capita, ribu rupiah / orang / tahun
		seats: DapilSeats | null; // seats won (dapil only; null = not a dapil or no seat data)
		seatText: string; // " - total 4 kursi"
		total: number | null; // null = no data for this region at all
		rows: RankedParty[]; // the top 5 (+ the selected party when it's outside them)
		gap: boolean; // a "⋯" row goes between the top 5 and the selected party
		summary: string;
	}
	interface KabGroup {
		table: RankTable;
		kecs: RankTable[];
		metrics: KabMetrics;
	}

	let dapilId = $state("");
	let partyName = $state("");
	let sortKey: SortKey = $state("code");
	let sortDir: SortDir = $state("low");
	const fold = new Fold();

	const parties = $derived(store.partyCols.map((c) => store.partyMap[c] ?? c));
	const otherNames = $derived(otherStore.partyCols.map((c) => otherStore.partyMap[c] ?? c));
	const sortOptions = $derived(sortOptionsFor(year));

	// The chosen party as a PARTY_MATCH entry, so it can be followed into the other year.
	const thisIdx = $derived(year === "2019" ? 1 : 2);
	const selCode = $derived.by(() => {
		const i = parties.indexOf(partyName);
		return i < 0 ? null : Number(store.partyCols[i].replace("jml_suara_total_", ""));
	});
	const selEntry = $derived(selCode === null ? undefined : PARTY_MATCH.find((e) => e[thisIdx] === selCode));

	function makeTable(level: Level, fl: FoldLevel, path: string[], code: string, values: (number | null)[] | undefined, party: string, exp: number | null, dapilSeats: DapilSeats | null = null, seatNote = ""): RankTable {
		const t: RankTable = { level, fold: fl, key: foldKey(fl, code), path, code, suffix: expenseSuffix([{ value: exp }]), exp, seats: dapilSeats, seatText: seatsTitle(dapilSeats), total: null, rows: [], gap: false, summary: "" };
		if (!values || values.every((v) => v === null)) {
			if (dapilSeats) t.summary = `Data suara ${year} tidak tersedia untuk wilayah ini - hanya kursi yang ditampilkan.` + (seatNote ? `   |   ${seatNote}` : "");
			return t;
		}
		const { ranked, total, complete } = rankRegion(values, store.partyCols, parties);
		const mine = ranked.find((r) => r.name === party);
		const top = ranked.slice(0, TOP_N);
		const extra = mine && !top.includes(mine) ? mine : undefined;
		t.total = total;
		t.rows = extra ? [...top, extra] : top;
		t.gap = extra !== undefined && ranked.indexOf(extra) > TOP_N;
		let summary = `Total suara: ${Math.trunc(total).toLocaleString("en-US")}`;
		if (party) summary += mine ? `   |   ${party}: peringkat ${mine.rank} dari ${ranked.length} partai` : `   |   ${party}: tidak ada data`;
		if (!complete) summary += "   |   (data sebagian partai kosong)";
		if (dapilSeats && seatNote) summary += `   |   ${seatNote}`;
		t.summary = summary;
		return t;
	}

	const plan = $derived.by(() => {
		const dapil = hierarchy.dapil.find((d) => d.id === dapilId);
		if (!dapil) return null;
		const label = dapil.label;
		const dapilRow = buildView("provinsi", { provCode: dapil.provCode }, hierarchy, store).rows.find((r) => r.code === dapilId);
		const dapilTable = makeTable("Dapil", "dapil", [label], dapilId, dapilRow?.values, partyName, expenseOf(expense, year, "prov", dapil.provCode), seatsOf(seats, year, dapilId), year === "2019" ? (seats?.notes2019?.[dapilId] ?? "") : "");

		const otherKabRows = buildView("dapil", { dapilId }, hierarchy, otherStore).rows;
		const otherIdx = year === "2019" ? 2 : 1;
		const kabs: KabGroup[] = buildView("dapil", { dapilId }, hierarchy, store).rows.map((kab) => {
			// this kab/kota's numbers for the chosen party, in both years, for the sort
			const mine = partyInRegion(kab.values, store.partyCols, parties, selCode);
			const other = partyInRegion(otherKabRows.find((r) => r.code === kab.code)?.values, otherStore.partyCols, otherNames, selEntry?.[otherIdx] ?? null);
			const [y19, y24] = year === "2019" ? [mine, other] : [other, mine];
			const metrics: KabMetrics = {
				...emptyMetrics(),
				votes19: y19.votes,
				votes24: y24.votes,
				rank19: y19.rank,
				rank24: y24.rank,
				exp19: expenseOf(expense, "2019", "kab", kab.code),
				exp24: expenseOf(expense, "2024", "kab", kab.code),
				dVotes: y19.votes !== null && y24.votes !== null ? y24.votes - y19.votes : null,
				dRank: y19.rank !== null && y24.rank !== null ? y19.rank - y24.rank : null,
			};
			return {
				table: makeTable("Kota/Kabupaten", "kab", [label, kab.name], kab.code, kab.values, partyName, expenseOf(expense, year, "kab", kab.code)),
				kecs: buildView("kabkota", { kabCode: kab.code }, hierarchy, store).rows.map((kec) =>
					makeTable("Kecamatan", "kec", [label, kab.name, kec.name], kec.code, kec.values, partyName, null),
				),
				metrics,
			};
		});
		return { label, dapilTable, kabs, nKec: kabs.reduce((s, k) => s + k.kecs.length, 0) };
	});

	// the kab/kota groups in the chosen order (their kecamatan stay with them)
	const kabsSorted = $derived(plan ? sortByKey(plan.kabs, (g) => g.table.code, (g) => g.metrics, sortKey, sortDir) : []);
	const all = $derived(plan ? [plan.dapilTable, ...kabsSorted.flatMap((g) => [g.table, ...g.kecs])] : []);

	// a new dapil starts fully expanded
	$effect(() => {
		void dapilId;
		fold.reset();
	});

	// votes / rank / change need a party: without one, fall back to code order
	$effect(() => {
		if (!partyName && sortOptions.find((o) => o.key === sortKey)?.needsParty) {
			sortKey = "code";
			sortDir = defaultDir("code");
		}
	});

	const foldGroups = $derived([
		{ label: "Dapil", keys: plan ? [plan.dapilTable.key] : [] },
		{ label: "Kab/Kota", keys: plan?.kabs.map((k) => k.table.key) ?? [] },
		{ label: "Kecamatan", keys: plan?.kabs.flatMap((k) => k.kecs.map((c) => c.key)) ?? [] },
	]);

	const infoText = $derived.by(() => {
		if (!plan) return "Pilih dapil untuk menampilkan peringkat partai.";
		const hint = partyName ? "" : " — pilih partai untuk melihat peringkatnya.";
		return `${plan.label}: ${plan.kabs.length} kota/kabupaten, ${plan.nKec} kecamatan; top ${TOP_N} partai per wilayah (persen dari total suara partai di wilayah itu).${hint}`;
	});

	// ---- copy -----------------------------------------------------------
	// Plain integers (a thousands comma would be read as a decimal mark by an
	// Indonesian-locale sheet) and shares as "NN.NN%".
	// A dapil whose votes are missing still has its seats: party and seats, most seats first.
	function seatOnlyRows(s: DapilSeats): { name: string; n: number }[] {
		return Object.entries(s.byParty)
			.map(([code, n]) => ({ name: store.partyMap[`jml_suara_total_${code}`] ?? code, n }))
			.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
	}

	function tableText(t: RankTable): string {
		const title = t.path.join(SEP) + t.suffix + t.seatText;
		if (t.total === null) {
			if (!t.seats) return tsv([[title], [`Data suara ${year} tidak tersedia`]]);
			return tsv([[title], [`Data suara ${year} tidak tersedia`], ["Partai", `Kursi ${year}`], ...seatOnlyRows(t.seats).map((r) => [r.name, r.n]), ["Total kursi", t.seats.total]]);
		}
		const seatCell = (r: RankedParty) => (t.seats ? [seatCount(t.seats, r.code) ?? ""] : []);
		return tsv([
			[title],
			t.seats ? [...HEADER, `Kursi ${year}`] : HEADER,
			...t.rows.map((r) => [r.rank, r.name, Math.trunc(r.votes), `${r.pct.toFixed(2)}%`, ...seatCell(r)]),
			["", "Total suara", Math.trunc(t.total), "100.00%", ...(t.seats ? [t.seats.total] : [])],
		]);
	}

	// One row per displayed party per table (in the current kab/kota order),
	// breadcrumb split into columns, expenditure per capita in rupiah where it exists.
	function longRows(): (string | number)[][] {
		const out: (string | number)[][] = [];
		for (const t of all) {
			const path = [...t.path, "", "", ""].slice(0, 3);
			const head = [t.level, t.path.join(SEP), ...path, t.code];
			const rp = t.exp === null ? "" : toRupiah(t.exp);
			const totalSeats = t.seats ? t.seats.total : "";
			if (t.total === null) {
				if (t.seats) for (const r of seatOnlyRows(t.seats)) out.push([...head, "", r.name, "", "", "", rp, r.n, totalSeats]);
				else out.push([...head, "", "", "", "", "", rp, "", ""]);
			}
			for (const r of t.rows) out.push([...head, r.rank, r.name, Math.trunc(r.votes), `${r.pct.toFixed(2)}%`, Math.trunc(t.total ?? 0), rp, t.seats ? (seatCount(t.seats, r.code) ?? "") : "", totalSeats]);
		}
		return out;
	}

	const copyTable = (t: RankTable) => copyTsv(tableText(t), `Tabel ${t.path.join(SEP)}`);
	const copyAll = () => plan && copyTsv(tsv([LONG_COLUMNS, ...longRows()]), "Semua tabel");
</script>

{#snippet card(t: RankTable, g?: KabGroup)}
	<RankCard
		level={t.fold}
		path={t.path}
		suffix={t.suffix}
		suffixTitle={EXPENSE_HINT}
		seatText={t.seatText}
		seatTitle={SEATS_HINT}
		badge={g ? chipText(sortKey, g.metrics) : ""}
		summary={t.summary}
		missingText={t.total === null && !t.seats ? `Data suara ${year} tidak tersedia untuk wilayah ini.` : undefined}
		collapsed={fold.is(t.key)}
		onToggle={() => fold.toggle(t.key)}
		onCopy={() => copyTable(t)}
	>
		{#snippet actions()}
			{#if g}{@render kecToggle(g)}{/if}
		{/snippet}
		{#if t.total === null}
			{#if t.seats}
				<div class="table-scroll">
					<table class="rank-table">
						<thead>
							<tr>
								<th class="party">Partai</th>
								<th class="num">Kursi {year}</th>
							</tr>
						</thead>
						<tbody>
							{#each seatOnlyRows(t.seats) as r (r.name)}
								<tr class:sel={r.name === partyName}>
									<td class="party">{r.name}</td>
									<td class="num">{r.n}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		{:else}
			<div class="table-scroll">
				<table class="rank-table">
					<thead>
						<tr>
							<th class="c">Peringkat</th>
							<th class="party">Partai</th>
							<th class="num">Suara {year}</th>
							<th class="num">% Total Suara</th>
							{#if t.seats}<th class="num grp-start">Kursi</th>{/if}
						</tr>
					</thead>
					<tbody>
						{#each t.rows as r, i (r.name)}
							{#if t.gap && i === TOP_N}
								<tr class="gap"><td colspan={t.seats ? 5 : 4}>⋯</td></tr>
							{/if}
							<tr class:sel={r.name === partyName}>
								<td class="c">{r.rank}</td>
								<td class="party">{r.name}</td>
								<td class="num">{Math.trunc(r.votes).toLocaleString("en-US")}</td>
								<td class="num">{r.pct.toFixed(2)}%</td>
								{#if t.seats}<td class="num grp-start">{seatCount(t.seats, r.code) ?? "-"}</td>{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}
	</RankCard>
{/snippet}

{#snippet kecToggle(g: KabGroup)}
	{@const keys = g.kecs.map((k) => k.key)}
	{#if keys.length}
		<button onclick={() => fold.set(keys, !fold.allCollapsed(keys))} title="Ciutkan atau bentangkan semua kecamatan di {g.table.path[1]}">
			{fold.allCollapsed(keys) ? "Bentangkan" : "Ciutkan"} kecamatan ({keys.length})
		</button>
	{/if}
{/snippet}

<div class="tab-body">
	<div class="controls-bar">
		<label>
			Dapil:
			<select bind:value={dapilId}>
				<option value="">-</option>
				{#each hierarchy.dapil as d (d.id)}
					<option value={d.id}>{d.label}</option>
				{/each}
			</select>
		</label>
		<label>
			Partai:
			<select bind:value={partyName}>
				<option value="">-</option>
				{#each parties as p (p)}
					<option value={p}>{p}</option>
				{/each}
			</select>
		</label>
		<SortBar options={sortOptions} bind:key={sortKey} bind:dir={sortDir} hasParty={!!partyName} />
		<button onclick={copyAll} disabled={!plan}>Salin semua</button>
	</div>
	{#if plan}<FoldBar {fold} groups={foldGroups} />{/if}
	<div class="info-line">{infoText}</div>

	<div class="rank-scroll">
		{#if plan}
			<div class="rank-top">{@render card(plan.dapilTable)}</div>
			{#each kabsSorted as g (g.table.code)}
				<section class="kab-group">
					{@render card(g.table, g)}
					<div class="kec-grid">
						{#each g.kecs as k (k.code)}
							{@render card(k)}
						{/each}
					</div>
				</section>
			{/each}
		{/if}
	</div>
</div>
