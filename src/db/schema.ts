// src/db/schema.ts
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// 1. Organizations / Workspaces
export const organizations = pgTable('organizations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 2. Users (synced from Firebase Auth)
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  activeOrganizationId: uuid('active_organization_id').references(() => organizations.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// 3. Organization Memberships & RBAC
export const organizationMembers = pgTable(
  'organization_members',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').notNull(), // 'owner' | 'investigator' | 'analyst' | 'viewer'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('org_members_org_email_idx').on(table.organizationId, table.email),
    index('org_members_user_idx').on(table.userId),
    index('org_members_email_idx').on(table.email),
  ],
);

// 4. Human Records
export const humanRecords = pgTable(
  'human_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    recordCode: text('record_code').notNull(),
    fullName: text('full_name').notNull(),
    dateOfBirth: text('date_of_birth'), // YYYY-MM-DD
    gender: text('gender'),
    nationality: text('nationality'),
    height: text('height'),
    build: text('build'),
    hairColour: text('hair_colour'),
    eyeColour: text('eye_colour'),
    distinguishingFeatures: text('distinguishing_features'),
    otherPhysicalDescription: text('other_physical_description'),
    profession: text('profession'),
    phoneNumbers: jsonb('phone_numbers').$type<string[]>().notNull().default([]),
    emailAddresses: jsonb('email_addresses').$type<string[]>().notNull().default([]),
    notes: text('notes'),
    sourceInformation: text('source_information'),
    verificationStatus: text('verification_status').notNull().default('Unverified'),
    lawfulBasis: text('lawful_basis').notNull(),
    investigationId: text('investigation_id'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdByEmail: text('created_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('human_records_org_code_idx').on(table.organizationId, table.recordCode),
    index('human_records_org_created_idx').on(table.organizationId, table.createdAt),
    index('human_records_org_name_idx').on(table.organizationId, table.fullName),
    index('human_records_org_status_idx').on(table.organizationId, table.verificationStatus),
  ],
);

// 5. Human Record Images (private authenticated storage inside PostgreSQL)
export const humanRecordImages = pgTable(
  'human_record_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    humanRecordId: uuid('human_record_id')
      .notNull()
      .references(() => humanRecords.id, { onDelete: 'cascade' }),
    imageType: text('image_type').notNull().default('Gallery'), // 'Profile' | 'Gallery'
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    isPrimary: boolean('is_primary').notNull().default(false),
    dataBase64: text('data_base64').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('human_images_record_idx').on(table.humanRecordId),
    index('human_images_org_idx').on(table.organizationId),
  ],
);

// 6. Vehicle Records
export const vehicleRecords = pgTable(
  'vehicle_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    recordCode: text('record_code').notNull(),
    manufacturer: text('manufacturer').notNull(),
    make: text('make').notNull(),
    model: text('model').notNull(),
    variant: text('variant'),
    manufacturingYear: integer('manufacturing_year'),
    vehicleType: text('vehicle_type'),
    colour: text('colour'),
    registrationNumber: text('registration_number'),
    registrationState: text('registration_state'),
    bodyType: text('body_type'),
    distinguishingFeatures: text('distinguishing_features'),
    modifications: text('modifications'),
    description: text('description'),
    notes: text('notes'),
    associatedHumanRecordId: uuid('associated_human_record_id').references(
      () => humanRecords.id,
      { onDelete: 'set null' },
    ),
    sourceInformation: text('source_information'),
    verificationStatus: text('verification_status').notNull().default('Unverified'),
    lawfulBasis: text('lawful_basis').notNull(),
    investigationId: text('investigation_id'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdByEmail: text('created_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('vehicle_records_org_code_idx').on(table.organizationId, table.recordCode),
    index('vehicle_records_org_created_idx').on(table.organizationId, table.createdAt),
    index('vehicle_records_org_make_idx').on(table.organizationId, table.manufacturer, table.make),
    index('vehicle_records_org_reg_idx').on(table.organizationId, table.registrationNumber),
    index('vehicle_records_org_status_idx').on(table.organizationId, table.verificationStatus),
  ],
);

// 7. Vehicle Record Images (categorized private authenticated storage)
export const vehicleRecordImages = pgTable(
  'vehicle_record_images',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    vehicleRecordId: uuid('vehicle_record_id')
      .notNull()
      .references(() => vehicleRecords.id, { onDelete: 'cascade' }),
    imageType: text('image_type').notNull().default('Additional Images'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    dataBase64: text('data_base64').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('vehicle_images_record_idx').on(table.vehicleRecordId),
    index('vehicle_images_org_idx').on(table.organizationId),
  ],
);

// 8. Reports Metadata & History
export const reports = pgTable(
  'reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    reportType: text('report_type').notNull(), // 'all' | 'human' | 'vehicle' | 'custom'
    filters: jsonb('filters').notNull().default({}),
    options: jsonb('options').notNull().default({}),
    selectedHumanIds: jsonb('selected_human_ids').notNull().default([]),
    selectedVehicleIds: jsonb('selected_vehicle_ids').notNull().default([]),
    humanCount: integer('human_count').notNull().default(0),
    vehicleCount: integer('vehicle_count').notNull().default(0),
    recordCount: integer('record_count').notNull().default(0),
    generatedBy: uuid('generated_by').references(() => users.id, { onDelete: 'set null' }),
    generatedByEmail: text('generated_by_email'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('reports_org_created_idx').on(table.organizationId, table.createdAt),
  ],
);

// 9. Audit Log for important record changes
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email'),
    action: text('action').notNull(), // 'created' | 'updated' | 'deleted' | 'report_generated' | 'member_updated'
    entityType: text('entity_type').notNull(), // 'human' | 'vehicle' | 'report' | 'organization' | 'member'
    entityId: text('entity_id'),
    entityCode: text('entity_code'),
    details: text('details'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_org_created_idx').on(table.organizationId, table.createdAt),
  ],
);
