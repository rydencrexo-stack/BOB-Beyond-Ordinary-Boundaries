// src/pages/HumanIntelligencePage.tsx
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { StatusText } from '../components/common/StatusText.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { HumanFormModal } from '../components/human/HumanFormModal.tsx';
import { AnimatedNumber } from '../components/common/AnimatedNumber.tsx';
import { GlassSelect } from '../components/common/GlassSelect.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { deleteHuman, listHumans } from '../services/api.ts';
import {
  GENDER_OPTIONS,
  VERIFICATION_STATUSES,
  type HumanRecord,
} from '../types/index.ts';
import { canDelete, canEdit, formatDate, formatIsoDate } from '../utils/format.ts';

export function HumanIntelligencePage() {
  const { session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const allowEdit = canEdit(session?.role);
  const allowDelete = canDelete(session?.role);

  const [items, setItems] = useState<HumanRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const [q, setQ] = useState('');
  const [gender, setGender] = useState('all');
  const [nationality, setNationality] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [showFilters, setShowFilters] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<HumanRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HumanRecord | null>(null);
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
      const res = await listHumans({
        q: q.trim() || undefined,
        gender: gender !== 'all' ? gender : undefined,
        nationality: nationality.trim() || undefined,
        verificationStatus: verificationStatus !== 'all' ? verificationStatus : undefined,
        sort,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load human records.');
    } finally {
      setLoading(false);
    }
  }, [q, gender, nationality, verificationStatus, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 150);
    return () => clearTimeout(timer);
  }, [load, session?.organization?.id]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteHuman(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Human Intelligence"
      subtitle="Manually entered human profiles, physical descriptions, verification status, and private photographs."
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
            <UserPlus className="w-3.5 h-3.5" />
            Add Human Record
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
              placeholder="Live search humans..."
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
                { value: 'name_asc', label: 'Name A–Z' },
                { value: 'name_desc', label: 'Name Z–A' },
              ]}
              ariaLabel="Sort human records"
              compact
              align="right"
              className="w-[145px]"
            />
          </div>
        </div>

        {showFilters && (
          <div className="p-3 rounded-2xl glass-panel flex flex-wrap items-end gap-2.5 bob-dropdown-in">
            <div className="w-[140px]">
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
            <div className="w-[130px]">
              <label className="block text-[10.5px] text-[#858797] mb-1">Gender</label>
              <GlassSelect
                value={gender}
                onChange={(val) => {
                  setGender(val);
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All genders' },
                  ...GENDER_OPTIONS.map((g) => ({ value: g, label: g })),
                ]}
                compact
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setGender('all');
                setNationality('');
                setVerificationStatus('all');
                setQ('');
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

      {/* Results count */}
      <div className="mb-3 flex items-center justify-between text-xs text-[#858797] tabular-nums">
        <span>
          {loading ? (
            'Loading records...'
          ) : (
            <>
              <AnimatedNumber value={total} /> human record{total === 1 ? '' : 's'}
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
              <div className="w-10 h-10 rounded bg-[#1c1e28]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-48 bg-[#1c1e28] rounded" />
                <div className="h-3 w-32 bg-[#15161d] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Users className="w-5 h-5" />}
          title={q || gender !== 'all' || nationality || verificationStatus !== 'all' ? 'No matching human records' : 'No human records yet'}
          description={
            q || gender !== 'all' || nationality || verificationStatus !== 'all'
              ? 'Try adjusting your search query or clearing the active filters.'
              : 'Create your first human record manually to begin documenting individuals.'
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
                <UserPlus className="w-3.5 h-3.5" />
                Add Human Record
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
                  <th className="px-4 py-3 font-medium">Individual</th>
                  <th className="px-4 py-3 font-medium">Record ID</th>
                  <th className="px-4 py-3 font-medium hidden md:table-cell">Date of Birth</th>
                  <th className="px-4 py-3 font-medium hidden lg:table-cell">Nationality</th>
                  <th className="px-4 py-3 font-medium hidden lg:table-cell">Profession</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right hidden sm:table-cell">Added</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232531]">
                {items.map((h) => (
                  <tr key={h.id} className="hover:bg-[#15161d] transition-colors">
                    <td className="px-4 py-3">
                      <Link to={`/humans/${h.id}`} className="flex items-center gap-3 min-w-[180px]">
                        <div className="w-9 h-9 rounded-md overflow-hidden border border-[#232531] shrink-0">
                          <AuthImage kind="human" imageId={h.primaryImageId} alt={h.fullName} />
                        </div>
                        <div className="min-w-0">
                          <div className="font-medium text-[#f8fafc] hover:underline truncate">
                            {h.fullName}
                          </div>
                          <div className="text-[11px] text-[#858797] truncate tabular-nums">
                            {h.gender || 'Unspecified'}
                            {h.phoneNumbers && h.phoneNumbers.length > 0
                              ? ` · ${h.phoneNumbers[0]}${h.phoneNumbers.length > 1 ? ` (+${h.phoneNumbers.length - 1})` : ''}`
                              : ''}
                            {h.imageCount ? ` · ${h.imageCount} photo${h.imageCount === 1 ? '' : 's'}` : ''}
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#c8cbd8] whitespace-nowrap">
                      {h.recordCode}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#c8cbd8] whitespace-nowrap tabular-nums hidden md:table-cell">
                      {formatIsoDate(h.dateOfBirth)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#c8cbd8] hidden lg:table-cell">
                      {h.nationality || '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#c8cbd8] hidden lg:table-cell">
                      {h.profession || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusText status={h.verificationStatus} />
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-[#858797] whitespace-nowrap tabular-nums hidden sm:table-cell">
                      {formatDate(h.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/humans/${h.id}`}
                          className="text-xs font-medium text-[#f8fafc] hover:text-white underline-offset-2 hover:underline"
                        >
                          View
                        </Link>
                        {allowDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(h)}
                            className="p-1 text-[#858797] hover:text-[#ff3355] transition-colors cursor-pointer"
                            aria-label={`Delete ${h.fullName}`}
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

      <HumanFormModal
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
        title="Delete Human Record"
        description={`Are you sure you want to permanently delete "${deleteTarget?.fullName || ''}" (${deleteTarget?.recordCode || ''}) and all uploaded photographs? This cannot be undone.`}
        confirmLabel="Delete Record"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
