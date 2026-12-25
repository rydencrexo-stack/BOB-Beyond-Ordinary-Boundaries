// src/pages/VehicleProfilePage.tsx
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Pencil, Trash2, User } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { StatusText } from '../components/common/StatusText.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { ImageGalleryManager } from '../components/common/ImageGalleryManager.tsx';
import { VehicleFormModal } from '../components/vehicle/VehicleFormModal.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  deleteVehicle,
  deleteVehicleImage,
  getVehicle,
  invalidateMediaCache,
  replaceVehicleImage,
  uploadVehicleImages,
} from '../services/api.ts';
import { VEHICLE_IMAGE_TYPES, type VehicleRecord } from '../types/index.ts';
import { canDelete, canEdit, formatDateTime } from '../utils/format.ts';

function DetailRow({ label, value, mono = false }: { label: string; value?: string | number | null; mono?: boolean }) {
  const str = value !== null && value !== undefined ? String(value) : '';
  return (
    <div className="py-3 border-b border-[#232531] last:border-b-0 flex flex-col sm:flex-row sm:justify-between gap-1">
      <dt className="text-xs text-[#858797] sm:w-44 shrink-0">{label}</dt>
      <dd className={`text-sm text-[#f8fafc] break-words sm:text-right ${mono ? 'font-mono text-xs' : ''}`}>
        {str.trim().length > 0 ? str : '—'}
      </dd>
    </div>
  );
}

export function VehicleProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const allowEdit = canEdit(session?.role);
  const allowDelete = canDelete(session?.role);

  const [record, setRecord] = useState<VehicleRecord | null>(null);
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
      const data = await getVehicle(id);
      setRecord(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load vehicle profile.');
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
      await deleteVehicle(record.id);
      navigate('/vehicles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete vehicle record.');
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title={record ? `${record.make} ${record.model}` : 'Vehicle Profile'}
      breadcrumbs={[
        { label: 'Vehicle Intelligence', to: '/vehicles' },
        { label: record?.recordCode || 'Profile' },
      ]}
      actions={
        <div className="flex items-center gap-2">
          <Link to="/vehicles" className="bob-btn-secondary">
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
          {/* Header Summary */}
          <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-6 items-start">
            <div className="w-44 aspect-[4/3] rounded-lg overflow-hidden border border-[#232531] shrink-0 bg-[#15161d]">
              <AuthImage
                kind="vehicle"
                imageId={record.primaryImageId}
                refreshKey={photoTick}
                alt={`${record.make} ${record.model}`}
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
                {record.make} {record.model}
                {record.variant ? ` ${record.variant}` : ''}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#c8cbd8]">
                <span>{record.manufacturer}</span>
                {record.manufacturingYear && <span className="font-mono">{record.manufacturingYear}</span>}
                {record.colour && <span>{record.colour}</span>}
                {record.vehicleType && <span>{record.vehicleType}</span>}
                {record.registrationNumber && (
                  <span className="font-mono text-[#f8fafc]">
                    {record.registrationNumber}
                    {record.registrationState ? ` (${record.registrationState})` : ''}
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="glass-panel rounded-2xl p-4 sm:p-5">
              <h3 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531]">
                Vehicle Specification & Registration
              </h3>
              <dl>
                <DetailRow label="Unique Record ID" value={record.recordCode} mono />
                <DetailRow label="Manufacturer" value={record.manufacturer} />
                <DetailRow label="Make" value={record.make} />
                <DetailRow label="Model" value={record.model} />
                <DetailRow label="Variant" value={record.variant} />
                <DetailRow label="Manufacturing Year" value={record.manufacturingYear} mono />
                <DetailRow label="Vehicle Type" value={record.vehicleType} />
                <DetailRow label="Body Type" value={record.bodyType} />
                <DetailRow label="Colour" value={record.colour} />
                <DetailRow label="Registration Number" value={record.registrationNumber} mono />
                <DetailRow label="Registration State" value={record.registrationState} />
              </dl>
            </section>

            <section className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col">
              <h3 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531]">
                Characteristics, Source & Metadata
              </h3>
              <dl>
                <DetailRow label="Distinguishing Features" value={record.distinguishingFeatures} />
                <DetailRow label="Modifications" value={record.modifications} />
                <DetailRow label="Other Description" value={record.description} />
                <DetailRow label="Associated Investigation" value={record.investigationId} mono />
                <DetailRow label="Verification Status" value={record.verificationStatus} />
                <DetailRow label="Lawful Basis" value={record.lawfulBasis} />
                <DetailRow label="Source of Information" value={record.sourceInformation} />
                <DetailRow label="Created By" value={record.createdByEmail} />
                <DetailRow label="Created At" value={formatDateTime(record.createdAt)} />
                <DetailRow label="Last Updated" value={formatDateTime(record.updatedAt)} />
              </dl>

              {record.associatedHuman && (
                <div className="mt-5 pt-4 border-t border-[#232531]">
                  <div className="text-xs text-[#858797] mb-2">Associated Human Record</div>
                  <Link
                    to={`/humans/${record.associatedHuman.id}`}
                    className="inline-flex items-center gap-2.5 px-3 py-2 rounded-2xl border border-white/10 bg-[#15161d]/75 backdrop-blur-xl hover:border-[#323546] transition-colors text-sm text-[#f8fafc]"
                  >
                    <User className="w-4 h-4 text-[#c8cbd8]" />
                    <span>{record.associatedHuman.fullName}</span>
                    <span className="font-mono text-xs text-[#858797]">
                      {record.associatedHuman.recordCode}
                    </span>
                  </Link>
                </div>
              )}

              <div className="mt-5 pt-4 border-t border-[#232531]">
                <div className="text-xs text-[#858797] mb-2">Additional Notes</div>
                <p className="text-sm text-[#f8fafc] whitespace-pre-wrap leading-relaxed">
                  {record.notes || 'No additional notes recorded.'}
                </p>
              </div>
            </section>
          </div>

          {/* Categorized Photographs */}
          <section className="glass-panel rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#232531] mb-4">
              <h3 className="text-xs font-semibold text-[#f8fafc]">
                Vehicle Photographs ({record.images?.length ?? 0})
              </h3>
            </div>
            <ImageGalleryManager
              kind="vehicle"
              images={record.images || []}
              allowEdit={allowEdit}
              categories={VEHICLE_IMAGE_TYPES}
              onUpload={async (files, category) => {
                await uploadVehicleImages(record.id, files, category);
                await load();
                setPhotoTick((t) => t + 1);
              }}
              onReplace={async (imageId, file) => {
                await replaceVehicleImage(record.id, imageId, file);
                invalidateMediaCache('vehicle', imageId);
                await load();
                setPhotoTick((t) => t + 1);
              }}
              onDelete={async (imageId) => {
                await deleteVehicleImage(record.id, imageId);
                invalidateMediaCache('vehicle', imageId);
                await load();
                setPhotoTick((t) => t + 1);
              }}
            />
          </section>
        </div>
      ) : null}

      <VehicleFormModal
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
        title="Delete Vehicle Record"
        description={`Permanently delete "${record?.make || ''} ${record?.model || ''}" (${record?.recordCode || ''}) and all uploaded photographs? This cannot be undone.`}
        confirmLabel="Delete Record"
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteOpen(false)}
      />
    </AppLayout>
  );
}
