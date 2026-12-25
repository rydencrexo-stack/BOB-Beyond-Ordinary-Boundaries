// server.ts
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import dotenv from 'dotenv';
import multer from 'multer';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';

import { db } from './src/db/index.ts';
import {
  auditLogs,
  humanRecordImages,
  humanRecords,
  organizationMembers,
  organizations,
  reports,
  users,
  vehicleRecordImages,
  vehicleRecords,
} from './src/db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  buildHumanFilterConditions,
  buildVehicleFilterConditions,
  getDashboardSummary,
  getHumanImageSummaries,
  getVehicleImageSummaries,
  resolveReportRecords,
  writeAuditLog,
} from './src/server/queries.ts';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  createReportSchema,
  detectImageMimeFromBytes,
  generateRecordCode,
  generateSlug,
  humanCreateSchema,
  humanUpdateSchema,
  isUuid,
  MAX_IMAGE_SIZE_BYTES,
  reportFiltersSchema,
  roleEnum,
  sanitizeFileName,
  vehicleCreateSchema,
  vehicleUpdateSchema,
} from './src/server/validation.ts';
import type { ReportFilters, SearchResultItem } from './src/types/index.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers (do not set X-Frame-Options because AI Studio runs in an iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '2mb' }));

// Multer memory storage with strict limits
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 12,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, and WebP images are permitted.'));
      return;
    }
    cb(null, true);
  },
});

const handleUpload =
  (fieldName: string, multiple: boolean) =>
  (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const middleware = multiple ? upload.array(fieldName, 12) : upload.single(fieldName);
    middleware(req, res, (err: unknown) => {
      if (err) {
        if (err instanceof multer.MulterError) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            res.status(400).json({ error: 'Each image must be 5 MB or smaller.' });
            return;
          }
          res.status(400).json({ error: 'Upload limit exceeded.' });
          return;
        }
        const message = err instanceof Error ? err.message : 'Invalid file upload.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  };

function formatZodError(error: z.ZodError): string {
  const first = error.issues[0];
  if (!first) return 'Invalid input data.';
  return first.path.length ? `${first.path.join('.')}: ${first.message}` : first.message;
}

// ---------- Health Check (no secrets, no DB probe) ----------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'bob' });
});

// ---------- Session & Workspace Routes ----------
app.get('/api/me', requireAuth, (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  res.json({
    user: ctx.user,
    organization: ctx.organization,
    organizations: ctx.organizations,
    role: ctx.role,
  });
});

app.post('/api/workspaces/switch', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ organizationId: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid workspace ID required.' });
    return;
  }

  const ctx = req.ctx!;
  const isMember = ctx.organizations.some((o) => o.id === parsed.data.organizationId);
  if (!isMember) {
    res.status(403).json({ error: 'You are not a member of that workspace.' });
    return;
  }

  try {
    await db
      .update(users)
      .set({ activeOrganizationId: parsed.data.organizationId, updatedAt: new Date() })
      .where(eq(users.id, ctx.user.id));
    res.json({ ok: true });
  } catch (error) {
    console.error('Switch workspace failed:', error);
    res.status(500).json({ error: 'Failed to switch workspace.' });
  }
});

app.post('/api/workspaces', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(120),
      description: z.string().trim().max(500).optional().nullable(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const ctx = req.ctx!;
  try {
    const [org] = await db
      .insert(organizations)
      .values({
        name: parsed.data.name,
        slug: generateSlug(parsed.data.name),
        description: parsed.data.description || null,
      })
      .returning();

    await db.insert(organizationMembers).values({
      organizationId: org.id,
      userId: ctx.user.id,
      email: ctx.user.email,
      role: 'owner',
    });

    await db
      .update(users)
      .set({ activeOrganizationId: org.id, updatedAt: new Date() })
      .where(eq(users.id, ctx.user.id));

    await writeAuditLog({
      organizationId: org.id,
      actorId: ctx.user.id,
      actorEmail: ctx.user.email,
      action: 'created',
      entityType: 'organization',
      entityId: org.id,
      details: `Created workspace "${org.name}"`,
    });

    res.status(201).json({ organization: { ...org, role: 'owner' } });
  } catch (error) {
    console.error('Create workspace failed:', error);
    res.status(500).json({ error: 'Failed to create workspace.' });
  }
});

app.patch(
  '/api/workspaces/current',
  requireAuth,
  requireRole(['owner']),
  async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        name: z.string().trim().min(2).max(120),
        description: z.string().trim().max(500).optional().nullable(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [updated] = await db
        .update(organizations)
        .set({
          name: parsed.data.name,
          description: parsed.data.description || null,
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, ctx.organization.id))
        .returning();

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'updated',
        entityType: 'organization',
        entityId: updated.id,
        details: `Updated workspace name to "${updated.name}"`,
      });

      res.json({ organization: { ...updated, role: ctx.role } });
    } catch (error) {
      console.error('Update workspace failed:', error);
      res.status(500).json({ error: 'Failed to update workspace.' });
    }
  },
);

app.get('/api/workspaces/members', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  try {
    const rows = await db
      .select({
        id: organizationMembers.id,
        organizationId: organizationMembers.organizationId,
        userId: organizationMembers.userId,
        email: organizationMembers.email,
        role: organizationMembers.role,
        displayName: users.displayName,
        createdAt: organizationMembers.createdAt,
      })
      .from(organizationMembers)
      .leftJoin(users, eq(organizationMembers.userId, users.id))
      .where(eq(organizationMembers.organizationId, ctx.organization.id))
      .orderBy(asc(organizationMembers.createdAt));

    res.json({ members: rows });
  } catch (error) {
    console.error('Fetch members failed:', error);
    res.status(500).json({ error: 'Failed to load workspace members.' });
  }
});

