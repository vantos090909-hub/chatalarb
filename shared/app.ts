/** What the owner calls the chat and how its icon looks, on the page and on the phones that install it. */
export interface AppIdentity {
  name: string;
  /** Uploaded pictures, or null for the original icon. */
  icons: Record<IconSize, string> | null;
  /** The map of the Arab world for one second when the chat opens. */
  splash: boolean;
}

/** `maskable512` keeps its subject inside the circle or square a phone cuts out of it. */
export const ICON_SIZES = ['any512', 'any192', 'maskable512'] as const;
export type IconSize = (typeof ICON_SIZES)[number];

export const APP_NAME_MAX = 30;
export const DEFAULT_APP: AppIdentity = { name: 'شات العرب', icons: null, splash: true };

export const iconUrl = (id: string) => `/api/icon/${id}`;
