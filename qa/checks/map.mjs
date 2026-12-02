// Проверки карты: лента суток, дни, точки, пины. Всё — настоящими событиями ввода.

import edges from './map/edges.mjs';
import list from './map/list.mjs';
import days from './map/days.mjs';
import selection from './map/selection.mjs';
import pins from './map/pins.mjs';
import links from './map/links.mjs';
import taps from './map/taps.mjs';
import back from './map/back.mjs';

export default [...edges, ...list, ...days, ...selection, ...pins, ...links, ...taps, ...back];