app.post(
  '/api/workspaces/members',
  requireAuth,
  requireRole(['owner']),
  async (req: AuthRequest, res) => {
    const parsed = z
      .object({
        email: z.string().trim().email().max(200),
        role: roleEnum,
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    const email = parsed.data.email.toLowerCase();
    try {
      const [existingUser] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      const [member] = await db
        .insert(organizationMembers)
        .values({
          organizationId: ctx.organization.id,
          userId: existingUser?.id ?? null,
          email,
          role: parsed.data.role,
        })
        .onConflictDoUpdate({
          target: [organizationMembers.organizationId, organizationMembers.email],
          set: { role: parsed.data.role, userId: existingUser?.id ?? null },
        })
        .returning();

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'member_updated',
        entityType: 'member',
        entityId: member.id,
        details: `Set ${email} role to ${parsed.data.role}`,
      });

      res.status(201).json({
        member: { ...member, displayName: existingUser?.displayName ?? null },
      });
    } catch (error) {
      console.error('Add member failed:', error);
      res.status(500).json({ error: 'Failed to add workspace member.' });
    }
  },
);

app.delete(
  '/api/workspaces/members/:memberId',
  requireAuth,
  requireRole(['owner']),
  async (req: AuthRequest, res) => {
    const memberId = String(req.params.memberId);
    if (!isUuid(memberId)) {
      res.status(400).json({ error: 'Invalid member ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [target] = await db
        .select()
        .from(organizationMembers)
        .where(
          and(
            eq(organizationMembers.id, memberId),
            eq(organizationMembers.organizationId, ctx.organization.id),
          ),
        )
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'Member not found.' });
        return;
      }

      if (target.userId === ctx.user.id) {
        res.status(400).json({ error: 'You cannot remove yourself from the workspace.' });
        return;
      }

      await db
        .delete(organizationMembers)
        .where(
          and(
            eq(organizationMembers.id, memberId),
            eq(organizationMembers.organizationId, ctx.organization.id),
          ),
        );

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'deleted',
        entityType: 'member',
        entityId: memberId,
        details: `Removed member ${target.email}`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Remove member failed:', error);
      res.status(500).json({ error: 'Failed to remove workspace member.' });
    }
  },
);

app.get('/api/audit-logs', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  try {
    const rows = await db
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
      .where(eq(auditLogs.organizationId, ctx.organization.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(30);
    res.json({ logs: rows });
  } catch (error) {
    console.error('Fetch audit logs failed:', error);
    res.status(500).json({ error: 'Failed to load activity log.' });
  }
});

// ---------- Dashboard ----------
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawRange = typeof req.query.range === 'string' ? req.query.range : '14d';
    const range: '7d' | '14d' | '30d' | 'all' =
      rawRange === '7d' || rawRange === '14d' || rawRange === '30d' || rawRange === 'all'
        ? rawRange
        : '14d';
    const summary = await getDashboardSummary(req.ctx!.organization.id, range);
    res.json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load dashboard.';
    res.status(500).json({ error: message });
  }
});

// ---------- Human Intelligence CRUD ----------
app.get('/api/humans', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
  const sort = String(req.query.sort || 'newest');

  const conditions = buildHumanFilterConditions(ctx.organization.id, {
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    gender: typeof req.query.gender === 'string' ? req.query.gender : undefined,
    nationality: typeof req.query.nationality === 'string' ? req.query.nationality : undefined,
    profession: typeof req.query.profession === 'string' ? req.query.profession : undefined,
    verificationStatus:
      typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : undefined,
    dateAdded: typeof req.query.dateAdded === 'string' ? req.query.dateAdded : undefined,
  });

  const orderBy =
    sort === 'name_asc'
      ? asc(humanRecords.fullName)
      : sort === 'name_desc'
        ? desc(humanRecords.fullName)
        : sort === 'oldest'
          ? asc(humanRecords.createdAt)
          : sort === 'updated'
            ? desc(humanRecords.updatedAt)
            : desc(humanRecords.createdAt);

  try {
    const [[countRow], rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(humanRecords)
        .where(and(...conditions)),
      db
        .select()
        .from(humanRecords)
        .where(and(...conditions))
        .orderBy(orderBy)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const imgSummaries = await getHumanImageSummaries(
      ctx.organization.id,
      rows.map((r) => r.id),
    );

    res.json({
      items: rows.map((r) => ({
        ...r,
        primaryImageId: imgSummaries.get(r.id)?.primaryImageId ?? null,
        imageCount: imgSummaries.get(r.id)?.count ?? 0,
      })),
      total: countRow?.count ?? 0,
      page,
      pageSize,
    });
  } catch (error) {
    console.error('List humans failed:', error);
    res.status(500).json({ error: 'Failed to retrieve human records.' });
  }
});

app.get('/api/humans/options', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  try {
    const rows = await db
      .select({
        id: humanRecords.id,
        recordCode: humanRecords.recordCode,
        fullName: humanRecords.fullName,
      })
      .from(humanRecords)
      .where(eq(humanRecords.organizationId, ctx.organization.id))
      .orderBy(asc(humanRecords.fullName))
      .limit(500);
    res.json({ options: rows });
  } catch (error) {
    console.error('List human options failed:', error);
    res.status(500).json({ error: 'Failed to load human options.' });
  }
});

