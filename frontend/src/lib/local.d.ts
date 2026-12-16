export function loadTexts(lang: string): Promise<Record<string, unknown>>;
export function localApi(lang: string): Promise<{
	handle(method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }>;
}>;
