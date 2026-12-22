// The game core in ../game answers in the browser (src/lib/local.js): no server, no account.
import { writable } from 'svelte/store';


/** The stored save cannot be read: the root layout shows the recovery screen instead of the page. */
export const saveUnreadable = writable(false);

/** Error carrying the API's machine code (`error`) next to the player text (`message`). */
export class ApiError extends Error {
	constructor(
		public status: number,
		public code: string | undefined,
		message: string
	) {
		super(message);
	}
}

/**
 * Asks the game. Status 400 and above throw ApiError, except when `allowError` is set: then the body
 * (e.g. a 422 {success:false,error,message}) is returned.
 */
export async function api<T>(
	path: string,
	{ method = 'GET', body, allowError = false }: { method?: string; body?: unknown; allowError?: boolean } = {}
): Promise<T> {
	const [{ localApi }, { locale }] = await Promise.all([import('#lib/local.js'), import('#lib/i18n.ts')]);
	const res = await (await localApi(locale)).handle(method, path, body);
	const json = res.body as { error?: string; message?: string };
	if (json.error === 'save_unreadable') saveUnreadable.set(true);
	if (res.status >= 400 && !allowError) throw new ApiError(res.status, json.error, json.message ?? `HTTP ${res.status}`);
	return json as T;
}
