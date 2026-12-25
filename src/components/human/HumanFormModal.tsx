// src/components/human/HumanFormModal.tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Plus, Trash2, UploadCloud, X } from 'lucide-react';
import {
  GENDER_OPTIONS,
  LAWFUL_BASIS_OPTIONS,
  VERIFICATION_STATUSES,
  type HumanRecord,
} from '../../types/index.ts';
import { createHuman, updateHuman, uploadHumanImages } from '../../services/api.ts';
import { GlassSelect } from '../common/GlassSelect.tsx';

interface HumanFormModalProps {
  open: boolean;
  initialRecord?: HumanRecord | null;
  onClose: () => void;
  onSaved: (record: HumanRecord) => void;
}

interface PendingFile {
  file: File;
  previewUrl: string;
  isProfile: boolean;
}

export function HumanFormModal({ open, initialRecord, onClose, onSaved }: HumanFormModalProps) {
  const isEdit = Boolean(initialRecord);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [nationality, setNationality] = useState('');
  const [height, setHeight] = useState('');
  const [build, setBuild] = useState('');
  const [hairColour, setHairColour] = useState('');
  const [eyeColour, setEyeColour] = useState('');
  const [distinguishingFeatures, setDistinguishingFeatures] = useState('');
  const [otherPhysicalDescription, setOtherPhysicalDescription] = useState('');
  const [profession, setProfession] = useState('');
  const [phoneNumbers, setPhoneNumbers] = useState<string[]>(['']);
  const [emailAddresses, setEmailAddresses] = useState<string[]>(['']);
  const [notes, setNotes] = useState('');
  const [investigationId, setInvestigationId] = useState('');
  const [sourceInformation, setSourceInformation] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<string>('Unverified');
  const [lawfulBasis, setLawfulBasis] = useState<string>(LAWFUL_BASIS_OPTIONS[4]);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFullName(initialRecord?.fullName || '');
    setDateOfBirth(initialRecord?.dateOfBirth || '');
    setGender(initialRecord?.gender || '');
    setNationality(initialRecord?.nationality || '');
    setHeight(initialRecord?.height || '');
    setBuild(initialRecord?.build || '');
    setHairColour(initialRecord?.hairColour || '');
    setEyeColour(initialRecord?.eyeColour || '');
    setDistinguishingFeatures(initialRecord?.distinguishingFeatures || '');
    setOtherPhysicalDescription(initialRecord?.otherPhysicalDescription || '');
    setProfession(initialRecord?.profession || '');
    setPhoneNumbers(
      initialRecord?.phoneNumbers && initialRecord.phoneNumbers.length > 0
        ? initialRecord.phoneNumbers
        : [''],
    );
    setEmailAddresses(
      initialRecord?.emailAddresses && initialRecord.emailAddresses.length > 0
        ? initialRecord.emailAddresses
        : [''],
    );
    setNotes(initialRecord?.notes || '');
    setInvestigationId(initialRecord?.investigationId || '');
    setSourceInformation(initialRecord?.sourceInformation || '');
    setVerificationStatus(initialRecord?.verificationStatus || 'Unverified');
    setLawfulBasis(initialRecord?.lawfulBasis || LAWFUL_BASIS_OPTIONS[4]);
    setPendingFiles([]);
    setError(null);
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
    const added: PendingFile[] = [];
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
        isProfile: pendingFiles.length === 0 && added.length === 0 && !isEdit,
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
      if (removed?.isProfile && copy.length > 0) {
        copy[0] = { ...copy[0], isProfile: true };
      }
      return copy;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!lawfulBasis.trim()) {
      setError('Lawful basis for collection is required.');
      return;
    }

    setSaving(true);
    setError(null);

    const payload = {
      fullName: fullName.trim(),
      dateOfBirth: dateOfBirth || null,
      gender: gender || null,
      nationality: nationality || null,
      height: height || null,
      build: build || null,
      hairColour: hairColour || null,
      eyeColour: eyeColour || null,
      distinguishingFeatures: distinguishingFeatures || null,
      otherPhysicalDescription: otherPhysicalDescription || null,
      profession: profession || null,
      phoneNumbers: phoneNumbers.map((p) => p.trim()).filter(Boolean),
      emailAddresses: emailAddresses.map((em) => em.trim()).filter(Boolean),
      notes: notes || null,
      investigationId: investigationId || null,
      sourceInformation: sourceInformation || null,
      verificationStatus,
      lawfulBasis,
    };

    try {
      const record = isEdit && initialRecord
        ? await updateHuman(initialRecord.id, payload)
        : await createHuman(payload);

      if (pendingFiles.length > 0) {
        const profile = pendingFiles.find((p) => p.isProfile);
        const others = pendingFiles.filter((p) => !p.isProfile);
        if (profile) {
          await uploadHumanImages(record.id, [profile.file], 'Profile', true);
        }
        if (others.length > 0) {
          await uploadHumanImages(
            record.id,
            others.map((o) => o.file),
            'Gallery',
            false,
          );
        }
      }

      onSaved(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save human record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="human-form-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col glass-panel rounded-2xl overflow-hidden bob-fade-in">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#232531] flex items-center justify-between shrink-0">
          <div>
            <h2 id="human-form-title" className="text-base font-semibold text-[#f8fafc]">
              {isEdit ? 'Edit Human Record' : 'Add Human Record'}
            </h2>
            <p className="text-xs text-[#858797] mt-0.5">
              {isEdit
                ? `Record ID ${initialRecord?.recordCode}`
                : 'Unique Record ID is generated automatically on save.'}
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

        {/* Scrollable body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
          {error && (
            <div className="p-3 rounded-md border border-[#e11d484d] bg-[#e11d481a] text-xs text-[#ff3355]">
              {error}
            </div>
          )}

          {/* Section A */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              A. Basic Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="bob-input"
                  placeholder="Enter full legal or known name"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="bob-input"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Gender</label>
                <GlassSelect
                  value={gender}
                  onChange={setGender}
                  placeholder="Select gender"
                  options={[
                    { value: '', label: 'Select gender' },
                    ...GENDER_OPTIONS.map((g) => ({ value: g, label: g })),
                  ]}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Nationality
                </label>
                <input
                  type="text"
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Indian, British"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Unique Record ID
                </label>
                <input
                  type="text"
                  disabled
                  value={initialRecord?.recordCode || 'Auto-generated (HUM-YYYY-XXXXXX)'}
                  className="bob-input font-mono text-xs"
                />
              </div>

              {/* Multiple Phone Numbers */}
              <div className="md:col-span-2 pt-2 border-t border-[#232531] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#c8cbd8]">
                    Phone Numbers
                  </label>
                  <button
                    type="button"
                    onClick={() => setPhoneNumbers((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f8fafc] hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add another number
                  </button>
                </div>
                <div className="space-y-2">
                  {phoneNumbers.map((num, idx) => (
                    <div key={`phone-${idx}`} className="flex items-center gap-2">
                      <input
                        type="tel"
                        value={num}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPhoneNumbers((prev) =>
                            prev.map((item, i) => (i === idx ? val : item)),
                          );
                        }}
                        className="bob-input font-mono text-xs flex-1"
                        placeholder={idx === 0 ? 'e.g. +91 98765 43210' : `Alternate number ${idx + 1}`}
                      />
                      {phoneNumbers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPhoneNumbers((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-2 rounded-md border border-[#232531] text-[#858797] hover:text-[#ff3355] hover:border-[#e11d484d] transition-colors cursor-pointer shrink-0"
                          aria-label={`Remove phone number ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Multiple Email Addresses */}
              <div className="md:col-span-2 pt-2 border-t border-[#232531] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-[#c8cbd8]">
                    Email Addresses
                  </label>
                  <button
                    type="button"
                    onClick={() => setEmailAddresses((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#f8fafc] hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add another email
                  </button>
                </div>
                <div className="space-y-2">
                  {emailAddresses.map((em, idx) => (
                    <div key={`email-${idx}`} className="flex items-center gap-2">
                      <input
                        type="email"
                        value={em}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEmailAddresses((prev) =>
                            prev.map((item, i) => (i === idx ? val : item)),
                          );
                        }}
                        className="bob-input font-mono text-xs flex-1"
                        placeholder={idx === 0 ? 'e.g. name@example.com' : `Alternate email ${idx + 1}`}
                      />
                      {emailAddresses.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEmailAddresses((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-2 rounded-md border border-[#232531] text-[#858797] hover:text-[#ff3355] hover:border-[#e11d484d] transition-colors cursor-pointer shrink-0"
                          aria-label={`Remove email address ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Section B */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              B. Physical Description
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Height</label>
                <input
                  type="text"
                  value={height}
                  onChange={(e) => setHeight(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. 178 cm / 5'10"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Build</label>
                <input
                  type="text"
                  value={build}
                  onChange={(e) => setBuild(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Medium, Athletic, Slim"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Hair Colour
                </label>
                <input
                  type="text"
                  value={hairColour}
                  onChange={(e) => setHairColour(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Black, Brown, Grey"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Eye Colour
                </label>
                <input
                  type="text"
                  value={eyeColour}
                  onChange={(e) => setEyeColour(e.target.value)}
                  className="bob-input"
                  placeholder="e.g. Dark Brown, Hazel"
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
                  placeholder="Scars, tattoos, marks, glasses, or other observable features"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Other Physical Description
                </label>
                <textarea
                  rows={2}
                  value={otherPhysicalDescription}
                  onChange={(e) => setOtherPhysicalDescription(e.target.value)}
                  className="bob-input"
                  placeholder="Additional physical details"
                />
              </div>
            </div>
          </section>

          {/* Section C */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              C. Additional Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                  Profession
                </label>
                <input
                  type="text"
                  value={profession}
                  onChange={(e) => setProfession(e.target.value)}
                  className="bob-input"
                  placeholder="Occupation or role"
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
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">Notes</label>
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

          {/* Section D: Images */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
              D. Photographs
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
                    {isEdit
                      ? 'Queue additional photographs (existing photos can be managed on the profile)'
                      : 'Upload profile and gallery photographs'}
                  </div>
                  <div className="text-[11px] text-[#858797] mt-0.5">
                    JPEG, PNG, or WebP · Max 5 MB each
                  </div>
                </div>
              </div>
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

            {pendingFiles.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {pendingFiles.map((pf, idx) => (
                  <div
                    key={`${pf.file.name}-${idx}`}
                    className="border border-[#232531] rounded-md overflow-hidden bg-[#15161d]"
                  >
                    <div className="aspect-square relative">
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
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[11px]">
                      <span className="text-[#c8cbd8] truncate">
                        {pf.isProfile ? 'Profile Photo' : 'Gallery'}
                      </span>
                      {!pf.isProfile && (
                        <button
                          type="button"
                          onClick={() =>
                            setPendingFiles((prev) =>
                              prev.map((item, i) => ({ ...item, isProfile: i === idx })),
                            )
                          }
                          className="text-[#f8fafc] hover:underline shrink-0 cursor-pointer"
                        >
                          Primary
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Footer Buttons inside form */}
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
                  : 'Create Human Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
