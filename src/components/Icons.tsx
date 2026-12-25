import React from 'react';

interface IconProps {
  size?: number;
  active?: boolean;
  className?: string;
}

export const BrandMarkIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 512 512"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect
      x="24"
      y="24"
      width="464"
      height="464"
      rx="106"
      fill="#151518"
      stroke="#3A3A44"
      strokeWidth="22"
    />
    <polygon points="116,190 139,167 228,256 139,345 116,322 182,256" fill="#ECECEF" />
    <polygon points="173,167 396,167 396,207 213,207" fill="#ECECEF" />
    <polygon points="242,236 396,236 396,276 242,276 262,256" fill="#ECECEF" />
    <polygon points="213,305 396,305 396,345 173,345" fill="#ECECEF" />
  </svg>
);

export const AnimatedSidebarIcon: React.FC<IconProps> = ({ size = 15, active = false }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`anim-icon ${active ? 'is-active' : ''}`}
    aria-hidden="true"
  >
    <rect
      x="1.75"
      y="2.5"
      width="12.5"
      height="11"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <rect
      className="anim-sidebar-fill"
      x="2.25"
      y="3"
      width={active ? '4' : '1.5'}
      height="10"
      rx="1"
      fill="currentColor"
      fillOpacity={active ? '0.26' : '0'}
    />
    <line
      className="anim-sidebar-divider"
      x1={active ? '6.25' : '4.5'}
      y1="2.75"
      x2={active ? '6.25' : '4.5'}
      y2="13.25"
      stroke="currentColor"
      strokeWidth="1.2"
    />
  </svg>
);

export const AnimatedDrawerIcon: React.FC<IconProps> = ({ size = 15, active = false }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`anim-icon ${active ? 'is-active' : ''}`}
    aria-hidden="true"
  >
    <rect
      x="1.75"
      y="2.5"
      width="12.5"
      height="11"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.2"
    />
    <rect
      className="anim-sidebar-fill"
      x={active ? '9.75' : '12.25'}
      y="3"
      width={active ? '4' : '1.5'}
      height="10"
      rx="1"
      fill="currentColor"
      fillOpacity={active ? '0.26' : '0'}
    />
    <line
      className="anim-sidebar-divider"
      x1={active ? '9.75' : '11.5'}
      y1="2.75"
      x2={active ? '9.75' : '11.5'}
      y2="13.25"
      stroke="currentColor"
      strokeWidth="1.2"
    />
  </svg>
);

export const WinMinimizeIcon: React.FC = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
    <path d="M1.5 5.5H9.5" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
  </svg>
);

export const WinMaximizeIcon: React.FC<{ maximized: boolean }> = ({ maximized }) =>
  maximized ? (
    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
      <rect x="2" y="3.5" width="5.5" height="5.5" rx="0.75" stroke="currentColor" strokeWidth="1.1" />
      <path
        d="M3.75 3.5V2.5C3.75 2.08579 4.08579 1.75 4.5 1.75H8.5C8.91421 1.75 9.25 2.08579 9.25 2.5V6.5C9.25 6.91421 8.91421 7.25 8.5 7.25H7.5"
        stroke="currentColor"
        strokeWidth="1.1"
      />
    </svg>
  ) : (
    <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="7" height="7" rx="0.9" stroke="currentColor" strokeWidth="1.15" />
    </svg>
  );

export const WinCloseIcon: React.FC = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" aria-hidden="true">
    <path
      d="M2.25 2.25L8.75 8.75M8.75 2.25L2.25 8.75"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);
