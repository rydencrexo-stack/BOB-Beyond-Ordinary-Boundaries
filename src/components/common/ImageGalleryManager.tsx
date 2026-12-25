// src/components/common/ImageGalleryManager.tsx
import { useRef, useState, type DragEvent } from 'react';
import { Expand, RefreshCw, Star, Trash2, UploadCloud } from 'lucide-react';
import { AuthImage } from './AuthImage.tsx';
import { ImageLightbox } from './ImageLightbox.tsx';
import { ConfirmModal } from './ConfirmModal.tsx';
import { GlassSelect } from './GlassSelect.tsx';
import type { RecordImageMeta } from '../../types/index.ts';
import { formatFileSize } from '../../utils/format.ts';

interface ImageGalleryManagerProps {
  kind: 'human' | 'vehicle';
  images: RecordImageMeta[];
  allowEdit: boolean;
  categories?: string[];
  onUpload: (files: File[], category: string) => Promise<void>;
  onReplace: (imageId: string, file: File) => Promise<void>;
  onDelete: (imageId: string) => Promise<void>;
  onSetPrimary?: (imageId: string) => Promise<void>;
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 5 * 1024 * 1024;

export function ImageGalleryManager({
  kind,
  images,
  allowEdit,
  categories,
  onUpload,
  onReplace,
  onDelete,
  onSetPrimary,
}: ImageGalleryManagerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedCategory, setSelectedCategory] = useState(
    categories?.[0] || (kind === 'human' ? 'Gallery' : 'Additional Images'),
  );
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecordImageMeta | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const validateAndUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const valid: File[] = [];
    for (const file of Array.from(fileList)) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setUploadError(`Unsupported format: ${file.name}. Use JPEG, PNG, or WebP.`);
        return;
      }
      if (file.size > MAX_SIZE) {
        setUploadError(`${file.name} exceeds the 5 MB limit.`);
        return;
      }
      valid.push(file);
    }

    setUploading(true);
    try {
      await onUpload(valid, selectedCategory);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!allowEdit || uploading) return;
    void validateAndUpload(e.dataTransfer.files);
  };

  const handleReplaceFile = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !replacingId) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setUploadError('Only JPEG, PNG, and WebP images are permitted.');
      setReplacingId(null);
      return;
    }
    if (file.size > MAX_SIZE) {
      setUploadError('Replacement image exceeds the 5 MB limit.');
      setReplacingId(null);
      return;
    }
    setUploadError(null);
    setUploading(true);
    try {
      await onReplace(replacingId, file);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Replace failed.');
    } finally {
      setUploading(false);
      setReplacingId(null);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to delete image.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {allowEdit && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border border-dashed p-4 transition-colors backdrop-blur-xl ${
            dragging
              ? 'border-[#e11d48] bg-[#e11d48]/10'
              : 'border-white/14 bg-[#101116]/65 hover:border-white/22'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <UploadCloud className="w-4.5 h-4.5 text-[#ff3355] shrink-0 mt-0.5" strokeWidth={1.75} />
              <div>
                <div className="text-xs font-medium text-[#f8fafc]">
                  {uploading ? 'Uploading photographs...' : 'Drag and drop photographs here'}
                </div>
                <div className="text-[11px] text-[#858797] mt-0.5">
                  JPEG, PNG, or WebP · Up to 5 MB per image
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {categories && categories.length > 0 && (
                <GlassSelect
                  value={selectedCategory}
                  onChange={setSelectedCategory}
                  options={categories.map((cat) => ({ value: cat, label: cat }))}
                  ariaLabel="Image category"
                  compact
                  className="w-[156px]"
                />
              )}
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="bob-btn-secondary !py-1.5 !text-xs"
              >
                Browse Files
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void validateAndUpload(e.target.files)}
              />
              <input
                ref={replaceInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleReplaceFile(e.target.files)}
              />
            </div>
          </div>
          {uploadError && (
            <div className="mt-3 text-xs text-[#ff3355] border-t border-[#3f1f1f] pt-2.5">
              {uploadError}
            </div>
          )}
        </div>
      )}

      {images.length === 0 ? (
        <div className="py-8 text-center glass-panel rounded-2xl text-xs text-[#858797]">
          No photographs uploaded for this record yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {images.map((img, idx) => (
            <div
              key={img.id}
              className="group glass-panel rounded-2xl overflow-hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setLightboxIdx(idx)}
                className="relative aspect-[4/3] w-full overflow-hidden bg-[#15161d] cursor-pointer text-left bob-press"
                aria-label={`Open full preview of ${img.fileName}`}
              >
                <AuthImage
                  kind={kind}
                  imageId={img.id}
                  refreshKey={refreshTick}
                  alt={`${img.imageType} — ${img.fileName}`}
                  className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
                <span className="absolute right-2 top-2 p-1.5 rounded bg-black/70 text-[#f8fafc] opacity-0 group-hover:opacity-100 transition-opacity">
                  <Expand className="w-3.5 h-3.5" />
                </span>
              </button>
              <div className="p-3 flex items-start justify-between gap-2 border-t border-[#232531]">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#f8fafc] truncate">{img.fileName}</div>
                  <div className="text-[11px] text-[#858797] mt-0.5 tabular-nums flex items-center gap-1.5">
                    <span>{img.imageType}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatFileSize(img.fileSize)}</span>
                    {img.isPrimary && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#f8fafc] font-medium">Primary</span>
                      </>
                    )}
                  </div>
                </div>
                {allowEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    {onSetPrimary && !img.isPrimary && (
                      <button
                        type="button"
                        onClick={() => void onSetPrimary(img.id)}
                        className="p-1.5 text-[#858797] hover:text-[#f8fafc] transition-colors cursor-pointer"
                        title="Set as profile photo"
                        aria-label="Set as profile photo"
                      >
                        <Star className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingId(img.id);
                        replaceInputRef.current?.click();
                      }}
                      className="p-1.5 text-[#858797] hover:text-[#f8fafc] transition-colors cursor-pointer"
                      title="Replace image"
                      aria-label="Replace image"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(img)}
                      className="p-1.5 text-[#858797] hover:text-[#ff3355] transition-colors cursor-pointer"
                      title="Delete image"
                      aria-label="Delete image"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ImageLightbox
        kind={kind}
        images={images}
        activeIndex={lightboxIdx}
        onClose={() => setLightboxIdx(null)}
        onChangeIndex={setLightboxIdx}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Photograph"
        description={`Remove "${deleteTarget?.fileName || 'this image'}" permanently from private storage?`}
        confirmLabel="Delete Image"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
