// Проверки правок 27 ноября: пустой вечер, 404, шапка вечера, счётчики моментов,
// выбор длинным нажатием, «найти себя» только после загрузки, пины и точка создания.

import event from './fixes/event.mjs';
import pins from './fixes/pins.mjs';
import cabinet from './fixes/cabinet.mjs';

export default [...event, ...pins, ...cabinet];
