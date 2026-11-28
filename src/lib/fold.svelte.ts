// Collapse/expand state for the ranking tabs: which cards (regions) are
// minimized. A card key is `${level}:${code}` (level = dapil | kab | kec).
// Lives in a .svelte.ts file so the record is reactive.
export type FoldLevel = "dapil" | "kab" | "kec";

export const foldKey = (level: FoldLevel, code: string) => `${level}:${code}`;

export class Fold {
	collapsed: Record<string, boolean> = $state({});

	is(key: string): boolean {
		return !!this.collapsed[key];
	}

	toggle(key: string) {
		this.collapsed[key] = !this.collapsed[key];
	}

	set(keys: string[], value: boolean) {
		for (const k of keys) this.collapsed[k] = value;
	}

	allCollapsed(keys: string[]): boolean {
		return keys.length > 0 && keys.every((k) => this.collapsed[k]);
	}

	reset() {
		this.collapsed = {};
	}
}
