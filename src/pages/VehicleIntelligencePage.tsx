// src/pages/VehicleIntelligencePage.tsx
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Car,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { StatusText } from '../components/common/StatusText.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { VehicleFormModal } from '../components/vehicle/VehicleFormModal.tsx';
import { AnimatedNumber } from '../components/common/AnimatedNumber.tsx';
import { GlassSelect } from '../components/common/GlassSelect.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { deleteVehicle, listVehicles } from '../services/api.ts';
import {
  VEHICLE_TYPES,
  VERIFICATION_STATUSES,
  type VehicleRecord,
} from '../types/index.ts';
import { canDelete, canEdit, formatDate } from '../utils/format.ts';

export function VehicleIntelligencePage() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const allowEdit = canEdit(session?.role);
  const allowDelete = canDelete(session?.role);

  const [items, setItems] = useState<VehicleRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [q, setQ] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [vehicleType, setVehicleType] = useState('all');
  const [colour, setColour] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [showFilters, setShowFilters] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VehicleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1' && allowEdit) {
      setEditing(null);
      setFormOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, allowEdit]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listVehicles({
        q: q.trim() || undefined,
        manufacturer: manufacturer.trim() || undefined,
        vehicleType: vehicleType !== 'all' ? vehicleType : undefined,
        colour: colour.trim() || undefined,
        verificationStatus: verificationStatus !== 'all' ? verificationStatus : undefined,
        sort,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load vehicle records.');
    } finally {
      setLoading(false);
    }
  }, [q, manufacturer, vehicleType, colour, verificationStatus, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 150);
    return () => clearTimeout(timer);
  }, [load, session?.organization?.id]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteVehicle(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete vehicle record.');
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(
    q || manufacturer || vehicleType !== 'all' || colour || verificationStatus !== 'all',
  );

  return (
    <AppLayout
      title="Vehicle Intelligence"
      subtitle="Manually entered vehicle records, registration details, distinguishing features, and categorized photographs."
      actions={
        allowEdit ? (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="bob-btn-primary"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Vehicle Record
          </button>
        ) : undefined
      }
    >
      {/* Compact Live Toolbar */}
      <div className="space-y-2.5 mb-3.5 relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative w-full sm:w-[270px] md:w-[310px]">
            <Search className="w-3.5 h-3.5 text-[#858797] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Live search vehicles..."
              className="bob-input !pl-9 !rounded-full !py-1.5"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`bob-btn-secondary !py-1.5 !px-3 !text-xs ${
                showFilters ? '!border-[#e11d48]/50 !bg-[#e11d48]/12 !text-[#f8fafc]' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
            </button>
            <GlassSelect
              value={sort}
              onChange={(val) => {
                setSort(val);
                setPage(1);
              }}
              options={[
                { value: 'newest', label: 'Newest first' },
                { value: 'oldest', label: 'Oldest first' },
                { value: 'updated', label: 'Recently updated' },
                { value: 'year_desc', label: 'Year (newest)' },
                { value: 'name_asc', label: 'Make A–Z' },
              ]}
              ariaLabel="Sort vehicle records"
              compact
              align="right"
              className="w-[145px]"
            />
          </div>
        </div>

        {showFilters && (
          <div className="p-3 rounded-2xl glass-panel flex flex-wrap items-end gap-2.5 bob-dropdown-in">
            <div className="w-[145px]">
              <label className="block text-[10.5px] text-[#858797] mb-1">Status</label>
              <GlassSelect
                value={verificationStatus}
                onChange={(val) => {
                  setVerificationStatus(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...VERIFICATION_STATUSES.map((s) => ({ value: s, label: s })),
                ]}
                compact
              />
            </div>
            <div className="w-[145px]">
              <label className="block text-[10.5px] text-[#858797] mb-1">Vehicle Type</label>
              <GlassSelect
                value={vehicleType}
                onChange={(val) => {
                  setVehicleType(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All types' },
                  ...VEHICLE_TYPES.map((t) => ({ value: t, label: t })),
                ]}
                compact
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setQ('');
                setManufacturer('');
                setVehicleType('all');
                setColour('');
                setVerificationStatus('all');
                setPage(1);
              }}
              className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-3.5 p-3 rounded-2xl border border-[#e11d484d] bg-[#e11d481a] text-xs text-[#ff3355] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mb-3 flex items-center justify-between text-xs text-[#858797] tabular-nums">
        <span>
          {loading ? (
            'Loading records...'
          ) : (
            <>
              <AnimatedNumber value={total} /> vehicle record{total === 1 ? '' : 's'}
            </>
          )}
        </span>
        {total > pageSize && (
          <span>
            Page {page} of {totalPages}
          </span>
        )}
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl divide-y divide-white/8 overflow-hidden">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-[68px] px-4 flex items-center gap-4 animate-pulse">
              <div className="w-12 h-10 rounded bg-[#1c1e28]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 bg-[#1c1e28] rounded" />
                <div className="h-3 w-36 bg-[#15161d] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Car className="w-5 h-5" />}
          title={hasFilters ? 'No matching vehicle records' : 'No vehicle records yet'}
          description={
            hasFilters
              ? 'Try adjusting your search query or clearing active filters.'
              : 'Add your first vehicle record with categorized photographs and registration details.'
          }
          action={
            allowEdit ? (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
                className="bob-btn-primary"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Vehicle Record
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto glass-panel rounded-2xl">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232531] text-left text-xs text-[#858797]">
                  <th className="px-4 py-3 font-medium">Vehicle</th>
                  <th className="px-4 py-3 font-medium">Record ID</th>
                  <th className="px-4 py-3 font-medium hidden md:table-cell">Registration</th>
                  <th className="px-4 py-3 font-medium hidden lg:table-cell">Year / Colour</th>
                  <th className="px-4 py-3 font-medium hidden lg:table-cell">Type</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right hidden sm:table-cell">Added</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232531]">
                {items.map((v) => (
                  <tr key={v.id} className="hover:bg-[#15161d] transition-colors">
                    <td className="px-4 py-3">
                      <Link to={`/vehicles/${v.id}`} className="flex items-center gap-3 min-w-[200px]">
                        <div className="w-12 h-9 rounded-md overflow-hidden border border-[#232531] shrink-0">
                          <AuthImage
                            kind="vehicle"
                            imageId={v.primaryImageId}
                            alt={`${v.make} ${v.model}`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-[#f8fafc] hover:underline truncate">
                            {v.make} {v.model}
                            {v.variant ? ` ${v.variant}` : ''}
                          </div>
                          <div className="text-[11px] text-[#858797] truncate tabular-nums">
                            {v.manufacturer}
                            {v.imageCount ? ` · ${v.imageCount} photo${v.imageCount === 1 ? '' : 's'}` : ''}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#c8cbd8] whitespace-nowrap">
                      {v.recordCode}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#f8fafc] whitespace-nowrap hidden md:table-cell">
                      {v.registrationNumber || '—'}
                      {v.registrationState ? (
                        <span className="text-[#858797] font-sans"> · {v.registrationState}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#c8cbd8] whitespace-nowrap tabular-nums hidden lg:table-cell">
                      {[v.manufacturingYear, v.colour].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#c8cbd8] hidden lg:table-cell">
                      {v.vehicleType || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={v.verificationStatus} />
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#858797] whitespace-nowrap tabular-nums hidden sm:table-cell">
                      {formatDate(v.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/vehicles/${v.id}`}
                          className="text-xs font-medium text-[#f8fafc] hover:text-white underline-offset-2 hover:underline"
                        >
                          View
                        </Link>
                        {allowDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(v)}
                            className="p-1 text-[#858797] hover:text-[#ff3355] transition-colors cursor-pointer"
                            aria-label={`Delete ${v.make} ${v.model}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </>
      )}

      <VehicleFormModal
        open={formOpen}
        initialRecord={editing}
        onClose={() => setFormOpen(false)}
        onSaved={() => {
          setFormOpen(false);
          setEditing(null);
          void load();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Vehicle Record"
        description={`Are you sure you want to permanently delete "${deleteTarget?.make || ''} ${deleteTarget?.model || ''}" (${deleteTarget?.recordCode || ''}) and all uploaded photographs? This cannot be undone.`}
        confirmLabel="Delete Record"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
