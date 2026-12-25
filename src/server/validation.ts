// src/server/validation.ts
import crypto from 'node:crypto';
import { z } from 'zod';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const verificationStatusEnum = z.enum([
  'Verified',
  'Pending Review',
  'Unverified',
  'Archived',
]);

export const roleEnum = z.enum(['owner', 'investigator', 'analyst', 'viewer']);

const optionalTrimmed = (maxLen = 500) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

export const humanCreateSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(200),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v && v.length > 0 ? v : null)),
  gender: optionalTrimmed(80),
  nationality: optionalTrimmed(120),
  height: optionalTrimmed(80),
  build: optionalTrimmed(120),
  hairColour: optionalTrimmed(80),
  eyeColour: optionalTrimmed(80),
  distinguishingFeatures: optionalTrimmed(2000),
  otherPhysicalDescription: optionalTrimmed(2000),
  profession: optionalTrimmed(160),
  phoneNumbers: z
    .array(z.string().trim().max(40, 'Phone number is too long'))
    .max(20, 'Maximum 20 phone numbers per record')
    .optional()
    .default([])
    .transform((arr) =>
      Array.from(
        new Set(arr.map((s) => s.trim()).filter((s) => s.length > 0)),
      ),
    ),
  emailAddresses: z
    .array(
      z
        .string()
        .trim()
        .max(200)
        .refine(
          (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
          'Enter a valid email address',
        ),
    )
    .max(20, 'Maximum 20 email addresses per record')
    .optional()
    .default([])
    .transform((arr) =>
      Array.from(
        new Set(arr.map((s) => s.trim().toLowerCase()).filter((s) => s.length > 0)),
      ),
    ),
  notes: optionalTrimmed(5000),
  sourceInformation: optionalTrimmed(1000),
  verificationStatus: verificationStatusEnum.default('Unverified'),
  lawfulBasis: z.string().trim().min(1, 'Lawful basis is required').max(200),
  investigationId: optionalTrimmed(120),
});

export const humanUpdateSchema = humanCreateSchema.partial();

export const vehicleCreateSchema = z.object({
  manufacturer: z.string().trim().min(1, 'Manufacturer is required').max(120),
  make: z.string().trim().min(1, 'Make is required').max(120),
  model: z.string().trim().min(1, 'Model is required').max(120),
  variant: optionalTrimmed(120),
  manufacturingYear: z
    .union([z.number(), z.string(), z.null(), z.undefined()])
    .transform((v) => {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? Math.trunc(n) : NaN;
    })
    .refine(
      (n) => n === null || (Number.isInteger(n) && n >= 1886 && n <= 2100),
      'Manufacturing year must be between 1886 and 2100',
    ),
  vehicleType: optionalTrimmed(100),
  colour: optionalTrimmed(80),
  registrationNumber: optionalTrimmed(60),
  registrationState: optionalTrimmed(100),
  bodyType: optionalTrimmed(100),
  distinguishingFeatures: optionalTrimmed(2000),
  modifications: optionalTrimmed(2000),
  description: optionalTrimmed(3000),
  notes: optionalTrimmed(5000),
  associatedHumanRecordId: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v && v.length > 0 ? v : null)),
  sourceInformation: optionalTrimmed(1000),
  verificationStatus: verificationStatusEnum.default('Unverified'),
  lawfulBasis: z.string().trim().min(1, 'Lawful basis is required').max(200),
  investigationId: optionalTrimmed(120),
});

export const vehicleUpdateSchema = vehicleCreateSchema.partial();

export const reportFiltersSchema = z.object({
  recordType: z.enum(['all', 'human', 'vehicle']).optional(),
  humanName: z.string().trim().max(200).optional(),
  humanRecordCode: z.string().trim().max(80).optional(),
  vehicleManufacturer: z.string().trim().max(120).optional(),
  vehicleMake: z.string().trim().max(120).optional(),
  vehicleModel: z.string().trim().max(120).optional(),
  vehicleRegistrationNumber: z.string().trim().max(60).optional(),
  vehicleColour: z.string().trim().max(80).optional(),
  verificationStatus: z.string().trim().max(60).optional(),
  dateAdded: z.string().trim().max(20).optional(),
  dateFrom: z.string().trim().max(20).optional(),
  dateTo: z.string().trim().max(20).optional(),
});

export const reportOptionsSchema = z.object({
  includePhotographs: z.boolean().default(true),
  includeCompleteDetails: z.boolean().default(true),
  includePhysicalDescriptions: z.boolean().default(true),
  includeVehicleDescriptions: z.boolean().default(true),
  includeNotes: z.boolean().default(true),
  includeSourceInformation: z.boolean().default(true),
  includeVerificationStatus: z.boolean().default(true),
  includeCreationDates: z.boolean().default(true),
});

export const createReportSchema = z.object({
  title: z.string().trim().min(1, 'Report title is required').max(200),
  description: optionalTrimmed(2000),
  reportType: z.enum(['all', 'human', 'vehicle', 'custom']),
  filters: reportFiltersSchema.default({}),
  options: reportOptionsSchema.default({
    includePhotographs: true,
    includeCompleteDetails: true,
    includePhysicalDescriptions: true,
    includeVehicleDescriptions: true,
    includeNotes: true,
    includeSourceInformation: true,
    includeVerificationStatus: true,
    includeCreationDates: true,
  }),
  selectedHumanIds: z.array(z.string().uuid()).max(500).default([]),
  selectedVehicleIds: z.array(z.string().uuid()).max(500).default([]),
});

export const isUuid = (val: string): boolean =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

export function generateRecordCode(prefix: 'HUM' | 'VEH'): string {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${year}-${suffix}`;
}

export function generateSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'workspace';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

export function sanitizeFileName(rawName: string): string {
  const cleaned = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  return cleaned || 'image.bin';
}

export function detectImageMimeFromBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function escapeLikePattern(term: string): string {
  return term.replace(/[\\%_]/g, (match) => `\\${match}`);
}
