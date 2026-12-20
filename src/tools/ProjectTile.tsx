import { useId } from 'react';
import type { Project } from './projects';
import type { Runnable, SubfolderId } from './tools';

// `.glyph-move` bergerak bersama mask-nya agar lubang tidak bergeser saat animasi poke.
export function Glyph({ kind, size = 32, body, accent, holes }: { kind: string; size?: number; body: React.ReactNode; accent?: React.ReactNode; holes?: React.ReactNode }) {
  const id = `ic${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg className="glyph" data-glyph={kind} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      {holes && (
        <mask id={id} maskUnits="userSpaceOnUse" x={-size} y={-size} width={size * 3} height={size * 3}>
          <rect x={-size} y={-size} width={size * 3} height={size * 3} fill="#fff" />
          <g fill="#000" stroke="#000">
            {holes}
          </g>
        </mask>
      )}
      <g className="glyph-move" mask={holes ? `url(#${id})` : undefined}>
        {body}
        {accent && <g className="glyph-accent">{accent}</g>}
      </g>
    </svg>
  );
}

export function ProjectTile({ id, size = 56 }: { id: Project['id'] | Runnable['id'] | SubfolderId; size?: number }) {
  return (
    <span className="app-tile project-tile" data-app={id} style={{ '--tile': `${size}px` } as React.CSSProperties} aria-hidden>
      {id === 'ideavault' ? (
        // I4: Layered thought capsules + 2 soft trailing dots
        <Glyph
          kind="ideavault"
          body={
            <>
              <rect className="glyph-back" x="8" y="4" width="20" height="14" rx="7" />
              <rect x="4" y="10" width="20" height="14" rx="7" fill="currentColor" />
            </>
          }
          accent={
            <>
              <circle className="glyph-mid" cx="9" cy="26.8" r="2.2" />
              <circle className="glyph-back" cx="14.2" cy="27.6" r="1.5" />
            </>
          }
        />
      ) : id === 'calculator' ? (
        // C3: 2 overlapping squircle cards (+ back, = front)
        <Glyph
          kind="calculator"
          body={
            <>
              <rect className="glyph-back" x="4" y="4" width="16.5" height="16.5" rx="4.5" />
              <rect x="11.5" y="11.5" width="16.5" height="16.5" rx="4.5" fill="currentColor" />
            </>
          }
          holes={
            <>
              <path d="M12.2 8.5v7.5M8.5 12.2H16" fill="none" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M16 17.8h7.5M16 22.2h7.5" fill="none" strokeWidth="2.6" strokeLinecap="round" />
            </>
          }
        />
      ) : id === 'media' ? (
        // Stepped-tonal overlapping media frames
        <Glyph
          kind="media"
          body={
            <>
              <rect className="glyph-back" x="4.5" y="5" width="18" height="14.5" rx="4" />
              <rect x="9.5" y="11" width="18" height="15.5" rx="4.2" fill="currentColor" />
            </>
          }
          holes={
            <>
              <circle cx="15" cy="16.4" r="2" stroke="none" />
              <path d="M12.5 23.6 17.2 18.8l3 3.1 2.2-2.2 3.1 3.9Z" stroke="none" />
            </>
          }
        />
      ) : id === 'chop' ? (
        // Overlapping crop frames + crisp diagonal cut
        <Glyph
          kind="chop"
          body={
            <>
              <rect className="glyph-back" x="4.5" y="4.5" width="15.5" height="15.5" rx="4" />
              <rect className="glyph-mid" x="12" y="12" width="15.5" height="15.5" rx="4" />
              <path d="M8.5 23.5 23.5 8.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
            </>
          }
        />
      ) : id === 'sift' ? (
        // Frame belakang + kartu depan berlubang panah unduh
        <Glyph
          kind="sift"
          body={
            <>
              <rect className="glyph-back" x="4" y="4" width="17" height="17" rx="4.5" />
              <rect x="9.5" y="9.5" width="18.5" height="18.5" rx="5" fill="currentColor" />
            </>
          }
          holes={<path d="M18.75 14.4v7.3M15.4 18.7l3.35 3.4 3.35-3.4" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
        />
      ) : id === 'vertex' ? (
        // Shaded parabola + crisp curve & peak dot
        <Glyph
          kind="vertex"
          body={
            <>
              <path className="glyph-back" d="M4 25 Q16 5 28 25 Z" />
              <path d="M5 24 Q16 6.5 27 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
              <circle cx="16" cy="12" r="3.5" fill="currentColor" />
            </>
          }
        />
      ) : (
        // L1: 3-wheel Cipher Dial (LocalKey)
        <Glyph
          kind="localkey"
          body={
            <>
              <rect className="glyph-back" x="4" y="6" width="6.8" height="20" rx="3.4" />
              <rect className="glyph-mid" x="12.6" y="4" width="6.8" height="24" rx="3.4" />
              <rect x="21.2" y="6" width="6.8" height="20" rx="3.4" fill="currentColor" />
            </>
          }
          holes={
            <>
              <circle cx="7.4" cy="13" r="1.9" stroke="none" />
              <circle cx="16" cy="16" r="1.9" stroke="none" />
              <circle cx="24.6" cy="19" r="1.9" stroke="none" />
            </>
          }
        />
      )}
    </span>
  );
}
