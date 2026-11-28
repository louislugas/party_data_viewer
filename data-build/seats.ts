// Joins the DPR RI seats won per dapil (data-source/seats/kursi_dpr_per_dapil_
// {2019,2024}.csv, scraped from kupasdapil.com) to the election hierarchy by
// dapil code (`kode` = dapil_id, e.g. 1101).
//
// The CSVs have one column per party, named with a short lower-case name. Those
// are turned back into each year's own KPU party number here, so the app can look
// a party's seats up the same way it looks up its votes (the stores key parties
// by "jml_suara_total_<number>").
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { PARTY_NAMES_2019 } from "../shared/partyConfig";
import type { DapilSeats, HierarchyBundle, SeatsBundle } from "../shared/types";

// 2019: the canonical KPU order (number = position), lower-cased.
const CODES_2019: Record<string, number> = Object.fromEntries(PARTY_NAMES_2019.map((n, i) => [n.toLowerCase(), i + 1]));

// 2024: party_code.csv numbers (1-17, 24).
const CODES_2024: Record<string, number> = {
	pkb: 1, gerindra: 2, pdip: 3, golkar: 4, nasdem: 5, buruh: 6, gelora: 7, pks: 8, pkn: 9,
	hanura: 10, garuda: 11, pan: 12, pbb: 13, demokrat: 14, psi: 15, perindo: 16, ppp: 17, ummat: 24,
};

export interface SeatsReport {
	year: string;
	dapil: number; // rows read
	matched: number; // rows whose kode is a dapil in the hierarchy
	seats: number; // total seats
	unknownDapil: string[]; // kode not in the hierarchy (dropped)
	notInFile: string[]; // hierarchy dapil with no row this year
}

function loadYear(path: string, codes: Record<string, number>, hierarchy: HierarchyBundle, year: string): { table: Record<string, DapilSeats>; report: SeatsReport } {
	const rows = parse(readFileSync(path, "utf-8"), { columns: true, skip_empty_lines: true, bom: true }) as Record<string, string>[];
	const known = new Set(hierarchy.dapil.map((d) => d.id));
	const table: Record<string, DapilSeats> = {};
	const unknownDapil: string[] = [];
	let seats = 0;

	const header = Object.keys(rows[0] ?? {});
	const partyCols = header.filter((c) => c !== "kode" && c !== "dapil" && c !== "total_kursi");
	const unknownCols = partyCols.filter((c) => !(c in codes));
	if (unknownCols.length) throw new Error(`${path}: party columns not in the code table: ${unknownCols.join(", ")}`);

	for (const row of rows) {
		const byParty: Record<string, number> = {};
		let sum = 0;
		for (const c of partyCols) {
			const n = Number(row[c]);
			if (!Number.isInteger(n) || n < 0) throw new Error(`${path}: ${row.kode} ${c} = "${row[c]}" is not a seat count`);
			sum += n;
			if (n > 0) byParty[String(codes[c])] = n;
		}
		const total = Number(row.total_kursi);
		if (sum !== total) throw new Error(`${path}: ${row.kode} ${row.dapil}: parties add up to ${sum} but total_kursi is ${total}`);
		if (!known.has(row.kode)) {
			unknownDapil.push(`${row.kode} ${row.dapil}`);
			continue;
		}
		if (row.kode in table) throw new Error(`${path}: duplicate kode ${row.kode}`);
		table[row.kode] = { total, byParty };
		seats += total;
	}
	return {
		table,
		report: { year, dapil: rows.length, matched: Object.keys(table).length, seats, unknownDapil, notInFile: hierarchy.dapil.filter((d) => !(d.id in table)).map((d) => d.label) },
	};
}

// In 2019 Papua and Papua Barat were one dapil each, covering the provinces as they
// were before the 2022 split. The same dapil codes (9101, 9201) are kept in 2024 but
// now cover a much smaller area, so their 2019 and 2024 seats are not like for like.
const PRE_SPLIT_2019: Record<string, string> = { "9101": "Papua", "9201": "Papua Barat" };

export function buildSeats(hierarchy: HierarchyBundle, files: { y2019: string; y2024: string }): { bundle: SeatsBundle; reports: SeatsReport[] } {
	const a = loadYear(files.y2019, CODES_2019, hierarchy, "2019");
	const b = loadYear(files.y2024, CODES_2024, hierarchy, "2024");
	const notes2019: Record<string, string> = {};
	for (const [id, prov] of Object.entries(PRE_SPLIT_2019)) {
		if (id in a.table) notes2019[id] = `Kursi 2019 = provinsi ${prov} sebelum pemekaran (wilayahnya lebih luas dari dapil ini sekarang), jadi tidak sebanding langsung.`;
	}
	return {
		bundle: { source: "kupasdapil.com (data KPU)", y2019: a.table, y2024: b.table, notes2019 },
		reports: [a.report, b.report],
	};
}
