// src/services/api.ts
import { authFetch } from '../lib/firebase.ts';
import type {
  AuditLogItem,
  DashboardSummary,
  HumanRecord,
  Organization,
  OrganizationMember,
  RecordImageMeta,
  ReportCategory,
  ReportFilters,
  ReportOptions,
  ReportRecord,
  SearchResultItem,
  SessionInfo,
  VehicleRecord,
} from '../types/index.ts';

async function parseJson<T>(res: Response): Promise<T> {
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // non-json response
  }
  if (!res.ok) {
    const errMsg =
      payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
        ? payload.error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return payload as T;
}

// Session & Workspaces
export async function fetchSession(): Promise<SessionInfo> {
  const res = await authFetch('/api/me');
  return parseJson<SessionInfo>(res);
}

export async function switchWorkspace(organizationId: string): Promise<void> {
  const res = await authFetch('/api/workspaces/switch', {
    method: 'POST',
    body: JSON.stringify({ organizationId }),
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function createWorkspace(name: string, description?: string): Promise<Organization> {
  const res = await authFetch('/api/workspaces', {
    method: 'POST',
    body: JSON.stringify({ name, description }),
  });
  const data = await parseJson<{ organization: Organization }>(res);
  return data.organization;
}

export async function updateCurrentWorkspace(
  name: string,
  description?: string,
): Promise<Organization> {
  const res = await authFetch('/api/workspaces/current', {
    method: 'PATCH',
    body: JSON.stringify({ name, description }),
  });
  const data = await parseJson<{ organization: Organization }>(res);
  return data.organization;
}

export async function fetchMembers(): Promise<OrganizationMember[]> {
  const res = await authFetch('/api/workspaces/members');
  const data = await parseJson<{ members: OrganizationMember[] }>(res);
  return data.members;
}

export async function upsertMember(
  email: string,
  role: 'owner' | 'investigator' | 'analyst' | 'viewer',
): Promise<OrganizationMember> {
  const res = await authFetch('/api/workspaces/members', {
    method: 'POST',
    body: JSON.stringify({ email, role }),
  });
  const data = await parseJson<{ member: OrganizationMember }>(res);
  return data.member;
}

export async function removeMember(memberId: string): Promise<void> {
  const res = await authFetch(`/api/workspaces/members/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function fetchAuditLogs(): Promise<AuditLogItem[]> {
  const res = await authFetch('/api/audit-logs');
  const data = await parseJson<{ logs: AuditLogItem[] }>(res);
  return data.logs;
}

// Dashboard
export async function fetchDashboard(
  range: '7d' | '14d' | '30d' | 'all' = '14d',
): Promise<DashboardSummary> {
  const res = await authFetch(`/api/dashboard?range=${encodeURIComponent(range)}`);
  return parseJson<DashboardSummary>(res);
}

// Human Records
export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listHumans(params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const res = await authFetch(`/api/humans?${sp.toString()}`);
  return parseJson<PaginatedResponse<HumanRecord>>(res);
}

export async function listHumanOptions(): Promise<
  Array<{ id: string; recordCode: string; fullName: string }>
> {
  const res = await authFetch('/api/humans/options');
  const data = await parseJson<{
    options: Array<{ id: string; recordCode: string; fullName: string }>;
  }>(res);
  return data.options;
}

export async function getHuman(id: string): Promise<HumanRecord> {
  const res = await authFetch(`/api/humans/${encodeURIComponent(id)}`);
  const data = await parseJson<{ record: HumanRecord }>(res);
  return data.record;
}

export async function createHuman(payload: Record<string, unknown>): Promise<HumanRecord> {
  const res = await authFetch('/api/humans', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ record: HumanRecord }>(res);
  return data.record;
}

export async function updateHuman(
  id: string,
  payload: Record<string, unknown>,
): Promise<HumanRecord> {
  const res = await authFetch(`/api/humans/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ record: HumanRecord }>(res);
  return data.record;
}

export async function deleteHuman(id: string): Promise<void> {
  const res = await authFetch(`/api/humans/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function uploadHumanImages(
  recordId: string,
  files: File[],
  imageType: 'Profile' | 'Gallery' = 'Gallery',
  isPrimary = false,
): Promise<RecordImageMeta[]> {
  const fd = new FormData();
  fd.append('imageType', imageType);
  fd.append('isPrimary', String(isPrimary));
  files.forEach((f) => fd.append('images', f));
  const res = await authFetch(`/api/humans/${encodeURIComponent(recordId)}/images`, {
    method: 'POST',
    body: fd,
  });
  const data = await parseJson<{ images: RecordImageMeta[] }>(res);
  return data.images;
}

export async function replaceHumanImage(
  recordId: string,
  imageId: string,
  file: File,
): Promise<RecordImageMeta> {
  const fd = new FormData();
  fd.append('image', file);
  const res = await authFetch(
    `/api/humans/${encodeURIComponent(recordId)}/images/${encodeURIComponent(imageId)}`,
    { method: 'PUT', body: fd },
  );
  const data = await parseJson<{ image: RecordImageMeta }>(res);
  return data.image;
}

export async function setPrimaryHumanImage(recordId: string, imageId: string): Promise<void> {
  const res = await authFetch(
    `/api/humans/${encodeURIComponent(recordId)}/images/${encodeURIComponent(imageId)}/primary`,
    { method: 'PATCH' },
  );
  await parseJson<{ ok: boolean }>(res);
}

export async function deleteHumanImage(recordId: string, imageId: string): Promise<void> {
  const res = await authFetch(
    `/api/humans/${encodeURIComponent(recordId)}/images/${encodeURIComponent(imageId)}`,
    { method: 'DELETE' },
  );
  await parseJson<{ ok: boolean }>(res);
}

// Vehicle Records
export async function listVehicles(params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const res = await authFetch(`/api/vehicles?${sp.toString()}`);
  return parseJson<PaginatedResponse<VehicleRecord>>(res);
}

export async function getVehicle(id: string): Promise<VehicleRecord> {
  const res = await authFetch(`/api/vehicles/${encodeURIComponent(id)}`);
  const data = await parseJson<{ record: VehicleRecord }>(res);
  return data.record;
}

export async function createVehicle(payload: Record<string, unknown>): Promise<VehicleRecord> {
  const res = await authFetch('/api/vehicles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ record: VehicleRecord }>(res);
  return data.record;
}

export async function updateVehicle(
  id: string,
  payload: Record<string, unknown>,
): Promise<VehicleRecord> {
  const res = await authFetch(`/api/vehicles/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ record: VehicleRecord }>(res);
  return data.record;
}

export async function deleteVehicle(id: string): Promise<void> {
  const res = await authFetch(`/api/vehicles/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}

export async function uploadVehicleImages(
  recordId: string,
  files: File[],
  imageType: string,
): Promise<RecordImageMeta[]> {
  const fd = new FormData();
  fd.append('imageType', imageType);
  files.forEach((f) => fd.append('images', f));
  const res = await authFetch(`/api/vehicles/${encodeURIComponent(recordId)}/images`, {
    method: 'POST',
    body: fd,
  });
  const data = await parseJson<{ images: RecordImageMeta[] }>(res);
  return data.images;
}

export async function replaceVehicleImage(
  recordId: string,
  imageId: string,
  file: File,
): Promise<RecordImageMeta> {
  const fd = new FormData();
  fd.append('image', file);
  const res = await authFetch(
    `/api/vehicles/${encodeURIComponent(recordId)}/images/${encodeURIComponent(imageId)}`,
    { method: 'PUT', body: fd },
  );
  const data = await parseJson<{ image: RecordImageMeta }>(res);
  return data.image;
}

export async function deleteVehicleImage(recordId: string, imageId: string): Promise<void> {
  const res = await authFetch(
    `/api/vehicles/${encodeURIComponent(recordId)}/images/${encodeURIComponent(imageId)}`,
    { method: 'DELETE' },
  );
  await parseJson<{ ok: boolean }>(res);
}

// Search
export interface SearchResponse {
  items: SearchResultItem[];
  total: number;
  humanTotal: number;
  vehicleTotal: number;
  page: number;
  pageSize: number;
}

export async function searchDatabase(params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') sp.set(k, String(v));
  });
  const res = await authFetch(`/api/search?${sp.toString()}`);
  return parseJson<SearchResponse>(res);
}

// Reports
export async function listReports(): Promise<ReportRecord[]> {
  const res = await authFetch('/api/reports');
  const data = await parseJson<{ reports: ReportRecord[] }>(res);
  return data.reports;
}

export interface ReportPreviewResponse {
  humans: HumanRecord[];
  vehicles: VehicleRecord[];
  counts: { humans: number; vehicles: number; total: number };
}

export async function previewReportData(payload: {
  reportType: ReportCategory;
  filters: ReportFilters;
  selectedHumanIds: string[];
  selectedVehicleIds: string[];
}): Promise<ReportPreviewResponse> {
  const res = await authFetch('/api/reports/preview', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<ReportPreviewResponse>(res);
}

export async function createReport(payload: {
  title: string;
  description?: string;
  reportType: ReportCategory;
  filters: ReportFilters;
  options: ReportOptions;
  selectedHumanIds: string[];
  selectedVehicleIds: string[];
}): Promise<{ report: ReportRecord; humans: HumanRecord[]; vehicles: VehicleRecord[] }> {
  const res = await authFetch('/api/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ report: ReportRecord; humans: HumanRecord[]; vehicles: VehicleRecord[] }>(res);
}

export async function fetchReportData(
  reportId: string,
): Promise<{ report: ReportRecord; humans: HumanRecord[]; vehicles: VehicleRecord[] }> {
  const res = await authFetch(`/api/reports/${encodeURIComponent(reportId)}/data`);
  return parseJson<{ report: ReportRecord; humans: HumanRecord[]; vehicles: VehicleRecord[] }>(res);
}

export async function deleteReport(reportId: string): Promise<void> {
  const res = await authFetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
  });
  await parseJson<{ ok: boolean }>(res);
}

// Authenticated Private Media Fetch
const mediaBlobUrlCache = new Map<string, string>();
const mediaDataUrlCache = new Map<string, string>();

export function invalidateMediaCache(kind: 'human' | 'vehicle', imageId: string) {
  const key = `${kind}:${imageId}`;
  const existing = mediaBlobUrlCache.get(key);
  if (existing) {
    URL.revokeObjectURL(existing);
    mediaBlobUrlCache.delete(key);
  }
  mediaDataUrlCache.delete(key);
}

export async function fetchPrivateMediaObjectUrl(
  kind: 'human' | 'vehicle',
  imageId: string,
): Promise<string> {
  const key = `${kind}:${imageId}`;
  const cached = mediaBlobUrlCache.get(key);
  if (cached) return cached;

  const res = await authFetch(`/api/media/${kind}/${encodeURIComponent(imageId)}`);
  if (!res.ok) {
    throw new Error('Failed to load image.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  mediaBlobUrlCache.set(key, url);
  return url;
}

export async function fetchPrivateMediaDataUrl(
  kind: 'human' | 'vehicle',
  imageId: string,
): Promise<{ dataUrl: string; format: 'JPEG' | 'PNG' | 'WEBP' } | null> {
  const key = `${kind}:${imageId}`;
  try {
    const res = await authFetch(`/api/media/${kind}/${encodeURIComponent(imageId)}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const mime = blob.type || 'image/jpeg';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Read failed'));
      reader.readAsDataURL(blob);
    });
    mediaDataUrlCache.set(key, dataUrl);
    const format: 'JPEG' | 'PNG' | 'WEBP' = mime.includes('png')
      ? 'PNG'
      : mime.includes('webp')
        ? 'WEBP'
        : 'JPEG';
    return { dataUrl, format };
  } catch {
    return null;
  }
}
