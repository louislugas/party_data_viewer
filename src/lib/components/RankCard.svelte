<script lang="ts">
	// One region's card in the ranking tabs: a breadcrumb header (with a ▾/▸
	// button to minimize it and a "Salin" button), a one-line summary, and the
	// body (a table, etc.), which a minimized card hides - the header and summary
	// line stay, so a minimized level can still be scanned.
	import type { Snippet } from "svelte";
	import type { FoldLevel } from "../fold.svelte";
	import { SEP } from "../ranking";

	let {
		level,
		path,
		summary = "",
		suffix = "",
		suffixTitle = "",
		seatText = "",
		seatTitle = "",
		badge = "",
		missingText,
		collapsed = false,
		onToggle,
		onCopy,
		actions,
		children,
	}: {
		level: FoldLevel;
		path: string[];
		summary?: string;
		suffix?: string; // appended to the title, e.g. " - Rp9.603.000" (BPS expenditure per capita)
		suffixTitle?: string; // tooltip for the suffix
		seatText?: string; // dapil cards: " - total 4 kursi", after the suffix
		seatTitle?: string; // tooltip for seatText
		badge?: string; // small chip in the header, e.g. the value the cards are currently sorted by
		missingText?: string; // set when the region has no data: shown instead of summary/body
		collapsed?: boolean;
		onToggle: () => void;
		onCopy?: () => void;
		actions?: Snippet; // extra header buttons (e.g. "Ciutkan kecamatan")
		children?: Snippet;
	} = $props();

	const title = $derived(path.join(SEP) + suffix + seatText);
</script>

<article class="rank-card level-{level}" class:collapsed>
	<header>
		<button class="fold-btn" onclick={onToggle} aria-expanded={!collapsed} title={collapsed ? "Bentangkan" : "Ciutkan"} aria-label="{collapsed ? 'Bentangkan' : 'Ciutkan'} {title}">
			{collapsed ? "▸" : "▾"}
		</button>
		<h4 class="crumb">
			{#each path as seg, i}{#if i}<span class="sep">{SEP}</span>{/if}<span class:last={i === path.length - 1}>{seg}</span>{/each}{#if suffix}<span class="exp" title={suffixTitle}>{suffix}</span>{/if}{#if seatText}<span class="exp" title={seatTitle}>{seatText}</span>{/if}
		</h4>
		<div class="card-actions">
			{#if badge}<span class="badge">{badge}</span>{/if}
			{@render actions?.()}
			{#if onCopy && !missingText}
				<button class="copy-btn" onclick={onCopy} title="Salin tabel ini (tempel ke Excel/Sheets)">Salin</button>
			{/if}
		</div>
	</header>
	{#if missingText}
		<p class="missing">{missingText}</p>
	{:else}
		{#if summary}<p class="summary">{summary}</p>{/if}
		{#if !collapsed}{@render children?.()}{/if}
	{/if}
</article>

<style>
	.rank-card {
		border: 1px solid var(--border);
		border-radius: 4px;
		background: var(--sidebar-bg);
		padding: 0 0 6px;
		min-width: 0;
	}
	.rank-card.collapsed {
		padding-bottom: 2px;
	}
	header {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 8px 4px 4px;
		background: var(--tab-bg);
		border-bottom: 1px solid var(--border);
		border-radius: 4px 4px 0 0;
	}
	.level-dapil > header {
		background: var(--rank-dapil-bg);
	}
	.level-kab > header {
		background: var(--rank-kab-bg);
	}
	.fold-btn {
		flex: none;
		width: 26px;
		padding: 0;
		line-height: 1.6;
		background: transparent;
		border-color: transparent;
		color: var(--text-dim);
	}
	.crumb {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--text-dim);
		overflow-wrap: anywhere;
	}
	.level-dapil .crumb {
		font-size: 15px;
	}
	.crumb .last {
		color: var(--text);
	}
	.crumb .exp {
		font-weight: 500;
		color: var(--text-dim);
		white-space: pre-wrap;
	}
	.badge {
		padding: 1px 8px;
		border-radius: 10px;
		background: var(--input-bg);
		border: 1px solid var(--border);
		color: var(--text);
		font-size: 12px;
		white-space: nowrap;
	}
	.crumb .sep {
		opacity: 0.6;
		white-space: pre;
	}
	.card-actions {
		flex: none;
		display: flex;
		gap: 6px;
		align-items: center;
		user-select: none;
		-webkit-user-select: none;
	}
	.card-actions :global(button) {
		padding: 2px 10px;
	}
	.summary {
		margin: 6px 8px 4px;
		font-size: 12px;
		font-style: italic;
		color: var(--text-dim);
	}
	.rank-card.collapsed .summary {
		margin-bottom: 4px;
	}
	.missing {
		margin: 8px;
		color: var(--log-error);
	}
</style>
