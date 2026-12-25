// src/components/common/BrandLogo.tsx

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export function BrandLogo({ size = 28, className = '' }: BrandLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bobMarkGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FF3355" />
          <stop offset="60%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#B0124F" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="9" fill="url(#bobMarkGrad)" />
      <rect
        x="1"
        y="1"
        width="34"
        height="34"
        rx="8"
        stroke="white"
        strokeOpacity="0.22"
        strokeWidth="1"
      />
      <path
        d="M11 9.5H19.8C22.95 9.5 25 11.2 25 13.85C25 15.65 24 16.95 22.4 17.55C24.45 18.1 25.7 19.6 25.7 21.8C25.7 24.65 23.4 26.5 19.95 26.5H11V9.5ZM14.65 16.25H19.15C20.65 16.25 21.45 15.55 21.45 14.4C21.45 13.25 20.65 12.6 19.15 12.6H14.65V16.25ZM14.65 23.4H19.45C21.15 23.4 22.1 22.65 22.1 21.35C22.1 20.05 21.15 19.3 19.45 19.3H14.65V23.4Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
