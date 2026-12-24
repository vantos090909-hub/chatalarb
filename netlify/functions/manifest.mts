import type { Config } from '@netlify/functions';
import { iconUrl } from '../../shared/app.js';
import { failure } from '../lib/http.js';
import { readApp } from '../lib/site.js';

const icon = (src: string, size: number, purpose: 'any' | 'maskable') => ({
  src,
  sizes: `${size}x${size}`,
  type: 'image/png',
  purpose,
});

/**
 * What a phone installs: the name and icon the owner chose, read on every request so no cache holds an old one.
 * A failure answers with an error rather than the original name, or installed copies would switch back to it.
 */
export default async () => {
  try {
    const { name, icons } = await readApp();
    const manifest = {
      id: '/',
      name,
      short_name: name,
      description: 'غرف دردشة عربية عامة ولكل بلد، مع رسائل خاصة وأصدقاء.',
      lang: 'ar',
      dir: 'rtl',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      background_color: '#0a1519',
      theme_color: '#0a1519',
      categories: ['social', 'communication'],
      icons: icons
        ? [
            icon(iconUrl(icons.any192), 192, 'any'),
            icon(iconUrl(icons.any512), 512, 'any'),
            icon(iconUrl(icons.maskable512), 512, 'maskable'),
          ]
        : [
            icon('/icons/icon-192.png', 192, 'any'),
            icon('/icons/icon-512.png', 512, 'any'),
            icon('/icons/maskable-192.png', 192, 'maskable'),
            icon('/icons/maskable-512.png', 512, 'maskable'),
          ],
      screenshots: [
        { src: '/screenshots/phone-room.png', sizes: '1080x1920', type: 'image/png', form_factor: 'narrow', label: 'الدردشة في الغرفة العامة' },
        { src: '/screenshots/phone-rooms.png', sizes: '1080x1920', type: 'image/png', form_factor: 'narrow', label: 'غرفة لكل بلد عربي' },
        { src: '/screenshots/wide-room.png', sizes: '1920x1080', type: 'image/png', form_factor: 'wide', label: `${name} على الحاسوب` },
      ],
    };
    return new Response(JSON.stringify(manifest), {
      headers: { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
    });
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = { path: '/manifest.webmanifest', method: 'GET' };
