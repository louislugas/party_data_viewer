<script lang="ts">
	// "Ciutkan" / "Bentangkan" (collapse / expand) buttons per level for the
	// ranking tabs - minimizes every Kab/Kota (or Kecamatan, or Dapil) card at
	// once. Each card also has its own ▾/▸ button.
	import type { Fold } from "../fold.svelte";

	let { fold, groups }: { fold: Fold; groups: { label: string; keys: string[] }[] } = $props();
</script>

<div class="fold-bar" role="group" aria-label="Ciutkan atau bentangkan per level">
	<span class="fold-title">Level:</span>
	{#each groups as g (g.label)}
		<span class="fold-group">
			<span class="fold-label">{g.label}</span>
			<button onclick={() => fold.set(g.keys, true)} disabled={!g.keys.length || fold.allCollapsed(g.keys)} title="Ciutkan semua {g.label}">Ciutkan</button>
			<button onclick={() => fold.set(g.keys, false)} disabled={!g.keys.length || g.keys.every((k) => !fold.is(k))} title="Bentangkan semua {g.label}">Bentangkan</button>
		</span>
	{/each}
</div>

<style>
	.fold-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 14px;
		padding: 0 10px 6px;
		flex: none;
	}
	.fold-title {
		color: var(--text-dim);
	}
	.fold-group {
		display: inline-flex;
		align-items: center;
		gap: 4px;
	}
	.fold-label {
		font-weight: 600;
		margin-right: 2px;
	}
	.fold-group button {
		padding: 2px 10px;
	}
</style>