app.get('/api/humans/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  if (!isUuid(id)) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }

  const ctx = req.ctx!;
  try {
    const [record] = await db
      .select()
      .from(humanRecords)
      .where(and(eq(humanRecords.id, id), eq(humanRecords.organizationId, ctx.organization.id)))
      .limit(1);

    if (!record) {
      res.status(404).json({ error: 'Human record not found.' });
      return;
    }

    const [images, associatedVehicles] = await Promise.all([
      db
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
            eq(humanRecordImages.humanRecordId, id),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .orderBy(desc(humanRecordImages.isPrimary), asc(humanRecordImages.createdAt)),
      db
        .select({
          id: vehicleRecords.id,
          recordCode: vehicleRecords.recordCode,
          manufacturer: vehicleRecords.manufacturer,
          make: vehicleRecords.make,
          model: vehicleRecords.model,
          registrationNumber: vehicleRecords.registrationNumber,
          colour: vehicleRecords.colour,
          verificationStatus: vehicleRecords.verificationStatus,
        })
        .from(vehicleRecords)
        .where(
          and(
            eq(vehicleRecords.associatedHumanRecordId, id),
            eq(vehicleRecords.organizationId, ctx.organization.id),
          ),
        )
        .orderBy(desc(vehicleRecords.createdAt)),
    ]);

    res.json({
      record: {
        ...record,
        images,
        primaryImageId: images[0]?.id ?? null,
        imageCount: images.length,
        associatedVehicles,
      },
    });
  } catch (error) {
    console.error('Get human record failed:', error);
    res.status(500).json({ error: 'Failed to retrieve human record.' });
  }
});

app.post(
  '/api/humans',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const parsed = humanCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    try {
      let recordCode = generateRecordCode('HUM');
      // Guarantee uniqueness in org
      const existing = await db
        .select({ id: humanRecords.id })
        .from(humanRecords)
        .where(
          and(
            eq(humanRecords.organizationId, ctx.organization.id),
            eq(humanRecords.recordCode, recordCode),
          ),
        )
        .limit(1);
      if (existing.length > 0) {
        recordCode = generateRecordCode('HUM');
      }

      const [created] = await db
        .insert(humanRecords)
        .values({
          ...parsed.data,
          organizationId: ctx.organization.id,
          recordCode,
          createdBy: ctx.user.id,
          createdByEmail: ctx.user.email,
        })
        .returning();

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'created',
        entityType: 'human',
        entityId: created.id,
        entityCode: created.recordCode,
        details: `Created human record "${created.fullName}"`,
      });

      res.status(201).json({ record: { ...created, images: [], imageCount: 0 } });
    } catch (error) {
      console.error('Create human record failed:', error);
      res.status(500).json({ error: 'Failed to create human record.' });
    }
  },
);

app.patch(
  '/api/humans/:id',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const parsed = humanUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [updated] = await db
        .update(humanRecords)
        .set({
          ...parsed.data,
          updatedAt: new Date(),
        })
        .where(and(eq(humanRecords.id, id), eq(humanRecords.organizationId, ctx.organization.id)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Human record not found.' });
        return;
      }

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'updated',
        entityType: 'human',
        entityId: updated.id,
        entityCode: updated.recordCode,
        details: `Updated human record "${updated.fullName}"`,
      });

      res.json({ record: updated });
    } catch (error) {
      console.error('Update human record failed:', error);
      res.status(500).json({ error: 'Failed to update human record.' });
    }
  },
);

app.delete(
  '/api/humans/:id',
  requireAuth,
  requireRole(['owner', 'investigator']),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [deleted] = await db
        .delete(humanRecords)
        .where(and(eq(humanRecords.id, id), eq(humanRecords.organizationId, ctx.organization.id)))
        .returning({
          id: humanRecords.id,
          recordCode: humanRecords.recordCode,
          fullName: humanRecords.fullName,
        });

      if (!deleted) {
        res.status(404).json({ error: 'Human record not found.' });
        return;
      }

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'deleted',
        entityType: 'human',
        entityId: deleted.id,
        entityCode: deleted.recordCode,
        details: `Deleted human record "${deleted.fullName}" and associated images`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Delete human record failed:', error);
      res.status(500).json({ error: 'Failed to delete human record.' });
    }
  },
);

// Human images upload / set-primary / replace / delete
app.post(
  '/api/humans/:id/images',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  handleUpload('images', true),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'No images uploaded.' });
      return;
    }

    const ctx = req.ctx!;
    const imageType =
      req.body?.imageType === 'Profile' ? 'Profile' : 'Gallery';
    const markFirstPrimary =
      req.body?.isPrimary === 'true' || imageType === 'Profile';

    try {
      const [record] = await db
        .select({ id: humanRecords.id })
        .from(humanRecords)
        .where(and(eq(humanRecords.id, id), eq(humanRecords.organizationId, ctx.organization.id)))
        .limit(1);

      if (!record) {
        res.status(404).json({ error: 'Human record not found.' });
        return;
      }

      // Check magic bytes on every file
      const validated = files.map((file) => {
        const detectedMime = detectImageMimeFromBytes(file.buffer);
        if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
          throw new Error(`Invalid image file: ${sanitizeFileName(file.originalname)}`);
        }
        return {
          fileName: sanitizeFileName(file.originalname),
          mimeType: detectedMime,
          fileSize: file.buffer.length,
          dataBase64: file.buffer.toString('base64'),
        };
      });

      const existingCount = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(humanRecordImages)
        .where(
          and(
            eq(humanRecordImages.humanRecordId, id),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        );

      const hasExisting = (existingCount[0]?.count ?? 0) > 0;

      if (markFirstPrimary) {
        await db
          .update(humanRecordImages)
          .set({ isPrimary: false })
          .where(
            and(
              eq(humanRecordImages.humanRecordId, id),
              eq(humanRecordImages.organizationId, ctx.organization.id),
            ),
          );
      }

      const inserted = await db
        .insert(humanRecordImages)
        .values(
          validated.map((v, idx) => ({
            organizationId: ctx.organization.id,
            humanRecordId: id,
            imageType: idx === 0 && markFirstPrimary ? 'Profile' : imageType,
            fileName: v.fileName,
            mimeType: v.mimeType,
            fileSize: v.fileSize,
            isPrimary: idx === 0 && (markFirstPrimary || !hasExisting),
            dataBase64: v.dataBase64,
          })),
        )
        .returning({
          id: humanRecordImages.id,
          recordId: humanRecordImages.humanRecordId,
          imageType: humanRecordImages.imageType,
          fileName: humanRecordImages.fileName,
          mimeType: humanRecordImages.mimeType,
          fileSize: humanRecordImages.fileSize,
          isPrimary: humanRecordImages.isPrimary,
          createdAt: humanRecordImages.createdAt,
        });

      await db
        .update(humanRecords)
        .set({ updatedAt: new Date() })
        .where(and(eq(humanRecords.id, id), eq(humanRecords.organizationId, ctx.organization.id)));

      res.status(201).json({ images: inserted });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to upload images.';
      res.status(msg.startsWith('Invalid image file') ? 400 : 500).json({ error: msg });
    }
  },
);

