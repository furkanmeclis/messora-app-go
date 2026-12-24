// Where the site's large media live: Messora's public bucket behind Amazon
// CloudFront (cdn.messora.tech, folder site/). Change MEDIA_BASE and the
// server's CSP origin together (server/server.mjs, MEDIA_ORIGIN).
import type { Lang } from './types';

export const MEDIA_BASE = 'https://cdn.messora.tech/site';

/** The product film (apps/product-film) is rendered in Turkish and English; the
 * other languages show the English one until theirs is rendered and uploaded.
 * `loop` has no sound; `film` is the same cut with music. */
export const promo = (page: Lang) => {
  const lang = page === 'tr' ? 'tr' : 'en';
  const f = (name: string) => `${MEDIA_BASE}/product-film-1-${lang}-${name}`;
  return {
    poster: f('poster.webp'),
    loop: { webm: f('1080.webm'), mp4: f('1080.mp4'), mp4Small: f('720.mp4') },
    film: { mp4: f('music-1080.mp4'), mp4Small: f('music-720.mp4') },
  };
};
