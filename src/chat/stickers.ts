import type { Frame } from '../../shared/types';

/** Noto animated emoji by Google, CC BY 4.0, made smaller. The still pictures are their first frames. */
const MOVING = import.meta.glob<string>('./stickers/*.webp', { eager: true, import: 'default', query: '?url' });
const STILL = import.meta.glob<string>('./stickers/still/*.webp', { eager: true, import: 'default', query: '?url' });

export interface Sticker {
  /** What is sent: a message with nothing but this emoji is drawn as the moving picture. */
  emoji: string;
  label: string;
  moving: string;
  still: string;
  /** Also crosses the whole screen when sent to a room. */
  gift: boolean;
}

const GIFTS = ['lion', 'eagle', 'rose', 'gift', 'bouquet', 'crown', 'gem'];

const sticker = (emoji: string, name: string, label: string): Sticker => ({
  emoji,
  gift: GIFTS.includes(name),
  label,
  moving: MOVING[`./stickers/${name}.webp`],
  still: STILL[`./stickers/still/${name}.webp`],
});

export const STICKERS: Sticker[] = [
  sticker('🦁', 'lion', 'أسد'),
  sticker('🦅', 'eagle', 'نسر'),
  sticker('🌹', 'rose', 'وردة'),
  sticker('🎁', 'gift', 'هدية'),
  sticker('💐', 'bouquet', 'باقة ورد'),
  sticker('👑', 'crown', 'تاج'),
  sticker('💎', 'gem', 'ألماسة'),
  sticker('❤️', 'heart', 'قلب'),
  sticker('🔥', 'fire', 'نار'),
  sticker('🎉', 'party', 'احتفال'),
  sticker('🌟', 'star', 'نجمة'),
  sticker('🚀', 'rocket', 'صاروخ'),
];

const plain = (text: string) => text.replaceAll('\ufe0f', '').trim();
const byEmoji = new Map(STICKERS.map((item) => [plain(item.emoji), item]));

export const stickerOf = (text: string): Sticker | undefined => (text.length <= 8 ? byEmoji.get(plain(text)) : undefined);

/** The small picture on a frame. */
export const EMBLEMS: Partial<Record<Frame, string>> = {
  eagle: stickerOf('🦅')!.still,
  rose: stickerOf('🌹')!.still,
  diamond: stickerOf('💎')!.still,
  fire: stickerOf('🔥')!.still,
};
