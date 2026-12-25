// src/pages/HumanProfilePage.tsx
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Car, Pencil, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { StatusText } from '../components/common/StatusText.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { ImageGalleryManager } from '../components/common/ImageGalleryManager.tsx';
import { HumanFormModal } from '../components/human/HumanFormModal.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  deleteHuman,
  deleteHumanImage,
  getHuman,
  invalidateMediaCache,
  replaceHumanImage,
  setPrimaryHumanImage,
  uploadHumanImages,
} from '../services/api.ts';
import type { HumanRecord } from '../types/index.ts';
import {
  calculateAge,
  canDelete,
  canEdit,
  formatDateTime,
  formatIsoDate,
} from '../utils/format.ts';

function DetailRow({ label, value, mono = false }: { label: string; value?: string | null; mono?: boolean }) {
  return (
    <div className="py-3 border-b border-[#232531] last:border-b-0 flex flex-col sm:flex-row sm:justify-between gap-1">
      <dt className="text-xs text-[#858797] sm:w-44 shrink-0">{label}</dt>
      <dd className={`text-sm text-[#f8fafc] break-words sm:text-right ${mono ? 'font-mono text-xs' : ''}`}>
        {value && value.trim().length > 0 ? value : '—'}
      </dd>
    </div>
  );
}

