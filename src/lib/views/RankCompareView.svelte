<script lang="ts">
	// "Analisis Ranking Partai" - the combination of the 2024 ranking tab and
	// "Analisa Partai": for one dapil and every kota/kabupaten and kecamatan under
	// it, a top-5 table (by 2024 votes, plus the chosen party when it is outside
	// the top 5) that shows BOTH years side by side - rank, votes and share of the
	// region's total in 2019 and 2024 - and the difference (votes, % change and
	// rank change; ▲ = moved up). Parties are matched across years with the same
	// table "Analisa Partai" uses (PARTY_MATCH): several parties changed their KPU
	// number or abbreviation, and some only stood in one year (NC).
	//
	// Under every dapil and kab/kota card, an arrow chart of the chosen party's
	// 2019 -> 2024 votes for the regions below it (kab/kota in a dapil, kecamatan
	// in a kab/kota) - the same chart as the sidebar of "Analisa Partai".
	//
	// The dapil and kab/kota titles also carry the BPS expenditure per capita of both
	// years ("BALI 01 - Rp14.146.000 (2019) - Rp14.920.000 (2024)"; a dapil takes its
	// province's figure). "Urutkan kab/kota" reorders the kota/kabupaten cards below
	// the dapil by votes, rank, expenditure, change or code (default).
	//
	// The dapil card (and only the dapil card) also carries the DPR RI seats won in
	// both years: "BALI 01 - Rp14.146.000 (2019) - Rp14.920.000 (2024) - total 9
	// kursi" - or "total 4 kursi (2019) & 5 kursi (2024)" when they differ - and
	// Kursi 2024 / Kursi 2019 / Selisih Kursi columns (▲ = won more seats in 2024).
	//
	// Cards minimize (▾/▸), per level with Ciutkan/Bentangkan; "Salin" per card
	// and per arrow chart, "Salin semua" for the whole tab.
	import { CHILD_LABEL, PARTY_MATCH } from "../../../shared/partyConfig";
	import { buildArrowEntries, buildView, computeDelta, fmtCell, fmtPct, type ArrowEntry } from "../../../shared/view";
	import type { BuildViewResult, CellValue, DapilSeats, ExpenseBundle, HierarchyBundle, SeatsBundle, StoreBundle } from "../../../shared/types";
	import ArrowChart from "../components/ArrowChart.svelte";
	import FoldBar from "../components/FoldBar.svelte";
	import RankCard from "../components/RankCard.svelte";
	import SortBar from "../components/SortBar.svelte";
	import { copyTsv, tsv } from "../copy";
	import { EXPENSE_HINT, expenseOf, expenseSuffix, toRupiah } from "../expense";
	import { Fold, foldKey, type FoldLevel } from "../fold.svelte";
	import { rankRegion, SEP, TOP_N, type RankedParty } from "../ranking";
	import { SEATS_HINT, seatCount, seatDelta, seatsOf, seatsTitleBoth } from "../seats";
	import { chipText, defaultDir, emptyMetrics, sortByKey, sortOptionsFor, type KabMetrics, type SortDir, type SortKey } from "../ranksort";

	let {
		hierarchy,
		store2019,
		store2024,
		expense,
		seats,
	}: { hierarchy: HierarchyBundle; store2019: StoreBundle; store2024: StoreBundle; expense?: ExpenseBundle; seats?: SeatsBundle } = $props();

	type Entry = (typeof PARTY_MATCH)[number]; // [display name, 2019 number | null, 2024 number | null]
	type Level = "Dapil" | "Kota/Kabupaten" | "Kecamatan";

	interface CmpRow {
		name: string;
		rank24: number | null;
		votes24: CellValue;
		pct24: number | null;
		rank19: number | null;
		votes19: CellValue;
		pct19: number | null;
		dVotes: number | null;
		dPct: number | null;
		dRank: number | null; // rank19 - rank24: positive = moved up
		seat24: number | null | "NC"; // seats won (dapil tables only; null = no seat data)
		seat19: number | null | "NC";
		dSeat: number | null; // seat24 - seat19: positive = won more seats
	}
	interface CmpTable {
		level: Level;
		fold: FoldLevel;
		key: string;
		path: string[];
		code: string;
		suffix: string; // " - Rp9.603.000 (2019) - Rp10.811.000 (2024)" (dapil and kab/kota only)
		exp19: number | null; // BPS expenditure per capita, ribu rupiah / orang / tahun
		exp24: number | null;
		metrics: KabMetrics; // the chosen party's numbers, for the kab/kota sort
		seats19: DapilSeats | null; // seats won (dapil only)
		seats24: DapilSeats | null;
		seatText: string; // " - total 4 kursi" / " - total 4 kursi (2019) & 5 kursi (2024)"
		missing: boolean; // no data in either year
		total19: number | null;
		total24: number | null;
		rows: CmpRow[];
		gap: boolean;
		summary: string;
		arrow: ArrowEntry[]; // the chosen party across the regions below this one
		arrowLabel: string;
	}
	interface KabGroup {
		table: CmpTable;
		kecs: CmpTable[];
	}

	let dapilId = $state("");
	let partyName = $state("");
	let sortKey: SortKey = $state("code");
	let sortDir: SortDir = $state("low");
	const fold = new Fold();
	const sortOptions = sortOptionsFor("both");

	const names19 = $derived(store2019.partyCols.map((c) => store2019.partyMap[c] ?? c));
	const names24 = $derived(store2024.partyCols.map((c) => store2024.partyMap[c] ?? c));
	const by19 = new Map(PARTY_MATCH.filter((e) => e[1] !== null).map((e) => [e[1] as number, e]));
	const by24 = new Map(PARTY_MATCH.filter((e) => e[2] !== null).map((e) => [e[2] as number, e]));

	const hasData = (v: (number | null)[] | undefined): v is (number | null)[] => !!v && v.some((x) => x !== null);
	const pctText = (v: number | null) => (v === null ? "-" : `${v.toFixed(2)}%`);
	const signed = (v: number) => (v > 0 ? `+${v}` : String(v));
	const rankText = (v: number | null) => (v === null ? "-" : String(v));

	function rankMove(d: number | null): string {
		if (d === null) return "-";
		return d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : "=";
	}

	// Puts a region's BPS expenditure per capita on its table: the title ending and the sort value.
	function setExpense(t: CmpTable, e19: number | null, e24: number | null) {
		t.exp19 = e19;
		t.exp24 = e24;
		t.metrics.exp19 = e19;
		t.metrics.exp24 = e24;
		t.suffix = expenseSuffix([
			{ year: "2019", value: e19 },
			{ year: "2024", value: e24 },
		]);
	}

	// One region's table. values19/values24 are aligned with each store's partyCols
	// (undefined/all-null = no data that year).
	function makeTable(
		level: Level,
		fl: FoldLevel,
		path: string[],
		code: string,
		values19: (number | null)[] | undefined,
		values24: (number | null)[] | undefined,
		sel: Entry | undefined,
		arrow: ArrowEntry[],
		dapilSeats: [DapilSeats | null, DapilSeats | null] = [null, null],
		seatNote = "",
	): CmpTable {
		const [s19, s24] = dapilSeats;
		const t: CmpTable = { level, fold: fl, key: foldKey(fl, code), path, code, suffix: "", exp19: null, exp24: null, metrics: emptyMetrics(), seats19: s19, seats24: s24, seatText: seatsTitleBoth(s19, s24), missing: false, total19: null, total24: null, rows: [], gap: false, summary: "", arrow, arrowLabel: "" };
		const r19 = hasData(values19) ? rankRegion(values19, store2019.partyCols, names19) : null;
		const r24 = hasData(values24) ? rankRegion(values24, store2024.partyCols, names24) : null;
		if (!r19 && !r24) {
			t.missing = true;
			return t;
		}
		t.total19 = r19?.total ?? null;
		t.total24 = r24?.total ?? null;
		const l19 = new Map<number, RankedParty>(r19?.ranked.map((r) => [r.code, r]) ?? []);
		const l24 = new Map<number, RankedParty>(r24?.ranked.map((r) => [r.code, r]) ?? []);

		// the chosen party's numbers in both years (for the kab/kota sort)
		const pa = sel && sel[1] !== null ? l19.get(sel[1]) : undefined;
		const pb = sel && sel[2] !== null ? l24.get(sel[2]) : undefined;
		t.metrics = {
			...emptyMetrics(),
			votes19: pa?.votes ?? null,
			votes24: pb?.votes ?? null,
			rank19: pa?.rank ?? null,
			rank24: pb?.rank ?? null,
			dVotes: pa && pb ? pb.votes - pa.votes : null,
			dRank: pa && pb ? pa.rank - pb.rank : null,
		};

		const rowFor = (e: Entry): CmpRow => {
			const a = e[1] !== null ? l19.get(e[1]) : undefined;
			const b = e[2] !== null ? l24.get(e[2]) : undefined;
			const votes19: CellValue = e[1] === null ? "NC" : (a?.votes ?? null);
			const votes24: CellValue = e[2] === null ? "NC" : (b?.votes ?? null);
			const { delta, pct } = computeDelta(votes19, votes24);
			return {
				name: e[0],
				rank24: b?.rank ?? null,
				votes24,
				pct24: b?.pct ?? null,
				rank19: a?.rank ?? null,
				votes19,
				pct19: a?.pct ?? null,
				dVotes: delta,
				dPct: pct,
				dRank: a && b ? a.rank - b.rank : null,
				seat24: e[2] === null ? "NC" : seatCount(s24, e[2]),
				seat19: e[1] === null ? "NC" : seatCount(s19, e[1]),
				dSeat: seatDelta(e[1] === null ? null : seatCount(s19, e[1]), e[2] === null ? null : seatCount(s24, e[2])),
			};
		};

		// The top 5 follow 2024; a region with no 2024 data falls back to 2019.
		const primary = r24 ?? r19!;
		const lookup = r24 ? by24 : by19;
		const top = primary.ranked.slice(0, TOP_N).map((r) => rowFor(lookup.get(r.code)!));
		t.rows = top;
		if (sel && !top.some((r) => r.name === sel[0])) {
			t.rows = [...top, rowFor(sel)];
			const code = r24 ? sel[2] : sel[1];
			const idx = code === null ? -1 : primary.ranked.findIndex((r) => r.code === code);
			t.gap = idx === -1 || idx > TOP_N;
		}

		const bits = [`Total suara 2019: ${r19 ? Math.trunc(r19.total).toLocaleString("en-US") : "-"}`, `2024: ${r24 ? Math.trunc(r24.total).toLocaleString("en-US") : "-"}`];
		const dt = computeDelta(r19?.total ?? null, r24?.total ?? null);
		if (dt.pct !== null) bits[1] += ` (${fmtPct(dt.pct)})`;
		let summary = bits.join(" · ");
		if (sel) {
			const me = t.rows.find((r) => r.name === sel[0])!;
			const r = (x: number | null, nc: boolean) => (nc ? "NC" : x === null ? "-" : String(x));
			summary += `   |   ${sel[0]}: peringkat ${r(me.rank19, sel[1] === null)} → ${r(me.rank24, sel[2] === null)}`;
			if (me.dRank !== null) summary += ` (${rankMove(me.dRank)})`;
			if (me.dPct !== null) summary += `, suara ${fmtPct(me.dPct)}`;
		}
		if (seatNote) summary += `   |   ${seatNote}`;
		if (!r19) summary += "   |   (tanpa data 2019)";
		if (!r24) summary += "   |   (tanpa data 2024)";
		t.summary = summary;
		return t;
	}

	const plan = $derived.by(() => {
		const dapil = hierarchy.dapil.find((d) => d.id === dapilId);
		if (!dapil) return null;
		const label = dapil.label;
		const sel = PARTY_MATCH.find((e) => e[0] === partyName);
		const col19 = sel && sel[1] !== null ? `jml_suara_total_${sel[1]}` : null;
		const col24 = sel && sel[2] !== null ? `jml_suara_total_${sel[2]}` : null;
		// Only a party that stood in BOTH years has anything to compare in a chart.
		const arrowOf = (v19: BuildViewResult, v24: BuildViewResult): ArrowEntry[] =>
			col19 && col24 ? buildArrowEntries(v19, v24, col19, col24, store2019.partyCols, store2024.partyCols) : [];
		const rowValues = (v: BuildViewResult, code: string) => v.rows.find((r) => r.code === code)?.values;

		const prov19 = buildView("provinsi", { provCode: dapil.provCode }, hierarchy, store2019);
		const prov24 = buildView("provinsi", { provCode: dapil.provCode }, hierarchy, store2024);
		const kab19 = buildView("dapil", { dapilId }, hierarchy, store2019);
		const kab24 = buildView("dapil", { dapilId }, hierarchy, store2024);

		const dapilTable = makeTable("Dapil", "dapil", [label], dapilId, rowValues(prov19, dapilId), rowValues(prov24, dapilId), sel, arrowOf(kab19, kab24), [seatsOf(seats, "2019", dapilId), seatsOf(seats, "2024", dapilId)], seats?.notes2019?.[dapilId] ?? "");
		dapilTable.arrowLabel = CHILD_LABEL.dapil;
		setExpense(dapilTable, expenseOf(expense, "2019", "prov", dapil.provCode), expenseOf(expense, "2024", "prov", dapil.provCode));

		const kabs: KabGroup[] = kab24.rows.map((kab) => {
			const kec19 = buildView("kabkota", { kabCode: kab.code }, hierarchy, store2019);
			const kec24 = buildView("kabkota", { kabCode: kab.code }, hierarchy, store2024);
			const table = makeTable("Kota/Kabupaten", "kab", [label, kab.name], kab.code, rowValues(kab19, kab.code), kab.values, sel, arrowOf(kec19, kec24));
			table.arrowLabel = CHILD_LABEL.kabkota;
			setExpense(table, expenseOf(expense, "2019", "kab", kab.code), expenseOf(expense, "2024", "kab", kab.code));
			return {
				table,
				kecs: kec24.rows.map((kec) =>
					makeTable("Kecamatan", "kec", [label, kab.name, kec.name], kec.code, rowValues(kec19, kec.code), kec.values, sel, []),
				),
			};
		});
		return { label, dapilTable, kabs, nKec: kabs.reduce((s, k) => s + k.kecs.length, 0) };
	});

	// the kab/kota groups in the chosen order (their kecamatan stay with them)
	const kabsSorted = $derived(plan ? sortByKey(plan.kabs, (g) => g.table.code, (g) => g.table.metrics, sortKey, sortDir) : []);
	const all = $derived(plan ? [plan.dapilTable, ...kabsSorted.flatMap((g) => [g.table, ...g.kecs])] : []);

	// votes / rank / change need a party: without one, fall back to code order
	$effect(() => {
		if (!partyName && sortOptions.find((o) => o.key === sortKey)?.needsParty) {
			sortKey = "code";
			sortDir = defaultDir("code");
		}
	});

	// a new dapil starts fully expanded
	$effect(() => {
		void dapilId;
		fold.reset();
	});

	const foldGroups = $derived([
		{ label: "Dapil", keys: plan ? [plan.dapilTable.key] : [] },
		{ label: "Kab/Kota", keys: plan?.kabs.map((k) => k.table.key) ?? [] },
		{ label: "Kecamatan", keys: plan?.kabs.flatMap((k) => k.kecs.map((c) => c.key)) ?? [] },
	]);

	const infoText = $derived.by(() => {
		if (!plan) return "Pilih dapil untuk menampilkan peringkat partai 2019 dibanding 2024.";
		const hint = partyName ? "" : " Pilih partai untuk melihat grafik panah dan peringkatnya.";
		return `${plan.label}: ${plan.kabs.length} kota/kabupaten, ${plan.nKec} kecamatan; top ${TOP_N} partai (diurutkan menurut suara 2024) per wilayah, 2019 di kiri dan 2024 di kanan, persen dari total suara partai di wilayah itu. ▲ = naik peringkat.${hint}`;
	});

	// ---- copy -----------------------------------------------------------
	// Column order everywhere (screen and copy): party, then 2019 on the left, 2024
	// on the right, then the differences. The seat columns exist on dapil tables only.
	const headerFor = (withSeats: boolean) => [
		"Partai",
		"Peringkat 2019", "Suara 2019", "% 2019", ...(withSeats ? ["Kursi 2019"] : []),
		"Peringkat 2024", "Suara 2024", "% 2024", ...(withSeats ? ["Kursi 2024"] : []),
		"Selisih Suara", "% Perubahan", "Selisih Peringkat", ...(withSeats ? ["Selisih Kursi"] : []),
	];
	const hasSeats = (t: CmpTable) => t.seats19 !== null || t.seats24 !== null;
	const seatRaw = (v: number | null | "NC") => (v === null ? "" : v);
	const seatCell = (v: number | null | "NC") => (v === null ? "-" : v);
	const cellRaw = (v: CellValue) => (v === "NC" ? "NC" : v === null ? "" : Math.trunc(v));
	const cellDelta = (v: number | null) => (v === null ? "" : Math.trunc(v));
	const pctRaw = (v: number | null) => (v === null ? "" : `${v.toFixed(2)}%`);
	const changeRaw = (v: number | null) => (v === null ? "" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);

	function tableText(t: CmpTable): string {
		const title = t.path.join(SEP) + t.suffix + t.seatText;
		if (t.missing) return tsv([[title], ["Data suara tidak tersedia"]]);
		const d = computeDelta(t.total19, t.total24);
		const withSeats = hasSeats(t);
		const seatDiff = t.seats19 && t.seats24 ? signed(t.seats24.total - t.seats19.total) : "";
		return tsv([
			[title],
			headerFor(withSeats),
			...t.rows.map((r) => [
				r.name,
				r.rank19 ?? "", cellRaw(r.votes19), pctRaw(r.pct19), ...(withSeats ? [seatRaw(r.seat19)] : []),
				r.rank24 ?? "", cellRaw(r.votes24), pctRaw(r.pct24), ...(withSeats ? [seatRaw(r.seat24)] : []),
				cellDelta(r.dVotes), changeRaw(r.dPct), r.dRank === null ? "" : signed(r.dRank), ...(withSeats ? [r.dSeat === null ? "" : signed(r.dSeat)] : []),
			]),
			[
				"Total suara",
				"", t.total19 === null ? "" : Math.trunc(t.total19), t.total19 === null ? "" : "100.00%", ...(withSeats ? [t.seats19?.total ?? ""] : []),
				"", t.total24 === null ? "" : Math.trunc(t.total24), t.total24 === null ? "" : "100.00%", ...(withSeats ? [t.seats24?.total ?? ""] : []),
				cellDelta(d.delta), changeRaw(d.pct), "", ...(withSeats ? [seatDiff] : []),
			],
		]);
	}

	function arrowText(t: CmpTable): string {
		return tsv([
			[`${partyName} per ${t.arrowLabel} di ${t.path.join(SEP)}`],
			[t.arrowLabel, "Suara 2019", "Suara 2024", "Selisih", "% Perubahan"],
			...t.arrow.map((e) => {
				const { delta, pct } = computeDelta(e.v19, e.v24);
				return [e.name, cellRaw(e.v19), cellRaw(e.v24), cellDelta(delta), changeRaw(pct)];
			}),
		]);
	}

	// same order as the screen: 2019 first, then 2024, then the differences, then region totals
	const LONG_COLUMNS = ["level", "wilayah", "dapil", "kota_kabupaten", "kecamatan", "kode", "partai", "peringkat_2019", "suara_2019", "persen_2019", "kursi_2019", "peringkat_2024", "suara_2024", "persen_2024", "kursi_2024", "selisih_suara", "persen_perubahan", "selisih_peringkat", "selisih_kursi", "total_2019", "total_2024", "pengeluaran_per_kapita_2019_rp", "pengeluaran_per_kapita_2024_rp", "total_kursi_2019", "total_kursi_2024"];

	function longRows(): (string | number)[][] {
		const out: (string | number)[][] = [];
		for (const t of all) {
			const path = [...t.path, "", "", ""].slice(0, 3);
			const head = [t.level, t.path.join(SEP), ...path, t.code];
			const rp = [t.exp19 === null ? "" : toRupiah(t.exp19), t.exp24 === null ? "" : toRupiah(t.exp24)];
			const tot = [t.seats19?.total ?? "", t.seats24?.total ?? ""];
			if (t.missing) out.push([...head, ...Array(15).fill(""), ...rp, ...tot]);
			const ws = hasSeats(t);
			for (const r of t.rows)
				out.push([
					...head, r.name,
					r.rank19 ?? "", cellRaw(r.votes19), pctRaw(r.pct19), ws ? seatRaw(r.seat19) : "",
					r.rank24 ?? "", cellRaw(r.votes24), pctRaw(r.pct24), ws ? seatRaw(r.seat24) : "",
					cellDelta(r.dVotes), changeRaw(r.dPct), r.dRank === null ? "" : signed(r.dRank), ws && r.dSeat !== null ? signed(r.dSeat) : "",
					t.total19 === null ? "" : Math.trunc(t.total19), t.total24 === null ? "" : Math.trunc(t.total24),
					...rp, ...tot,
				]);
		}
		return out;
	}

	const copyTable = (t: CmpTable) => copyTsv(tableText(t), `Tabel ${t.path.join(SEP)}`);
	const copyArrow = (t: CmpTable) => copyTsv(arrowText(t), `Data grafik ${partyName}`);
	const copyAll = () => plan && copyTsv(tsv([LONG_COLUMNS, ...longRows()]), "Semua tabel");

	const moveClass = (d: number | null) => (d === null ? "" : d > 0 ? "pos" : d < 0 ? "neg" : "");
	const changeClass = (d: number | null) => (d === null || d === 0 ? "" : d > 0 ? "pos" : "neg");