app.put(
  '/api/humans/:recordId/images/:imageId',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  handleUpload('image', false),
  async (req: AuthRequest, res) => {
    const recordId = String(req.params.recordId);
    const imageId = String(req.params.imageId);
    if (!isUuid(recordId) || !isUuid(imageId)) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Replacement image is required.' });
      return;
    }

    const detectedMime = detectImageMimeFromBytes(file.buffer);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Invalid image file format.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [updated] = await db
        .update(humanRecordImages)
        .set({
          fileName: sanitizeFileName(file.originalname),
          mimeType: detectedMime,
          fileSize: file.buffer.length,
          dataBase64: file.buffer.toString('base64'),
        })
        .where(
          and(
            eq(humanRecordImages.id, imageId),
            eq(humanRecordImages.humanRecordId, recordId),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .returning({
          id: humanRecordImages.id,
          recordId: humanRecordImages.humanRecordId,
          imageType: humanRecordImages.imageType,
          fileName: humanRecordImages.fileName,
          mimeType: humanRecordImages.mimeType,
          fileSize: humanRecordImages.fileSize,
          isPrimary: humanRecordImages.isPrimary,
          createdAt: humanRecordImages.createdAt,
        });

      if (!updated) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }

      res.json({ image: updated });
    } catch (error) {
      console.error('Replace human image failed:', error);
      res.status(500).json({ error: 'Failed to replace image.' });
    }
  },
);

app.patch(
  '/api/humans/:recordId/images/:imageId/primary',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const recordId = String(req.params.recordId);
    const imageId = String(req.params.imageId);
    if (!isUuid(recordId) || !isUuid(imageId)) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [target] = await db
        .select({ id: humanRecordImages.id })
        .from(humanRecordImages)
        .where(
          and(
            eq(humanRecordImages.id, imageId),
            eq(humanRecordImages.humanRecordId, recordId),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .limit(1);

      if (!target) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }

      await db
        .update(humanRecordImages)
        .set({ isPrimary: false, imageType: 'Gallery' })
        .where(
          and(
            eq(humanRecordImages.humanRecordId, recordId),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        );

      await db
        .update(humanRecordImages)
        .set({ isPrimary: true, imageType: 'Profile' })
        .where(
          and(
            eq(humanRecordImages.id, imageId),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        );

      res.json({ ok: true });
    } catch (error) {
      console.error('Set primary image failed:', error);
      res.status(500).json({ error: 'Failed to update primary photograph.' });
    }
  },
);

app.delete(
  '/api/humans/:recordId/images/:imageId',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const recordId = String(req.params.recordId);
    const imageId = String(req.params.imageId);
    if (!isUuid(recordId) || !isUuid(imageId)) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [deleted] = await db
        .delete(humanRecordImages)
        .where(
          and(
            eq(humanRecordImages.id, imageId),
            eq(humanRecordImages.humanRecordId, recordId),
            eq(humanRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .returning({ id: humanRecordImages.id, isPrimary: humanRecordImages.isPrimary });

      if (!deleted) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }

      if (deleted.isPrimary) {
        const [nextImg] = await db
          .select({ id: humanRecordImages.id })
          .from(humanRecordImages)
          .where(
            and(
              eq(humanRecordImages.humanRecordId, recordId),
              eq(humanRecordImages.organizationId, ctx.organization.id),
            ),
          )
          .orderBy(asc(humanRecordImages.createdAt))
          .limit(1);
        if (nextImg) {
          await db
            .update(humanRecordImages)
            .set({ isPrimary: true })
            .where(eq(humanRecordImages.id, nextImg.id));
        }
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('Delete human image failed:', error);
      res.status(500).json({ error: 'Failed to delete image.' });
    }
  },
);

// ---------- Vehicle Intelligence CRUD ----------
app.get('/api/vehicles', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
  const sort = String(req.query.sort || 'newest');

  const conditions = buildVehicleFilterConditions(ctx.organization.id, {
    q: typeof req.query.q === 'string' ? req.query.q : undefined,
    manufacturer: typeof req.query.manufacturer === 'string' ? req.query.manufacturer : undefined,
    make: typeof req.query.make === 'string' ? req.query.make : undefined,
    model: typeof req.query.model === 'string' ? req.query.model : undefined,
    manufacturingYear:
      req.query.manufacturingYear && !Number.isNaN(Number(req.query.manufacturingYear))
        ? Number(req.query.manufacturingYear)
        : undefined,
    colour: typeof req.query.colour === 'string' ? req.query.colour : undefined,
    vehicleType: typeof req.query.vehicleType === 'string' ? req.query.vehicleType : undefined,
    registrationState:
      typeof req.query.registrationState === 'string' ? req.query.registrationState : undefined,
    verificationStatus:
      typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : undefined,
    dateAdded: typeof req.query.dateAdded === 'string' ? req.query.dateAdded : undefined,
  });

  const orderBy =
    sort === 'name_asc'
      ? asc(vehicleRecords.make)
      : sort === 'name_desc'
        ? desc(vehicleRecords.make)
        : sort === 'oldest'
          ? asc(vehicleRecords.createdAt)
          : sort === 'year_desc'
            ? desc(vehicleRecords.manufacturingYear)
            : sort === 'updated'
              ? desc(vehicleRecords.updatedAt)
              : desc(vehicleRecords.createdAt);

  try {
    const [[countRow], rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(vehicleRecords)
        .where(and(...conditions)),
      db
        .select()
        .from(vehicleRecords)
        .where(and(...conditions))
        .orderBy(orderBy)
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const imgSummaries = await getVehicleImageSummaries(
      ctx.organization.id,
      rows.map((r) => r.id),
    );

    res.json({
      items: rows.map((r) => ({
        ...r,
        primaryImageId: imgSummaries.get(r.id)?.primaryImageId ?? null,
        imageCount: imgSummaries.get(r.id)?.count ?? 0,
      })),
      total: countRow?.count ?? 0,
      page,
      pageSize,
    });
  } catch (error) {
    console.error('List vehicles failed:', error);
    res.status(500).json({ error: 'Failed to retrieve vehicle records.' });
  }
});

app.get('/api/vehicles/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  if (!isUuid(id)) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }

  const ctx = req.ctx!;
  try {
    const [record] = await db
      .select()
      .from(vehicleRecords)
      .where(and(eq(vehicleRecords.id, id), eq(vehicleRecords.organizationId, ctx.organization.id)))
      .limit(1);

    if (!record) {
      res.status(404).json({ error: 'Vehicle record not found.' });
      return;
    }

    const [images, linkedHuman] = await Promise.all([
      db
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
            eq(vehicleRecordImages.vehicleRecordId, id),
            eq(vehicleRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .orderBy(asc(vehicleRecordImages.createdAt)),
      record.associatedHumanRecordId
        ? db
            .select({
              id: humanRecords.id,
              recordCode: humanRecords.recordCode,
              fullName: humanRecords.fullName,
            })
            .from(humanRecords)
            .where(
              and(
                eq(humanRecords.id, record.associatedHumanRecordId),
                eq(humanRecords.organizationId, ctx.organization.id),
              ),
            )
            .limit(1)
        : Promise.resolve([]),
    ]);

    res.json({
      record: {
        ...record,
        images,
        primaryImageId:
          images.find((i) => i.imageType === 'Front View')?.id ?? images[0]?.id ?? null,
        imageCount: images.length,
        associatedHuman: linkedHuman[0] ?? null,
      },
    });
  } catch (error) {
    console.error('Get vehicle record failed:', error);
    res.status(500).json({ error: 'Failed to retrieve vehicle record.' });
  }
});

app.post(
  '/api/vehicles',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const parsed = vehicleCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    try {
      // Verify associated human record belongs to same organization
      if (parsed.data.associatedHumanRecordId) {
        const [human] = await db
          .select({ id: humanRecords.id })
          .from(humanRecords)
          .where(
            and(
              eq(humanRecords.id, parsed.data.associatedHumanRecordId),
              eq(humanRecords.organizationId, ctx.organization.id),
            ),
          )
          .limit(1);
        if (!human) {
          res.status(400).json({ error: 'Associated human record was not found in this workspace.' });
          return;
        }
      }

      const recordCode = generateRecordCode('VEH');
      const [created] = await db
        .insert(vehicleRecords)
        .values({
          ...parsed.data,
          organizationId: ctx.organization.id,
          recordCode,
          createdBy: ctx.user.id,
          createdByEmail: ctx.user.email,
        })
        .returning();

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'created',
        entityType: 'vehicle',
        entityId: created.id,
        entityCode: created.recordCode,
        details: `Created vehicle record "${created.make} ${created.model}"`,
      });

      res.status(201).json({ record: { ...created, images: [], imageCount: 0 } });
    } catch (error) {
      console.error('Create vehicle record failed:', error);
      res.status(500).json({ error: 'Failed to create vehicle record.' });
    }
  },
);

