// src/utils/format.ts

export function formatDate(input?: string | Date | null): string {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function formatDateTime(input?: string | Date | null): string {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatIsoDate(input?: string | Date | null): string {
  if (!input) return '—';
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [y, m, d] = input.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      timeZone: 'UTC',
    });
  }
  return formatDate(input);
}

export function calculateAge(dob?: string | null): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age >= 0 && age < 150 ? age : null;
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function roleLabel(role?: string | null): string {
  if (!role) return 'Viewer';
  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function reportTypeLabel(type?: string | null): string {
  switch (type) {
    case 'all':
      return 'All Database Records';
    case 'human':
      return 'Human Records Only';
    case 'vehicle':
      return 'Vehicle Records Only';
    case 'custom':
      return 'Custom Selected Records';
    default:
      return 'Database Report';
  }
}

export function canEdit(role?: string | null): boolean {
  return role === 'owner' || role === 'investigator' || role === 'analyst';
}

export function canDelete(role?: string | null): boolean {
  return role === 'owner' || role === 'investigator';
}

export function isOwner(role?: string | null): boolean {
  return role === 'owner';
}
