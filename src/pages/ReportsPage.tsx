// src/pages/ReportsPage.tsx
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Download,
  Eye,
  FileText,
  History,
  Trash2,
  X,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { ConfirmModal } from '../components/common/ConfirmModal.tsx';
import { BrandLogo } from '../components/common/BrandLogo.tsx';
import { AnimatedNumber } from '../components/common/AnimatedNumber.tsx';
import { GlassSelect } from '../components/common/GlassSelect.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  createReport,
  deleteReport,
  fetchReportData,
  listHumans,
  listReports,
  listVehicles,
  previewReportData,
} from '../services/api.ts';
import {
  VERIFICATION_STATUSES,
  type HumanRecord,
  type ReportCategory,
  type ReportFilters,
  type ReportOptions,
  type ReportRecord,
  type VehicleRecord,
} from '../types/index.ts';
import {
  canDelete,
  canEdit,
  formatDateTime,
  formatIsoDate,
  reportTypeLabel,
} from '../utils/format.ts';
import { generateAndDownloadPdf } from '../utils/pdfGenerator.ts';

const DEFAULT_OPTIONS: ReportOptions = {
  includePhotographs: true,
  includeCompleteDetails: true,
  includePhysicalDescriptions: true,
  includeVehicleDescriptions: true,
  includeNotes: true,
  includeSourceInformation: true,
  includeVerificationStatus: true,
  includeCreationDates: true,
};

