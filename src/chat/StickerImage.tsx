import type { Sticker } from './stickers';

/** A large moving picture, or its first frame for people who asked their device for less motion. */
export const StickerImage = ({ sticker: { label, moving, still } }: { sticker: Sticker }) => (
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
    <img src={moving} alt={label} width={112} height={112} className="size-28 max-w-none" />
  </picture>
);
