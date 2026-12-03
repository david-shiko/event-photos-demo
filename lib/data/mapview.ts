import { windowMinutes, type MapEvent } from './base';

/** Семь дней вокруг мероприятия: полоса дней на карте. */
export const DAYS = [
  { label: '10 июля', short: 'чт', dow: 'четверг' },
  { label: '11 июля', short: 'пт', dow: 'пятница' },
  { label: '12 июля', short: 'сб', dow: 'суббота' },
  { label: '13 июля', short: 'вс', dow: 'воскресенье' },
  { label: '14 июля', short: 'пн', dow: 'понедельник' },
  { label: '15 июля', short: 'вт', dow: 'вторник' },
  { label: '16 июля', short: 'ср', dow: 'среда' },
];

export const dayIndex = (label: string) => DAYS.findIndex((d) => d.label === label);

/** Начало мероприятия на общей шкале: 0 = 10 июля, 00:00. */
export const eventSpan = (e: MapEvent) => {
  const idx = Math.max(0, dayIndex(e.when.split(', ')[0]));
  const { from, to } = windowMinutes(e.when);
  const start = idx * 1440 + from;
  return { start, end: idx * 1440 + to };
};

/** Минуты на шкале → «21:40» и день. */
export const clockOf = (m: number) => {
  const day = Math.floor(m / 1440);
  const rest = ((m % 1440) + 1440) % 1440;
  const hh = String(Math.floor(rest / 60)).padStart(2, '0');
  const mm = String(rest % 60).padStart(2, '0');
  return { time: `${hh}:${mm}`, day, label: DAYS[Math.max(0, Math.min(6, day))].label };
};

/* Ориентиры центра: демо-геокодер. Нужен, чтобы лист «Новое мероприятие здесь» называл
   адрес точки, а не «вокруг никого». Настоящий геокодер — одна строка в API-слое. */
const PLACES: { name: string; addr: string; lat: number; lng: number }[] = [
  { name: 'Лофт «Красный Октябрь»', addr: 'Берсеневская наб., 6', lat: 55.7394, lng: 37.6078 },
  { name: 'ЦСИ Винзавод', addr: 'Нижняя Сыромятническая ул., 10', lat: 55.7553, lng: 37.6642 },
  { name: 'Бар «Соль»', addr: 'ул. Солянка, 9', lat: 55.7529, lng: 37.6377 },
  { name: 'Парк Горького', addr: 'Крымский Вал, 9', lat: 55.7311, lng: 37.6019 },
  { name: 'Зарядье', addr: 'ул. Варварка, 6', lat: 55.751, lng: 37.629 },
  { name: 'ГЭС-2', addr: 'Болотная наб., 15', lat: 55.7402, lng: 37.6127 },
  { name: 'Дом на Арбате', addr: 'ул. Арбат, 24', lat: 55.7498, lng: 37.5921 },
  { name: 'Патриаршие', addr: 'Малая Бронная ул., 4', lat: 55.7634, lng: 37.5922 },
];

/** Ближайший известный адрес к точке: «что здесь» для листа создания. */
export function placeOf(p: { lat: number; lng: number }) {
  const M = 111_320;
  let best: { name: string; addr: string; lat: number; lng: number; m: number } | null = null;
  for (const pl of PLACES) {
    const dx = (p.lng - pl.lng) * M * Math.cos((p.lat * Math.PI) / 180);
    const dy = (p.lat - pl.lat) * 110_540;
    const m = Math.round(Math.hypot(dx, dy));
    if (!best || m < best.m) best = { ...pl, m };
  }
  return best && best.m <= 1200 ? best : null;
}

/** Адрес площадки по её названию: строка под QR, а не отдельное поле в данных. */
export function addrOf(venue: string) {
  return PLACES.find((p) => p.name === venue)?.addr ?? '';
}
