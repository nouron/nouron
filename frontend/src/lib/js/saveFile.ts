// The save game as a file: used by the settings screen and by the recovery screen.
import { api } from '#lib/stores/api.ts';

export async function downloadSave(): Promise<void> {
	const { save } = await api<{ save: string }>('/save');
	const link = document.createElement('a');
	link.href = URL.createObjectURL(new Blob([save], { type: 'application/json' }));
	link.download = `nouron-${new Date().toISOString().slice(0, 10)}.json`;
	link.click();
	URL.revokeObjectURL(link.href);
}

/** False if the game cannot read the file; the stored save is then unchanged. */
export async function loadSave(file: File): Promise<boolean> {
	const res = await api<{ ok?: boolean }>('/save', {
		method: 'PUT',
		body: { save: await file.text() },
		allowError: true
	});
	// A full reload: language, texts and the frame around the screens come from the loaded game.
	if (res.ok) window.location.assign('/lobby');
	return !!res.ok;
}

/** Deletes run, results and codex on this device. */
export async function resetSave(): Promise<void> {
	await api('/save', { method: 'DELETE' });
	window.location.assign('/lobby');
}
