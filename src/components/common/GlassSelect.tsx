// src/components/common/GlassSelect.tsx
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface GlassSelectOption {
  value: string;
  label: string;
}

interface GlassSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: GlassSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  compact?: boolean;
  disabled?: boolean;
  align?: 'left' | 'right';
}

export function GlassSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  className = '',
  compact = false,
  disabled = false,
  align = 'left',
}: GlassSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return;
    setHighlighted(selectedIndex >= 0 ? selectedIndex : 0);

    const onMouseDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlighted((prev) => (prev + 1) % options.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlighted((prev) => (prev - 1 + options.length) % options.length);
      } else if (e.key === 'Enter' && highlighted >= 0 && options[highlighted]) {
        e.preventDefault();
        onChange(options[highlighted].value);
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, selectedIndex, highlighted, options, onChange]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => !disabled && setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 text-left transition-all cursor-pointer active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed ${
          compact
            ? 'rounded-full px-3 py-1.5 text-xs'
            : 'rounded-xl px-3 py-2 text-[13px]'
        } bg-[#12131b]/80 backdrop-blur-xl border ${
          open
            ? 'border-[#e11d48]/70 shadow-[0_0_0_3px_rgba(225,29,72,0.14)] text-[#f8fafc]'
            : 'border-white/10 hover:border-white/20 text-[#f8fafc]'
        }`}
      >
        <span className={`truncate ${selected ? 'text-[#f8fafc]' : 'text-[#858797]'}`}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#858797] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#ff3355]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`bob-dropdown-in absolute z-50 mt-1.5 min-w-[160px] w-full max-h-[240px] overflow-y-auto rounded-2xl p-1.5 border border-white/14 bg-[#11121a]/92 backdrop-blur-2xl shadow-[0_20px_48px_rgba(0,0,0,0.9),inset_0_1px_rgba(255,255,255,0.12)] ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHighlighted = idx === highlighted;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlighted(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer active:scale-[0.97] text-left ${
                  isSelected
                    ? 'bg-[#e11d48]/18 text-[#f8fafc] border border-[#e11d48]/35'
                    : isHighlighted
                      ? 'bg-white/8 text-[#f8fafc] border border-transparent'
                      : 'text-[#c8cbd8] hover:bg-white/6 border border-transparent'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#ff3355] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
