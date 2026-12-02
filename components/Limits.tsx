'use client';

/* Лимиты гостя живут под вариантом «Свободная загрузка»: только вес файла,
   минуты гость не меряет, а мегабайты видит в телефоне. */
export default function Limits({
  videoMb,
  photoMb,
  onVideo,
  onPhoto,
}: {
  videoMb: number;
  photoMb: number;
  onVideo: (mb: number) => void;
  onPhoto: (mb: number) => void;
}) {
  return (
    <div className="alim">
      <div className="lhead">
        <span className="flb">Что принимаем</span>
        <span className="cnt">на файл</span>
      </div>

      <div className="lrow">
        <span>Видео до</span>
        <span className="stp">
          <button aria-label="Меньше видео" onClick={() => onVideo(Math.max(50, videoMb - 50))}>
            −
          </button>
          <b>{videoMb} МБ</b>
          <button aria-label="Больше видео" onClick={() => onVideo(Math.min(2000, videoMb + 50))}>
            +
          </button>
        </span>
      </div>

      <div className="lrow">
        <span>Фото до</span>
        <span className="stp">
          <button aria-label="Меньше фото" onClick={() => onPhoto(Math.max(5, photoMb - 5))}>
            −
          </button>
          <b>{photoMb} МБ</b>
          <button aria-label="Больше фото" onClick={() => onPhoto(Math.min(50, photoMb + 5))}>
            +
          </button>
        </span>
      </div>

      <div className="lhint">
        Больше {videoMb} МБ — гость увидит отказ до загрузки, а не через час ожидания.
      </div>
    </div>
  );
}
