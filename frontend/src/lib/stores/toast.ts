import { writable } from 'svelte/store';

export type Toast = { msg: string; type: 'info' | 'error' };

/** The one message on screen (components/Toast.svelte): every error, success and notice goes through here. */
export const toast = writable<Toast | null>(null);

let timer: ReturnType<typeof setTimeout>;

export function showToast(msg: string, type: Toast['type'] = 'error') {
	clearTimeout(timer);
	toast.set({ msg, type });
	timer = setTimeout(() => toast.set(null), Math.max(3500, msg.length * 60)); // long sentences stay longer
}