app.patch(
  '/api/vehicles/:id',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const parsed = vehicleUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    try {
      if (parsed.data.associatedHumanRecordId) {
        const [human] = await db
          .select({ id: humanRecords.id })
          .from(humanRecords)
          .where(
            and(
              eq(humanRecords.id, parsed.data.associatedHumanRecordId),
              eq(humanRecords.organizationId, ctx.organization.id),
            ),
          )
          .limit(1);
        if (!human) {
          res.status(400).json({ error: 'Associated human record was not found in this workspace.' });
          return;
        }
      }

      const [updated] = await db
        .update(vehicleRecords)
        .set({
          ...parsed.data,
          updatedAt: new Date(),
        })
        .where(and(eq(vehicleRecords.id, id), eq(vehicleRecords.organizationId, ctx.organization.id)))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Vehicle record not found.' });
        return;
      }

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'updated',
        entityType: 'vehicle',
        entityId: updated.id,
        entityCode: updated.recordCode,
        details: `Updated vehicle record "${updated.make} ${updated.model}"`,
      });

      res.json({ record: updated });
    } catch (error) {
      console.error('Update vehicle record failed:', error);
      res.status(500).json({ error: 'Failed to update vehicle record.' });
    }
  },
);

app.delete(
  '/api/vehicles/:id',
  requireAuth,
  requireRole(['owner', 'investigator']),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [deleted] = await db
        .delete(vehicleRecords)
        .where(and(eq(vehicleRecords.id, id), eq(vehicleRecords.organizationId, ctx.organization.id)))
        .returning({
          id: vehicleRecords.id,
          recordCode: vehicleRecords.recordCode,
          make: vehicleRecords.make,
          model: vehicleRecords.model,
        });

      if (!deleted) {
        res.status(404).json({ error: 'Vehicle record not found.' });
        return;
      }

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'deleted',
        entityType: 'vehicle',
        entityId: deleted.id,
        entityCode: deleted.recordCode,
        details: `Deleted vehicle record "${deleted.make} ${deleted.model}" and associated images`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Delete vehicle record failed:', error);
      res.status(500).json({ error: 'Failed to delete vehicle record.' });
    }
  },
);

