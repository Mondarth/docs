/**
 * The video embeds a page may hold (`{iframe}`): the players of known video hosts alone, each by the address that
 * plays its video, so that a page frames nothing else of a third party's. Anything else is no embed, which a build
 * reports, and fails on.
 *
 * - YouTube: a video's page (`youtube.com/watch?v=`), its short address (`youtu.be/`), a Short, or its player
 *   (`/embed/`), each played from youtube-nocookie.com, which sets no cookie until the reader plays it.
 * - Vimeo: a video's page (`vimeo.com/<id>`) or its player (`player.vimeo.com/video/<id>`), played without tracking
 *   (`dnt=1`).
 */

/** A video, as the page frames it. */
export interface Embed {
  /** Its player's address. */
  readonly src: string;
  /** Who plays it. */
  readonly host: 'YouTube' | 'Vimeo';
}

const YOUTUBE_ID = /^[\w-]{6,}$/;
const VIMEO_ID = /^\d+$/;

/**
 * A video's embed, from the address an `{iframe}` gives.
 * @param address - The address
 * @returns Its embed, or undefined if it is no video of a known host
 */
export function embedOf(address: string | undefined): Embed | undefined {
  if (address === undefined) return undefined;
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'https:') return undefined;
  const host = url.hostname.replace(/^(www|m)\./, '');
  const [first = '', second = ''] = url.pathname.split('/').filter(part => part !== '');

  let youtube: string | undefined;
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (first === 'watch') youtube = url.searchParams.get('v') ?? undefined;
    else if (first === 'embed' || first === 'shorts' || first === 'live') youtube = second;
  } else if (host === 'youtu.be') youtube = first;
  if (youtube !== undefined) {
    if (!YOUTUBE_ID.test(youtube)) return undefined;
    const start = url.searchParams.get('start') ?? url.searchParams.get('t')?.replace(/s$/, '');
    const at = start !== undefined && /^\d+$/.test(start) ? `?start=${start}` : '';
    return { src: `https://www.youtube-nocookie.com/embed/${youtube}${at}`, host: 'YouTube' };
  }

  const vimeo = host === 'vimeo.com' ? first : host === 'player.vimeo.com' && first === 'video' ? second : undefined;
  if (vimeo !== undefined && VIMEO_ID.test(vimeo)) {
    return { src: `https://player.vimeo.com/video/${vimeo}?dnt=1`, host: 'Vimeo' };
  }
  return undefined;
}
