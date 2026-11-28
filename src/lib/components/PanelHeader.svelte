<script lang="ts">
	// Shared header row for sidebar sub-panels (Ringkasan Daerah Terpilih,
	// Log Validasi Data) - a title, an optional "Salin" button (copies the
	// panel's table to the clipboard) and each panel's own close button, per
	// the "each sub-sidebar has their own close button" requirement. Closing
	// just hides that one panel (via the corresponding appStore boolean),
	// same as unchecking its "Tampilan" menu item.
	let { title, onClose, onCopy }: { title: string; onClose: () => void; onCopy?: () => void } = $props();
</script>

<div class="panel-header">
	<h3>{title}</h3>
	<div class="panel-header-actions">
		{#if onCopy}<button class="panel-copy" onclick={onCopy} title="Salin tabel ini (tempel ke Excel/Sheets)">Salin</button>{/if}
		<button class="panel-close" onclick={onClose} aria-label="Tutup {title}" title="Tutup">×</button>
	</div>
</div>
