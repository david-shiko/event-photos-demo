// Проверки страниц: мероприятие, создание с оплатой, загрузка кадров.

import evening from './pages/evening.mjs';
import upload from './pages/upload.mjs';
import cabinet from './pages/cabinet.mjs';
import lightbox from './pages/lightbox.mjs';
import nav from './pages/nav.mjs';
import review from './pages/review.mjs';
import guests from './pages/guests.mjs';
import invites from './pages/invites.mjs';

export default [...evening, ...upload, ...cabinet, ...lightbox, ...nav, ...review, ...guests, ...invites];
