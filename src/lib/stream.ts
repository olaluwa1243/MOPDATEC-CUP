export interface StreamSettings {
  id: number;
  url: string | null;
  title: string | null;
  is_live: boolean;
  updated_at: string;
}

export type StreamView =
  | { kind: 'embed'; src: string; label: string }
  | { kind: 'link'; href: string; label: string }
  | { kind: 'none' };

function parseUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch {
    return null;
  }
}

/** Turn whatever link the admin pasted into something we can show. */
export function resolveStream(raw: string | null | undefined): StreamView {
  if (!raw) return { kind: 'none' };
  const u = parseUrl(raw);
  if (!u) return { kind: 'none' };
  const host = u.hostname.replace(/^www\.|^m\./, '');

  // YouTube
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    if (id) return { kind: 'embed', src: `https://www.youtube.com/embed/${id}`, label: 'YouTube' };
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = u.searchParams.get('v');
    if (v) return { kind: 'embed', src: `https://www.youtube.com/embed/${v}`, label: 'YouTube' };
    const m = u.pathname.match(/^\/(?:embed|live|shorts)\/([\w-]{6,})/);
    if (m) return { kind: 'embed', src: `https://www.youtube.com/embed/${m[1]}`, label: 'YouTube' };
    const ch = u.pathname.match(/^\/channel\/(UC[\w-]+)/);
    if (ch)
      return {
        kind: 'embed',
        src: `https://www.youtube.com/embed/live_stream?channel=${ch[1]}`,
        label: 'YouTube',
      };
  }

  // Facebook video / live
  if (host === 'facebook.com' || host === 'fb.watch') {
    return {
      kind: 'embed',
      src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.toString())}&show_text=false`,
      label: 'Facebook',
    };
  }

  // Anything else (TikTok, Instagram, Twitch, etc.): open in a new tab
  return { kind: 'link', href: u.toString(), label: host };
}
