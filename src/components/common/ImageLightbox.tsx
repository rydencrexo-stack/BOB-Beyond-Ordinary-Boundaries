// src/components/common/ImageLightbox.tsx
import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AuthImage } from './AuthImage.tsx';
import type { RecordImageMeta } from '../../types/index.ts';
import { formatDateTime, formatFileSize } from '../../utils/format.ts';

interface ImageLightboxProps {
  kind: 'human' | 'vehicle';
  images: RecordImageMeta[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
}

export function ImageLightbox({
  kind,
  images,
  activeIndex,
  onClose,
  onChangeIndex,
}: ImageLightboxProps) {
  const isOpen = activeIndex !== null && images[activeIndex] !== undefined;

  useEffect(() => {
    if (!isOpen || activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && images.length > 1) {
        onChangeIndex((activeIndex - 1 + images.length) % images.length);
      }
      if (e.key === 'ArrowRight' && images.length > 1) {
        onChangeIndex((activeIndex + 1) % images.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, activeIndex, images.length, onClose, onChangeIndex]);

  if (!isOpen || activeIndex === null) return null;
  const current = images[activeIndex];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/92 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#232531]">
        <div className="min-w-0">
          <div className="text-sm font-medium text-[#f8fafc] truncate">{current.fileName}</div>
          <div className="text-xs text-[#c8cbd8] flex items-center gap-2 mt-0.5 tabular-nums">
            <span>{current.imageType}</span>
            <span aria-hidden="true">·</span>
            <span>{formatFileSize(current.fileSize)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDateTime(current.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeIndex + 1} / {images.length}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="bob-btn-secondary !p-2"
          aria-label="Close image preview"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 relative flex items-center justify-center py-6">
        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex - 1 + images.length) % images.length)}
            className="bob-btn-secondary !p-2.5 absolute left-2 md:left-4 z-10 bg-[#101116]"
            aria-label="Previous image"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        <AuthImage
          kind={kind}
          imageId={current.id}
          alt={`${current.imageType} - ${current.fileName}`}
          className="max-h-full max-w-full object-contain rounded border border-[#232531] bg-[#08090d]"
          fallbackClassName="w-64 h-64 flex items-center justify-center border border-[#232531] bg-[#101116] text-[#858797]"
        />

        {images.length > 1 && (
          <button
            type="button"
            onClick={() => onChangeIndex((activeIndex + 1) % images.length)}
            className="bob-btn-secondary !p-2.5 absolute right-2 md:right-4 z-10 bg-[#101116]"
            aria-label="Next image"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}
