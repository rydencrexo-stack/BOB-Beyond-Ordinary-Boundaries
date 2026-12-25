// src/middleware/auth.ts
import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { organizationMembers, organizations, users } from '../db/schema.ts';
import { generateSlug } from '../server/validation.ts';
import type { WorkspaceRole } from '../types/index.ts';

export interface RequestContext {
  firebaseUser: DecodedIdToken;
  user: {
    id: string;
    uid: string;
    email: string;
    displayName: string | null;
    photoUrl: string | null;
    createdAt: Date;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    createdAt: Date;
    updatedAt: Date;
  };
  organizations: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    role: WorkspaceRole;
    createdAt: Date;
    updatedAt: Date;
  }>;
  role: WorkspaceRole;
}

export interface AuthRequest extends Request {
  ctx?: RequestContext;
}

async function resolveUserAndWorkspace(decoded: DecodedIdToken): Promise<RequestContext> {
  const email = (decoded.email ?? '').trim().toLowerCase();
  if (!email) {
    throw new Error('Account email is required.');
  }

  const displayName =
    typeof decoded.name === 'string' && decoded.name.trim().length > 0
      ? decoded.name.trim()
      : email.split('@')[0];
  const photoUrl =
    typeof decoded.picture === 'string' && decoded.picture.startsWith('https://')
      ? decoded.picture
      : null;

  // Atomic user upsert
  const [userRow] = await db
    .insert(users)
    .values({
      uid: decoded.uid,
      email,
      displayName,
      photoUrl,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: {
        email,
        displayName,
        photoUrl,
        updatedAt: new Date(),
      },
    })
    .returning();

  // Attach pending email-based invites to this userId
  await db
    .update(organizationMembers)
    .set({ userId: userRow.id })
    .where(and(eq(organizationMembers.email, email), isNull(organizationMembers.userId)));

  // Fetch all workspaces this user belongs to
  let memberships = await db
    .select({
      role: organizationMembers.role,
      orgId: organizations.id,
      orgName: organizations.name,
      orgSlug: organizations.slug,
      orgDescription: organizations.description,
      orgCreatedAt: organizations.createdAt,
      orgUpdatedAt: organizations.updatedAt,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizationMembers.organizationId, organizations.id))
    .where(eq(organizationMembers.userId, userRow.id))
    .orderBy(asc(organizations.createdAt));

  // If no workspace yet, create a personal workspace with Owner role
  if (memberships.length === 0) {
    const workspaceName = `${displayName}'s Workspace`;
    const [createdOrg] = await db
      .insert(organizations)
      .values({
        name: workspaceName,
        slug: generateSlug(displayName),
        description: 'Authorized human and vehicle intelligence record workspace.',
      })
      .returning();

    await db
      .insert(organizationMembers)
      .values({
        organizationId: createdOrg.id,
        userId: userRow.id,
        email,
        role: 'owner',
      })
      .onConflictDoNothing();

    await db
      .update(users)
      .set({ activeOrganizationId: createdOrg.id, updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    memberships = [
      {
        role: 'owner',
        orgId: createdOrg.id,
        orgName: createdOrg.name,
        orgSlug: createdOrg.slug,
        orgDescription: createdOrg.description,
        orgCreatedAt: createdOrg.createdAt,
        orgUpdatedAt: createdOrg.updatedAt,
      },
    ];
  }

  const active =
    memberships.find((m) => m.orgId === userRow.activeOrganizationId) ?? memberships[0];

  if (active.orgId !== userRow.activeOrganizationId) {
    await db
      .update(users)
      .set({ activeOrganizationId: active.orgId, updatedAt: new Date() })
      .where(eq(users.id, userRow.id));
  }

  return {
    firebaseUser: decoded,
    user: {
      id: userRow.id,
      uid: userRow.uid,
      email: userRow.email,
      displayName: userRow.displayName,
      photoUrl: userRow.photoUrl,
      createdAt: userRow.createdAt,
    },
    organization: {
      id: active.orgId,
      name: active.orgName,
      slug: active.orgSlug,
      description: active.orgDescription,
      createdAt: active.orgCreatedAt,
      updatedAt: active.orgUpdatedAt,
    },
    organizations: memberships.map((m) => ({
      id: m.orgId,
      name: m.orgName,
      slug: m.orgSlug,
      description: m.orgDescription,
      role: m.role as WorkspaceRole,
      createdAt: m.orgCreatedAt,
      updatedAt: m.orgUpdatedAt,
    })),
    role: active.role as WorkspaceRole,
  };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token missing.' });
    return;
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(token);
  } catch (error) {
    console.error('Firebase token verification failed:', error);
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return;
  }

  try {
    req.ctx = await resolveUserAndWorkspace(decoded);
    next();
  } catch (error) {
    console.error('Workspace context resolution failed:', error);
    res.status(500).json({ error: 'Unable to load workspace session. Please try again.' });
  }
};

export const requireRole = (allowedRoles: WorkspaceRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.ctx?.role;
    if (!role || !allowedRoles.includes(role)) {
      res.status(403).json({
        error: 'You do not have permission to perform this action in the current workspace.',
      });
      return;
    }
    next();
  };
};
