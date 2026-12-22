// The local stand-in for Laravel's /api/v1: same paths, same JSON, answered from the session.
import { type Texts, type Translate, translator } from './i18n.ts';
import { parseSession, type Session, type SessionStore, settle } from './session.ts';

export interface Deps {
  store: SessionStore;
  texts: Texts;
  /** Replaces the lookup in `texts`; the snapshot tests record keys and parameters instead of texts. */
  translate?: Translate;
  newSeed(): number;
  /** The date as the lobby shows it. */
  today(): string;
}

export interface Ctx {
  /** A copy. It becomes the session if the route answers below 400 and the save succeeds. */
  session: Session;
  params: Record<string, string>;
  query: Record<string, string>;
  body: unknown;
  t: Translate;
  deps: Deps;
}

export interface Res {
  status?: number;
  body: unknown;
  /** Save the session although the answer is a refusal: looking into the cantina seats today's guests. */
  keep?: boolean;
}

/** Keyed by "METHOD /path/:param". */
export type Routes = Record<string, (ctx: Ctx) => Res>;

export interface LocalApi {
  handle(method: string, path: string, body?: unknown): Promise<{ status: number; body: unknown }>;
}

// ponytail: no percent-decoding, the screens only send ids and tab names.
const parseQuery = (search: string): Record<string, string> =>
  Object.fromEntries(
    search
      .split('&')
      .filter(Boolean)
      .map((pair) => pair.split('=') as [string, string]),
  );

function match(routes: Routes, method: string, pathname: string) {
  const parts = pathname.split('/');
  for (const [key, route] of Object.entries(routes)) {
    const [verb, pattern = ''] = key.split(' ');
    const wanted = pattern.split('/');
    if (verb !== method || wanted.length !== parts.length) continue;
    const params: Record<string, string> = {};
    if (
      wanted.every((w, i) => {
        const part = parts[i] ?? '';
        if (!w.startsWith(':')) return w === part;
        params[w.slice(1)] = part;
        return part !== '';
      })
    )
      return { route, params };
  }
  return null;
}

export function createLocalApi(deps: Deps, routes: Routes): LocalApi {
  const t = deps.translate ?? translator(deps.texts);
  let session: Session | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  let solRunning = false;

  async function run(method: string, path: string, body: unknown) {
    const [pathname = '', search = ''] = path.split('?');
    const found = match(routes, method, pathname);
    if (!found) return { status: 404, body: { message: 'Not Found' } };

    session ??= parseSession(await deps.store.load());
    const draft = structuredClone(session);
    const res = found.route({
      session: draft,
      params: found.params,
      query: parseQuery(search),
      body,
      t,
      deps,
    });
    const status = res.status ?? 200;
    if (status < 400 || res.keep) {
      settle(draft, deps.today());
      const json = JSON.stringify(draft);
      if (json !== JSON.stringify(session)) {
        await deps.store.save(json);
        session = draft;
      }
    }
    return { status, body: res.body };
  }

  return {
    handle(method, path, body) {
      const isSol = method === 'POST' && path === '/sol/next';
      // As in Laravel: a double click must not push the run two Sols forward.
      if (isSol && solRunning) return Promise.resolve({ status: 409, body: { error: 'sol_advance_in_progress' } });
      if (isSol) solRunning = true;
      const result = queue.then(() => run(method, path, body));
      queue = result
        .catch(() => undefined)
        .finally(() => {
          if (isSol) solRunning = false;
        });
      return result;
    },
  };
}
