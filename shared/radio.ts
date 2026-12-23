export type StationCountry = 'sy' | 'eg';

export interface Station {
  id: string;
  name: string;
  country: StationCountry;
  url: string;
}

export const STATION_COUNTRIES: { id: StationCountry; label: string }[] = [
  { id: 'sy', label: 'قنوات سورية' },
  { id: 'eg', label: 'قنوات مصرية' },
];

export const STATIONS_LIMIT = 30;
export const STATION_NAME_MAX = 40;

/** The list until the owner saves their own. */
export const DEFAULT_STATIONS: Station[] = [
  { id: 'sham', name: 'شام إف إم', country: 'sy', url: 'https://radioshamfm.grtvstream.com:8400/;' },
  { id: 'nasaem', name: 'راديو نسائم', country: 'sy', url: 'https://stream.zeno.fm/u1wbm3k7gxquv' },
  { id: 'farah', name: 'فرح إف إم', country: 'sy', url: 'https://radio.farah.fm/stream' },
  { id: 'asima', name: 'راديو العاصمة', country: 'sy', url: 'https://asima.out.airtime.pro/asima_a' },
  { id: 'emaar', name: 'إعمار إف إم', country: 'sy', url: 'https://stream.zeno.fm/4luag56o066uv' },
  { id: 'nogoum', name: 'نجوم إف إم', country: 'eg', url: 'https://stream.zeno.fm/qb1zvsykm98uv' },
  { id: '9090', name: 'راديو 9090', country: 'eg', url: 'https://9090streaming.mobtada.com/9090FMEGYPT' },
  { id: 'mix', name: 'ميكس إف إم', country: 'eg', url: 'https://stream.zeno.fm/na3vpvn10qruv' },
  { id: 'hits', name: 'راديو هيتس 88.2', country: 'eg', url: 'https://radiohits882.radioca.st/stream' },
  { id: 'quran', name: 'القرآن الكريم من القاهرة', country: 'eg', url: 'https://stream.radiojar.com/8s5u5tpdtwzuv' },
];
