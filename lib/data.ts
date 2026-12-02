/**
 * Точка входа данных: всё разложено по смыслу в lib/data/*, импорты из '@/lib/data' не меняются.
 * parseWindow — общий разбор окна для base.ts, наружу отдаём его публичного двойника windowMinutes.
 */
export {
  BASE,
  asset,
  plural,
  frames,
  evenings,
  sources,
  windowMinutes,
  clockMinutes,
  guestsOf,
  people,
} from './data/base';
export type { Period, Photo, MapEvent, Ev, Moment } from './data/base';
export * from './data/map';
export * from './data/events';
export * from './data/cabinet';
export * from './data/mapview';
