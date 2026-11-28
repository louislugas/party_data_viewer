// Joins BPS "Pengeluaran per Kapita Disesuaikan" (metode baru; ribu rupiah /
// orang / tahun) to the election hierarchy, per year, by region CODE:
//
//   prov  -> every dapil of the province (BALI -> BALI 01, ACEH -> ACEH 01 + 02)
//   kab   -> the kota/kabupaten
//
// The BPS file is one flat list: an ALL CAPS row opens a province, the mixed-case
// rows under it are its kab/kota. Names are matched after normalising (upper
// case, only A-Z/0-9), plus an explicit alias file for the handful of spellings
// that differ (data-source/bps/bps_name_aliases.csv, keyed by region code).
//
// Province splits are the one real complication. In each file a kabupaten can be
// listed twice - under its old province and under its new one - with a number in
// only one of them ("-" = no data). So a kab/kota prefers the BPS row in its OWN
// province's block, and falls back to any other row of the same name that has a
// number. Provinces have no such fallback: a province BPS has no figure for in
// a year (the four new Papua provinces in 2019) simply has none.
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import type { ExpenseBundle, ExpenseYear, HierarchyBundle } from "../shared/types";

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

interface BpsRow {
	block: string; // the province block this row sits in (BPS spelling)
	name: string;
	value: number | null; // null = "-" / empty
}

function parseBps(path: string): { provinces: BpsRow[]; regions: BpsRow[] } {
	const rows = parse(readFileSync(path, "utf-8"), { bom: true, relax_column_count: true, skip_empty_lines: true }) as string[][];
	const provinces: BpsRow[] = [];
	const regions: BpsRow[] = [];
	let block = "";
	for (const r of rows.slice(3)) {
		// the first 3 lines are headers: title, metric name, year
		const name = (r[0] ?? "").trim();
		if (!name) continue;
		const raw = (r[1] ?? "").trim();
		const value = raw === "" || raw === "-" ? null : Number(raw);
		if (value !== null && Number.isNaN(value)) throw new Error(`${path}: bad number "${raw}" for ${name}`);
		const isProvince = name === name.toUpperCase() && /[A-Z]/.test(name);
		if (name === "INDONESIA") continue; // national row
		if (isProvince) {
			block = name;
			provinces.push({ block, name, value });
		} else {
			regions.push({ block, name, value });
		}
	}
	return { provinces, regions };
}

export interface ExpenseReport {
	year: string;
	provMatched: number;
	provTotal: number;
	provNoData: string[];
	kabMatched: number;
	kabTotal: number;
	kabNoData: string[];
	kabFromOtherBlock: number;
	conflicts: string[];
	aliasesUsed: number;
}

export function buildExpense(
	hierarchy: HierarchyBundle,
	files: { y2019: string; y2024: string },
	aliasCsvPath: string,
): { bundle: ExpenseBundle; reports: ExpenseReport[] } {
	const aliases = parse(readFileSync(aliasCsvPath, "utf-8"), { columns: true, bom: true, skip_empty_lines: true }) as { level: string; code: string; bps_name: string }[];
	const provAlias = new Map(aliases.filter((a) => a.level === "prov").map((a) => [a.code, a.bps_name]));
	const kabAlias = new Map(aliases.filter((a) => a.level === "kab").map((a) => [a.code, a.bps_name]));

	const provOfDapil = new Map(hierarchy.dapil.map((d) => [d.id, d.provCode]));
	const provOfKab = new Map(hierarchy.kab.map((k) => [k.code, provOfDapil.get(k.dapilId) ?? ""]));
	// BPS province-block spelling (normalised) -> province code, so "KEP. BANGKA
	// BELITUNG" and "KEPULAUAN BANGKA BELITUNG" count as the same block.
	const provCodeOfBlock = new Map<string, string>();
	for (const p of hierarchy.prov) provCodeOfBlock.set(norm(provAlias.get(p.code) ?? p.name), p.code);

	const reports: ExpenseReport[] = [];
	const result: Record<string, ExpenseYear> = {};

	for (const [key, path] of Object.entries(files) as ["y2019" | "y2024", string][]) {
		const year = key.slice(1);
		const { provinces, regions } = parseBps(path);
		const out: ExpenseYear = { prov: {}, kab: {} };
		const rep: ExpenseReport = { year, provMatched: 0, provTotal: hierarchy.prov.length, provNoData: [], kabMatched: 0, kabTotal: hierarchy.kab.length, kabNoData: [], kabFromOtherBlock: 0, conflicts: [], aliasesUsed: 0 };

		const provByNorm = new Map(provinces.map((p) => [norm(p.name), p]));
		for (const p of hierarchy.prov) {
			const row = provByNorm.get(norm(provAlias.get(p.code) ?? p.name));
			if (provAlias.has(p.code)) rep.aliasesUsed++;
			if (row && row.value !== null) {
				out.prov[p.code] = row.value;
				rep.provMatched++;
			} else {
				rep.provNoData.push(`${p.code} ${p.name}`);
			}
		}

		const regionsByNorm = new Map<string, BpsRow[]>();
		for (const r of regions) {
			const k = norm(r.name);
			(regionsByNorm.get(k) ?? regionsByNorm.set(k, []).get(k)!).push(r);
		}
		for (const k of hierarchy.kab) {
			const bpsName = kabAlias.get(k.code);
			if (bpsName) rep.aliasesUsed++;
			const withNumber = (regionsByNorm.get(norm(bpsName ?? k.name)) ?? []).filter((r) => r.value !== null);
			if (!withNumber.length) {
				rep.kabNoData.push(`${k.code} ${k.name}`);
				continue;
			}
			const ownProv = provOfKab.get(k.code);
			const inOwnBlock = withNumber.filter((r) => provCodeOfBlock.get(norm(r.block)) === ownProv);
			const pick = inOwnBlock.length ? inOwnBlock : withNumber;
			if (!inOwnBlock.length) rep.kabFromOtherBlock++;
			if (new Set(pick.map((r) => r.value)).size > 1) rep.conflicts.push(`${k.code} ${k.name}: ${pick.map((r) => `${r.block}=${r.value}`).join(", ")}`);
			out.kab[k.code] = pick[0].value as number;
			rep.kabMatched++;
		}
		result[key] = out;
		reports.push(rep);
	}

	return {
		bundle: {
			unit: "ribu rupiah / orang / tahun",
			source: "BPS - Pengeluaran per Kapita Disesuaikan (metode baru)",
			y2019: result.y2019,
			y2024: result.y2024,
		},
		reports,
	};
}