const VEHICLE_CATEGORY_ALLOWLIST = new Set([
  'Front View',
  'Rear View',
  'Left Side',
  'Right Side',
  'Interior',
  'Registration Plate',
  'Additional Images',
]);

app.post(
  '/api/vehicles/:id/images',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  handleUpload('images', true),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: 'No images uploaded.' });
      return;
    }

    const rawCategory = String(req.body?.imageType || 'Additional Images');
    const imageType = VEHICLE_CATEGORY_ALLOWLIST.has(rawCategory)
      ? rawCategory
      : 'Additional Images';

    const ctx = req.ctx!;
    try {
      const [record] = await db
        .select({ id: vehicleRecords.id })
        .from(vehicleRecords)
        .where(and(eq(vehicleRecords.id, id), eq(vehicleRecords.organizationId, ctx.organization.id)))
        .limit(1);

      if (!record) {
        res.status(404).json({ error: 'Vehicle record not found.' });
        return;
      }

      const validated = files.map((file) => {
        const detectedMime = detectImageMimeFromBytes(file.buffer);
        if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
          throw new Error(`Invalid image file: ${sanitizeFileName(file.originalname)}`);
        }
        return {
          fileName: sanitizeFileName(file.originalname),
          mimeType: detectedMime,
          fileSize: file.buffer.length,
          dataBase64: file.buffer.toString('base64'),
        };
      });

      const inserted = await db
        .insert(vehicleRecordImages)
        .values(
          validated.map((v) => ({
            organizationId: ctx.organization.id,
            vehicleRecordId: id,
            imageType,
            fileName: v.fileName,
            mimeType: v.mimeType,
            fileSize: v.fileSize,
            dataBase64: v.dataBase64,
          })),
        )
        .returning({
          id: vehicleRecordImages.id,
          recordId: vehicleRecordImages.vehicleRecordId,
          imageType: vehicleRecordImages.imageType,
          fileName: vehicleRecordImages.fileName,
          mimeType: vehicleRecordImages.mimeType,
          fileSize: vehicleRecordImages.fileSize,
          createdAt: vehicleRecordImages.createdAt,
        });

      await db
        .update(vehicleRecords)
        .set({ updatedAt: new Date() })
        .where(and(eq(vehicleRecords.id, id), eq(vehicleRecords.organizationId, ctx.organization.id)));

      res.status(201).json({ images: inserted });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to upload images.';
      res.status(msg.startsWith('Invalid image file') ? 400 : 500).json({ error: msg });
    }
  },
);

