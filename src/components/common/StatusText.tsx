// src/components/common/StatusText.tsx
import type { VerificationStatus } from '../../types/index.ts';

interface StatusTextProps {
  status?: VerificationStatus | string | null;
  className?: string;
}

export function StatusText({ status, className = '' }: StatusTextProps) {
  const value = status || 'Unverified';
  const colorClass =
    value === 'Verified'
      ? 'text-[#22c55e]'
      : value === 'Pending Review'
        ? 'text-[#f59e0b]'
        : value === 'Archived'
          ? 'text-[#858797]'
          : 'text-[#c8cbd8]';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${colorClass} ${className}`}>
      {value}
    </span>
  );
}
