// Разбор жестов на карте: чужой палец, пин и кнопка под пальцем, приклеенная
// карточка, закрытие тапом и свайпом, размер стопки.

import gestures from './touch/gestures.mjs';
import labels from './touch/labels.mjs';
import sheet from './touch/sheet.mjs';
import pins from './touch/pins.mjs';
import pinch from './touch/pinch.mjs';
import form from './touch/form.mjs';
import stacks from './touch/stacks.mjs';
import when from './touch/when.mjs';

export default [...gestures, ...labels, ...sheet, ...pins, ...pinch, ...form, ...stacks, ...when];
