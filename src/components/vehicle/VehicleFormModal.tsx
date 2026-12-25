// src/components/vehicle/VehicleFormModal.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Trash2, UploadCloud, X } from 'lucide-react';
import {
  LAWFUL_BASIS_OPTIONS,
  VEHICLE_IMAGE_TYPES,
  VEHICLE_TYPES,
  VERIFICATION_STATUSES,
  type VehicleRecord,
} from '../../types/index.ts';
import {
  createVehicle,
  listHumanOptions,
  updateVehicle,
  uploadVehicleImages,
} from '../../services/api.ts';
import { GlassSelect } from '../common/GlassSelect.tsx';

interface VehicleFormModalProps {
  open: boolean;
  initialRecord?: VehicleRecord | null;
  onClose: () => void;
  onSaved: (record: VehicleRecord) => void;
}

interface PendingVehicleFile {
  file: File;
  previewUrl: string;
  category: string;
}

export function VehicleFormModal({ open, initialRecord, onClose, onSaved }: VehicleFormModalProps) {
  const isEdit = Boolean(initialRecord);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [manufacturer, setManufacturer] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [variant, setVariant] = useState('');
  const [manufacturingYear, setManufacturingYear] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [colour, setColour] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [registrationState, setRegistrationState] = useState('');
  const [bodyType, setBodyType] = useState('');
  const [distinguishingFeatures, setDistinguishingFeatures] = useState('');
  const [modifications, setModifications] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [associatedHumanRecordId, setAssociatedHumanRecordId] = useState('');
  const [investigationId, setInvestigationId] = useState('');
  const [sourceInformation, setSourceInformation] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<string>('Unverified');
  const [lawfulBasis, setLawfulBasis] = useState<string>(LAWFUL_BASIS_OPTIONS[4]);

  const [humanOptions, setHumanOptions] = useState<
    Array<{ id: string; recordCode: string; fullName: string }>
  >([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(VEHICLE_IMAGE_TYPES[0]);
  const [pendingFiles, setPendingFiles] = useState<PendingVehicleFile[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setManufacturer(initialRecord?.manufacturer || '');
    setMake(initialRecord?.make || '');
    setModel(initialRecord?.model || '');
    setVariant(initialRecord?.variant || '');
    setManufacturingYear(
      initialRecord?.manufacturingYear ? String(initialRecord.manufacturingYear) : '',
    );
    setVehicleType(initialRecord?.vehicleType || '');
    setColour(initialRecord?.colour || '');
    setRegistrationNumber(initialRecord?.registrationNumber || '');
    setRegistrationState(initialRecord?.registrationState || '');
    setBodyType(initialRecord?.bodyType || '');
    setDistinguishingFeatures(initialRecord?.distinguishingFeatures || '');
    setModifications(initialRecord?.modifications || '');
    setDescription(initialRecord?.description || '');
    setNotes(initialRecord?.notes || '');
    setAssociatedHumanRecordId(initialRecord?.associatedHumanRecordId || '');
    setInvestigationId(initialRecord?.investigationId || '');
    setSourceInformation(initialRecord?.sourceInformation || '');
    setVerificationStatus(initialRecord?.verificationStatus || 'Unverified');
    setLawfulBasis(initialRecord?.lawfulBasis || LAWFUL_BASIS_OPTIONS[4]);
    setPendingFiles([]);
    setError(null);

    listHumanOptions()
      .then((opts) => setHumanOptions(opts))
      .catch(() => setHumanOptions([]));
  }, [open, initialRecord]);

  useEffect(() => {
    return () => {
      pendingFiles.forEach((pf) => URL.revokeObjectURL(pf.previewUrl));
    };
  }, [pendingFiles]);

  if (!open) return null;

  const addFiles = (files: FileList | null) => {
    if (!files) return;
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    const added: PendingVehicleFile[] = [];
    for (const file of Array.from(files)) {
      if (!allowed.includes(file.type)) {
        setError(`Unsupported format for ${file.name}. Use JPEG, PNG, or WebP.`);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError(`${file.name} exceeds 5 MB limit.`);
        return;
      }
      added.push({
        file,
        previewUrl: URL.createObjectURL(file),
        category: selectedCategory,
      });
    }
    setPendingFiles((prev) => [...prev, ...added]);
    setError(null);
  };

  const removePending = (index: number) => {
    setPendingFiles((prev) => {
      const copy = [...prev];
      const [removed] = copy.splice(index, 1);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      return copy;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!manufacturer.trim() || !make.trim() || !model.trim()) {
      setError('Manufacturer, make, and model are required.');
      return;
    }

    setSaving(true);
    setError(null);

    const payload = {
      manufacturer: manufacturer.trim(),
      make: make.trim(),
      model: model.trim(),
      variant: variant || null,
      manufacturingYear: manufacturingYear ? Number(manufacturingYear) : null,
      vehicleType: vehicleType || null,
      colour: colour || null,
      registrationNumber: registrationNumber || null,
      registrationState: registrationState || null,
      bodyType: bodyType || null,
      distinguishingFeatures: distinguishingFeatures || null,
      modifications: modifications || null,
      description: description || null,
      notes: notes || null,
      associatedHumanRecordId: associatedHumanRecordId || null,
      investigationId: investigationId || null,
      sourceInformation: sourceInformation || null,
      verificationStatus,
      lawfulBasis,
    };

    try {
      const record = isEdit && initialRecord
        ? await updateVehicle(initialRecord.id, payload)
        : await createVehicle(payload);

      if (pendingFiles.length > 0) {
        const byCat = new Map<string, File[]>();
        for (const pf of pendingFiles) {
          const list = byCat.get(pf.category) ?? [];
          list.push(pf.file);
          byCat.set(pf.category, list);
        }
        for (const [category, files] of byCat.entries()) {
          await uploadVehicleImages(record.id, files, category);
        }
      }

      onSaved(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save vehicle record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-form-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col glass-panel rounded-2xl overflow-hidden bob-fade-in">
        <div className="px-6 py-4 border-b border-[#232531] flex items-center justify-between shrink-0">
          <div>
            <h2 id="vehicle-form-title" className="text-base font-semibold text-[#f8fafc]">
              {isEdit ? 'Edit Vehicle Record' : 'Add Vehicle Record'}
            </h2>
            <p className="text-xs text-[#858797] mt-0.5">
              {isEdit
                ? `Record ID ${initialRecord?.recordCode}`
                : 'Unique Vehicle Record ID is generated automatically on save.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 text-[#858797] hover:text-[#f8fafc] cursor-pointer"
            aria-label="Close form"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
          {error && (
            <div className="p-3 rounded-md border border-[#e11d484d] bg-[#e11d481a] text-xs text-[#ff3355]">
              {error}
            </div>
          )}

          {/* Section A */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              A. Basic Vehicle Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Manufacturer *
                </label>
                <input
                  type="text"
                  required
                  value={manufacturer}
                  onChange={(e) => setManufacturer(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Toyota Motor Corp."
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Make *</label>
                <input
                  type="text"
                  required
                  value={make}
                  onChange={(e) => setMake(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Toyota"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Model *</label>
                <input
                  type="text"
                  required
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Land Cruiser"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Variant</label>
                <input
                  type="text"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. ZX Diesel"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Manufacturing Year
                </label>
                <input
                  type="number"
                  min={1886}
                  max={2100}
                  value={manufacturingYear}
                  onChange={(e) => setManufacturingYear(e.target.value)}
                  className="bob-input font-mono"
                  placeholder="e.g. 2023"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Vehicle Type
                </label>
                <GlassSelect
                  value={vehicleType}
                  onChange={setVehicleType}
                  placeholder="Select type"
                  options={[
                    { value: '', label: 'Select type' },
                    ...VEHICLE_TYPES.map((t) => ({ value: t, label: t })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Colour</label>
                <input
                  type="text"
                  value={colour}
                  onChange={(e) => setColour(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Obsidian Black"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Registration Number
                </label>
                <input
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                  className="bob-input font-mono"
                  placeholder="Where lawfully obtained"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Registration State
                </label>
                <input
                  type="text"
                  value={registrationState}
                  onChange={(e) => setRegistrationState(e.target.value)}
                  className="bob-input"
                  placeholder="State or jurisdiction"
                />
              </div>
            </div>
          </section>

          {/* Section B */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              B. Vehicle Description
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Body Type
                </label>
                <input
                  type="text"
                  value={bodyType}
                  onChange={(e) => setBodyType(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. 5-door SUV, Saloon"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Modifications
                </label>
                <input
                  type="text"
                  value={modifications}
                  onChange={(e) => setModifications(e.target.value)}
                  className="bob-input"
                  placeholder="Aftermarket wheels, tint, roof rack"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Distinguishing Features
                </label>
                <textarea
                  rows={2}
                  value={distinguishingFeatures}
                  onChange={(e) => setDistinguishingFeatures(e.target.value)}
                  className="bob-input"
                  placeholder="Dents, decals, badges, lighting differences"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Other Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="bob-input"
                  placeholder="General physical description"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Additional Notes
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="bob-input"
                  placeholder="Structured investigator notes"
                />
              </div>
            </div>
          </section>

          {/* Section C: Photographs */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              C. Vehicle Photographs
            </h3>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addFiles(e.dataTransfer.files);
              }}
              className="rounded-lg border border-dashed border-[#323546] bg-[#101116] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3">
                <UploadCloud className="w-5 h-5 text-[#c8cbd8] shrink-0" />
                <div>
                  <div className="text-xs font-medium text-[#f8fafc]">
                    Choose category and add vehicle photographs
                  </div>
                  <div className="text-[11px] text-[#858797] mt-0.5">
                    JPEG, PNG, or WebP · Max 5 MB each
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <GlassSelect
                  value={selectedCategory}
                  onChange={setSelectedCategory}
                  options={VEHICLE_IMAGE_TYPES.map((c) => ({ value: c, label: c }))}
                  ariaLabel="Vehicle photograph category"
                  compact
                  className="w-[156px]"
                />
                <button
                  type="button"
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
                  onChange={(e) => addFiles(e.target.files)}
                />
              </div>
            </div>

            {pendingFiles.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {pendingFiles.map((pf, idx) => (
                  <div
                    key={`${pf.file.name}-${idx}`}
                    className="border border-[#232531] rounded-md overflow-hidden bg-[#15161d]"
                  >
                    <div className="aspect-[4/3] relative">
                      <img
                        src={pf.previewUrl}
                        alt={pf.file.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePending(idx)}
                        className="absolute top-1.5 right-1.5 p-1 rounded bg-black/75 text-[#f8fafc] hover:text-[#ff3355] cursor-pointer"
                        aria-label="Remove queued image"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="px-2 py-1.5 text-[11px] text-[#c8cbd8] truncate">
                      {pf.category}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Section D */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              D. Additional Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Associated Human Record (optional)
                </label>
                <GlassSelect
                  value={associatedHumanRecordId}
                  onChange={setAssociatedHumanRecordId}
                  placeholder="None linked"
                  options={[
                    { value: '', label: 'None linked' },
                    ...humanOptions.map((h) => ({
                      value: h.id,
                      label: `${h.fullName} (${h.recordCode})`,
                    })),
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Associated Investigation (optional)
                </label>
                <input
                  type="text"
                  value={investigationId}
                  onChange={(e) => setInvestigationId(e.target.value)}
                  className="bob-input font-mono text-xs"
                  placeholder="Case or reference number"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Verification Status *
                </label>
                <GlassSelect
                  value={verificationStatus}
                  onChange={setVerificationStatus}
                  options={VERIFICATION_STATUSES.map((s) => ({ value: s, label: s }))}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Lawful Basis for Collection *
                </label>
                <GlassSelect
                  value={lawfulBasis}
                  onChange={setLawfulBasis}
                  options={LAWFUL_BASIS_OPTIONS.map((opt) => ({ value: opt, label: opt }))}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Source of Information
                </label>
                <input
                  type="text"
                  value={sourceInformation}
                  onChange={(e) => setSourceInformation(e.target.value)}
                  className="bob-input"
                  placeholder="Document reference, field report, or authorized submission source"
                />
              </div>
            </div>
          </section>

          <div className="pt-4 border-t border-[#232531] flex items-center justify-end gap-2.5 sticky bottom-0 bg-[#101116] pb-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="bob-btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className="bob-btn-primary">
              {saving
                ? 'Saving Record...'
                : isEdit
                  ? 'Save Changes'
                  : 'Create Vehicle Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