export function HumanProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const allowEdit = canEdit(session?.role);
  const allowDelete = canDelete(session?.role);

  const [record, setRecord] = useState<HumanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [photoTick, setPhotoTick] = useState(0);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getHuman(id);
      setRecord(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async () => {
    if (!record) return;
    setDeleting(true);
    try {
      await deleteHuman(record.id);
      navigate('/humans');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record.');
      setDeleting(false);
    }
  };

  const age = calculateAge(record?.dateOfBirth);

  return (
    <AppLayout
      title={record?.fullName || 'Human Profile'}
      breadcrumbs={[
        { label: 'Human Intelligence', to: '/humans' },
        { label: record?.recordCode || 'Profile' },
      ]}
      actions={
        <div className="flex items-center gap-2">
          <Link to="/humans" className="bob-btn-secondary">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back</span>
          </Link>
          {allowEdit && record && (
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="bob-btn-secondary"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          )}
          {allowDelete && record && (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="bob-btn-danger"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
      }
    >
      {error && (
        <div className="mb-6 p-4 rounded-md border border-[#e11d484d] bg-[#e11d481a] text-sm text-[#ff3355] flex items-center gap-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="h-36 rounded-lg bg-[#101116] border border-[#232531]" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="h-64 rounded-lg bg-[#101116] border border-[#232531]" />
            <div className="h-64 rounded-lg bg-[#101116] border border-[#232531]" />
          </div>
        </div>
      ) : record ? (
        <div className="space-y-4">
          {/* Profile Header */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-6 items-start">
            <div className="w-28 h-28 md:w-32 md:h-32 rounded-lg overflow-hidden border border-[#232531] shrink-0 bg-[#15161d]">
              <AuthImage
                kind="human"
                imageId={record.primaryImageId}
                refreshKey={photoTick}
                alt={record.fullName}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#858797] mb-1.5">
                <span className="font-mono text-[#f8fafc]">{record.recordCode}</span>
                <span aria-hidden="true">·</span>
                <StatusText status={record.verificationStatus} />
                <span aria-hidden="true">·</span>
                <span>{record.lawfulBasis}</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-[#f8fafc]">
                {record.fullName}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#c8cbd8]">
                {record.profession && <span>{record.profession}</span>}
                {record.nationality && <span>{record.nationality}</span>}
                {record.gender && <span>{record.gender}</span>}
                {record.dateOfBirth && (
                  <span className="tabular-nums">
                    DOB {formatIsoDate(record.dateOfBirth)}
                    {age !== null ? ` (${age} yrs)` : ''}
                  </span>
                )}
              </div>
              <div className="mt-4 pt-4 border-t border-[#232531] flex flex-wrap gap-x-6 gap-y-1 text-xs text-[#858797] tabular-nums">
                <span>Created {formatDateTime(record.createdAt)}</span>
                <span>Updated {formatDateTime(record.updatedAt)}</span>
                {record.createdByEmail && <span>Created by {record.createdByEmail}</span>}
              </div>
            </div>
          </div>

          {/* Structured Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="glass-panel rounded-2xl p-4 sm:p-5">
              <h3 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531]">
                Basic & Physical Description
              </h3>
              <dl>
                <DetailRow label="Unique Record ID" value={record.recordCode} mono />
                <DetailRow label="Date of Birth" value={record.dateOfBirth ? formatIsoDate(record.dateOfBirth) : null} />
                <DetailRow label="Gender" value={record.gender} />
                <DetailRow label="Nationality" value={record.nationality} />
                <div className="py-3 border-b border-[#232531] flex flex-col sm:flex-row sm:justify-between gap-1.5">
                  <dt className="text-xs text-[#858797] sm:w-44 shrink-0">Phone Numbers</dt>
                  <dd className="text-xs font-mono text-[#f8fafc] sm:text-right space-y-1">
                    {record.phoneNumbers && record.phoneNumbers.length > 0 ? (
                      record.phoneNumbers.map((num) => (
                        <div key={num}>
                          <a
                            href={`tel:${num.replace(/[^0-9+]/g, '')}`}
                            className="hover:underline text-[#f8fafc]"
                          >
                            {num}
                          </a>
                        </div>
                      ))
                    ) : (
                      <span className="font-sans text-sm">—</span>
                    )}
                  </dd>
                </div>
                <div className="py-3 border-b border-[#232531] flex flex-col sm:flex-row sm:justify-between gap-1.5">
                  <dt className="text-xs text-[#858797] sm:w-44 shrink-0">Email Addresses</dt>
                  <dd className="text-xs font-mono text-[#f8fafc] sm:text-right space-y-1 break-all">
                    {record.emailAddresses && record.emailAddresses.length > 0 ? (
                      record.emailAddresses.map((em) => (
                        <div key={em}>
                          <a href={`mailto:${em}`} className="hover:underline text-[#f8fafc]">
                            {em}
                          </a>
                        </div>
                      ))
                    ) : (
                      <span className="font-sans text-sm">—</span>
                    )}
                  </dd>
                </div>
                <DetailRow label="Height" value={record.height} />
                <DetailRow label="Build" value={record.build} />
                <DetailRow label="Hair Colour" value={record.hairColour} />
                <DetailRow label="Eye Colour" value={record.eyeColour} />
                <DetailRow label="Distinguishing Features" value={record.distinguishingFeatures} />
                <DetailRow label="Other Description" value={record.otherPhysicalDescription} />
              </dl>
            </section>

            <section className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col">
              <h3 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531]">
                Additional & Source Information
              </h3>
              <dl>
                <DetailRow label="Profession" value={record.profession} />
                <DetailRow label="Associated Investigation" value={record.investigationId} mono />
                <DetailRow label="Verification Status" value={record.verificationStatus} />
                <DetailRow label="Lawful Basis" value={record.lawfulBasis} />
                <DetailRow label="Source of Information" value={record.sourceInformation} />
                <DetailRow label="Created By" value={record.createdByEmail} />
                <DetailRow label="Created At" value={formatDateTime(record.createdAt)} />
                <DetailRow label="Last Updated" value={formatDateTime(record.updatedAt)} />
              </dl>

              <div className="mt-5 pt-4 border-t border-[#232531]">
                <div className="text-xs text-[#858797] mb-2">Notes</div>
                <p className="text-sm text-[#f8fafc] whitespace-pre-wrap leading-relaxed">
                  {record.notes || 'No investigator notes recorded.'}
                </p>
              </div>
            </section>
          </div>

          {/* Associated Vehicles */}
          {record.associatedVehicles && record.associatedVehicles.length > 0 && (
            <section className="glass-panel rounded-2xl p-4 sm:p-5">
              <h3 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531] mb-3">
                Associated Vehicles ({record.associatedVehicles.length})
              </h3>
              <div className="divide-y divide-[#232531]">
                {record.associatedVehicles.map((v) => (
                  <Link
                    key={v.id}
                    to={`/vehicles/${v.id}`}
                    className="py-3 flex items-center justify-between gap-4 hover:bg-[#15161d] -mx-2 px-2 rounded transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Car className="w-4 h-4 text-[#858797] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#f8fafc] truncate">
                          {v.make} {v.model}
                        </div>
                        <div className="text-xs text-[#858797] font-mono">
                          {v.recordCode}
                          {v.registrationNumber ? ` · ${v.registrationNumber}` : ''}
                        </div>
                      </div>
                    </div>
                    <StatusText status={v.verificationStatus} />
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Photographs Gallery */}
          <section className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#232531] mb-4">
              <h3 className="text-xs font-semibold text-[#f8fafc]">
                Photographs ({record.images?.length ?? 0})
              </h3>
            </div>
            <ImageGalleryManager
              kind="human"
              images={record.images || []}
              allowEdit={allowEdit}
              categories={['Gallery', 'Profile']}
              onUpload={async (files, category) => {
                await uploadHumanImages(
                  record.id,
                  files,
                  category === 'Profile' ? 'Profile' : 'Gallery',
                  category === 'Profile',
                );
                await load();
                setPhotoTick((t) => t + 1);
              }}
              onReplace={async (imageId, file) => {
                await replaceHumanImage(record.id, imageId, file);
                invalidateMediaCache('human', imageId);
                await load();
                setPhotoTick((t) => t + 1);
              }}
              onDelete={async (imageId) => {
                await deleteHumanImage(record.id, imageId);
                invalidateMediaCache('human', imageId);
                await load();
                setPhotoTick((t) => t + 1);
              }}
              onSetPrimary={async (imageId) => {
                await setPrimaryHumanImage(record.id, imageId);
                await load();
                setPhotoTick((t) => t + 1);
              }}
            />
          </section>
        </div>
      ) : null}

      <HumanFormModal
        open={editOpen}
        initialRecord={record}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          void load();
        }}
      />

      <ConfirmModal
        open={deleteOpen}
        title="Delete Human Record"
        description={`Permanently delete "${record?.fullName || ''}" (${record?.recordCode || ''}) and all uploaded photographs? This cannot be undone.`}
        confirmLabel="Delete Record"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </AppLayout>
  );
}
