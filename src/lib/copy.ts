// Copy-to-spreadsheet helpers shared by every tab. Every table has a "Salin"
// button that puts tab-separated text on the clipboard (pastes into Excel /
// Numbers / Google Sheets as cells), and a small toast confirms it - on an iPad
// there is no right-click menu, so a visible button is the way.
import { writable } from "svelte/store";
import { copyText } from "./api";

export interface Toast {
	id: number;
	text: string;
	ok: boolean;
}

export const toast = writable<Toast | null>(null);

let nextId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(text: string, ok = true) {
	const id = ++nextId;
	toast.set({ id, text, ok });
	clearTimeout(timer);
	timer = setTimeout(() => toast.update((t) => (t && t.id === id ? null : t)), 4500);
}

export function tsv(rows: (string | number | null | undefined)[][]): string {
	return rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c))).join("\t")).join("\n");
}

// Copies `text` and tells the user what happened. Must run from a click.
export async function copyTsv(text: string, what: string) {
	const ok = await copyText(text);
	const lines = text.split("\n").length;
	showToast(ok ? `${what} disalin (${lines} baris) — tempel ke Excel/Sheets dengan Ctrl/Cmd+V.` : "Gagal menyalin — pilih teks tabel lalu salin manual.", ok);
}

// A thousands-separated whole number like "1,290,884". A comma would be read as
// a decimal mark by an Indonesian-locale sheet, so copies carry plain digits.
const THOUSANDS = /^\d{1,3}(,\d{3})+$/;

export function plainNumber(cell: string): string {
	const c = cell.trim();
	return THOUSANDS.test(c) ? c.replace(/,/g, "") : cell;
}

// Text of a displayed table (DataTable columns + rows) as TSV: header labels,
// every row as shown (incl. the TOTAL row), numbers without thousands commas,
// "-" (no data) as an empty cell. `title`, when given, is a first line.
export function tableToTsv(
	columns: { key: string; label: string; align?: "left" | "right" }[],
	rows: { cells: Record<string, string> }[],
	title?: string,
): string {
	const out: (string | number | null)[][] = [];
	if (title) out.push([title]);
	out.push(columns.map((c) => c.label));
	for (const r of rows) {
		out.push(
			columns.map((c) => {
				const v = r.cells[c.key] ?? "";
				if (c.align !== "right") return v;
				return v === "-" ? "" : plainNumber(v);
			}),
		);
	}
	return tsv(out);
}

// Ctrl/Cmd+C over selected text anywhere in the app: browsers already copy
// table cells as tab-separated text; this only strips the thousands commas from
// whole-number cells so they paste as numbers. Registered once, on the document.
export function onSheetCopy(e: ClipboardEvent) {
	const sel = window.getSelection()?.toString();
	if (!sel || !e.clipboardData) return;
	const cleaned = sel
		.split("\n")
		.map((line) => line.split("\t").map(plainNumber).join("\t"))
		.join("\n");
	if (cleaned === sel) return; // nothing to fix - leave the browser's own copy alone
	e.clipboardData.setData("text/plain", cleaned);
	e.preventDefault();
}