</script>

{#snippet card(t: CmpTable, g?: KabGroup)}
	<RankCard
		level={t.fold}
		path={t.path}
		suffix={t.suffix}
		suffixTitle={EXPENSE_HINT}
		seatText={t.seatText}
		seatTitle={SEATS_HINT}
		badge={g ? chipText(sortKey, t.metrics) : ""}
		summary={t.summary}
		missingText={t.missing ? "Data suara 2019 dan 2024 tidak tersedia untuk wilayah ini." : undefined}
		collapsed={fold.is(t.key)}
		onToggle={() => fold.toggle(t.key)}
		onCopy={() => copyTable(t)}
	>
		{#snippet actions()}
			{#if g}{@render kecToggle(g)}{/if}
		{/snippet}
		<div class="table-scroll">
			<table class="rank-table">
				<thead>
					<tr>
						<th class="party">Partai</th>
						<th class="c grp-start">Peringkat 2019</th>
						<th class="num">Suara 2019</th>
						<th class="num">% 2019</th>
						{#if hasSeats(t)}<th class="num">Kursi 2019</th>{/if}
						<th class="c grp-start">Peringkat 2024</th>
						<th class="num">Suara 2024</th>
						<th class="num">% 2024</th>
						{#if hasSeats(t)}<th class="num">Kursi 2024</th>{/if}
						<th class="num grp-start">Selisih Suara</th>
						<th class="num">% Perubahan</th>
						<th class="c">Selisih Peringkat</th>
						{#if hasSeats(t)}<th class="c">Selisih Kursi</th>{/if}
					</tr>
				</thead>
				<tbody>
					{#each t.rows as r, i (r.name)}
						{#if t.gap && i === TOP_N}
							<tr class="gap"><td colspan={hasSeats(t) ? 13 : 10}>⋯</td></tr>
						{/if}
						<tr class:sel={r.name === partyName}>
							<td class="party">{r.name}</td>
							<td class="c grp-start">{r.rank19 ?? (r.votes19 === "NC" ? "NC" : "-")}</td>
							<td class="num">{fmtCell(r.votes19)}</td>
							<td class="num">{pctText(r.pct19)}</td>
							{#if hasSeats(t)}<td class="num">{seatCell(r.seat19)}</td>{/if}
							<td class="c grp-start">{r.rank24 ?? (r.votes24 === "NC" ? "NC" : "-")}</td>
							<td class="num">{fmtCell(r.votes24)}</td>
							<td class="num">{pctText(r.pct24)}</td>
							{#if hasSeats(t)}<td class="num">{seatCell(r.seat24)}</td>{/if}
							<td class="num grp-start {changeClass(r.dVotes)}">{r.dVotes === null ? "-" : fmtCell(r.dVotes)}</td>
							<td class="num {changeClass(r.dPct)}">{fmtPct(r.dPct)}</td>
							<td class="c {moveClass(r.dRank)}">{rankMove(r.dRank)}</td>
							{#if hasSeats(t)}<td class="c {moveClass(r.dSeat)}">{rankMove(r.dSeat)}</td>{/if}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if t.arrow.length}
			<div class="arrow-block">
				<div class="arrow-block-head">
					<span>{partyName}: suara 2019 → 2024 per {t.arrowLabel}</span>
					<button onclick={() => copyArrow(t)} title="Salin data grafik (tempel ke Excel/Sheets)">Salin</button>
				</div>
				<ArrowChart entries={t.arrow} maxHeight={260} />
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
				{#each PARTY_MATCH as [name] (name)}
					<option value={name}>{name}</option>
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
					<div class="kec-grid wide">
						{#each g.kecs as k (k.code)}
							{@render card(k)}
						{/each}
					</div>
				</section>
			{/each}
		{/if}
	</div>
</div>
