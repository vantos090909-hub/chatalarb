/** Country codes match the flag files. Arab countries come first in the picker. */
export const COUNTRIES: { code: string; name: string; arab: boolean }[] = [
  ...Object.entries({
    sa: 'السعودية', eg: 'مصر', iq: 'العراق', sy: 'سوريا', lb: 'لبنان', jo: 'الأردن', ps: 'فلسطين', ma: 'المغرب',
    dz: 'الجزائر', tn: 'تونس', ly: 'ليبيا', sd: 'السودان', ae: 'الإمارات', kw: 'الكويت', qa: 'قطر', bh: 'البحرين',
    om: 'عُمان', ye: 'اليمن', mr: 'موريتانيا', so: 'الصومال', dj: 'جيبوتي', km: 'جزر القمر',
  }).map(([code, name]) => ({ code, name, arab: true })),
  ...Object.entries({
    tr: 'تركيا', de: 'ألمانيا', se: 'السويد', fr: 'فرنسا', nl: 'هولندا', be: 'بلجيكا', at: 'النمسا', ch: 'سويسرا',
    dk: 'الدنمارك', no: 'النرويج', gb: 'بريطانيا', es: 'إسبانيا', it: 'إيطاليا', gr: 'اليونان', us: 'أمريكا',
    ca: 'كندا', au: 'أستراليا', br: 'البرازيل',
  }).map(([code, name]) => ({ code, name, arab: false })),
];

export const countryName = (code: string | null): string | undefined =>
  COUNTRIES.find((country) => country.code === code)?.name;
