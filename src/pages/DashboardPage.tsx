// src/pages/DashboardPage.tsx
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Car,
  FilePlus2,
  FileText,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { AuthImage } from '../components/common/AuthImage.tsx';
import { StatusText } from '../components/common/StatusText.tsx';
import { EmptyState } from '../components/common/EmptyState.tsx';
import { AnimatedNumber } from '../components/common/AnimatedNumber.tsx';
import { GlassSelect } from '../components/common/GlassSelect.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import { fetchDashboard } from '../services/api.ts';
import type { AuditLogItem, DashboardSummary } from '../types/index.ts';
import { canEdit, formatDate, formatDateTime, reportTypeLabel } from '../utils/format.ts';

const POLL_INTERVAL_MS = 15000;

type RangeKey = '7d' | '14d' | '30d' | 'all';
type AuditFilterKey = 'all' | 'human' | 'vehicle' | 'report' | 'workspace';

const RANGE_OPTIONS: Array<{ value: RangeKey; label: string }> = [
  { value: '7d', label: '7 Days' },
  { value: '14d', label: '14 Days' },
  { value: '30d', label: '30 Days' },
  { value: 'all', label: 'All Time' },
];

const STATUS_COLORS: Record<string, string> = {
  Verified: '#22c55e',
  'Pending Review': '#ff3355',
  Unverified: '#f59e0b',
  Archived: '#858797',
};

const BAR_COLORS = ['#ff3355', '#a855f7', '#f59e0b', '#22c55e', '#38bdf8', '#c8cbd8'];

function auditActionLabel(action: string): string {
  switch (action) {
    case 'created':
      return 'Created';
    case 'updated':
      return 'Updated';
    case 'deleted':
      return 'Deleted';
    case 'report_generated':
      return 'Report generated';
    case 'member_updated':
      return 'Role updated';
    default:
      return action;
  }
}

function auditBadgeClass(action: string): string {
  switch (action) {
    case 'created':
      return 'text-[#22c55e] bg-[#22c55e]/12 border-[#22c55e]/25';
    case 'updated':
      return 'text-[#f59e0b] bg-[#f59e0b]/12 border-[#f59e0b]/25';
    case 'deleted':
      return 'text-[#ff3355] bg-[#e11d48]/14 border-[#e11d48]/30';
    case 'report_generated':
      return 'text-[#c084fc] bg-[#a855f7]/12 border-[#a855f7]/25';
    default:
      return 'text-[#c8cbd8] bg-white/5 border-white/10';
  }
}

function auditTargetPath(log: AuditLogItem): string | null {
  if (log.action === 'deleted' || !log.entityId) return null;
  if (log.entityType === 'human') return `/humans/${log.entityId}`;
  if (log.entityType === 'vehicle') return `/vehicles/${log.entityId}`;
  if (log.entityType === 'report') return '/reports?tab=history';
  if (log.entityType === 'organization' || log.entityType === 'member') return '/settings';
  return null;
}

interface TooltipPayloadEntry {
  name?: string;
  value?: number;
  color?: string;
}

function GlassChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/14 bg-[#101118]/92 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.8)]">
      {label && <div className="text-[11px] font-medium text-[#c8cbd8] mb-1.5">{label}</div>}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#c8cbd8]">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: entry.color || '#ff3355' }}
              />
              {entry.name}
            </span>
            <span className="font-mono font-semibold text-[#f8fafc] tabular-nums">
              {Number(entry.value ?? 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [range, setRange] = useState<RangeKey>('14d');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [auditFilter, setAuditFilter] = useState<AuditFilterKey>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleSeries, setVisibleSeries] = useState({
    humans: true,
    vehicles: true,
    audits: true,
  });

  const allowEdit = canEdit(session?.role);

  const loadDashboard = useCallback(
    async (isInitial = false, nextRange: RangeKey = range) => {
      if (isInitial) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);
      try {
        const res = await fetchDashboard(nextRange);
        setData(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [range],
  );

  useEffect(() => {
    void loadDashboard(true, range);
  }, [loadDashboard, range, session?.organization?.id]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadDashboard(false, range);
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [autoRefresh, loadDashboard, range]);

  const stats = data?.stats;
  const totalCombined = stats?.totalCombined ?? 0;

  const verifiedPct = totalCombined > 0 ? Math.round(((stats?.verifiedRecords ?? 0) / totalCombined) * 100) : 0;

  const statusChartData = useMemo(() => {
    const raw = data?.statusBreakdown ?? [];
    return raw.filter((item) => item.count > 0);
  }, [data?.statusBreakdown]);

  const filteredAuditLogs = useMemo(() => {
    const logs = data?.recentAuditLogs ?? [];
    if (auditFilter === 'all') return logs;
    if (auditFilter === 'workspace') {
      return logs.filter((l) => l.entityType === 'organization' || l.entityType === 'member');
    }
    return logs.filter((l) => l.entityType === auditFilter);
  }, [data?.recentAuditLogs, auditFilter]);

  const latestAudit = data?.recentAuditLogs?.[0] ?? null;

  const hasActivity = useMemo(() => {
    return (data?.activitySeries ?? []).some(
      (p) => p.humans > 0 || p.vehicles > 0 || p.audits > 0 || p.reports > 0,
    );
  }, [data?.activitySeries]);

  const kpiCards = [
    {
      label: 'Total Combined Records',
      value: stats?.totalCombined ?? 0,
      color: 'text-[#f8fafc]',
      sub: `${verifiedPct}% verified overall`,
      to: '/search',
    },
    {
      label: 'Human Records',
      value: stats?.totalHumans ?? 0,
      color: 'text-[#ff3355]',
      sub: 'Individual profiles',
      to: '/humans',
    },
    {
      label: 'Vehicle Records',
      value: stats?.totalVehicles ?? 0,
      color: 'text-[#f59e0b]',
      sub: `${stats?.linkedVehicles ?? 0} linked to humans`,
      to: '/vehicles',
    },
    {
      label: 'Reports Generated',
      value: stats?.totalReports ?? 0,
      color: 'text-[#c084fc]',
      sub: 'Saved PDF dossiers',
      to: '/reports?tab=history',
    },
    {
      label: 'Verified Records',
      value: stats?.verifiedRecords ?? 0,
      color: 'text-[#22c55e]',
      sub: 'Confirmed intelligence',
      to: '/search',
    },
    {
      label: 'Pending Review',
      value: stats?.pendingRecords ?? 0,
      color: 'text-[#fb7185]',
      sub: 'Requires review',
      to: '/search',
    },
    {
      label: 'Stored Photographs',
      value: stats?.totalImages ?? 0,
      color: 'text-[#38bdf8]',
      sub: 'Protected media files',
      to: '/humans',
    },
    {
      label: 'Audit Trail Events',
      value: stats?.totalAuditLogs ?? 0,
      color: 'text-[#fbbf24]',
      sub: 'Logged workspace activity',
      to: '/settings',
    },
  ];

  const toggleSeries = (key: 'humans' | 'vehicles' | 'audits') => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.humans && !next.vehicles && !next.audits) return prev;
      return next;
    });
  };

  return (
    <AppLayout
      title="Dashboard"
      pendingCount={stats?.pendingRecords ?? 0}
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadDashboard(false, range)}
            disabled={refreshing || loading}
            className="bob-btn-secondary !px-2.5 sm:!px-3.5"
            aria-label="Refresh dashboard data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          {allowEdit && (
            <Link to="/reports" className="bob-btn-primary hidden sm:inline-flex">
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Generate Report</span>
            </Link>
          )}
        </div>
      }
    >
      {/* BLACKEVIL Live Audit Feed Bar + Range Controls */}
      <div className="mb-3.5 glass-panel rounded-2xl relative z-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2 sm:px-3">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e11d48]/18 border border-[#e11d48]/35 text-[11px] font-semibold text-[#ff3355] whitespace-nowrap shrink-0">
              <Radio className={`w-3 h-3 ${autoRefresh ? 'animate-pulse' : ''}`} />
              <span>Audit Feed</span>
              <span className="font-mono text-[#f8fafc] ml-0.5">
                <AnimatedNumber value={stats?.totalAuditLogs ?? 0} duration={700} />
              </span>
            </span>
            <div className="text-xs text-[#c8cbd8] truncate">
              {latestAudit ? (
                <>
                  <span className="font-medium text-[#f8fafc]">
                    {auditActionLabel(latestAudit.action)}
                  </span>{' '}
                  <span className="text-[#858797]">{latestAudit.entityType}</span>
                  {latestAudit.entityCode ? (
                    <span className="font-mono text-[#ff3355] ml-1.5">{latestAudit.entityCode}</span>
                  ) : null}
                  {latestAudit.details ? (
                    <span className="text-[#858797] ml-1.5 hidden md:inline">
                      — {latestAudit.details}
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="text-[#858797]">Waiting for workspace activity events</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 justify-end">
            <GlassSelect
              value={range}
              onChange={(val) => setRange(val as RangeKey)}
              options={RANGE_OPTIONS}
              ariaLabel="Analytics time range"
              compact
              align="right"
              className="w-[108px]"
            />
            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              aria-label={autoRefresh ? 'Pause live updates' : 'Resume live updates'}
              title={autoRefresh ? 'Pause live polling (15s)' : 'Resume live polling (15s)'}
              className={`w-7.5 h-7.5 rounded-full glass-btn flex items-center justify-center cursor-pointer bob-press ${
                autoRefresh ? 'text-[#22c55e]' : 'text-[#858797]'
              }`}
            >
              {autoRefresh ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Compact Action Pills */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#858797] leading-snug">
          Live counts & analysis for{' '}
          <span className="text-[#c8cbd8] font-medium">
            {session?.organization?.name || 'your workspace'}
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {allowEdit && (
            <>
              <button
                type="button"
                onClick={() => navigate('/humans?new=1')}
                className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#ff3355]" />
                <span>Add Human</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/vehicles?new=1')}
                className="bob-btn-secondary !py-1.5 !px-3 !text-xs"
              >
                <Plus className="w-3.5 h-3.5 text-[#f59e0b]" />
                <span>Add Vehicle</span>
              </button>
            </>
          )}
          <Link
            to="/reports"
            className="bob-btn-primary !py-1.5 !px-3.5 !text-xs sm:hidden"
          >
            <span>Report</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="mb-3.5 p-3 rounded-2xl border border-[#e11d48]/40 bg-[#2a1219] text-xs text-[#fda4af] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 8-Card BLACKEVIL KPI Grid — tight curved glass cards */}
      <section aria-label="Database statistics">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          {kpiCards.map((stat) => (
            <Link
              key={stat.label}
              to={stat.to}
              className="bob-press glass-panel rounded-2xl p-3.5 sm:p-4 hover:border-[#e11d48]/40 hover:bg-[#1b1d26]/75 group flex flex-col justify-between min-h-[100px]"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[12px] font-medium text-[#c8cbd8]/85 leading-snug">
                  {stat.label}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#5d6272] group-hover:text-[#ff3355] transition-colors shrink-0 mt-0.5" />
              </div>

              <div className={`mt-2.5 font-display text-[28px] sm:text-[34px] font-bold tracking-tight leading-none ${stat.color}`}>
                {loading ? (
                  <span className="inline-block w-16 h-8 bg-[#1c1e28] rounded-md animate-pulse" />
                ) : (
                  <AnimatedNumber value={stat.value} duration={950} />
                )}
              </div>

              <div className="mt-2.5 text-[11px] text-[#858797] truncate">{stat.sub}</div>
            </Link>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#858797] px-1 tabular-nums">
          <span>
            Unverified{' '}
            <strong className="font-mono text-[#c8cbd8] font-medium">
              <AnimatedNumber value={stats?.unverifiedRecords ?? 0} />
            </strong>
            {' · '}Archived{' '}
            <strong className="font-mono text-[#858797] font-medium">
              <AnimatedNumber value={stats?.archivedRecords ?? 0} />
            </strong>
          </span>
          {data?.serverTimestamp && <span>Updated {formatDateTime(data.serverTimestamp)}</span>}
        </div>
      </section>

      {/* Primary Graphs & Analysis Row */}
      <section aria-label="Activity graphs and analysis" className="mt-4 grid grid-cols-1 xl:grid-cols-3 gap-3 sm:gap-4">
        {/* Multi-Series Activity Over Time Chart */}
        <div className="xl:col-span-2 glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-[#f8fafc]">
                Registry Activity Over Time
              </h2>
              <p className="text-xs text-[#858797] mt-0.5">
                Daily human records, vehicle entries, and audit trail events
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {[
                { key: 'humans' as const, label: 'Humans', color: '#ff3355' },
                { key: 'vehicles' as const, label: 'Vehicles', color: '#a855f7' },
                { key: 'audits' as const, label: 'Audit Events', color: '#f59e0b' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => toggleSeries(s.key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                    visibleSeries[s.key]
                      ? 'border-white/14 bg-white/6 text-[#f8fafc]'
                      : 'border-white/6 bg-transparent text-[#858797] opacity-55'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[250px] sm:h-[280px] w-full">
            {loading ? (
              <div className="w-full h-full rounded-xl bg-[#1c1e28]/50 animate-pulse" />
            ) : !hasActivity ? (
              <div className="w-full h-full rounded-xl border border-dashed border-[#323546] flex flex-col items-center justify-center text-center px-6">
                <Activity className="w-5 h-5 text-[#858797] mb-2" />
                <p className="text-sm font-medium text-[#c8cbd8]">No activity in selected range</p>
                <p className="text-xs text-[#858797] mt-1">
                  Add a human or vehicle record to plot real-time database trends.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data?.activitySeries ?? []}
                  margin={{ top: 8, right: 8, left: -22, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="bobGradHumans" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ff3355" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#ff3355" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="bobGradVehicles" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#a855f7" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#a855f7" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="bobGradAudits" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#858797', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={16}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#858797', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<GlassChartTooltip />} />
                  {visibleSeries.audits && (
                    <Area
                      type="monotone"
                      dataKey="audits"
                      name="Audit Events"
                      stroke="#f59e0b"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#bobGradAudits)"
                      animationDuration={950}
                    />
                  )}
                  {visibleSeries.vehicles && (
                    <Area
                      type="monotone"
                      dataKey="vehicles"
                      name="Vehicles"
                      stroke="#a855f7"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#bobGradVehicles)"
                      animationDuration={950}
                    />
                  )}
                  {visibleSeries.humans && (
                    <Area
                      type="monotone"
                      dataKey="humans"
                      name="Humans"
                      stroke="#ff3355"
                      strokeWidth={2.2}
                      fillOpacity={1}
                      fill="url(#bobGradHumans)"
                      animationDuration={950}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Verification Status Donut Analysis */}
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4 flex flex-col">
          <div>
            <h2 className="font-display text-base font-semibold text-[#f8fafc]">
              Verification Analysis
            </h2>
            <p className="text-xs text-[#858797] mt-0.5">
              Status distribution across all combined records
            </p>
          </div>

          <div className="relative h-[185px] w-full mt-3">
            {loading ? (
              <div className="w-full h-full rounded-xl bg-[#1c1e28]/50 animate-pulse" />
            ) : statusChartData.length === 0 ? (
              <div className="w-full h-full rounded-xl border border-dashed border-[#323546] flex items-center justify-center text-xs text-[#858797]">
                No records to analyze yet
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={statusChartData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={78}
                      paddingAngle={3}
                      stroke="none"
                      animationDuration={950}
                    >
                      {statusChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={STATUS_COLORS[entry.name] || '#858797'}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<GlassChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <div className="font-display text-2xl font-bold text-[#f8fafc] leading-none">
                    <AnimatedNumber value={verifiedPct} suffix="%" duration={950} />
                  </div>
                  <div className="text-[10px] text-[#858797] mt-1">Verified</div>
                </div>
              </>
            )}
          </div>

          <div className="mt-3 space-y-2.5 flex-1">
            {(data?.statusBreakdown ?? []).map((item) => {
              const pct = totalCombined > 0 ? Math.round((item.count / totalCombined) * 100) : 0;
              return (
                <div key={item.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-[#c8cbd8]">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: STATUS_COLORS[item.name] || '#858797' }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono text-[#f8fafc] tabular-nums">
                      <AnimatedNumber value={item.count} duration={850} />
                      <span className="text-[#858797] ml-1.5">
                        (<AnimatedNumber value={pct} suffix="%" duration={850} />)
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/6 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700 ease-out"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: STATUS_COLORS[item.name] || '#858797',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Secondary Breakdown Charts */}
      <section aria-label="Category analysis" className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4">
        {/* Vehicle Type Breakdown */}
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#f8fafc]">
                Vehicle Type Breakdown
              </h2>
              <p className="text-xs text-[#858797] mt-0.5">Distribution of registered vehicle types</p>
            </div>
            <Link to="/vehicles" className="text-xs text-[#858797] hover:text-[#ff3355]">
              View all
            </Link>
          </div>
          <div className="h-[190px] w-full">
            {loading ? (
              <div className="w-full h-full rounded-xl bg-[#1c1e28]/50 animate-pulse" />
            ) : !data || data.vehicleTypeBreakdown.length === 0 ? (
              <div className="w-full h-full rounded-xl border border-dashed border-[#323546] flex items-center justify-center text-xs text-[#858797]">
                No vehicle type data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.vehicleTypeBreakdown}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 6, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: '#858797', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={92}
                    tick={{ fill: '#c8cbd8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<GlassChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                  <Bar dataKey="count" name="Vehicles" radius={[0, 6, 6, 0]} animationDuration={900}>
                    {data.vehicleTypeBreakdown.map((item, idx) => (
                      <Cell key={item.name} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Audit Action Breakdown */}
        <div className="glass-panel rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#f8fafc]">
                Audit Action Breakdown
              </h2>
              <p className="text-xs text-[#858797] mt-0.5">Frequency of recorded workspace operations</p>
            </div>
            <span className="font-mono text-xs text-[#c8cbd8] tabular-nums">
              <AnimatedNumber value={stats?.totalAuditLogs ?? 0} /> total
            </span>
          </div>
          <div className="h-[190px] w-full">
            {loading ? (
              <div className="w-full h-full rounded-xl bg-[#1c1e28]/50 animate-pulse" />
            ) : !data || data.auditActionBreakdown.length === 0 ? (
              <div className="w-full h-full rounded-xl border border-dashed border-[#323546] flex items-center justify-center text-xs text-[#858797]">
                No audit actions recorded yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.auditActionBreakdown.map((a) => ({
                    ...a,
                    label: auditActionLabel(a.name),
                  }))}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#c8cbd8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: '#858797', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<GlassChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                  <Bar dataKey="count" name="Events" radius={[6, 6, 0, 0]} animationDuration={900}>
                    {data.auditActionBreakdown.map((item, idx) => (
                      <Cell key={item.name} fill={BAR_COLORS[(idx + 2) % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Recent Audit Trail + Reports Split */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-5 gap-4">
        <section className="lg:col-span-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#232531] mb-3">
            <h2 className="font-display text-sm font-semibold text-[#f8fafc]">
              Recent Audit Trail
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'human', 'vehicle', 'report', 'workspace'] as AuditFilterKey[]).map(
                (key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setAuditFilter(key)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      auditFilter === key
                        ? 'bg-[#e11d48] text-white'
                        : 'text-[#858797] hover:text-[#f8fafc] bg-white/4'
                    }`}
                  >
                    {key}
                  </button>
                ),
              )}
            </div>
          </div>

          {loading ? (
            <div className="h-44 rounded-2xl glass-panel animate-pulse" />
          ) : filteredAuditLogs.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-4 h-4" />}
              title="No matching audit activity"
              description="Additions, edits, deletions, report exports, and workspace updates will appear here in chronological order."
            />
          ) : (
            <div className="divide-y divide-[#232531] glass-panel rounded-2xl overflow-hidden">
              {filteredAuditLogs.map((log) => {
                const target = auditTargetPath(log);
                return (
                  <div
                    key={log.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[#1b1d26]/65 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${auditBadgeClass(
                            log.action,
                          )}`}
                        >
                          {auditActionLabel(log.action)}
                        </span>
                        <span className="text-[#c8cbd8] font-medium capitalize">
                          {log.entityType}
                        </span>
                        {log.entityCode &&
                          (target ? (
                            <Link
                              to={target}
                              className="font-mono text-xs text-[#ff3355] hover:underline"
                            >
                              {log.entityCode}
                            </Link>
                          ) : (
                            <span className="font-mono text-xs text-[#c8cbd8]">
                              {log.entityCode}
                            </span>
                          ))}
                      </div>
                      <div className="text-xs text-[#858797] truncate mt-1">
                        {log.details || 'Action completed'}
                      </div>
                    </div>
                    <div className="sm:text-right shrink-0 text-[11px] text-[#858797] tabular-nums">
                      <div>{formatDateTime(log.createdAt)}</div>
                      {log.actorEmail && (
                        <div className="truncate max-w-[190px]">{log.actorEmail}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recently Generated Reports */}
        <section className="lg:col-span-2">
          <div className="flex items-center justify-between pb-3 border-b border-[#232531] mb-3">
            <h2 className="font-display text-sm font-semibold text-[#f8fafc]">
              Recently Generated Reports
            </h2>
            <Link
              to="/reports?tab=history"
              className="text-xs font-medium text-[#858797] hover:text-[#ff3355] transition-colors whitespace-nowrap"
            >
              Open history
            </Link>
          </div>

          {loading ? (
            <div className="h-44 rounded-2xl glass-panel animate-pulse" />
          ) : !data || data.recentReports.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-4 h-4" />}
              title="No reports yet"
              description="Generate PDF dossiers from the Reports module."
              action={
                <Link to="/reports" className="bob-btn-secondary">
                  <FileText className="w-3.5 h-3.5" />
                  Create Report
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-[#232531] glass-panel rounded-2xl overflow-hidden">
              {data.recentReports.map((r) => (
                <Link
                  key={r.id}
                  to="/reports?tab=history"
                  className="block px-4 py-3 hover:bg-[#1b1d26]/65 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#f8fafc] truncate">{r.title}</div>
                      <div className="text-xs text-[#858797] mt-0.5 truncate">
                        {reportTypeLabel(r.reportType)} · {formatDate(r.createdAt)}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#c084fc] tabular-nums shrink-0">
                      <AnimatedNumber value={r.recordCount} /> rec
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Human & Vehicle Records */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section>
          <div className="flex items-center justify-between pb-3 border-b border-[#232531] mb-3">
            <h2 className="font-display text-sm font-semibold text-[#f8fafc]">
              Recently Added Human Records
            </h2>
            <Link
              to="/humans"
              className="text-xs font-medium text-[#858797] hover:text-[#ff3355] transition-colors whitespace-nowrap"
            >
              View all
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl glass-panel animate-pulse" />
              ))}
            </div>
          ) : !data || data.recentHumans.length === 0 ? (
            <EmptyState
              icon={<Users className="w-4 h-4" />}
              title="No human records yet"
              description="Add your first human record manually to start building the workspace registry."
              action={
                allowEdit ? (
                  <button
                    type="button"
                    onClick={() => navigate('/humans?new=1')}
                    className="bob-btn-secondary"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Add Human Record
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-[#232531] glass-panel rounded-2xl overflow-hidden">
              {data.recentHumans.map((h) => (
                <Link
                  key={h.id}
                  to={`/humans/${h.id}`}
                  className="flex items-center gap-3.5 px-4 py-3 hover:bg-[#1b1d26]/70 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg overflow-hidden border border-[#323546] shrink-0">
                    <AuthImage kind="human" imageId={h.primaryImageId} alt={h.fullName} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#f8fafc] truncate">{h.fullName}</div>
                    <div className="text-xs text-[#858797] truncate mt-0.5 flex items-center gap-1.5 tabular-nums">
                      <span className="font-mono text-[#c8cbd8]">{h.recordCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {(h.phoneNumbers && h.phoneNumbers[0]) ||
                          h.nationality ||
                          h.profession ||
                          'Unspecified'}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusText status={h.verificationStatus} />
                    <div className="text-[11px] text-[#858797] mt-0.5 tabular-nums">
                      {formatDate(h.createdAt)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="flex items-center justify-between pb-3 border-b border-[#232531] mb-3">
            <h2 className="font-display text-sm font-semibold text-[#f8fafc]">
              Recently Added Vehicle Records
            </h2>
            <Link
              to="/vehicles"
              className="text-xs font-medium text-[#858797] hover:text-[#ff3355] transition-colors whitespace-nowrap"
            >
              View all
            </Link>
          </div>

          {loading ? (
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 rounded-xl glass-panel animate-pulse" />
              ))}
            </div>
          ) : !data || data.recentVehicles.length === 0 ? (
            <EmptyState
              icon={<Car className="w-4 h-4" />}
              title="No vehicle records yet"
              description="Add a vehicle record manually with categorized photographs and registration details."
              action={
                allowEdit ? (
                  <button
                    type="button"
                    onClick={() => navigate('/vehicles?new=1')}
                    className="bob-btn-secondary"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Vehicle Record
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="divide-y divide-[#232531] glass-panel rounded-2xl overflow-hidden">
              {data.recentVehicles.map((v) => (
                <Link
                  key={v.id}
                  to={`/vehicles/${v.id}`}
                  className="flex items-center gap-3.5 px-4 py-3 hover:bg-[#1b1d26]/70 transition-colors"
                >
                  <div className="w-12 h-10 rounded-lg overflow-hidden border border-[#323546] shrink-0">
                    <AuthImage
                      kind="vehicle"
                      imageId={v.primaryImageId}
                      alt={`${v.make} ${v.model}`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#f8fafc] truncate">
                      {v.make} {v.model}
                      {v.variant ? ` ${v.variant}` : ''}
                    </div>
                    <div className="text-xs text-[#858797] truncate mt-0.5 flex items-center gap-1.5 tabular-nums">
                      <span className="font-mono text-[#c8cbd8]">{v.recordCode}</span>
                      {v.registrationNumber && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{v.registrationNumber}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <StatusText status={v.verificationStatus} />
                    <div className="text-[11px] text-[#858797] mt-0.5 tabular-nums">
                      {formatDate(v.createdAt)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