app.put(
  '/api/vehicles/:recordId/images/:imageId',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  handleUpload('image', false),
  async (req: AuthRequest, res) => {
    const recordId = String(req.params.recordId);
    const imageId = String(req.params.imageId);
    if (!isUuid(recordId) || !isUuid(imageId)) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }

    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Replacement image is required.' });
      return;
    }

    const detectedMime = detectImageMimeFromBytes(file.buffer);
    if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
      res.status(400).json({ error: 'Invalid image file format.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [updated] = await db
        .update(vehicleRecordImages)
        .set({
          fileName: sanitizeFileName(file.originalname),
          mimeType: detectedMime,
          fileSize: file.buffer.length,
          dataBase64: file.buffer.toString('base64'),
        })
        .where(
          and(
            eq(vehicleRecordImages.id, imageId),
            eq(vehicleRecordImages.vehicleRecordId, recordId),
            eq(vehicleRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .returning({
          id: vehicleRecordImages.id,
          recordId: vehicleRecordImages.vehicleRecordId,
          imageType: vehicleRecordImages.imageType,
          fileName: vehicleRecordImages.fileName,
          mimeType: vehicleRecordImages.mimeType,
          fileSize: vehicleRecordImages.fileSize,
          createdAt: vehicleRecordImages.createdAt,
        });

      if (!updated) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }

      res.json({ image: updated });
    } catch (error) {
      console.error('Replace vehicle image failed:', error);
      res.status(500).json({ error: 'Failed to replace image.' });
    }
  },
);

app.delete(
  '/api/vehicles/:recordId/images/:imageId',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const recordId = String(req.params.recordId);
    const imageId = String(req.params.imageId);
    if (!isUuid(recordId) || !isUuid(imageId)) {
      res.status(400).json({ error: 'Invalid ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [deleted] = await db
        .delete(vehicleRecordImages)
        .where(
          and(
            eq(vehicleRecordImages.id, imageId),
            eq(vehicleRecordImages.vehicleRecordId, recordId),
            eq(vehicleRecordImages.organizationId, ctx.organization.id),
          ),
        )
        .returning({ id: vehicleRecordImages.id });

      if (!deleted) {
        res.status(404).json({ error: 'Image not found.' });
        return;
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete vehicle image failed:', error);
      res.status(500).json({ error: 'Failed to delete image.' });
    }
  },
);

// ---------- Private Authenticated Media Delivery ----------
app.get('/api/media/:kind/:imageId', requireAuth, async (req: AuthRequest, res) => {
  const kind = String(req.params.kind);
  const imageId = String(req.params.imageId);
  if ((kind !== 'human' && kind !== 'vehicle') || !isUuid(imageId)) {
    res.status(400).json({ error: 'Invalid media request.' });
    return;
  }

  const ctx = req.ctx!;
  try {
    const [row] =
      kind === 'human'
        ? await db
            .select({
              mimeType: humanRecordImages.mimeType,
              fileName: humanRecordImages.fileName,
              dataBase64: humanRecordImages.dataBase64,
            })
            .from(humanRecordImages)
            .where(
              and(
                eq(humanRecordImages.id, imageId),
                eq(humanRecordImages.organizationId, ctx.organization.id),
              ),
            )
            .limit(1)
        : await db
            .select({
              mimeType: vehicleRecordImages.mimeType,
              fileName: vehicleRecordImages.fileName,
              dataBase64: vehicleRecordImages.dataBase64,
            })
            .from(vehicleRecordImages)
            .where(
              and(
                eq(vehicleRecordImages.id, imageId),
                eq(vehicleRecordImages.organizationId, ctx.organization.id),
              ),
            )
            .limit(1);

    if (!row) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }

    const buffer = Buffer.from(row.dataBase64, 'base64');
    res.setHeader('Content-Type', row.mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${sanitizeFileName(row.fileName)}"`);
    res.send(buffer);
  } catch (error) {
    console.error('Serve private media failed:', error);
    res.status(500).json({ error: 'Failed to load image.' });
  }
});

// ---------- Global Search Database ----------
app.get('/api/search', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  const mode =
    req.query.mode === 'human' || req.query.mode === 'vehicle' ? req.query.mode : 'all';
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const sort = String(req.query.sort || 'newest');
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));

  const parseNum = (val: unknown) => {
    if (typeof val !== 'string' || !val.trim()) return undefined;
    const n = Number(val);
    return Number.isFinite(n) ? Math.trunc(n) : undefined;
  };

  try {
    let humanResults: SearchResultItem[] = [];
    let vehicleResults: SearchResultItem[] = [];
    let humanTotal = 0;
    let vehicleTotal = 0;

    if (mode === 'all' || mode === 'human') {
      const hConds = buildHumanFilterConditions(ctx.organization.id, {
        q,
        gender: typeof req.query.gender === 'string' ? req.query.gender : undefined,
        nationality: typeof req.query.nationality === 'string' ? req.query.nationality : undefined,
        profession: typeof req.query.profession === 'string' ? req.query.profession : undefined,
        verificationStatus:
          typeof req.query.verificationStatus === 'string'
            ? req.query.verificationStatus
            : undefined,
        ageMin: parseNum(req.query.ageMin),
        ageMax: parseNum(req.query.ageMax),
        dateAdded: typeof req.query.dateAdded === 'string' ? req.query.dateAdded : undefined,
      });

      const [[hCount], hRows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(humanRecords)
          .where(and(...hConds)),
        db
          .select()
          .from(humanRecords)
          .where(and(...hConds))
          .orderBy(desc(humanRecords.createdAt))
          .limit(300),
      ]);

      humanTotal = hCount?.count ?? 0;
      const hImgs = await getHumanImageSummaries(
        ctx.organization.id,
        hRows.map((h) => h.id),
      );

      humanResults = hRows.map((h) => ({
        entityType: 'human' as const,
        id: h.id,
        recordCode: h.recordCode,
        title: h.fullName,
        subtitle: [h.nationality, h.profession].filter(Boolean).join(' · ') || 'Human record',
        details: [h.gender, h.dateOfBirth ? `DOB ${h.dateOfBirth}` : null, h.height]
          .filter(Boolean)
          .join(' · '),
        verificationStatus: h.verificationStatus as SearchResultItem['verificationStatus'],
        primaryImageId: hImgs.get(h.id)?.primaryImageId ?? null,
        createdAt: h.createdAt.toISOString(),
        updatedAt: h.updatedAt.toISOString(),
      }));
    }

    if (mode === 'all' || mode === 'vehicle') {
      const vConds = buildVehicleFilterConditions(ctx.organization.id, {
        q,
        manufacturer:
          typeof req.query.manufacturer === 'string' ? req.query.manufacturer : undefined,
        make: typeof req.query.make === 'string' ? req.query.make : undefined,
        model: typeof req.query.model === 'string' ? req.query.model : undefined,
        manufacturingYear: parseNum(req.query.manufacturingYear),
        colour: typeof req.query.colour === 'string' ? req.query.colour : undefined,
        vehicleType: typeof req.query.vehicleType === 'string' ? req.query.vehicleType : undefined,
        registrationState:
          typeof req.query.registrationState === 'string'
            ? req.query.registrationState
            : undefined,
        verificationStatus:
          typeof req.query.verificationStatus === 'string'
            ? req.query.verificationStatus
            : undefined,
        dateAdded: typeof req.query.dateAdded === 'string' ? req.query.dateAdded : undefined,
      });

      const [[vCount], vRows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(vehicleRecords)
          .where(and(...vConds)),
        db
          .select()
          .from(vehicleRecords)
          .where(and(...vConds))
          .orderBy(desc(vehicleRecords.createdAt))
          .limit(300),
      ]);

      vehicleTotal = vCount?.count ?? 0;
      const vImgs = await getVehicleImageSummaries(
        ctx.organization.id,
        vRows.map((v) => v.id),
      );

      vehicleResults = vRows.map((v) => ({
        entityType: 'vehicle' as const,
        id: v.id,
        recordCode: v.recordCode,
        title: `${v.make} ${v.model}${v.variant ? ` ${v.variant}` : ''}`,
        subtitle: [v.manufacturer, v.manufacturingYear ? String(v.manufacturingYear) : null, v.colour]
          .filter(Boolean)
          .join(' · '),
        details: [v.registrationNumber, v.registrationState, v.vehicleType]
          .filter(Boolean)
          .join(' · '),
        verificationStatus: v.verificationStatus as SearchResultItem['verificationStatus'],
        primaryImageId: vImgs.get(v.id)?.primaryImageId ?? null,
        createdAt: v.createdAt.toISOString(),
        updatedAt: v.updatedAt.toISOString(),
      }));
    }

    const combined = [...humanResults, ...vehicleResults];
    combined.sort((a, b) => {
      if (sort === 'oldest') {
        return a.createdAt.localeCompare(b.createdAt);
      }
      if (sort === 'title_asc') {
        return a.title.localeCompare(b.title);
      }
      if (sort === 'title_desc') {
        return b.title.localeCompare(a.title);
      }
      if (sort === 'updated') {
        return b.updatedAt.localeCompare(a.updatedAt);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    const total = humanTotal + vehicleTotal;
    const start = (page - 1) * pageSize;
    const items = combined.slice(start, start + pageSize);

    res.json({
      items,
      total,
      humanTotal,
      vehicleTotal,
      page,
      pageSize,
    });
  } catch (error) {
    console.error('Search failed:', error);
    res.status(500).json({ error: 'Database search failed.' });
  }
});

// ---------- Reports ----------
app.get('/api/reports', requireAuth, async (req: AuthRequest, res) => {
  const ctx = req.ctx!;
  try {
    const rows = await db
      .select()
      .from(reports)
      .where(eq(reports.organizationId, ctx.organization.id))
      .orderBy(desc(reports.createdAt))
      .limit(100);
    res.json({ reports: rows });
  } catch (error) {
    console.error('List reports failed:', error);
    res.status(500).json({ error: 'Failed to load report history.' });
  }
});

app.post('/api/reports/preview', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z
    .object({
      reportType: z.enum(['all', 'human', 'vehicle', 'custom']).default('all'),
      filters: reportFiltersSchema.default({}),
      selectedHumanIds: z.array(z.string().uuid()).max(500).default([]),
      selectedVehicleIds: z.array(z.string().uuid()).max(500).default([]),
    })
    .safeParse(req.body);

  if (!parsed.success) {
    res.status(400).json({ error: formatZodError(parsed.error) });
    return;
  }

  const ctx = req.ctx!;
  try {
    const data = await resolveReportRecords(
      ctx.organization.id,
      parsed.data.reportType,
      parsed.data.filters as ReportFilters,
      parsed.data.selectedHumanIds,
      parsed.data.selectedVehicleIds,
      true,
    );

    res.json({
      humans: data.humans,
      vehicles: data.vehicles,
      counts: {
        humans: data.humans.length,
        vehicles: data.vehicles.length,
        total: data.humans.length + data.vehicles.length,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to preview report.';
    res.status(500).json({ error: message });
  }
});

app.post(
  '/api/reports',
  requireAuth,
  requireRole(['owner', 'investigator', 'analyst']),
  async (req: AuthRequest, res) => {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: formatZodError(parsed.error) });
      return;
    }

    const ctx = req.ctx!;
    try {
      const resolved = await resolveReportRecords(
        ctx.organization.id,
        parsed.data.reportType,
        parsed.data.filters as ReportFilters,
        parsed.data.selectedHumanIds,
        parsed.data.selectedVehicleIds,
        true,
      );

      const humanCount = resolved.humans.length;
      const vehicleCount = resolved.vehicles.length;
      const recordCount = humanCount + vehicleCount;

      const [saved] = await db
        .insert(reports)
        .values({
          organizationId: ctx.organization.id,
          title: parsed.data.title,
          description: parsed.data.description,
          reportType: parsed.data.reportType,
          filters: parsed.data.filters,
          options: parsed.data.options,
          selectedHumanIds: parsed.data.selectedHumanIds,
          selectedVehicleIds: parsed.data.selectedVehicleIds,
          humanCount,
          vehicleCount,
          recordCount,
          generatedBy: ctx.user.id,
          generatedByEmail: ctx.user.email,
        })
        .returning();

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'report_generated',
        entityType: 'report',
        entityId: saved.id,
        details: `Generated report "${saved.title}" (${recordCount} records)`,
      });

      res.status(201).json({
        report: saved,
        humans: resolved.humans,
        vehicles: resolved.vehicles,
      });
    } catch (error) {
      console.error('Create report failed:', error);
      res.status(500).json({ error: 'Failed to generate report.' });
    }
  },
);

