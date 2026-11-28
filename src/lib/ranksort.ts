// Ordering of the kota/kabupaten cards below a dapil in the three ranking tabs.
//
// Every kab/kota carries a KabMetrics for the chosen party: its votes and rank in
// each year, the region's BPS expenditure per capita, and the change from 2019 to
// 2024. The sort orders the kab/kota groups (each with its kecamatan below it) by
// one of them, highest or lowest first; regions without a value for the chosen
// metric always go last, whichever direction.
import { fmtRupiah } from "./expense";

export interface KabMetrics {
	votes19: number | null;
	votes24: number | null;
	rank19: number | null; // 1 = best
	rank24: number | null;
	exp19: number | null; // ribu rupiah / orang / tahun
	exp24: number | null;
	dVotes: number | null; // votes 2024 - votes 2019
	dRank: number | null; // rank 2019 - rank 2024: positive = moved up
}

export const emptyMetrics = (): KabMetrics => ({ votes19: null, votes24: null, rank19: null, rank24: null, exp19: null, exp24: null, dVotes: null, dRank: null });

export type SortKey = "code" | "votes19" | "votes24" | "rank19" | "rank24" | "exp19" | "exp24" | "dVotes" | "dRank";
export type SortDir = "high" | "low"; // "highest first" / "lowest first"

export interface SortOption {
	key: SortKey;
	label: string;
	needsParty: boolean; // votes / rank / change depend on the chosen party
}

const CODE: SortOption = { key: "code", label: "Kode wilayah (default)", needsParty: false };

// Which orderings a tab offers. A single-year tab sorts by its own year's votes,
// rank and expenditure, and by the change since the other year; the combined tab
// offers both years.
export function sortOptionsFor(mode: "2019" | "2024" | "both"): SortOption[] {
	const change: SortOption[] = [
		{ key: "dVotes", label: mode === "both" ? "Perubahan jumlah suara" : "Perubahan jumlah suara (2019→2024)", needsParty: true },
		{ key: "dRank", label: mode === "both" ? "Perubahan peringkat" : "Perubahan peringkat (2019→2024)", needsParty: true },
	];
	if (mode === "both") {
		return [
			CODE,
			{ key: "votes24", label: "Jumlah suara 2024", needsParty: true },
			{ key: "votes19", label: "Jumlah suara 2019", needsParty: true },
			{ key: "rank24", label: "Peringkat 2024", needsParty: true },
			{ key: "rank19", label: "Peringkat 2019", needsParty: true },
			{ key: "exp24", label: "Pengeluaran per kapita 2024", needsParty: false },
			{ key: "exp19", label: "Pengeluaran per kapita 2019", needsParty: false },
			...change,
		];
	}
	const y = mode === "2019" ? "19" : "24";
	return [
		CODE,
		{ key: `votes${y}` as SortKey, label: `Jumlah suara ${mode}`, needsParty: true },
		{ key: `rank${y}` as SortKey, label: `Peringkat ${mode}`, needsParty: true },
		{ key: `exp${y}` as SortKey, label: `Pengeluaran per kapita ${mode}`, needsParty: false },
		...change,
	];
}

// Code is ordered smallest first by default; everything else highest first.
export const defaultDir = (key: SortKey): SortDir => (key === "code" ? "low" : "high");

const isRank = (key: SortKey) => key === "rank19" || key === "rank24";

export function dirLabel(key: SortKey, dir: SortDir): string {
	if (key === "code") return dir === "low" ? "↑ Kecil → besar" : "↓ Besar → kecil";
	if (isRank(key)) return dir === "high" ? "↓ Tertinggi dulu (peringkat 1)" : "↑ Terendah dulu";
	return dir === "high" ? "↓ Tertinggi dulu" : "↑ Terendah dulu";
}

export function metricOf(m: KabMetrics, key: SortKey): number | null {
	return key === "code" ? null : m[key];
}

// Stable ordering by `key`. "Highest" is the largest value - except for a rank,
// where the highest rank is #1, the smallest number. Missing values go last.
export function sortByKey<T>(items: T[], codeOf: (t: T) => string, metricsOf: (t: T) => KabMetrics, key: SortKey, dir: SortDir): T[] {
	const byCode = (a: T, b: T) => codeOf(a).localeCompare(codeOf(b), undefined, { numeric: true });
	if (key === "code") return [...items].sort((a, b) => (dir === "low" ? byCode(a, b) : byCode(b, a)));
	const wantSmallFirst = isRank(key) ? dir === "high" : dir === "low";
	return [...items].sort((a, b) => {
		const va = metricOf(metricsOf(a), key);
		const vb = metricOf(metricsOf(b), key);
		if (va === null && vb === null) return byCode(a, b);
		if (va === null) return 1;
		if (vb === null) return -1;
		if (va === vb) return byCode(a, b);
		return wantSmallFirst ? va - vb : vb - va;
	});
}

const signed = (n: number) => (n > 0 ? `+${n.toLocaleString("en-US")}` : n.toLocaleString("en-US"));

// A short badge for a kab/kota card showing the value it is currently sorted by.
// Nothing for code (the title already shows it) or expenditure (it is in the title).
export function chipText(key: SortKey, m: KabMetrics): string {
	switch (key) {
		case "votes19":
		case "votes24": {
			const v = m[key];
			return v === null ? "" : `Suara ${key.slice(-2) === "19" ? "2019" : "2024"}: ${Math.trunc(v).toLocaleString("en-US")}`;
		}
		case "rank19":
		case "rank24": {
			const v = m[key];
			return v === null ? "" : `Peringkat ${key.slice(-2) === "19" ? "2019" : "2024"}: ${v}`;
		}
		case "dVotes":
			return m.dVotes === null ? "" : `Δ suara: ${signed(Math.trunc(m.dVotes))}`;
		case "dRank":
			return m.dRank === null ? "" : `Δ peringkat: ${m.dRank > 0 ? `▲ ${m.dRank}` : m.dRank < 0 ? `▼ ${-m.dRank}` : "="}`;
		default:
			return "";
	}
}

export { fmtRupiah };
