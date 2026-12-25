// src/server/queries.ts
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  humanRecordImages,
  humanRecords,
  reports,
  vehicleRecordImages,
  vehicleRecords,
} from '../db/schema.ts';
import { escapeLikePattern } from './validation.ts';
import type { ReportFilters } from '../types/index.ts';

function dbError(label: string, error: unknown): Error {
  console.error(`${label}:`, error);
  return new Error('Database request failed. Please try again later.', { cause: error });
}

export async function writeAuditLog(params: {
  organizationId: string;
  actorId: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  entityCode?: string | null;
  details?: string | null;
}) {
  try {
    await db.insert(auditLogs).values({
      organizationId: params.organizationId,
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      entityCode: params.entityCode ?? null,
      details: params.details ?? null,
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function getHumanImageSummaries(organizationId: string, recordIds: string[]) {
  const map = new Map<string, { primaryImageId: string | null; count: number }>();
  if (recordIds.length === 0) return map;

  try {
    const rows = await db
      .select({
        id: humanRecordImages.id,
        humanRecordId: humanRecordImages.humanRecordId,
        isPrimary: humanRecordImages.isPrimary,
        createdAt: humanRecordImages.createdAt,
      })
      .from(humanRecordImages)
      .where(
        and(
          eq(humanRecordImages.organizationId, organizationId),
          inArray(humanRecordImages.humanRecordId, recordIds),
        ),
      )
      .orderBy(desc(humanRecordImages.isPrimary), asc(humanRecordImages.createdAt));

    for (const row of rows) {
      const existing = map.get(row.humanRecordId);
      if (!existing) {
        map.set(row.humanRecordId, { primaryImageId: row.id, count: 1 });
      } else {
        existing.count += 1;
      }
    }
    return map;
  } catch (error) {
    throw dbError('Failed to fetch human image summaries', error);
  }
}

export async function getVehicleImageSummaries(organizationId: string, recordIds: string[]) {
  const map = new Map<string, { primaryImageId: string | null; count: number }>();
  if (recordIds.length === 0) return map;

  try {
    const rows = await db
      .select({
        id: vehicleRecordImages.id,
        vehicleRecordId: vehicleRecordImages.vehicleRecordId,
        imageType: vehicleRecordImages.imageType,
        createdAt: vehicleRecordImages.createdAt,
      })
      .from(vehicleRecordImages)
      .where(
        and(
          eq(vehicleRecordImages.organizationId, organizationId),
          inArray(vehicleRecordImages.vehicleRecordId, recordIds),
        ),
      )
      .orderBy(asc(vehicleRecordImages.createdAt));

    for (const row of rows) {
      const existing = map.get(row.vehicleRecordId);
      if (!existing) {
        map.set(row.vehicleRecordId, { primaryImageId: row.id, count: 1 });
      } else {
        existing.count += 1;
        // Prefer Front View as thumbnail
        if (row.imageType === 'Front View') {
          existing.primaryImageId = row.id;
        }
      }
    }
    return map;
  } catch (error) {
    throw dbError('Failed to fetch vehicle image summaries', error);
  }
}

export function buildHumanFilterConditions(
  organizationId: string,
  params: {
    q?: string;
    name?: string;
    recordCode?: string;
    gender?: string;
    nationality?: string;
    profession?: string;
    verificationStatus?: string;
    ageMin?: number;
    ageMax?: number;
    dateAdded?: string;
    dateFrom?: string;
    dateTo?: string;
  },
): SQL[] {
  const conditions: SQL[] = [eq(humanRecords.organizationId, organizationId)];

  if (params.q && params.q.trim()) {
    const pattern = `%${escapeLikePattern(params.q.trim())}%`;
    const searchClause = or(
      ilike(humanRecords.fullName, pattern),
      ilike(humanRecords.recordCode, pattern),
      ilike(humanRecords.nationality, pattern),
      ilike(humanRecords.profession, pattern),
      ilike(humanRecords.distinguishingFeatures, pattern),
      ilike(humanRecords.otherPhysicalDescription, pattern),
      ilike(humanRecords.notes, pattern),
      sql`${humanRecords.phoneNumbers}::text ILIKE ${pattern}`,
      sql`${humanRecords.emailAddresses}::text ILIKE ${pattern}`,
    );
    if (searchClause) conditions.push(searchClause);
  }

  if (params.name && params.name.trim()) {
    conditions.push(ilike(humanRecords.fullName, `%${escapeLikePattern(params.name.trim())}%`));
  }
  if (params.recordCode && params.recordCode.trim()) {
    conditions.push(
      ilike(humanRecords.recordCode, `%${escapeLikePattern(params.recordCode.trim())}%`),
    );
  }
  if (params.gender && params.gender.trim() && params.gender !== 'all') {
    conditions.push(eq(humanRecords.gender, params.gender.trim()));
  }
  if (params.nationality && params.nationality.trim()) {
    conditions.push(
      ilike(humanRecords.nationality, `%${escapeLikePattern(params.nationality.trim())}%`),
    );
  }
  if (params.profession && params.profession.trim()) {
    conditions.push(
      ilike(humanRecords.profession, `%${escapeLikePattern(params.profession.trim())}%`),
    );
  }
  if (
    params.verificationStatus &&
    params.verificationStatus.trim() &&
    params.verificationStatus !== 'all'
  ) {
    conditions.push(eq(humanRecords.verificationStatus, params.verificationStatus.trim()));
  }

  // Age range -> compare YYYY-MM-DD strings
  const today = new Date();
  if (params.ageMin !== undefined && Number.isFinite(params.ageMin)) {
    const maxDob = new Date(
      today.getUTCFullYear() - Math.max(0, params.ageMin),
      today.getUTCMonth(),
      today.getUTCDate(),
    )
      .toISOString()
      .slice(0, 10);
    conditions.push(lte(humanRecords.dateOfBirth, maxDob));
  }
  if (params.ageMax !== undefined && Number.isFinite(params.ageMax)) {
    const minDob = new Date(
      today.getUTCFullYear() - Math.max(0, params.ageMax) - 1,
      today.getUTCMonth(),
      today.getUTCDate() + 1,
    )
      .toISOString()
      .slice(0, 10);
    conditions.push(gte(humanRecords.dateOfBirth, minDob));
  }

  if (params.dateAdded && /^\d{4}-\d{2}-\d{2}$/.test(params.dateAdded)) {
    const start = new Date(`${params.dateAdded}T00:00:00.000Z`);
    const end = new Date(`${params.dateAdded}T23:59:59.999Z`);
    conditions.push(gte(humanRecords.createdAt, start), lte(humanRecords.createdAt, end));
  }
  if (params.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(params.dateFrom)) {
    conditions.push(gte(humanRecords.createdAt, new Date(`${params.dateFrom}T00:00:00.000Z`)));
  }
  if (params.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(params.dateTo)) {
    conditions.push(lte(humanRecords.createdAt, new Date(`${params.dateTo}T23:59:59.999Z`)));
  }

  return conditions;
}

export function buildVehicleFilterConditions(
  organizationId: string,
  params: {
    q?: string;
    manufacturer?: string;
    make?: string;
    model?: string;
    manufacturingYear?: number;
    colour?: string;
    vehicleType?: string;
    registrationNumber?: string;
    registrationState?: string;
    verificationStatus?: string;
    dateAdded?: string;
    dateFrom?: string;
    dateTo?: string;
  },
): SQL[] {
  const conditions: SQL[] = [eq(vehicleRecords.organizationId, organizationId)];

  if (params.q && params.q.trim()) {
    const pattern = `%${escapeLikePattern(params.q.trim())}%`;
    const searchClause = or(
      ilike(vehicleRecords.recordCode, pattern),
      ilike(vehicleRecords.manufacturer, pattern),
      ilike(vehicleRecords.make, pattern),
      ilike(vehicleRecords.model, pattern),
      ilike(vehicleRecords.variant, pattern),
      ilike(vehicleRecords.registrationNumber, pattern),
      ilike(vehicleRecords.colour, pattern),
      ilike(vehicleRecords.vehicleType, pattern),
      ilike(vehicleRecords.description, pattern),
      ilike(vehicleRecords.distinguishingFeatures, pattern),
      ilike(vehicleRecords.notes, pattern),
    );
    if (searchClause) conditions.push(searchClause);
  }

  if (params.manufacturer && params.manufacturer.trim()) {
    conditions.push(
      ilike(vehicleRecords.manufacturer, `%${escapeLikePattern(params.manufacturer.trim())}%`),
    );
  }
  if (params.make && params.make.trim()) {
    conditions.push(ilike(vehicleRecords.make, `%${escapeLikePattern(params.make.trim())}%`));
  }
  if (params.model && params.model.trim()) {
    conditions.push(ilike(vehicleRecords.model, `%${escapeLikePattern(params.model.trim())}%`));
  }
  if (params.manufacturingYear !== undefined && Number.isFinite(params.manufacturingYear)) {
    conditions.push(eq(vehicleRecords.manufacturingYear, params.manufacturingYear));
  }
  if (params.colour && params.colour.trim()) {
    conditions.push(ilike(vehicleRecords.colour, `%${escapeLikePattern(params.colour.trim())}%`));
  }
  if (params.vehicleType && params.vehicleType.trim() && params.vehicleType !== 'all') {
    conditions.push(eq(vehicleRecords.vehicleType, params.vehicleType.trim()));
  }
  if (params.registrationNumber && params.registrationNumber.trim()) {
    conditions.push(
      ilike(
        vehicleRecords.registrationNumber,
        `%${escapeLikePattern(params.registrationNumber.trim())}%`,
      ),
    );
  }
  if (params.registrationState && params.registrationState.trim()) {
    conditions.push(
      ilike(
        vehicleRecords.registrationState,
        `%${escapeLikePattern(params.registrationState.trim())}%`,
      ),
    );
  }
  if (
    params.verificationStatus &&
    params.verificationStatus.trim() &&
    params.verificationStatus !== 'all'
  ) {
    conditions.push(eq(vehicleRecords.verificationStatus, params.verificationStatus.trim()));
  }
  if (params.dateAdded && /^\d{4}-\d{2}-\d{2}$/.test(params.dateAdded)) {
    const start = new Date(`${params.dateAdded}T00:00:00.000Z`);
    const end = new Date(`${params.dateAdded}T23:59:59.999Z`);
    conditions.push(gte(vehicleRecords.createdAt, start), lte(vehicleRecords.createdAt, end));
  }
  if (params.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(params.dateFrom)) {
    conditions.push(gte(vehicleRecords.createdAt, new Date(`${params.dateFrom}T00:00:00.000Z`)));
  }
  if (params.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(params.dateTo)) {
    conditions.push(lte(vehicleRecords.createdAt, new Date(`${params.dateTo}T23:59:59.999Z`)));
  }

  return conditions;
}

export async function getDashboardSummary(
  organizationId: string,
  range: '7d' | '14d' | '30d' | 'all' = '14d',
) {
  try {
    const [
      [humanCountRow],
      [vehicleCountRow],
      [reportCountRow],
      [humanImgCountRow],
      [vehicleImgCountRow],
      [linkedVehicleCountRow],
      [auditCountRow],
      humanStatusRows,
      vehicleStatusRows,
      vehicleTypeRows,
      auditActionRows,
    ] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(humanRecords)
        .where(eq(humanRecords.organizationId, organizationId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(vehicleRecords)
        .where(eq(vehicleRecords.organizationId, organizationId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(reports)
        .where(eq(reports.organizationId, organizationId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(humanRecordImages)
        .where(eq(humanRecordImages.organizationId, organizationId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(vehicleRecordImages)
        .where(eq(vehicleRecordImages.organizationId, organizationId)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(vehicleRecords)
        .where(
          and(
            eq(vehicleRecords.organizationId, organizationId),
            sql`${vehicleRecords.associatedHumanRecordId} IS NOT NULL`,
          ),
        ),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(auditLogs)
        .where(eq(auditLogs.organizationId, organizationId)),
      db
        .select({
          status: humanRecords.verificationStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(humanRecords)
        .where(eq(humanRecords.organizationId, organizationId))
        .groupBy(humanRecords.verificationStatus),
      db
        .select({
          status: vehicleRecords.verificationStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(vehicleRecords)
        .where(eq(vehicleRecords.organizationId, organizationId))
        .groupBy(vehicleRecords.verificationStatus),
      db
        .select({
          name: sql<string>`COALESCE(NULLIF(TRIM(${vehicleRecords.vehicleType}), ''), 'Unspecified')`,
          count: sql<number>`count(*)::int`,
        })
        .from(vehicleRecords)
        .where(eq(vehicleRecords.organizationId, organizationId))
        .groupBy(sql`COALESCE(NULLIF(TRIM(${vehicleRecords.vehicleType}), ''), 'Unspecified')`)
        .orderBy(sql`count(*) DESC`)
        .limit(6),
      db
        .select({
          name: auditLogs.action,
          count: sql<number>`count(*)::int`,
        })
        .from(auditLogs)
        .where(eq(auditLogs.organizationId, organizationId))
        .groupBy(auditLogs.action)
        .orderBy(sql`count(*) DESC`)
        .limit(6),
    ]);

    const statusOrder = ['Verified', 'Pending Review', 'Unverified', 'Archived'];
    const humanStatusMap = new Map<string, number>();
    const vehicleStatusMap = new Map<string, number>();
    for (const row of humanStatusRows) {
      humanStatusMap.set(row.status, (humanStatusMap.get(row.status) ?? 0) + (row.count ?? 0));
    }
    for (const row of vehicleStatusRows) {
      vehicleStatusMap.set(row.status, (vehicleStatusMap.get(row.status) ?? 0) + (row.count ?? 0));
    }

    const statusBreakdown = statusOrder.map((name) => {
      const humanCount = humanStatusMap.get(name) ?? 0;
      const vehicleCount = vehicleStatusMap.get(name) ?? 0;
      return { name, count: humanCount + vehicleCount, humanCount, vehicleCount };
    });

    // Real time-series activity grouped by UTC day
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const daysCount = range === '7d' ? 7 : range === '30d' ? 30 : 14;
    const rangeStart =
      range === 'all'
        ? null
        : new Date(todayUtc.getTime() - (daysCount - 1) * 24 * 60 * 60 * 1000);

    const [hSeriesRows, vSeriesRows, rSeriesRows, aSeriesRows] = await Promise.all([
      db
        .select({
          day: sql<string>`TO_CHAR(${humanRecords.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(humanRecords)
        .where(
          rangeStart
            ? and(eq(humanRecords.organizationId, organizationId), gte(humanRecords.createdAt, rangeStart))
            : eq(humanRecords.organizationId, organizationId),
        )
        .groupBy(sql`TO_CHAR(${humanRecords.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`),
      db
        .select({
          day: sql<string>`TO_CHAR(${vehicleRecords.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(vehicleRecords)
        .where(
          rangeStart
            ? and(eq(vehicleRecords.organizationId, organizationId), gte(vehicleRecords.createdAt, rangeStart))
            : eq(vehicleRecords.organizationId, organizationId),
        )
        .groupBy(sql`TO_CHAR(${vehicleRecords.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`),
      db
        .select({
          day: sql<string>`TO_CHAR(${reports.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(reports)
        .where(
          rangeStart
            ? and(eq(reports.organizationId, organizationId), gte(reports.createdAt, rangeStart))
            : eq(reports.organizationId, organizationId),
        )
        .groupBy(sql`TO_CHAR(${reports.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`),
      db
        .select({
          day: sql<string>`TO_CHAR(${auditLogs.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`,
          count: sql<number>`count(*)::int`,
        })
        .from(auditLogs)
        .where(
          rangeStart
            ? and(eq(auditLogs.organizationId, organizationId), gte(auditLogs.createdAt, rangeStart))
            : eq(auditLogs.organizationId, organizationId),
        )
        .groupBy(sql`TO_CHAR(${auditLogs.createdAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD')`),
    ]);

    const dayBuckets = new Map<string, { humans: number; vehicles: number; reports: number; audits: number }>();
    const ensureBucket = (day: string) => {
      let b = dayBuckets.get(day);
      if (!b) {
        b = { humans: 0, vehicles: 0, reports: 0, audits: 0 };
        dayBuckets.set(day, b);
      }
      return b;
    };

    if (rangeStart) {
      for (let i = 0; i < daysCount; i += 1) {
        const d = new Date(rangeStart.getTime() + i * 24 * 60 * 60 * 1000);
        ensureBucket(d.toISOString().slice(0, 10));
      }
    } else {
      const allDays = [
        ...hSeriesRows.map((r) => r.day),
        ...vSeriesRows.map((r) => r.day),
        ...rSeriesRows.map((r) => r.day),
        ...aSeriesRows.map((r) => r.day),
      ].filter(Boolean);
      if (allDays.length === 0) {
        for (let i = 6; i >= 0; i -= 1) {
          const d = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
          ensureBucket(d.toISOString().slice(0, 10));
        }
      } else {
        allDays.sort();
        const startD = new Date(`${allDays[0]}T00:00:00.000Z`);
        const spanDays = Math.min(
          90,
          Math.max(6, Math.round((todayUtc.getTime() - startD.getTime()) / (24 * 60 * 60 * 1000))),
        );
        for (let i = spanDays; i >= 0; i -= 1) {
          const d = new Date(todayUtc.getTime() - i * 24 * 60 * 60 * 1000);
          ensureBucket(d.toISOString().slice(0, 10));
        }
      }
    }

    for (const r of hSeriesRows) {
      if (r.day && dayBuckets.has(r.day)) dayBuckets.get(r.day)!.humans += r.count ?? 0;
    }
    for (const r of vSeriesRows) {
      if (r.day && dayBuckets.has(r.day)) dayBuckets.get(r.day)!.vehicles += r.count ?? 0;
    }
    for (const r of rSeriesRows) {
      if (r.day && dayBuckets.has(r.day)) dayBuckets.get(r.day)!.reports += r.count ?? 0;
    }
    for (const r of aSeriesRows) {
      if (r.day && dayBuckets.has(r.day)) dayBuckets.get(r.day)!.audits += r.count ?? 0;
    }

    const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const activitySeries = Array.from(dayBuckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => {
        const [, mm, dd] = date.split('-');
        const label = `${monthShort[Number(mm) - 1] ?? mm} ${Number(dd)}`;
        return { date, label, ...counts };
      });

    const [recentHumansRaw, recentVehiclesRaw, recentReportsRaw, recentAuditLogsRaw] =
      await Promise.all([
        db
          .select()
          .from(humanRecords)
          .where(eq(humanRecords.organizationId, organizationId))
          .orderBy(desc(humanRecords.createdAt))
          .limit(5),
        db
          .select()
          .from(vehicleRecords)
          .where(eq(vehicleRecords.organizationId, organizationId))
          .orderBy(desc(vehicleRecords.createdAt))
          .limit(5),
        db
          .select()
          .from(reports)
          .where(eq(reports.organizationId, organizationId))
          .orderBy(desc(reports.createdAt))
          .limit(5),
        db
          .select({
            id: auditLogs.id,
            actorEmail: auditLogs.actorEmail,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            entityId: auditLogs.entityId,
            entityCode: auditLogs.entityCode,
            details: auditLogs.details,
            createdAt: auditLogs.createdAt,
          })
          .from(auditLogs)
          .where(eq(auditLogs.organizationId, organizationId))
          .orderBy(desc(auditLogs.createdAt))
          .limit(12),
      ]);

    const [hImgs, vImgs] = await Promise.all([
      getHumanImageSummaries(
        organizationId,
        recentHumansRaw.map((h) => h.id),
      ),
      getVehicleImageSummaries(
        organizationId,
        recentVehiclesRaw.map((v) => v.id),
      ),
    ]);

    const totalHumans = humanCountRow?.count ?? 0;
    const totalVehicles = vehicleCountRow?.count ?? 0;
    const totalReports = reportCountRow?.count ?? 0;

    return {
      range,
      stats: {
        totalHumans,
        totalVehicles,
        totalCombined: totalHumans + totalVehicles,
        totalReports,
        verifiedRecords: (humanStatusMap.get('Verified') ?? 0) + (vehicleStatusMap.get('Verified') ?? 0),
        pendingRecords:
          (humanStatusMap.get('Pending Review') ?? 0) + (vehicleStatusMap.get('Pending Review') ?? 0),
        unverifiedRecords:
          (humanStatusMap.get('Unverified') ?? 0) + (vehicleStatusMap.get('Unverified') ?? 0),
        archivedRecords:
          (humanStatusMap.get('Archived') ?? 0) + (vehicleStatusMap.get('Archived') ?? 0),
        totalImages: (humanImgCountRow?.count ?? 0) + (vehicleImgCountRow?.count ?? 0),
        linkedVehicles: linkedVehicleCountRow?.count ?? 0,
        totalAuditLogs: auditCountRow?.count ?? 0,
      },
      activitySeries,
      statusBreakdown,
      vehicleTypeBreakdown: vehicleTypeRows.map((r) => ({ name: r.name, count: r.count ?? 0 })),
      auditActionBreakdown: auditActionRows.map((r) => ({ name: r.name, count: r.count ?? 0 })),
      recentHumans: recentHumansRaw.map((h) => ({
        ...h,
        primaryImageId: hImgs.get(h.id)?.primaryImageId ?? null,
        imageCount: hImgs.get(h.id)?.count ?? 0,
      })),
      recentVehicles: recentVehiclesRaw.map((v) => ({
        ...v,
        primaryImageId: vImgs.get(v.id)?.primaryImageId ?? null,
        imageCount: vImgs.get(v.id)?.count ?? 0,
      })),
      recentReports: recentReportsRaw,
      recentAuditLogs: recentAuditLogsRaw,
      serverTimestamp: new Date().toISOString(),
    };
  } catch (error) {
    throw dbError('Failed to fetch dashboard summary', error);
  }
}

export async function resolveReportRecords(
  organizationId: string,
  reportType: 'all' | 'human' | 'vehicle' | 'custom',
  filters: ReportFilters,
  selectedHumanIds: string[],
  selectedVehicleIds: string[],
  includeImageMeta = true,
) {
  try {
    const effectiveType =
      reportType === 'all' && filters.recordType && filters.recordType !== 'all'
        ? filters.recordType
        : reportType;

    const wantsHumans =
      effectiveType === 'all' ||
      effectiveType === 'human' ||
      (effectiveType === 'custom' && selectedHumanIds.length > 0);

    const wantsVehicles =
      effectiveType === 'all' ||
      effectiveType === 'vehicle' ||
      (effectiveType === 'custom' && selectedVehicleIds.length > 0);

    let matchedHumans: Array<typeof humanRecords.$inferSelect> = [];
    let matchedVehicles: Array<typeof vehicleRecords.$inferSelect> = [];

    if (wantsHumans) {
      if (effectiveType === 'custom') {
        matchedHumans = await db
          .select()
          .from(humanRecords)
          .where(
            and(
              eq(humanRecords.organizationId, organizationId),
              inArray(humanRecords.id, selectedHumanIds),
            ),
          )
          .orderBy(desc(humanRecords.createdAt));
      } else {
        const hasVehicleOnlyFilter = Boolean(
          filters.vehicleManufacturer ||
            filters.vehicleMake ||
            filters.vehicleModel ||
            filters.vehicleRegistrationNumber ||
            filters.vehicleColour,
        );
        if (effectiveType === 'human' || !hasVehicleOnlyFilter) {
          const hConds = buildHumanFilterConditions(organizationId, {
            name: filters.humanName,
            recordCode: filters.humanRecordCode,
            verificationStatus: filters.verificationStatus,
            dateAdded: filters.dateAdded,
            dateFrom: filters.dateFrom,
            dateTo: filters.dateTo,
          });
          matchedHumans = await db
            .select()
            .from(humanRecords)
            .where(and(...hConds))
            .orderBy(desc(humanRecords.createdAt))
            .limit(500);
        }
      }
    }

    if (wantsVehicles) {
      if (effectiveType === 'custom') {
        matchedVehicles = await db
          .select()
          .from(vehicleRecords)
          .where(
            and(
              eq(vehicleRecords.organizationId, organizationId),
              inArray(vehicleRecords.id, selectedVehicleIds),
            ),
          )
          .orderBy(desc(vehicleRecords.createdAt));
      } else {
        const hasHumanOnlyFilter = Boolean(filters.humanName || filters.humanRecordCode);
        if (effectiveType === 'vehicle' || !hasHumanOnlyFilter) {
          const vConds = buildVehicleFilterConditions(organizationId, {
            manufacturer: filters.vehicleManufacturer,
            make: filters.vehicleMake,
            model: filters.vehicleModel,
            registrationNumber: filters.vehicleRegistrationNumber,
            colour: filters.vehicleColour,
            verificationStatus: filters.verificationStatus,
            dateAdded: filters.dateAdded,
            dateFrom: filters.dateFrom,
            dateTo: filters.dateTo,
          });
          matchedVehicles = await db
            .select()
            .from(vehicleRecords)
            .where(and(...vConds))
            .orderBy(desc(vehicleRecords.createdAt))
            .limit(500);
        }
      }
    }

    if (!includeImageMeta) {
      return { humans: matchedHumans, vehicles: matchedVehicles };
    }

    const humanIds = matchedHumans.map((h) => h.id);
    const vehicleIds = matchedVehicles.map((v) => v.id);

    const [hImages, vImages] = await Promise.all([
      humanIds.length
        ? db
            .select({
              id: humanRecordImages.id,
              recordId: humanRecordImages.humanRecordId,
              imageType: humanRecordImages.imageType,
              fileName: humanRecordImages.fileName,
              mimeType: humanRecordImages.mimeType,
              fileSize: humanRecordImages.fileSize,
              isPrimary: humanRecordImages.isPrimary,
              createdAt: humanRecordImages.createdAt,
            })
            .from(humanRecordImages)
            .where(
              and(
                eq(humanRecordImages.organizationId, organizationId),
                inArray(humanRecordImages.humanRecordId, humanIds),
              ),
            )
            .orderBy(desc(humanRecordImages.isPrimary), asc(humanRecordImages.createdAt))
        : Promise.resolve([]),
      vehicleIds.length
        ? db
            .select({
              id: vehicleRecordImages.id,
              recordId: vehicleRecordImages.vehicleRecordId,
              imageType: vehicleRecordImages.imageType,
              fileName: vehicleRecordImages.fileName,
              mimeType: vehicleRecordImages.mimeType,
              fileSize: vehicleRecordImages.fileSize,
              createdAt: vehicleRecordImages.createdAt,
            })
            .from(vehicleRecordImages)
            .where(
              and(
                eq(vehicleRecordImages.organizationId, organizationId),
                inArray(vehicleRecordImages.vehicleRecordId, vehicleIds),
              ),
            )
            .orderBy(asc(vehicleRecordImages.createdAt))
        : Promise.resolve([]),
    ]);

    const hImgMap = new Map<string, typeof hImages>();
    for (const img of hImages) {
      const list = hImgMap.get(img.recordId) ?? [];
      list.push(img);
      hImgMap.set(img.recordId, list);
    }
    const vImgMap = new Map<string, typeof vImages>();
    for (const img of vImages) {
      const list = vImgMap.get(img.recordId) ?? [];
      list.push(img);
      vImgMap.set(img.recordId, list);
    }

    return {
      humans: matchedHumans.map((h) => ({
        ...h,
        images: hImgMap.get(h.id) ?? [],
        primaryImageId: hImgMap.get(h.id)?.[0]?.id ?? null,
      })),
      vehicles: matchedVehicles.map((v) => ({
        ...v,
        images: vImgMap.get(v.id) ?? [],
        primaryImageId:
          vImgMap.get(v.id)?.find((i) => i.imageType === 'Front View')?.id ??
          vImgMap.get(v.id)?.[0]?.id ??
          null,
      })),
    };
  } catch (error) {
    throw dbError('Failed to resolve report records', error);
  }
}
