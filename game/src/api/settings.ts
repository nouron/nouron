// The settings screen, as far as it applies without an account: the player's name and the hint switch.
// A new language takes effect with the reload the settings screen does after saving.
import type { Ctx, Res, Routes } from './index.ts';

const LOCALES = ['de', 'en'];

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
      supported_locales: LOCALES,
    },
  }),
  'PATCH /settings/name': (ctx) => {
    const value = (ctx.body as { display_name?: unknown } | null)?.display_name;
    const name = typeof value === 'string' ? value.trim() : '';
    if (name === '' || name.length > 50) return refused('display_name');
    ctx.session.profile.name = name;
    return saved(ctx);
  },
  'PATCH /settings/locale': (ctx) => {
    const value = (ctx.body as { locale?: unknown } | null)?.locale;
    if (typeof value !== 'string' || !LOCALES.includes(value)) return refused('locale');
    ctx.session.profile.locale = value;
    return saved(ctx);
  },
  'PATCH /settings/onboarding': (ctx) => {
    const value = (ctx.body as { onboarding_hints?: unknown } | null)?.onboarding_hints;
    if (typeof value !== 'boolean') return refused('onboarding_hints');
    ctx.session.profile.hintsEnabled = value;
    return saved(ctx);
  },
  // The one-time card of each screen (`visit_<screen>`) shows again; other dismissed hints stay away.
  'PATCH /settings/info-cards': ({ session: { profile }, t }) => {
    profile.dismissed = profile.dismissed.filter((key) => !key.startsWith('visit_'));
    return { body: { ok: true, message: t('settings.info_cards_restored') } };
  },
};
