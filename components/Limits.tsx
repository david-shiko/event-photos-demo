'use client';

import StepField from './StepField';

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
        <StepField
          value={videoMb}
          min={50}
          max={2000}
          step={50}
          text={`${videoMb} МБ`}
          minus="Меньше видео"
          plus="Больше видео"
          label="Видео до, МБ"
          onChange={onVideo}
        />
      </div>

      <div className="lrow">
        <span>Фото до</span>
        <StepField
          value={photoMb}
          min={5}
          max={50}
          step={5}
          text={`${photoMb} МБ`}
          minus="Меньше фото"
          plus="Больше фото"
          label="Фото до, МБ"
          onChange={onPhoto}
        />
      </div>
    </div>
  );
}
