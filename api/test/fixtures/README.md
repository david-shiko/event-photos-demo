# Файлы для проверок

| Файл | Откуда | Зачем |
|---|---|---|
| `sample.heic` | `strukturag/libheif`, `examples/example.heic` (LGPL, публичный пример) | HEIC с HEVC: sharp его не декодирует, проверяем обход через libheif |
| `exif-gps.avif` | собран здесь: `heif-enc -A` из JPEG с EXIF (Make + GPS), 640×480 | ISOBMFF с Exif-айтемом: проверяем вырезку метаданных по байтам |

`sample.heic` в проверках только читается; на прод не уезжает — статика деплоится из `out/`.
