'use client';

/* Два листа карты: точка «Новое мероприятие здесь» и стопка мероприятий одного адреса.
   Ровно те же разметка и классы, что стояли в MapView, — вынесены, чтобы карта читалась. */
import Sheet from '@/components/Sheet';
import { frames, plural, type MapEvent } from '@/lib/data';

export default function MapSheets({
  blank,
  place,
  cluster,
  onCreateHere,
  onPick,
  onCloseBlank,
  onCloseCluster,
}: {
  blank: { lat: number; lng: number } | null;
  place: { name: string; addr: string } | null;
  cluster: MapEvent[] | null;
  onCreateHere: () => void;
  onPick: (id: string) => void;
  onCloseBlank: () => void;
  onCloseCluster: () => void;
}) {
  return (
    <>
      {blank && (
        <Sheet onClose={onCloseBlank} closeLabel="Отмена">
          <div className="st">Новое мероприятие здесь</div>
          <div className="addr">{place ? `${place.name} · ${place.addr}` : 'Москва'}</div>
          <div className="coord">
            {blank.lat.toFixed(5)}, {blank.lng.toFixed(5)}
          </div>
          <button className="primary solo" onClick={onCreateHere}>
            Создать мероприятие здесь
          </button>
        </Sheet>
      )}

      {cluster && (
        <Sheet onClose={onCloseCluster} className="clist">
          <div className="st">
            {cluster[0].venue} · {cluster.length} {plural(cluster.length, 'мероприятие', 'мероприятия', 'мероприятий')}
          </div>
          {cluster.slice(0, 15).map((e) => (
            <button key={e.id} className="srow" onClick={() => onPick(e.id)}>
              <span className="cv" style={{ backgroundImage: `url(${e.img})` }} />
              <span className="m">
                <b>{e.title}</b>
                <i>
                  {e.when.split(', ')[1]} · {e.frames > 0 ? frames(e.frames) : 'кадров пока нет'}
                </i>
              </span>
              <span className="ch">›</span>
            </button>
          ))}
        </Sheet>
      )}

    </>
  );
}
