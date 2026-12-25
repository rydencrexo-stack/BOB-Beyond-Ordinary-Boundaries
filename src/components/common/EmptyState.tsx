// src/components/common/EmptyState.tsx
import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="glass-panel rounded-2xl border-dashed py-8 px-4 text-center">
      <div className="mx-auto w-9 h-9 rounded-full border border-white/10 bg-white/5 flex items-center justify-center text-[#858797] mb-3">
        {icon}
      </div>
      <h3 className="text-sm font-display font-semibold text-[#f8fafc]">{title}</h3>
      <p className="mt-1 text-xs text-[#c8cbd8] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