export function ReportsPage() {
  const { session } = useAuth();
  const allowEdit = canEdit(session?.role);
  const allowDelete = canDelete(session?.role);

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'history' ? 'history' : 'builder';
  const [tab, setTabState] = useState<'builder' | 'history'>(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get('tab') === 'history' ? 'history' : 'builder';
    setTabState(paramTab);
  }, [searchParams]);

  const setTab = (next: 'builder' | 'history') => {
    setTabState(next);
    setSearchParams(next === 'history' ? { tab: 'history' } : {});
  };

  // Configuration
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [reportType, setReportType] = useState<ReportCategory>('all');
  const [filters, setFilters] = useState<ReportFilters>({});
  const [options, setOptions] = useState<ReportOptions>(DEFAULT_OPTIONS);

  // Custom Selection pools
  const [availableHumans, setAvailableHumans] = useState<HumanRecord[]>([]);
  const [availableVehicles, setAvailableVehicles] = useState<VehicleRecord[]>([]);
  const [selectedHumanIds, setSelectedHumanIds] = useState<string[]>([]);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);

  // Live preview match data
  const [previewHumans, setPreviewHumans] = useState<HumanRecord[]>([]);
  const [previewVehicles, setPreviewVehicles] = useState<VehicleRecord[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // History
  const [history, setHistory] = useState<ReportRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ReportRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingHistoryId, setDownloadingHistoryId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const rows = await listReports();
      setHistory(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report history.');
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, session?.organization?.id]);

  // Load pools for Custom Selected mode
  useEffect(() => {
    if (reportType !== 'custom') return;
    let active = true;
    Promise.all([
      listHumans({ page: 1, pageSize: 100 }),
      listVehicles({ page: 1, pageSize: 100 }),
    ])
      .then(([hRes, vRes]) => {
        if (!active) return;
        setAvailableHumans(hRes.items);
        setAvailableVehicles(vRes.items);
      })
      .catch(() => {
        // leave empty on error
      });
    return () => {
      active = false;
    };
  }, [reportType, session?.organization?.id]);

  // Live matching count & records preview
  const refreshMatch = useCallback(async () => {
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await previewReportData({
        reportType,
        filters,
        selectedHumanIds,
        selectedVehicleIds,
      });
      setPreviewHumans(res.humans);
      setPreviewVehicles(res.vehicles);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate report filters.');
    } finally {
      setPreviewLoading(false);
    }
  }, [reportType, filters, selectedHumanIds, selectedVehicleIds]);

  useEffect(() => {
    const t = setTimeout(() => void refreshMatch(), 250);
    return () => clearTimeout(t);
  }, [refreshMatch, session?.organization?.id]);

  const totalMatched = previewHumans.length + previewVehicles.length;

  const updateFilter = (key: keyof ReportFilters, value: string) => {
    setFilters((prev) => ({
      ...prev,
      [key]: value.trim().length > 0 ? value : undefined,
    }));
  };

  const handleToggleOption = (key: keyof ReportOptions) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleCustomHuman = (id: string) => {
    setSelectedHumanIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleCustomVehicle = (id: string) => {
    setSelectedVehicleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleGenerate = async () => {
    if (!title.trim()) {
      setError('Please enter a report title before generating.');
      return;
    }
    if (totalMatched === 0) {
      setError('No records match the current report selection.');
      return;
    }

    setGenerating(true);
    setError(null);
    setSuccessMsg(null);
    setProgressMsg('Saving report metadata...');

    try {
      const created = await createReport({
        title: title.trim(),
        description: description.trim() || undefined,
        reportType,
        filters,
        options,
        selectedHumanIds,
        selectedVehicleIds,
      });

      await generateAndDownloadPdf({
        title: created.report.title,
        description: created.report.description,
        reportType: created.report.reportType,
        workspaceName: session?.organization?.name || 'BOB Workspace',
        generatedByEmail: session?.user?.email || 'authorized-user',
        generatedAt: created.report.createdAt,
        options: created.report.options || options,
        humans: created.humans,
        vehicles: created.vehicles,
        onProgress: (msg) => setProgressMsg(msg),
      });

      setSuccessMsg(
        `Report "${created.report.title}" downloaded with ${created.report.recordCount} record${created.report.recordCount === 1 ? '' : 's'}.`,
      );
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF report.');
    } finally {
      setGenerating(false);
      setProgressMsg(null);
    }
  };

  const handleHistoryDownload = async (report: ReportRecord) => {
    setDownloadingHistoryId(report.id);
    setError(null);
    try {
      const data = await fetchReportData(report.id);
      await generateAndDownloadPdf({
        title: data.report.title,
        description: data.report.description,
        reportType: data.report.reportType,
        workspaceName: session?.organization?.name || 'BOB Workspace',
        generatedByEmail: data.report.generatedByEmail || session?.user?.email || 'authorized-user',
        generatedAt: data.report.createdAt,
        options: { ...DEFAULT_OPTIONS, ...(data.report.options || {}) },
        humans: data.humans,
        vehicles: data.vehicles,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate PDF.');
    } finally {
      setDownloadingHistoryId(null);
    }
  };

  const handleDeleteHistory = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteReport(deleteTarget.id);
      setDeleteTarget(null);
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete report.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Reports"
      subtitle="Filter human and vehicle registries, configure dossier sections, preview the complete layout, and download print-ready PDFs."
      actions={
        <div className="inline-flex items-center p-1 rounded-2xl border border-white/10 bg-[#101116]/75 backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setTab('builder')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              tab === 'builder'
                ? 'bg-[#e11d48] text-white'
                : 'text-[#c8cbd8] hover:text-[#f8fafc]'
            }`}
          >
            Generator
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              tab === 'history'
                ? 'bg-[#e11d48] text-white'
                : 'text-[#c8cbd8] hover:text-[#f8fafc]'
            }`}
          >
            <History className="w-3 h-3" />
            History (<AnimatedNumber value={history.length} />)
          </button>
        </div>
      }
    >
      {error && (
        <div className="mb-5 p-4 rounded-md border border-[#e11d484d] bg-[#e11d481a] text-sm text-[#ff3355] flex items-center gap-3">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="mb-5 p-4 rounded-md border border-[#1f4d2e] bg-[#0d1f14] text-sm text-[#86efac] flex items-center justify-between gap-3">
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => setSuccessMsg(null)}
            className="text-[#86efac] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {tab === 'builder' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 cols: Config & Filters */}
          <div className="lg:col-span-2 space-y-6">
            {/* Report Details & Category */}
            <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
              <h2 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
                1. Report Details & Category
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                    Report Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Q4 Registry Audit Dossier"
                    className="bob-input"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-[#c8cbd8] mb-1.5">
                    Report Description
                  </label>
                  <textarea
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Purpose, scope, or reference context for this report"
                    className="bob-input"
                  />
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[#c8cbd8] mb-2">Report Category</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Database Records', sub: 'Human and vehicle registries' },
                      { id: 'human', label: 'Human Records Only', sub: 'Individual profiles & photos' },
                      { id: 'vehicle', label: 'Vehicle Records Only', sub: 'Vehicles & registration details' },
                      { id: 'custom', label: 'Custom Selected Records', sub: 'Hand-pick specific entries' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setReportType(cat.id)}
                      className={`p-3 rounded-md border text-left transition-colors cursor-pointer ${
                        reportType === cat.id
                          ? 'border-[#f8fafc] bg-[#1c1e28]'
                          : 'border-[#232531] bg-[#101116] hover:border-[#323546]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#f8fafc]">{cat.label}</div>
                      <div className="text-[11px] text-[#858797] mt-0.5">{cat.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Filters OR Custom Selector */}
            {reportType === 'custom' ? (
              <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-5">
                <h2 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
                  2. Select Records Manually
                </h2>

                <div>
                  <div className="text-xs text-[#c8cbd8] mb-2">
                    Human Records ({selectedHumanIds.length} selected)
                  </div>
                  <div className="max-h-52 overflow-y-auto border border-[#232531] rounded-md divide-y divide-[#232531]">
                    {availableHumans.length === 0 ? (
                      <div className="p-4 text-xs text-[#858797]">No human records available.</div>
                    ) : (
                      availableHumans.map((h) => (
                        <label
                          key={h.id}
                          className="flex items-center gap-3 px-3 py-2.5 hover:bg-[#15161d] cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={selectedHumanIds.includes(h.id)}
                            onChange={() => toggleCustomHuman(h.id)}
                            className="accent-[#e11d48]"
                          />
                          <span className="font-medium text-[#f8fafc] flex-1 truncate">
                            {h.fullName}
                          </span>
                          <span className="font-mono text-[#858797]">{h.recordCode}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-[#c8cbd8] mb-2">
                    Vehicle Records ({selectedVehicleIds.length} selected)
                  </div>
                  <div className="max-h-52 overflow-y-auto border border-[#232531] rounded-md divide-y divide-[#232531]">
                    {availableVehicles.length === 0 ? (
                      <div className="p-4 text-xs text-[#858797]">No vehicle records available.</div>
                    ) : (
                      availableVehicles.map((v) => (
                        <label
                          key={v.id}
                          className="flex items-center gap-3 px-3 py-2.5 hover:bg-[#15161d] cursor-pointer text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={selectedVehicleIds.includes(v.id)}
                            onChange={() => toggleCustomVehicle(v.id)}
                            className="accent-[#e11d48]"
                          />
                          <span className="font-medium text-[#f8fafc] flex-1 truncate">
                            {v.make} {v.model}
                            {v.registrationNumber ? ` · ${v.registrationNumber}` : ''}
                          </span>
                          <span className="font-mono text-[#858797]">{v.recordCode}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>
              </section>
            ) : (
              <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-[#232531]">
                  <h2 className="text-xs font-semibold text-[#f8fafc]">2. Report Filters</h2>
                  <button
                    type="button"
                    onClick={() => setFilters({})}
                    className="text-xs text-[#c8cbd8] hover:text-[#f8fafc] cursor-pointer"
                  >
                    Clear Filters
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#858797] mb-1">
                      Verification Status
                    </label>
                    <GlassSelect
                      value={filters.verificationStatus || ''}
                      onChange={(val) => updateFilter('verificationStatus', val)}
                      options={[
                        { value: '', label: 'All statuses' },
                        ...VERIFICATION_STATUSES.map((s) => ({ value: s, label: s })),
                      ]}
                      compact
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#858797] mb-1">Date Added</label>
                    <input
                      type="date"
                      value={filters.dateAdded || ''}
                      onChange={(e) => updateFilter('dateAdded', e.target.value)}
                      className="bob-input !text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#858797] mb-1">Range From</label>
                    <input
                      type="date"
                      value={filters.dateFrom || ''}
                      onChange={(e) => updateFilter('dateFrom', e.target.value)}
                      className="bob-input !text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#858797] mb-1">Range To</label>
                    <input
                      type="date"
                      value={filters.dateTo || ''}
                      onChange={(e) => updateFilter('dateTo', e.target.value)}
                      className="bob-input !text-xs"
                    />
                  </div>

                  {(reportType === 'all' || reportType === 'human') && (
                    <>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">Human Name</label>
                        <input
                          type="text"
                          value={filters.humanName || ''}
                          onChange={(e) => updateFilter('humanName', e.target.value)}
                          placeholder="Filter name"
                          className="bob-input !text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">
                          Human Record ID
                        </label>
                        <input
                          type="text"
                          value={filters.humanRecordCode || ''}
                          onChange={(e) => updateFilter('humanRecordCode', e.target.value)}
                          placeholder="HUM-2026-..."
                          className="bob-input !text-xs font-mono"
                        />
                      </div>
                    </>
                  )}

                  {(reportType === 'all' || reportType === 'vehicle') && (
                    <>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">
                          Vehicle Manufacturer
                        </label>
                        <input
                          type="text"
                          value={filters.vehicleManufacturer || ''}
                          onChange={(e) => updateFilter('vehicleManufacturer', e.target.value)}
                          placeholder="Filter manufacturer"
                          className="bob-input !text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">
                          Vehicle Make
                        </label>
                        <input
                          type="text"
                          value={filters.vehicleMake || ''}
                          onChange={(e) => updateFilter('vehicleMake', e.target.value)}
                          placeholder="Filter make"
                          className="bob-input !text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">
                          Vehicle Model
                        </label>
                        <input
                          type="text"
                          value={filters.vehicleModel || ''}
                          onChange={(e) => updateFilter('vehicleModel', e.target.value)}
                          placeholder="Filter model"
                          className="bob-input !text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">
                          Registration Number
                        </label>
                        <input
                          type="text"
                          value={filters.vehicleRegistrationNumber || ''}
                          onChange={(e) =>
                            updateFilter('vehicleRegistrationNumber', e.target.value)
                          }
                          placeholder="Plate number"
                          className="bob-input !text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#858797] mb-1">
                          Vehicle Colour
                        </label>
                        <input
                          type="text"
                          value={filters.vehicleColour || ''}
                          onChange={(e) => updateFilter('vehicleColour', e.target.value)}
                          placeholder="Colour"
                          className="bob-input !text-xs"
                        />
                      </div>
                    </>
                  )}
                </div>
              </section>
            )}

            {/* Inclusion Toggles */}
            <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
              <h2 className="text-xs font-semibold text-[#f8fafc] pb-2 border-b border-[#232531]">
                3. Report Content Configuration
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    ['includePhotographs', 'Include Photographs'],
                    ['includeCompleteDetails', 'Include Complete Record Details'],
                    ['includePhysicalDescriptions', 'Include Physical Descriptions'],
                    ['includeVehicleDescriptions', 'Include Vehicle Descriptions'],
                    ['includeNotes', 'Include Notes'],
                    ['includeSourceInformation', 'Include Source Information'],
                    ['includeVerificationStatus', 'Include Verification Status'],
                    ['includeCreationDates', 'Include Record Creation Dates'],
                  ] as Array<[keyof ReportOptions, string]>
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border border-white/10 bg-[#101116]/75 backdrop-blur-xl cursor-pointer hover:border-[#323546] transition-colors"
                  >
                    <span className="text-xs text-[#f8fafc]">{label}</span>
                    <input
                      type="checkbox"
                      checked={options[key]}
                      onChange={() => handleToggleOption(key)}
                      className="accent-[#e11d48] w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            </section>
          </div>

          {/* Right Summary / Action Rail */}
          <aside className="lg:sticky lg:top-24 glass-panel rounded-2xl p-4 sm:p-5 space-y-5">
            <div>
              <h2 className="text-xs font-semibold text-[#f8fafc]">Matching Records Summary</h2>
              <p className="text-xs text-[#858797] mt-1">
                Live database count reflecting your active category and filters.
              </p>
            </div>

            <div className="divide-y divide-[#232531] rounded-2xl border border-white/10 bg-[#101116]/75 backdrop-blur-xl">
              <div className="px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-[#c8cbd8]">Human Records</span>
                <span className="font-mono font-semibold text-[#f8fafc] tabular-nums">
                  {previewLoading ? '…' : <AnimatedNumber value={previewHumans.length} />}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between text-sm">
                <span className="text-[#c8cbd8]">Vehicle Records</span>
                <span className="font-mono font-semibold text-[#f8fafc] tabular-nums">
                  {previewLoading ? '…' : <AnimatedNumber value={previewVehicles.length} />}
                </span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between text-sm bg-[#15161d]">
                <span className="font-medium text-[#f8fafc]">Total Included</span>
                <span className="font-mono font-bold text-[#f8fafc] tabular-nums">
                  {previewLoading ? '…' : <AnimatedNumber value={totalMatched} />}
                </span>
              </div>
            </div>

            {progressMsg && (
              <div className="text-xs text-[#c8cbd8] bg-[#15161d] border border-[#232531] rounded p-2.5">
                {progressMsg}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={previewLoading || totalMatched === 0}
                onClick={() => setPreviewOpen(true)}
                className="bob-btn-secondary w-full"
              >
                <Eye className="w-4 h-4" />
                Preview Report
              </button>

              {allowEdit ? (
                <button
                  type="button"
                  disabled={generating || previewLoading || totalMatched === 0 || !title.trim()}
                  onClick={() => void handleGenerate()}
                  className="bob-btn-primary w-full"
                >
                  <Download className="w-4 h-4" />
                  {generating ? 'Generating PDF...' : 'Generate & Download PDF'}
                </button>
              ) : (
                <div className="text-xs text-[#858797] text-center py-1">
                  Viewer role cannot save new reports.
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : (
        /* Report History Tab */
        <div>
          {historyLoading ? (
            <div className="h-32 rounded-lg bg-[#101116] border border-[#232531] animate-pulse" />
          ) : history.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No report history yet"
              description="Generate a PDF report from the Generator tab and its metadata will be stored here."
              action={
                <button
                  type="button"
                  onClick={() => setTab('builder')}
                  className="bob-btn-secondary"
                >
                  Open Report Generator
                </button>
              }
            />
          ) : (
            <div className="overflow-x-auto glass-panel rounded-2xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#232531] text-left text-xs text-[#858797]">
                    <th className="px-4 py-3 font-medium">Report Title</th>
                    <th className="px-4 py-3 font-medium">Type</th>
                    <th className="px-4 py-3 font-medium text-right">Records</th>
                    <th className="px-4 py-3 font-medium">Generated By</th>
                    <th className="px-4 py-3 font-medium hidden md:table-cell">Generated Date</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232531]">
                  {history.map((r) => (
                    <tr key={r.id} className="hover:bg-[#15161d] transition-colors">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#f8fafc]">{r.title}</div>
                        {r.description && (
                          <div className="text-xs text-[#858797] truncate max-w-xs">
                            {r.description}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#c8cbd8]">
                        {reportTypeLabel(r.reportType)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#f8fafc]">
                        {r.recordCount}
                        <span className="text-[#858797] text-[11px] ml-1.5">
                          ({r.humanCount}H/{r.vehicleCount}V)
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#c8cbd8]">
                        {r.generatedByEmail || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#858797] tabular-nums hidden md:table-cell whitespace-nowrap">
                        {formatDateTime(r.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={downloadingHistoryId === r.id}
                            onClick={() => void handleHistoryDownload(r)}
                            className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingHistoryId === r.id ? 'Building...' : 'Download PDF'}
                          </button>
                          {allowDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="p-1.5 text-[#858797] hover:text-[#ff3355] cursor-pointer"
                              aria-label={`Delete report ${r.title}`}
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
          )}
        </div>
      )}

      {/* Full Report Preview Modal (Print-Ready White Paper Layout) */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex flex-col p-4 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Report preview"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#232531] shrink-0">
            <div>
              <h2 className="text-base font-semibold text-[#f8fafc]">Report Preview</h2>
              <p className="text-xs text-[#858797] tabular-nums">
                {previewHumans.length} human · {previewVehicles.length} vehicle · {totalMatched}{' '}
                total records
              </p>
            </div>
            <div className="flex items-center gap-2">
              {allowEdit && (
                <button
                  type="button"
                  disabled={generating || !title.trim()}
                  onClick={() => {
                    setPreviewOpen(false);
                    void handleGenerate();
                  }}
                  className="bob-btn-primary"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="bob-btn-secondary !p-2"
                aria-label="Close preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-6">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Cover Page */}
              <div className="bg-white text-[#101116] rounded shadow-lg p-10 md:p-12 border border-neutral-300">
                <div className="flex items-center gap-3 pb-6 border-b-2 border-[#101116]">
                  <BrandLogo size={36} />
                  <div>
                    <div className="text-base font-bold tracking-wider">BOB</div>
                    <div className="text-xs text-neutral-600">Beyond Ordinary Boundaries</div>
                  </div>
                </div>
                <div className="mt-10">
                  <div className="text-[11px] font-semibold tracking-wider text-neutral-500 uppercase">
                    Intelligence Database Report
                  </div>
                  <h3 className="text-3xl font-bold mt-2 tracking-tight">
                    {title || 'Untitled Report'}
                  </h3>
                  {description && (
                    <p className="mt-3 text-sm text-neutral-600 leading-relaxed">{description}</p>
                  )}
                </div>
                <div className="mt-8 grid grid-cols-3 border border-neutral-200 bg-neutral-50 divide-x divide-neutral-200">
                  <div className="p-4">
                    <div className="text-[10px] font-semibold text-neutral-500 uppercase">
                      Human Records
                    </div>
                    <div className="text-2xl font-mono font-bold mt-1">{previewHumans.length}</div>
                  </div>
                  <div className="p-4">
                    <div className="text-[10px] font-semibold text-neutral-500 uppercase">
                      Vehicle Records
                    </div>
                    <div className="text-2xl font-mono font-bold mt-1">
                      {previewVehicles.length}
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-[10px] font-semibold text-neutral-500 uppercase">
                      Total Records
                    </div>
                    <div className="text-2xl font-mono font-bold mt-1">{totalMatched}</div>
                  </div>
                </div>
                <dl className="mt-8 pt-6 border-t border-neutral-200 text-xs grid grid-cols-2 gap-y-2 gap-x-4">
                  <dt className="text-neutral-500 font-semibold">Report Category</dt>
                  <dd>{reportTypeLabel(reportType)}</dd>
                  <dt className="text-neutral-500 font-semibold">Workspace</dt>
                  <dd>{session?.organization?.name}</dd>
                  <dt className="text-neutral-500 font-semibold">Generated By</dt>
                  <dd>{session?.user?.email}</dd>
                  <dt className="text-neutral-500 font-semibold">Generated Date</dt>
                  <dd>{formatDateTime(new Date())}</dd>
                </dl>
              </div>

              {/* Human Preview Section */}
              {previewHumans.length > 0 && (
                <div className="bg-white text-[#101116] rounded shadow-lg p-8 md:p-10 space-y-6 border border-neutral-300">
                  <h4 className="text-lg font-bold pb-2 border-b-2 border-[#101116]">
                    Human Records ({previewHumans.length})
                  </h4>
                  {previewHumans.map((h, idx) => (
                    <div key={h.id} className="pb-6 border-b border-neutral-200 last:border-b-0 space-y-3">
                      <div className="flex items-start justify-between gap-4 bg-neutral-100 p-3">
                        <div>
                          <div className="font-bold text-sm">
                            {idx + 1}. {h.fullName}
                          </div>
                          {options.includeCreationDates && (
                            <div className="text-[11px] text-neutral-500">
                              Added {formatDateTime(h.createdAt)}
                            </div>
                          )}
                        </div>
                        <div className="text-xs font-mono text-neutral-600 text-right">
                          {h.recordCode}
                          {options.includeVerificationStatus && ` · ${h.verificationStatus}`}
                        </div>
                      </div>
                      <div className="flex gap-4 items-start">
                        {options.includePhotographs && h.primaryImageId && (
                          <div className="w-24 h-28 shrink-0 border border-neutral-200 overflow-hidden bg-neutral-100">
                            <AuthImage kind="human" imageId={h.primaryImageId} alt={h.fullName} />
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs flex-1">
                          <div>
                            <span className="text-neutral-500 font-semibold block">DOB</span>
                            {h.dateOfBirth ? formatIsoDate(h.dateOfBirth) : '—'}
                          </div>
                          {options.includeCompleteDetails && (
                            <>
                              <div>
                                <span className="text-neutral-500 font-semibold block">Gender</span>
                                {h.gender || '—'}
                              </div>
                              <div>
                                <span className="text-neutral-500 font-semibold block">
                                  Nationality
                                </span>
                                {h.nationality || '—'}
                              </div>
                              <div>
                                <span className="text-neutral-500 font-semibold block">
                                  Profession
                                </span>
                                {h.profession || '—'}
                              </div>
                              {h.phoneNumbers && h.phoneNumbers.length > 0 && (
                                <div>
                                  <span className="text-neutral-500 font-semibold block">
                                    Phone Numbers
                                  </span>
                                  <span className="font-mono break-all">
                                    {h.phoneNumbers.join(', ')}
                                  </span>
                                </div>
                              )}
                              {h.emailAddresses && h.emailAddresses.length > 0 && (
                                <div>
                                  <span className="text-neutral-500 font-semibold block">
                                    Email Addresses
                                  </span>
                                  <span className="font-mono break-all">
                                    {h.emailAddresses.join(', ')}
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                          {options.includePhysicalDescriptions && (
                            <>
                              <div>
                                <span className="text-neutral-500 font-semibold block">
                                  Height / Build
                                </span>
                                {[h.height, h.build].filter(Boolean).join(' · ') || '—'}
                              </div>
                              <div>
                                <span className="text-neutral-500 font-semibold block">
                                  Hair / Eyes
                                </span>
                                {[h.hairColour, h.eyeColour].filter(Boolean).join(' · ') || '—'}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                      {options.includeSourceInformation && h.sourceInformation && (
                        <div className="text-xs bg-neutral-50 p-2.5 border border-neutral-200">
                          <span className="font-semibold text-neutral-600">Source: </span>
                          {h.sourceInformation}
                        </div>
                      )}
                      {options.includeNotes && h.notes && (
                        <div className="text-xs bg-neutral-50 p-2.5 border border-neutral-200 whitespace-pre-wrap">
                          <span className="font-semibold text-neutral-600">Notes: </span>
                          {h.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Vehicle Preview Section */}
              {previewVehicles.length > 0 && (
                <div className="bg-white text-[#101116] rounded shadow-lg p-8 md:p-10 space-y-6 border border-neutral-300">
                  <h4 className="text-lg font-bold pb-2 border-b-2 border-[#101116]">
                    Vehicle Records ({previewVehicles.length})
                  </h4>
                  {previewVehicles.map((v, idx) => (
                    <div key={v.id} className="pb-6 border-b border-neutral-200 last:border-b-0 space-y-3">
                      <div className="flex items-start justify-between gap-4 bg-neutral-100 p-3">
                        <div>
                          <div className="font-bold text-sm">
                            {idx + 1}. {v.make} {v.model}
                            {v.variant ? ` ${v.variant}` : ''}
                          </div>
                          {options.includeCreationDates && (
                            <div className="text-[11px] text-neutral-500">
                              Added {formatDateTime(v.createdAt)}
                            </div>
                          )}
                        </div>
                        <div className="text-xs font-mono text-neutral-600 text-right">
                          {v.recordCode}
                          {options.includeVerificationStatus && ` · ${v.verificationStatus}`}
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-x-4 gap-y-2 text-xs">
                        <div>
                          <span className="text-neutral-500 font-semibold block">Manufacturer</span>
                          {v.manufacturer}
                        </div>
                        <div>
                          <span className="text-neutral-500 font-semibold block">Registration</span>
                          <span className="font-mono">{v.registrationNumber || '—'}</span>
                        </div>
                        <div>
                          <span className="text-neutral-500 font-semibold block">Year / Colour</span>
                          {[v.manufacturingYear, v.colour].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </div>
                      {options.includePhotographs && v.images && v.images.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                          {v.images.slice(0, 6).map((img) => (
                            <div key={img.id} className="border border-neutral-200 p-1">
                              <div className="aspect-[4/3] overflow-hidden bg-neutral-100">
                                <AuthImage kind="vehicle" imageId={img.id} alt={img.imageType} />
                              </div>
                              <div className="text-[10px] text-neutral-500 mt-1">{img.imageType}</div>
                            </div>
                          ))}
                        </div>
                      )}
                      {options.includeVehicleDescriptions && v.description && (
                        <div className="text-xs bg-neutral-50 p-2.5 border border-neutral-200">
                          <span className="font-semibold text-neutral-600">Description: </span>
                          {v.description}
                        </div>
                      )}
                      {options.includeNotes && v.notes && (
                        <div className="text-xs bg-neutral-50 p-2.5 border border-neutral-200 whitespace-pre-wrap">
                          <span className="font-semibold text-neutral-600">Notes: </span>
                          {v.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Summary Footer Page */}
              <div className="bg-white text-[#101116] rounded shadow-lg p-8 border border-neutral-300 text-xs">
                <div className="font-bold text-sm pb-2 border-b border-neutral-300 mb-3">
                  Confidentiality Notice
                </div>
                <p className="text-neutral-600 leading-relaxed">
                  Exported from BOB (Beyond Ordinary Boundaries). Contains {previewHumans.length}{' '}
                  human record{previewHumans.length === 1 ? '' : 's'} and {previewVehicles.length}{' '}
                  vehicle record{previewVehicles.length === 1 ? '' : 's'}. Unauthorized
                  reproduction or disclosure is prohibited.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Report History Entry"
        description={`Remove "${deleteTarget?.title || ''}" from the report history log? Underlying human and vehicle records are not affected.`}
        confirmLabel="Delete Report"
        loading={deleting}
        onConfirm={() => void handleDeleteHistory()}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppLayout>
  );
}
