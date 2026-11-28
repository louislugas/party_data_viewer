// Party ranking within one region - shared by the three "Analisis Ranking
// Partai" tabs.

export interface RankedParty {
	col: string; // the store's vote column, e.g. "jml_suara_total_12"
	code: number; // party number (12)
	name: string;
	rank: number; // ties share a rank
	votes: number;
	pct: number; // share of the region's total (the sum of every party's votes)
}

export interface RankResult {
	ranked: RankedParty[]; // best first; parties with no data are left out
	total: number; // sum of the votes present (= suara sah partai)
	complete: boolean; // no party column was empty
}

// `values` is aligned with `partyCols` (a StoreBundle's columns); `names` gives
// each column's display name. Ties share a rank and are listed alphabetically.
export function rankRegion(values: (number | null)[], partyCols: string[], names: string[]): RankResult {
	const votes = values
		.map((v, i) => ({ col: partyCols[i], name: names[i], v }))
		.filter((x): x is { col: string; name: string; v: number } => x.v !== null);
	const total = votes.reduce((s, x) => s + x.v, 0);
	votes.sort((a, b) => b.v - a.v || a.name.localeCompare(b.name));
	const ranked: RankedParty[] = [];
	let prevVotes: number | null = null;
	let prevRank = 0;
	votes.forEach((x, i) => {
		const rank = x.v === prevVotes ? prevRank : i + 1;
		prevVotes = x.v;
		prevRank = rank;
		ranked.push({ col: x.col, code: Number(x.col.replace("jml_suara_total_", "")), name: x.name, rank, votes: x.v, pct: total ? (x.v / total) * 100 : 0 });
	});
	return { ranked, total, complete: votes.length === partyCols.length };
}

export const TOP_N = 5;
export const SEP = " › ";

// One party's votes and rank in a region, looked up by party number; nulls when
// the region has no data, the party didn't stand (code null) or has no row there.
export function partyInRegion(
	values: (number | null)[] | undefined,
	partyCols: string[],
	names: string[],
	code: number | null,
): { votes: number | null; rank: number | null } {
	if (!values || code === null || values.every((v) => v === null)) return { votes: null, rank: null };
	const r = rankRegion(values, partyCols, names).ranked.find((x) => x.code === code);
	return r ? { votes: r.votes, rank: r.rank } : { votes: null, rank: null };
}
