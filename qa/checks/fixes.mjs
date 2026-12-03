// Проверки правок 27 ноября: пустое мероприятие, 404, шапка мероприятия, счётчики моментов,
// выбор длинным нажатием, «найти себя» только после загрузки, пины и точка создания.

import event from './fixes/event.mjs';
import author from './fixes/author.mjs';
import hidden from './fixes/hidden.mjs';
import pins from './fixes/pins.mjs';
import cabinet from './fixes/cabinet.mjs';

export default [...event, ...author, ...hidden, ...pins, ...cabinet];