app.get('/api/reports/:id/data', requireAuth, async (req: AuthRequest, res) => {
  const id = String(req.params.id);
  if (!isUuid(id)) {
    res.status(400).json({ error: 'Invalid report ID.' });
    return;
  }

  const ctx = req.ctx!;
  try {
    const [report] = await db
      .select()
      .from(reports)
      .where(and(eq(reports.id, id), eq(reports.organizationId, ctx.organization.id)))
      .limit(1);

    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    const resolved = await resolveReportRecords(
      ctx.organization.id,
      report.reportType as 'all' | 'human' | 'vehicle' | 'custom',
      (report.filters ?? {}) as ReportFilters,
      Array.isArray(report.selectedHumanIds) ? (report.selectedHumanIds as string[]) : [],
      Array.isArray(report.selectedVehicleIds) ? (report.selectedVehicleIds as string[]) : [],
      true,
    );

    res.json({
      report,
      humans: resolved.humans,
      vehicles: resolved.vehicles,
    });
  } catch (error) {
    console.error('Fetch report data failed:', error);
    res.status(500).json({ error: 'Failed to load saved report data.' });
  }
});

app.delete(
  '/api/reports/:id',
  requireAuth,
  requireRole(['owner', 'investigator']),
  async (req: AuthRequest, res) => {
    const id = String(req.params.id);
    if (!isUuid(id)) {
      res.status(400).json({ error: 'Invalid report ID.' });
      return;
    }

    const ctx = req.ctx!;
    try {
      const [deleted] = await db
        .delete(reports)
        .where(and(eq(reports.id, id), eq(reports.organizationId, ctx.organization.id)))
        .returning({ id: reports.id, title: reports.title });

      if (!deleted) {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }

      await writeAuditLog({
        organizationId: ctx.organization.id,
        actorId: ctx.user.id,
        actorEmail: ctx.user.email,
        action: 'deleted',
        entityType: 'report',
        entityId: deleted.id,
        details: `Deleted report history entry "${deleted.title}"`,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('Delete report failed:', error);
      res.status(500).json({ error: 'Failed to delete report.' });
    }
  },
);

// Catch-all for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Express error handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  },
);

// ---------- Vite Dev Middleware / Production Static ----------
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BOB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start BOB server:', err);
  process.exit(1);
});
