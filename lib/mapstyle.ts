/* Подложка карты: берём открытый стиль openfreemap и перекрашиваем слои в привычную
   светлую схему — земля, здания, зелень, вода, дороги с обводками. Тайлы, спрайт и
   шрифты остаются у провайдера: файл стиля нужен только чтобы задать цвета. */

import type { StyleSpecification } from 'maplibre-gl';

/* стиль разбираем как дерево JSON: paint у каждого слоя свой, общий тип тут мешает */
type Layer = {
  id: string;
  type: string;
  paint?: Record<string, unknown>;
  [key: string]: unknown;
};

type Style = StyleSpecification & { layers: Layer[] };

/* ключ — id слоя из стиля openfreemap; точка вместо дефиса значит «все дефисы» */
const COLOR: Record<string, string> = {
  background: '#f2f2ef',
  'landuse_residential': '#f7f7f4',
  'landuse_commercial': '#f4f4f1',
  'landuse_industrial': '#f2f2ee',
  'landuse_cemetery': '#e4eadf',
  'landuse_hospital': '#f8efef',
  'landuse_school': '#f6f2e8',
  park: '#cbeac8',
  'landcover_wood': '#b6e0b3',
  'landcover_grass': '#d9f1d6',
  'landcover_ice_shelf': '#fbfbfa',
  'landcover_glacier': '#fbfbfa',
  water: '#a6d3f2',
  waterway: '#a6d3f2',
  building: '#e9e9e6',
  'building-outline': '#e0e0dc',
  'highway_path': '#edede9',
  'highway_minor': '#ffffff',
  'highway_major_inner': '#ffffff',
  'highway_major_casing': '#dcdcd8',
  'highway_major_subtle': '#eaeae6',
  'highway_motorway_inner': '#fbce6b',
  'highway_motorway_casing': '#eebf5f',
  'highway_motorway_subtle': '#f7d98f',
  'highway_motorway_bridge_inner': '#fbce6b',
  'highway_motorway_bridge_casing': '#eebf5f',
  'tunnel_motorway_inner': '#f5e3b8',
  'tunnel_motorway_casing': '#e5d6b2',
  railway: '#d8d8d4',
  railway_dashline: '#f4f4f1',
  railway_transit: '#d8d8d4',
  railway_transit_dashline: '#f4f4f1',
  railway_service: '#dededa',
  railway_service_dashline: '#f4f4f1',
  'aeroway-area': '#eeeee9',
  'aeroway-runway': '#ffffff',
  'aeroway-runway_casing': '#e4e4df',
  'aeroway-taxiway': '#f2f2ee',
  'road_area_pier': '#f2f2ef',
  'road_pier': '#f2f2ef',
  'waterway_line_label': '#5b93b8',
  'water_name_point_label': '#5b93b8',
  'water_name_line_label': '#5b93b8',
  'highway-name-path': '#6f6f6b',
  'highway-name-minor': '#6f6f6b',
  'highway-name-major': '#5f5f5b',
  airport: '#5f5f5b',
  label_other: '#5f6368',
  label_village: '#3c4043',
  label_town: '#3c4043',
  label_state: '#5f6368',
  label_city: '#3c4043',
  label_city_capital: '#202124',
  label_country_1: '#202124',
  label_country_2: '#202124',
  label_country_3: '#202124',
};

const HALO = '#ffffff';
const isColor = (v: unknown): v is string =>
  typeof v === 'string' && /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(v);

/* цвет может стоять и строкой, и внутри интерполяции по зуму — меняем только сами цвета,
   названия операторов выражения не трогаем */
const recolor = (value: unknown, target: string): unknown => {
  if (isColor(value)) return target;
  if (Array.isArray(value)) return value.map((v) => recolor(v, target));
  return value;
};

const colorFor = (id: string, prop: string): string | undefined => {
  if (prop === 'text-halo-color') return HALO;
  if (prop === 'fill-outline-color') return COLOR[`${id}-outline`] ?? COLOR[id];
  return COLOR[id];
};

export const recolorStyle = (source: StyleSpecification): Style => {
  const out = JSON.parse(JSON.stringify(source)) as Style;
  /* административные границы на городском плане не нужны: это лишние пунктиры */
  out.layers = out.layers.filter((l) => !/^boundary/.test(l.id));
  for (const layer of out.layers) {
    const paint = layer.paint;
    if (!paint) continue;
    for (const key of Object.keys(paint)) {
      if (!key.endsWith('color')) continue;
      const target = colorFor(layer.id, key);
      if (!target) continue;
      paint[key] = recolor(paint[key], target);
    }
  }
  return out;
};

/* стиль тянем один раз на страницу: лишний запрос при каждом монтировании карты не нужен */
let cached: Style | null = null;

export const loadStyle = async (url: string): Promise<StyleSpecification | string> => {
  if (cached) return cached;
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    cached = recolorStyle(await res.json());
    return cached;
  } catch {
    /* сеть отвалилась — карта останется на исходном стиле провайдера */
    return url;
  }
};
