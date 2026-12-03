// Все проверки в одном процессе: `node --test` в Node 22 здесь роняет дочерний
// процесс раннера на обмене результатами, а прямой запуск идёт стабильно.
import './auth.test.ts';
import './events.test.ts';
import './uploads.test.ts';
import './photos.test.ts';
import './guards.test.ts';
import './disks.test.ts';
import './meta.test.ts';
import './invites.test.ts';
