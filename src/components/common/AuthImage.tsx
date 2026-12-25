// src/components/common/AuthImage.tsx
import { useEffect, useState } from 'react';
import { Car, User } from 'lucide-react';
import { fetchPrivateMediaObjectUrl } from '../../services/api.ts';

interface AuthImageProps {
  kind: 'human' | 'vehicle';
  imageId?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  onClick?: () => void;
  refreshKey?: string | number;
}

export function AuthImage({
  kind,
  imageId,
  alt,
  className = 'w-full h-full object-cover',
  fallbackClassName = 'w-full h-full flex items-center justify-center bg-[#141417] text-[#323546]',
  onClick,
  refreshKey,
}: AuthImageProps) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!imageId) {
      setSrc(null);
      setFailed(false);
      return;
    }

    setFailed(false);
    fetchPrivateMediaObjectUrl(kind, imageId)
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) {
          setSrc(null);
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [kind, imageId, refreshKey]);

  if (!imageId || failed || !src) {
    return (
      <div className={fallbackClassName} onClick={onClick} aria-label={alt}>
        {kind === 'human' ? (
          <User className="w-5 h-5" strokeWidth={1.5} />
        ) : (
          <Car className="w-5 h-5" strokeWidth={1.5} />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onClick={onClick}
      onError={() => setFailed(true)}
    />
  );
}
