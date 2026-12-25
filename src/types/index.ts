// src/types/index.ts

export type WorkspaceRole = 'owner' | 'investigator' | 'analyst' | 'viewer';

export type VerificationStatus = 'Verified' | 'Pending Review' | 'Unverified' | 'Archived';

export type VehicleImageType =
  | 'Front View'
  | 'Rear View'
  | 'Left Side'
  | 'Right Side'
  | 'Interior'
  | 'Registration Plate'
  | 'Additional Images';

export const VEHICLE_IMAGE_TYPES: VehicleImageType[] = [
  'Front View',
  'Rear View',
  'Left Side',
  'Right Side',
  'Interior',
  'Registration Plate',
  'Additional Images',
];

export const VERIFICATION_STATUSES: VerificationStatus[] = [
  'Verified',
  'Pending Review',
  'Unverified',
  'Archived',
];

export const LAWFUL_BASIS_OPTIONS = [
  'Consent',
  'Legal Obligation',
  'Public Interest',
  'Legitimate Interest',
  'Authorized Investigation',
  'Contractual Necessity',
  'Court Order / Statutory Authority',
];

export const GENDER_OPTIONS = [
  'Male',
  'Female',
  'Non-binary',
  'Other',
  'Unspecified',
];

export const VEHICLE_TYPES = [
  'Sedan',
  'SUV',
  'Hatchback',
  'Coupe',
  'Convertible',
  'Pickup Truck',
  'Van / MPV',
  'Motorcycle',
  'Commercial Truck',
  'Bus',
  'Electric Vehicle',
  'Other',
];

export interface WorkspaceUser {
  id: string;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  createdAt: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string | null;
  email: string;
  role: WorkspaceRole;
  displayName: string | null;
  createdAt: string;
}

export interface SessionInfo {
  user: WorkspaceUser;
  organization: Organization;
  organizations: Organization[];
  role: WorkspaceRole;
}

export interface RecordImageMeta {
  id: string;
  recordId: string;
  imageType: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  isPrimary?: boolean;
  createdAt: string;
}

export interface HumanRecord {
  id: string;
  organizationId: string;
  recordCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  nationality: string | null;
  height: string | null;
  build: string | null;
  hairColour: string | null;
  eyeColour: string | null;
  distinguishingFeatures: string | null;
  otherPhysicalDescription: string | null;
  profession: string | null;
  phoneNumbers?: string[];
  emailAddresses?: string[];
  notes: string | null;
  sourceInformation: string | null;
  verificationStatus: VerificationStatus;
  lawfulBasis: string;
  investigationId: string | null;
  createdBy: string | null;
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string;
  primaryImageId?: string | null;
  imageCount?: number;
  images?: RecordImageMeta[];
  associatedVehicles?: Array<{
    id: string;
    recordCode: string;
    manufacturer: string;
    make: string;
    model: string;
    registrationNumber: string | null;
    colour: string | null;
    verificationStatus: string;
  }>;
}

export interface VehicleRecord {
  id: string;
  organizationId: string;
  recordCode: string;
  manufacturer: string;
  make: string;
  model: string;
  variant: string | null;
  manufacturingYear: number | null;
  vehicleType: string | null;
  colour: string | null;
  registrationNumber: string | null;
  registrationState: string | null;
  bodyType: string | null;
  distinguishingFeatures: string | null;
  modifications: string | null;
  description: string | null;
  notes: string | null;
  associatedHumanRecordId: string | null;
  associatedHuman?: {
    id: string;
    recordCode: string;
    fullName: string;
  } | null;
  sourceInformation: string | null;
  verificationStatus: VerificationStatus;
  lawfulBasis: string;
  investigationId: string | null;
  createdBy: string | null;
  createdByEmail: string | null;
  createdAt: string;
  updatedAt: string;
  primaryImageId?: string | null;
  imageCount?: number;
  images?: RecordImageMeta[];
}

export type ReportCategory = 'all' | 'human' | 'vehicle' | 'custom';

export interface ReportFilters {
  recordType?: 'all' | 'human' | 'vehicle';
  humanName?: string;
  humanRecordCode?: string;
  vehicleManufacturer?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleRegistrationNumber?: string;
  vehicleColour?: string;
  verificationStatus?: string;
  dateAdded?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface ReportOptions {
  includePhotographs: boolean;
  includeCompleteDetails: boolean;
  includePhysicalDescriptions: boolean;
  includeVehicleDescriptions: boolean;
  includeNotes: boolean;
  includeSourceInformation: boolean;
  includeVerificationStatus: boolean;
  includeCreationDates: boolean;
}

export interface ReportRecord {
  id: string;
  organizationId: string;
  title: string;
  description: string | null;
  reportType: ReportCategory;
  filters: ReportFilters;
  options: ReportOptions;
  selectedHumanIds: string[];
  selectedVehicleIds: string[];
  humanCount: number;
  vehicleCount: number;
  recordCount: number;
  generatedBy: string | null;
  generatedByEmail: string | null;
  createdAt: string;
}

export interface DashboardActivityPoint {
  date: string;
  label: string;
  humans: number;
  vehicles: number;
  reports: number;
  audits: number;
}

export interface DashboardStatusItem {
  name: string;
  count: number;
  humanCount: number;
  vehicleCount: number;
}

export interface DashboardCategoryItem {
  name: string;
  count: number;
}

export interface DashboardSummary {
  range: '7d' | '14d' | '30d' | 'all';
  stats: {
    totalHumans: number;
    totalVehicles: number;
    totalCombined: number;
    totalReports: number;
    verifiedRecords: number;
    pendingRecords: number;
    unverifiedRecords: number;
    archivedRecords: number;
    totalImages: number;
    linkedVehicles: number;
    totalAuditLogs: number;
  };
  activitySeries: DashboardActivityPoint[];
  statusBreakdown: DashboardStatusItem[];
  vehicleTypeBreakdown: DashboardCategoryItem[];
  auditActionBreakdown: DashboardCategoryItem[];
  recentHumans: HumanRecord[];
  recentVehicles: VehicleRecord[];
  recentReports: ReportRecord[];
  recentAuditLogs: AuditLogItem[];
  serverTimestamp: string;
}

export interface SearchResultItem {
  entityType: 'human' | 'vehicle';
  id: string;
  recordCode: string;
  title: string;
  subtitle: string;
  details: string;
  verificationStatus: VerificationStatus;
  primaryImageId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogItem {
  id: string;
  actorEmail: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  entityCode: string | null;
  details: string | null;
  createdAt: string;
}
