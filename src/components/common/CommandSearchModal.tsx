// src/components/common/CommandSearchModal.tsx
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Car, Loader2, Search, Users, X } from 'lucide-react';
import { searchDatabase } from '../../services/api.ts';
import type { SearchResultItem } from '../../types/index.ts';
import { AuthImage } from './AuthImage.tsx';
import { StatusText } from './StatusText.tsx';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
}

export function CommandSearchModal({ open, onClose }: CommandSearchModalProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  // Live debounced search on every typed character/word
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const trimmed = query.trim();

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchDatabase({
          mode: 'all',
          q: trimmed || undefined,
          sort: 'updated',
          page: 1,
          pageSize: 10,
        });
        if (!cancelled) {
          setResults(res.items);
          setTotal(res.total);
          setActiveIndex(0);
        }
      } catch {
        if (!cancelled) {
          setResults([]);
          setTotal(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, trimmed ? 140 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (results.length > 0) setActiveIndex((prev) => (prev + 1) % results.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (results.length > 0) setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        const item = results[activeIndex];
        onClose();
        navigate(item.entityType === 'human' ? `/humans/${item.id}` : `/vehicles/${item.id}`);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, navigate, onClose]);

  if (!open) return null;

  const openResult = (item: SearchResultItem) => {
    onClose();
    navigate(item.entityType === 'human' ? `/humans/${item.id}` : `/vehicles/${item.id}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live database search"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-3 sm:px-4 bg-black/72 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bob-dropdown-in w-full max-w-[540px] rounded-[24px] overflow-hidden border border-white/14 bg-[#101118]/92 backdrop-blur-2xl shadow-[0_30px_70px_rgba(0,0,0,0.92),inset_0_1px_rgba(255,255,255,0.14)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Live Search Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-white/10">
          {loading ? (
            <Loader2 className="w-4 h-4 text-[#ff3355] animate-spin shrink-0" />
          ) : (
            <Search className="w-4 h-4 text-[#858797] shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type any word, name, phone, plate, ID..."
            className="flex-1 bg-transparent text-sm text-[#f8fafc] placeholder-[#6b7082] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="w-6 h-6 rounded-full flex items-center justify-center text-[#858797] hover:text-[#f8fafc] hover:bg-white/10 cursor-pointer active:scale-90 transition-all"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md border border-white/14 bg-white/6 text-[10px] font-mono text-[#c8cbd8]">
            ESC
          </kbd>
        </div>

        {/* Live Matching Results */}
        <div className="max-h-[56vh] overflow-y-auto p-2 space-y-1">
          {results.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <div className="text-sm font-medium text-[#c8cbd8]">
                {loading ? 'Searching live...' : query.trim() ? 'No matching records' : 'No records yet'}
              </div>
              <div className="text-xs text-[#858797] mt-1">
                {query.trim()
                  ? 'Try another word, record code, phone number, or plate.'
                  : 'Start typing to filter humans and vehicles instantly.'}
              </div>
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={`${item.entityType}-${item.id}`}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => openResult(item)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-2xl text-left transition-all cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'bg-[#e11d48]/16 border border-[#e11d48]/35'
                      : 'border border-transparent hover:bg-white/6'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/10 shrink-0">
                    <AuthImage kind={item.entityType} imageId={item.primaryImageId} alt={item.title} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium text-[#f8fafc] truncate">
                        {item.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-white/6 text-[#c8cbd8] shrink-0">
                        {item.entityType === 'human' ? (
                          <Users className="w-2.5 h-2.5 text-[#ff3355]" />
                        ) : (
                          <Car className="w-2.5 h-2.5 text-[#f59e0b]" />
                        )}
                        {item.entityType === 'human' ? 'Human' : 'Vehicle'}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#858797] truncate mt-0.5">
                      <span className="font-mono text-[#c8cbd8]">{item.recordCode}</span>
                      {item.subtitle ? ` · ${item.subtitle}` : ''}
                    </div>
                  </div>
                  <div className="hidden sm:flex items-center gap-2 shrink-0">
                    <StatusText status={item.verificationStatus} />
                    <ArrowRight className={`w-3.5 h-3.5 ${active ? 'text-[#ff3355]' : 'text-[#5d6272]'}`} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-white/10 flex items-center justify-between text-[11px] text-[#858797]">
          <span className="tabular-nums">
            {total.toLocaleString()} live match{total === 1 ? '' : 'es'}
          </span>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search');
            }}
            className="text-[#ff3355] hover:underline font-medium cursor-pointer"
          >
            Open full search →
          </button>
        </div>
      </div>
    </div>
  );
}
