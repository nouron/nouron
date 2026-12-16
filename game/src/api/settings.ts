// The settings screen, as far as it applies without an account: the player's name and the hint switch.
// ponytail: German only; a language switch needs the texts of the local API to reload.
import type { Ctx, Res, Routes } from './index.ts';

const saved = ({ t }: Ctx): Res => ({ body: { ok: true, message: t('settings.saved') } });
const refused = (field: string): Res => ({ status: 422, body: { errors: { [field]: [field] } } });

export const settingsRoutes: Routes = {
  'GET /settings': ({ session: { profile } }) => ({
    body: {
      username: profile.name,
      display_name: profile.name,
      email: '',
      role: 'player',
      registration: null,
      onboarding_hints: profile.hintsEnabled,
      locale: profile.locale,
      supported_locales: [profile.locale],
    },
  }),
  'PATCH /settings/name': (ctx) => {
    const value = (ctx.body as { display_name?: unknown } | null)?.display_name;
    const name = typeof value === 'string' ? value.trim() : '';
    if (name === '' || name.length > 50) return refused('display_name');
    ctx.session.profile.name = name;
    return saved(ctx);
  },
  'PATCH /settings/onboarding': (ctx) => {
    const value = (ctx.body as { onboarding_hints?: unknown } | null)?.onboarding_hints;
    if (typeof value !== 'boolean') return refused('onboarding_hints');
    ctx.session.profile.hintsEnabled = value;
    return saved(ctx);
  },
};
