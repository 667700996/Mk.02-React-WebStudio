import { ImageResponse } from 'next/og';
import { siteConfig } from '@/lib/siteConfig';

export const ogSize = { width: 1200, height: 630 };

async function loadGoogleFont(family: string, weight: number) {
  try {
    // Without a browser user agent Google Fonts serves TrueType, which the renderer accepts.
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null; // Offline builds fall back to the renderer's default face.
  }
}

type OgCardProps = { kicker: string; title: string; subtitle: string; footnote: string };

/** Shared card for every generated social image: same grid, same type, same single signal. */
export async function renderOgCard({ kicker, title, subtitle, footnote }: OgCardProps) {
  const [regular, semibold, mono] = await Promise.all([
    loadGoogleFont('Geist', 400),
    loadGoogleFont('Geist', 600),
    loadGoogleFont('Geist+Mono', 400),
  ]);
  const fonts = [
    regular && { name: 'Geist', data: regular, weight: 400 as const, style: 'normal' as const },
    semibold && { name: 'Geist', data: semibold, weight: 600 as const, style: 'normal' as const },
    mono && { name: 'Geist Mono', data: mono, weight: 400 as const, style: 'normal' as const },
  ].filter(Boolean) as NonNullable<ConstructorParameters<typeof ImageResponse>[1]>['fonts'];

  const titleSize = title.length > 28 ? 84 : title.length > 12 ? 120 : 220;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          background: '#fafaf9',
          color: '#111112',
          fontFamily: 'Geist',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            paddingTop: 16,
            borderTop: '1px solid rgba(17,17,18,0.2)',
            fontFamily: 'Geist Mono',
            fontSize: 22,
            color: '#4f4f55',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ position: 'relative', width: 22, height: 22, display: 'flex' }}>
              <div style={{ width: 22, height: 22, borderRadius: 11, border: '2.5px solid #111112', display: 'flex' }} />
              <div style={{ position: 'absolute', left: -3, top: 10, width: 28, height: 2.5, background: '#ff4f00' }} />
            </div>
            {siteConfig.shortName}
          </div>
          <div>{kicker}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: titleSize, lineHeight: 0.92, letterSpacing: '-0.055em', fontWeight: 600 }}>
            {title}
            {/* The signal period only where it can sit on the baseline of a single line. */}
            {title.length <= 12 && <span style={{ color: '#ff4f00' }}>.</span>}
          </div>
          <div style={{ fontSize: 34, fontWeight: 400, marginTop: 28, color: '#4f4f55', letterSpacing: '-0.015em', maxWidth: 900 }}>
            {subtitle}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: 'Geist Mono',
            fontSize: 20,
            color: '#66666c',
          }}
        >
          <div>{footnote}</div>
          <div>{siteConfig.url.replace('https://', '')}</div>
        </div>
      </div>
    ),
    { ...ogSize, fonts },
  );
}
