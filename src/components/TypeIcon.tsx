import type { DocKind } from '../types';

export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="brand-mark"
    >
      <rect x="2" y="2" width="60" height="60" rx="17" fill="#25245c" />
      <rect x="2" y="2" width="60" height="60" rx="17" fill="none" stroke="#fff" strokeOpacity=".08" />
      <rect x="12" y="15" width="40" height="34" rx="6.5" fill="#fbfaff" />
      <path d="M27 27 C 31 27, 30 35, 35 35" fill="none" stroke="#34327a" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="35" cy="35" r="1.7" fill="#34327a" />
      <path d="M19 22 L29 20 L28 30 L18.5 30.5 Z" fill="#6965db" stroke="#34327a" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M21 23.5 L26 22.5" stroke="#fff" strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
      <rect x="33.5" y="31" width="13" height="8.2" rx="2.4" fill="#f08705" stroke="#34327a" strokeWidth="1.7" />
      <path d="M40 19 L45.5 23 L42.5 24.1 L44 27.5 L41.7 28.5 L40.3 25 L38.2 27 Z" fill="#34327a" stroke="#fff" strokeWidth=".9" strokeLinejoin="round" />
    </svg>
  );
}

export function DocTypeIcon({
  kind,
  size = 18,
  muted = false,
}: {
  kind: DocKind;
  size?: number;
  muted?: boolean;
}) {
  if (kind === 'excalidraw') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="doc-type-icon">
        <rect x="1" y="1" width="22" height="22" rx="6.5" fill={muted ? '#b3b1ee' : '#6965db'} />
        <path d="M12.2 5.4 L18.7 10.1 L16.6 18.4 L6.9 18.1 L5.7 9.8 Z" fill="#fff" />
        <path d="M8.2 10.6 L14.9 9" stroke="#6965db" strokeWidth="1.5" strokeLinecap="round" opacity=".65" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="doc-type-icon">
      <rect x="1" y="1" width="22" height="22" rx="6.5" fill={muted ? '#f6c27c' : '#ee8a12'} />
      <rect x="4.6" y="5" width="7.4" height="5.2" rx="1.6" fill="#fff" />
      <rect x="12" y="13.8" width="7.4" height="5.2" rx="1.6" fill="#fff" />
      <path d="M8.3 10.2 V16.4 H12" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
