// src/pages/SearchDatabasePage.tsx
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { StatusText } from '../components/common/StatusText.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { AnimatedNumber } from '../components/common/AnimatedNumber.tsx';
import { GlassSelect } from '../components/common/GlassSelect.tsx';
import { searchDatabase } from '../services/api.ts';
import {
  GENDER_OPTIONS,
  VEHICLE_TYPES,
  VERIFICATION_STATUSES,
  type SearchResultItem,
} from '../types/index.ts';
import { formatDate } from '../utils/format.ts';

type SearchMode = 'all' | 'human' | 'vehicle';

export function SearchDatabasePage() {
  const [searchParams] = useSearchParams();
  const initialModeParam = searchParams.get('mode');
  const validInitialMode: SearchMode =
    initialModeParam === 'human' || initialModeParam === 'vehicle' ? initialModeParam : 'all';
  const [mode, setMode] = useState<SearchMode>(validInitialMode);

  useEffect(() => {
    const m = searchParams.get('mode');
    if (m === 'human' || m === 'vehicle' || m === 'all') {
      setMode(m);
      setPage(1);
    } else if (!m) {
      setMode('all');
    }
  }, [searchParams]);
  const initialQueryParam = searchParams.get('q') || '';
  const [queryInput, setQueryInput] = useState(initialQueryParam);
  const [appliedQuery, setAppliedQuery] = useState(initialQueryParam);

  // Sync URL ?q= when navigating from CommandSearchModal
  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null) {
      setQueryInput(qParam);
      setAppliedQuery(qParam.trim());
      setPage(1);
    }
  }, [searchParams]);

  // Live search on every typed word/character (150ms debounce)
  useEffect(() => {
    const t = window.setTimeout(() => {
      setAppliedQuery(queryInput.trim());
      setPage(1);
    }, 150);
    return () => window.clearTimeout(t);
  }, [queryInput]);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Filter draft state
  const [gender, setGender] = useState('all');
  const [nationality, setNationality] = useState('');
  const [ageMin, setAgeMin] = useState('');
  const [ageMax, setAgeMax] = useState('');
  const [profession, setProfession] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [manufacturingYear, setManufacturingYear] = useState('');
  const [colour, setColour] = useState('');
  const [vehicleType, setVehicleType] = useState('all');
  const [registrationState, setRegistrationState] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('all');
  const [dateAdded, setDateAdded] = useState('');

  // Applied filter snapshot
  const [appliedFilters, setAppliedFilters] = useState<Record<string, string | undefined>>({});

  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [humanTotal, setHumanTotal] = useState(0);
  const [vehicleTotal, setVehicleTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await searchDatabase({
        mode,
        q: appliedQuery || undefined,
        sort,
        page,
        pageSize,
        ...appliedFilters,
      });
      setResults(res.items);
      setTotal(res.total);
      setHumanTotal(res.humanTotal);
      setVehicleTotal(res.vehicleTotal);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Database search failed.');
    } finally {
      setLoading(false);
    }
  }, [mode, appliedQuery, sort, page, appliedFilters]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  const applyAll = (e?: FormEvent) => {
    if (e) e.preventDefault();
    setAppliedQuery(queryInput.trim());
    setAppliedFilters({
      gender: gender !== 'all' ? gender : undefined,
      nationality: nationality.trim() || undefined,
      ageMin: ageMin.trim() || undefined,
      ageMax: ageMax.trim() || undefined,
      profession: profession.trim() || undefined,
      manufacturer: manufacturer.trim() || undefined,
      make: make.trim() || undefined,
      model: model.trim() || undefined,
      manufacturingYear: manufacturingYear.trim() || undefined,
      colour: colour.trim() || undefined,
      vehicleType: vehicleType !== 'all' ? vehicleType : undefined,
      registrationState: registrationState.trim() || undefined,
      verificationStatus: verificationStatus !== 'all' ? verificationStatus : undefined,
      dateAdded: dateAdded || undefined,
    });
    setPage(1);
  };

  const clearAll = () => {
    setQueryInput('');
    setAppliedQuery('');
    setGender('all');
    setNationality('');
    setAgeMin('');
    setAgeMax('');
    setProfession('');
    setManufacturer('');
    setMake('');
    setModel('');
    setManufacturingYear('');
    setColour('');
    setVehicleType('all');
    setRegistrationState('');
    setVerificationStatus('all');
    setDateAdded('');
    setAppliedFilters({});
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <AppLayout title="Search Database">
      {/* Compact Live Search Bar + Mode Selector */}
      <form onSubmit={applyAll} className="space-y-2.5 mb-3.5 relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative w-full sm:w-[300px] md:w-[340px]">
            <Search className="w-3.5 h-3.5 text-[#858797] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Live search name, phone, plate, ID..."
              className="bob-input !pl-9 !pr-3 !py-1.5 !rounded-full"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={() => setFiltersOpen((o) => !o)}
              className={`bob-btn-secondary !py-1.5 !px-3 !text-xs ${
                filtersOpen ? '!border-[#e11d48]/50 !bg-[#e11d48]/12 !text-[#f8fafc]' : ''
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
              {filtersOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
            <GlassSelect
              value={sort}
              onChange={(val) => {
                setSort(val);
                setPage(1);
              }}
              options={[
                { value: 'newest', label: 'Newest added' },
                { value: 'oldest', label: 'Oldest added' },
                { value: 'updated', label: 'Recently updated' },
                { value: 'title_asc', label: 'Title A–Z' },
                { value: 'title_desc', label: 'Title Z–A' },
              ]}
              ariaLabel="Sort results"
              compact
              align="right"
              className="w-[148px]"
            />
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-1 rounded-full glass-panel self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'human', label: 'Humans' },
                { id: 'vehicle', label: 'Vehicles' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setPage(1);
                }}
                className={`bob-press px-3 py-1 text-xs font-medium rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                  mode === tab.id
                    ? 'bg-[#e11d48] text-white'
                    : 'text-[#c8cbd8] hover:text-[#f8fafc]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Streamlined Glass Filter Bar */}
        {filtersOpen && (
          <div className="glass-panel rounded-2xl p-3 flex flex-wrap items-end gap-2.5 bob-dropdown-in">
            <div className="w-[142px]">
              <label className="block text-[10.5px] text-[#858797] mb-1">Status</label>
              <GlassSelect
                value={verificationStatus}
                onChange={(val) => {
                  setVerificationStatus(val);
                  setAppliedFilters((prev) => ({
                    ...prev,
                    verificationStatus: val !== 'all' ? val : undefined,
                  }));
                  setPage(1);
                }}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...VERIFICATION_STATUSES.map((s) => ({ value: s, label: s })),
                ]}
                compact
              />
            </div>

            {(mode === 'all' || mode === 'human') && (
              <div className="w-[132px]">
                <label className="block text-[10.5px] text-[#858797] mb-1">Gender</label>
                <GlassSelect
                  value={gender}
                  onChange={(val) => {
                    setGender(val);
                    setAppliedFilters((prev) => ({
                      ...prev,
                      gender: val !== 'all' ? val : undefined,
                    }));
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All genders' },
                    ...GENDER_OPTIONS.map((g) => ({ value: g, label: g })),
                  ]}
                  compact
                />
              </div>
            )}

            {(mode === 'all' || mode === 'vehicle') && (
              <div className="w-[142px]">
                <label className="block text-[10.5px] text-[#858797] mb-1">Vehicle Type</label>
                <GlassSelect
                  value={vehicleType}
                  onChange={(val) => {
                    setVehicleType(val);
                    setAppliedFilters((prev) => ({
                      ...prev,
                      vehicleType: val !== 'all' ? val : undefined,
                    }));
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: 'All types' },
                    ...VEHICLE_TYPES.map((t) => ({ value: t, label: t })),
                  ]}
                  compact
                />
              </div>
            )}

            <div className="w-[146px]">
              <label className="block text-[10.5px] text-[#858797] mb-1">Date Added</label>
              <input
                type="date"
                value={dateAdded}
                onChange={(e) => {
                  const val = e.target.value;
                  setDateAdded(val);
                  setAppliedFilters((prev) => ({
                    ...prev,
                    dateAdded: val || undefined,
                  }));
                  setPage(1);
                }}
                className="bob-input !py-1.5 !text-xs !rounded-full"
              />
            </div>

            <button
              type="button"
              onClick={clearAll}
              className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
            >
              Clear
            </button>
          </div>
        )}
      </form>

      {error && (
        <div className="mb-3.5 p-3 rounded-2xl border border-[#e11d484d] bg-[#e11d481a] text-xs text-[#ff3355] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Result Summary */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#858797] tabular-nums">
        <div>
          {loading ? (
            'Searching database...'
          ) : (
            <span>
              <AnimatedNumber value={total} /> result{total === 1 ? '' : 's'}
              {mode === 'all' ? (
                <>
                  {' '}· <AnimatedNumber value={humanTotal} /> human ·{' '}
                  <AnimatedNumber value={vehicleTotal} /> vehicle
                </>
              ) : (
                ''
              )}
            </span>
          )}
        </div>
        {total > pageSize && (
          <span>
            Page {page} of {totalPages}
          </span>
        )}
      </div>

      {loading ? (
        <div className="glass-panel rounded-2xl divide-y divide-white/8 overflow-hidden">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[68px] px-4 flex items-center gap-4 animate-pulse">
              <div className="w-10 h-10 rounded bg-[#1c1e28]" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-52 bg-[#1c1e28] rounded" />
                <div className="h-3 w-36 bg-[#15161d] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No matching records found"
          description="No human or vehicle records matched your search query and active filters."
          action={
            <button type="button" onClick={clearAll} className="bob-btn-secondary">
              Clear Search & Filters
            </button>
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto glass-panel rounded-2xl">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#232531] text-left text-xs text-[#858797]">
                  <th className="px-4 py-3 font-medium">Record</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Record ID</th>
                  <th className="px-4 py-3 font-medium hidden lg:table-cell">Details</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right hidden sm:table-cell">Added</th>
                  <th className="px-4 py-3 font-medium text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232531]">
                {results.map((item) => {
                  const href =
                    item.entityType === 'human'
                      ? `/humans/${item.id}`
                      : `/vehicles/${item.id}`;
                  return (
                    <tr key={`${item.entityType}-${item.id}`} className="hover:bg-[#15161d] transition-colors">
                      <td className="px-4 py-3">
                        <Link to={href} className="flex items-center gap-3 min-w-[200px]">
                          <div className="w-10 h-10 rounded-md overflow-hidden border border-[#232531] shrink-0">
                            <AuthImage
                              kind={item.entityType}
                              imageId={item.primaryImageId}
                              alt={item.title}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-[#f8fafc] hover:underline truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#858797] truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#c8cbd8] whitespace-nowrap">
                        {item.entityType === 'human' ? 'Human' : 'Vehicle'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[#c8cbd8] whitespace-nowrap">
                        {item.recordCode}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#c8cbd8] hidden lg:table-cell">
                        {item.details || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <StatusText status={item.verificationStatus} />
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-[#858797] whitespace-nowrap tabular-nums hidden sm:table-cell">
                        {formatDate(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <Link
                          to={href}
                          className="text-xs font-medium text-[#f8fafc] hover:text-white underline-offset-2 hover:underline"
                        >
                          View Profile
                        </Link>
                      </td>
                    </tr>
                  );
                })}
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
    </AppLayout>
  );
}
