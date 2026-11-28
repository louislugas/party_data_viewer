// DPR RI seats ("kursi") helpers for the ranking tabs. The data (see
// data-build/seats.ts) is seats won per dapil and year; only dapil cards use it.
import type { DapilSeats, SeatsBundle } from "../../shared/types";

export type SeatsYearKey = "2019" | "2024";

export const SEATS_HINT = "Jumlah kursi DPR RI yang dimenangkan di dapil ini";

export function seatsOf(seats: SeatsBundle | undefined, year: SeatsYearKey, dapilId: string): DapilSeats | null {
	return seats?.[year === "2019" ? "y2019" : "y2024"]?.[dapilId] ?? null;
}

// One party's seats in a dapil by the year's own party number. 0 when the dapil
// has seat data but the party won none; null when there is no seat data (or the
// party didn't stand that year, code = null).
export function seatCount(s: DapilSeats | null, code: number | null): number | null {
	if (!s || code === null) return null;
	return s.byParty[String(code)] ?? 0;
}

// Title ending for a single-year tab: " - total 4 kursi"; "" without seat data.
export function seatsTitle(s: DapilSeats | null): string {
	return s ? ` - total ${s.total} kursi` : "";
}

// Title ending for the combined tab: " - total 4 kursi" when both years agree,
// " - total 4 kursi (2019) & 5 kursi (2024)" when they differ, and the year is
// named when only one of them has seat data.
export function seatsTitleBoth(s19: DapilSeats | null, s24: DapilSeats | null): string {
	if (s19 && s24) {
		return s19.total === s24.total ? ` - total ${s19.total} kursi` : ` - total ${s19.total} kursi (2019) & ${s24.total} kursi (2024)`;
	}
	if (s19) return ` - total ${s19.total} kursi (2019)`;
	if (s24) return ` - total ${s24.total} kursi (2024)`;
	return "";
}

// A party's seat difference, 2024 minus 2019 (positive = won more seats).
export function seatDelta(s19: number | null, s24: number | null): number | null {
	return s19 === null || s24 === null ? null : s24 - s19;
}
