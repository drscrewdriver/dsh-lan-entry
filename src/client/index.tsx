/**
 * dsh-lan-entry — browser half.
 *
 * Registers the zh/en dictionaries and contributes one entry to the
 * `settings.section` slot (id `dsh-lan-entry`, order 55). The registration is
 * done at apply time inside the slot's own inject factory, the pattern used by
 * the shipped client plugins on DSH 0.3.0-rc.5.
 */
import { dictionaries, NS, setTranslate, translate } from './locales'
import { Section } from './section'

export const name = 'dsh-lan-entry'
export const inject = ['slots', 'locale'] as const

interface LocaleService {
  register(ns: string, dicts: Record<string, Record<string, string>>): unknown
  bind?(ns: string): (key: string) => string
}

interface SlotsService {
  inject(name: string, factory: () => Generator<unknown, void, unknown>): unknown
  register(options: Record<string, unknown>, component: unknown): unknown
}

export interface ClientContext {
  slots?: SlotsService
  locale?: LocaleService
  get?(name: string): unknown
}

export function apply(ctx: ClientContext): void {
  if (ctx.locale !== undefined) {
    if (typeof ctx.locale.bind === 'function') setTranslate(ctx.locale.bind(NS))
    if (typeof ctx.locale.register === 'function') ctx.locale.register(NS, dictionaries)
  }
  const slots = ctx.slots
  if (slots === undefined) throw new Error('dsh-lan-entry: slots service is unavailable')
  slots.inject('settings.section', function* () {
    yield slots.register({
      name: 'settings.section',
      id: NS,
      order: 55,
      label: () => translate('title'),
      locale: NS,
    }, Section)
  })
}
