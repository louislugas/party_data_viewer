// BPS per-capita expenditure ("Pengeluaran per Kapita Disesuaikan") helpers.
// The data (see data-build/expense.ts) is in ribu rupiah per person per YEAR.
import type { ExpenseBundle } from "../../shared/types";

export type ExpenseYearKey = "2019" | "2024";

export const EXPENSE_HINT = "Pengeluaran per kapita disesuaikan, BPS (metode baru) - Rp/orang/tahun";

// 9603 (ribu) -> 9603000 rupiah
export const toRupiah = (ribu: number) => Math.round(ribu * 1000);

// "Rp9.603.000": "Rp" prefix with no space, dot as the thousands separator.
export function fmtRupiah(ribu: number): string {
	return "Rp" + String(toRupiah(ribu)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function expenseOf(expense: ExpenseBundle | undefined, year: ExpenseYearKey, level: "prov" | "kab", code: string): number | null {
	const v = expense?.[year === "2019" ? "y2019" : "y2024"]?.[level]?.[code];
	return v === undefined ? null : v;
}

// The title ending for a dapil / kab-kota card: " - Rp9.603.000" for one year, or
// " - Rp9.603.000 (2019) - Rp10.811.000 (2024)" for both. A year with no figure is
// left out (the four new Papua provinces have no 2019 figure); "" if neither has.
export function expenseSuffix(parts: { year?: string; value: number | null }[]): string {
	return parts
		.filter((p) => p.value !== null)
		.map((p) => ` - ${fmtRupiah(p.value as number)}${p.year ? ` (${p.year})` : ""}`)
		.join("");
}
