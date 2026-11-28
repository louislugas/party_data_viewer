<script lang="ts">
	// "Urutkan kab/kota": a select for what to sort by plus a button that flips
	// highest/lowest first. Orders the kota/kabupaten cards below the dapil (each
	// with its kecamatan); the dapil card itself stays on top. Votes / rank / change
	// need a chosen party, so those entries are disabled until one is picked.
	import { defaultDir, dirLabel, type SortDir, type SortKey, type SortOption } from "../ranksort";

	let {
		options,
		key = $bindable(),
		dir = $bindable(),
		hasParty,
	}: { options: SortOption[]; key: SortKey; dir: SortDir; hasParty: boolean } = $props();

	function onKeyChange(e: Event) {
		key = (e.currentTarget as HTMLSelectElement).value as SortKey;
		dir = defaultDir(key);
	}
</script>

<label>
	Urutkan kab/kota:
	<select value={key} onchange={onKeyChange}>
		{#each options as o (o.key)}
			<option value={o.key} disabled={o.needsParty && !hasParty}>{o.label}{o.needsParty && !hasParty ? " — pilih partai dulu" : ""}</option>
		{/each}
	</select>
</label>
<button onclick={() => (dir = dir === "high" ? "low" : "high")} title="Balik urutan (tertinggi/terendah dulu)">{dirLabel(key, dir)}</button>
