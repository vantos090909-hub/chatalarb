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

export const STATIONS_LIMIT = 40;
export const STATION_NAME_MAX = 40;

/** The list until the owner saves their own. */
export const DEFAULT_STATIONS: Station[] = [
  { id: 'nasaem', name: 'راديو نسائم', country: 'sy', url: 'https://stream.zeno.fm/u1wbm3k7gxquv' },
  { id: 'farah', name: 'فرح إف إم', country: 'sy', url: 'https://radio.farah.fm/stream' },
  { id: 'asima', name: 'راديو العاصمة', country: 'sy', url: 'https://asima.out.airtime.pro/asima_a' },
  { id: 'emaar', name: 'إعمار إف إم', country: 'sy', url: 'https://stream.zeno.fm/4luag56o066uv' },
  { id: 'tayf', name: 'راديو طيف', country: 'sy', url: 'https://stream.zeno.fm/xbohf8qf5uauv' },
  { id: 'rayan', name: 'ريان إف إم', country: 'sy', url: 'https://broadcast.shoutstream.co.uk:8078/stream' },
  { id: 'karma', name: 'الكرمة إف إم', country: 'sy', url: 'https://broadcast.shoutstream.co.uk/stream/8112' },
  { id: 'sham', name: 'شام إف إم', country: 'sy', url: 'https://radioshamfm.grtvstream.com:8400/;' },
  { id: '9090', name: 'راديو 9090', country: 'eg', url: 'https://9090streaming.mobtada.com/9090FMEGYPT' },
  { id: 'hits', name: 'راديو هيتس 88.2', country: 'eg', url: 'https://radiohits882.radioca.st/stream' },
  { id: 'mix', name: 'عرب ميكس', country: 'eg', url: 'https://stream.zeno.fm/na3vpvn10qruv' },
  { id: 'drama', name: 'عرب ميكس دراما', country: 'eg', url: 'https://stream.zeno.fm/egynebf171zuv' },
  { id: 'kalthoum', name: 'أم كلثوم', country: 'eg', url: 'https://stream.zeno.fm/zsgrfxg71s8uv' },
  { id: 'nineties', name: 'أغاني التسعينات', country: 'eg', url: 'https://eu1.fastcast4u.com/proxy/prontofm?mp=/1' },
  { id: 'onsport', name: 'أون سبورت إف إم', country: 'eg', url: 'https://carina.streamerr.co:2020/stream/OnSportFM' },
  { id: 'sotak', name: 'راديو صوتك', country: 'eg', url: 'https://radio.radiosotak.com/sotak_128' },
  { id: 'wayak', name: 'راديو وياك', country: 'eg', url: 'https://work.radiowayak.org/listen/live/live.mp3' },
  { id: 'quran', name: 'القرآن الكريم من القاهرة', country: 'eg', url: 'https://stream.radiojar.com/8s5u5tpdtwzuv' },
];
