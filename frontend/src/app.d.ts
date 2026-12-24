// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			/** Open layers (cards, popups) this history entry stands for: lib/backCloses.svelte.ts. */
			layers?: number;
		}
		// interface Platform {}
	}
}

export {};
