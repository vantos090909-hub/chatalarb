/** Short tunes the browser plays itself: notes in hertz, one every `gap` seconds. */
export const TONES = {
  chime: { label: 'رنين هادئ', notes: [659, 988], gap: 0.13, wave: 'sine' },
  call: { label: 'نداء سريع', notes: [1047, 1319, 1568], gap: 0.09, wave: 'sine' },
  drop: { label: 'قطرة', notes: [1400, 700], gap: 0.07, wave: 'sine' },
  bell: { label: 'جرس', notes: [784, 1175, 784, 1175], gap: 0.16, wave: 'triangle' },
  oud: { label: 'مقام', notes: [440, 466, 554, 587], gap: 0.12, wave: 'triangle' },
  alert: { label: 'تنبيه قوي', notes: [880, 880, 1175], gap: 0.14, wave: 'square' },
} as const satisfies Record<string, { label: string; notes: readonly number[]; gap: number; wave: 'sine' | 'triangle' | 'square' }>;
export type ToneId = keyof typeof TONES;

export const TONE_EVENTS = {
  message: 'رسالة خاصة',
  mention: 'منشن باسمك',
  friend: 'الأصدقاء وطلبات التحدث',
  notice: 'النقاط والرتب والردود',
  news: 'إشعار عام',
};
export type ToneEvent = keyof typeof TONE_EVENTS;

/** The owner's choice for each event; null is silence. */
export type Tones = Record<ToneEvent, ToneId | null>;
export const DEFAULT_TONES: Tones = { message: 'chime', mention: 'call', friend: 'drop', notice: 'chime', news: 'bell' };
