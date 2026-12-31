import { useId } from 'react';

export function BrandMark({ size = 32, className = '' }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="次日阿茜塔"
    >
      <defs>
        <linearGradient id={`bg-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#233241" />
          <stop offset="0.55" stopColor="#131C25" />
          <stop offset="1" stopColor="#0B1016" />
        </linearGradient>
        <linearGradient id={`gold-${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F8DCAE" />
          <stop offset="0.5" stopColor="#D9A762" />
          <stop offset="1" stopColor="#9A6B38" />
        </linearGradient>
        <radialGradient id={`glow-${id}`} cx="50%" cy="46%" r="50%">
          <stop offset="0" stopColor="#F3D198" stopOpacity="0.28" />
          <stop offset="0.6" stopColor="#8CBCD4" stopOpacity="0.08" />
          <stop offset="1" stopColor="#8CBCD4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="1.5" y="1.5" width="45" height="45" rx="13.5" fill={`url(#bg-${id})`} stroke="#D9A762" strokeOpacity="0.58" strokeWidth="1.05" />
      <rect x="3.4" y="3.4" width="41.2" height="41.2" rx="11.8" fill="none" stroke="#F4D9AE" strokeOpacity="0.1" strokeWidth="0.55" />
      <circle cx="24" cy="23" r="16.5" fill={`url(#glow-${id})`} />

      {/* 月桂冠：古典希腊/罗马的晨光与荣光 */}
      <g fill="none" stroke={`url(#gold-${id})`} strokeLinecap="round" opacity="0.92">
        <path d="M23.8 41.2 C 14.2 38, 8.4 28, 12.7 15.4 C 14 11.5 16.2 9.2 18.6 8" strokeWidth="1.15" />
        <path d="M24.2 41.2 C 33.8 38, 39.6 28, 35.3 15.4 C 34 11.5 31.8 9.2 29.4 8" strokeWidth="1.15" />
      </g>
      <g fill={`url(#gold-${id})`} opacity="0.95">
        <ellipse cx="18.9" cy="38.8" rx="2.9" ry="1.18" transform="rotate(-150 18.9 38.8)" />
        <ellipse cx="14.4" cy="35.2" rx="2.9" ry="1.18" transform="rotate(-125 14.4 35.2)" />
        <ellipse cx="11.5" cy="30.7" rx="2.9" ry="1.18" transform="rotate(-100 11.5 30.7)" />
        <ellipse cx="10.1" cy="25.7" rx="2.9" ry="1.18" transform="rotate(-80 10.1 25.7)" />
        <ellipse cx="10.2" cy="20.5" rx="2.9" ry="1.18" transform="rotate(-60 10.2 20.5)" />
        <ellipse cx="11.9" cy="15.8" rx="2.9" ry="1.18" transform="rotate(-45 11.9 15.8)" />
        <ellipse cx="15.2" cy="11.8" rx="2.9" ry="1.18" transform="rotate(-30 15.2 11.8)" />
        <ellipse cx="19.1" cy="9.5" rx="2.9" ry="1.18" transform="rotate(-20 19.1 9.5)" />
        <ellipse cx="29.1" cy="38.8" rx="2.9" ry="1.18" transform="rotate(150 29.1 38.8)" />
        <ellipse cx="33.6" cy="35.2" rx="2.9" ry="1.18" transform="rotate(125 33.6 35.2)" />
        <ellipse cx="36.5" cy="30.7" rx="2.9" ry="1.18" transform="rotate(100 36.5 30.7)" />
        <ellipse cx="37.9" cy="25.7" rx="2.9" ry="1.18" transform="rotate(80 37.9 25.7)" />
        <ellipse cx="37.8" cy="20.5" rx="2.9" ry="1.18" transform="rotate(60 37.8 20.5)" />
        <ellipse cx="36.1" cy="15.8" rx="2.9" ry="1.18" transform="rotate(45 36.1 15.8)" />
        <ellipse cx="32.8" cy="11.8" rx="2.9" ry="1.18" transform="rotate(30 32.8 11.8)" />
        <ellipse cx="28.9" cy="9.5" rx="2.9" ry="1.18" transform="rotate(20 28.9 9.5)" />
      </g>

      {/* 晨星 / 启明 */}
      <path
        d="M24 11.6 L26.8 21.2 L36.4 24 L26.8 26.8 L24 36.4 L21.2 26.8 L11.6 24 L21.2 21.2 Z"
        fill={`url(#gold-${id})`}
        stroke="#FFF1D6"
        strokeOpacity="0.26"
        strokeWidth="0.45"
      />
      <path
        d="M24 13.8 L25.8 22.2 L34.2 24 L25.8 25.8 L24 34.2 L22.2 25.8 L13.8 24 L22.2 22.2 Z"
        transform="rotate(45 24 24)"
        fill={`url(#gold-${id})`}
        opacity="0.72"
      />
      <circle cx="24" cy="24" r="2.15" fill="#FFF9ED" />
      <circle cx="23.35" cy="23.35" r="0.65" fill="#FFFFFF" />
    </svg>
  );
}
