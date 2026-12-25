// src/pages/SettingsPage.tsx
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, LogOut, Plus, Trash2 } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.tsx';
import { GlassSelect } from '../components/common/GlassSelect.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';
import {
  createWorkspace,
  fetchMembers,
  removeMember,
  updateCurrentWorkspace,
  upsertMember,
} from '../services/api.ts';
import type { OrganizationMember, WorkspaceRole } from '../types/index.ts';
import { formatDateTime, isOwner, roleLabel } from '../utils/format.ts';

export function SettingsPage() {
  const { session, signOutUser, refreshSession, changeWorkspace } = useAuth();
  const navigate = useNavigate();
  const ownerAccess = isOwner(session?.role);

  const [wsName, setWsName] = useState(session?.organization?.name || '');
  const [wsDesc, setWsDesc] = useState(session?.organization?.description || '');
  const [savingWs, setSavingWs] = useState(false);

  const [newWsName, setNewWsName] = useState('');
  const [creatingWs, setCreatingWs] = useState(false);

  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [memberEmail, setMemberEmail] = useState('');
  const [memberRole, setMemberRole] = useState<WorkspaceRole>('investigator');
  const [addingMember, setAddingMember] = useState(false);

  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setWsName(session?.organization?.name || '');
    setWsDesc(session?.organization?.description || '');
  }, [session?.organization?.id, session?.organization?.name, session?.organization?.description]);

  const loadMembers = useCallback(async () => {
    try {
      const list = await fetchMembers();
      setMembers(list);
    } catch {
      // ignore if loading fails
    }
  }, []);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers, session?.organization?.id]);

  const handleSaveWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!ownerAccess || !wsName.trim()) return;
    setSavingWs(true);
    setError(null);
    setMessage(null);
    try {
      await updateCurrentWorkspace(wsName.trim(), wsDesc.trim());
      await refreshSession();
      setMessage('Workspace details updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update workspace.');
    } finally {
      setSavingWs(false);
    }
  };

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setCreatingWs(true);
    setError(null);
    setMessage(null);
    try {
      await createWorkspace(newWsName.trim());
      setNewWsName('');
      await refreshSession();
      setMessage('New workspace created and activated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace.');
    } finally {
      setCreatingWs(false);
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!memberEmail.trim() || !ownerAccess) return;
    setAddingMember(true);
    setError(null);
    setMessage(null);
    try {
      await upsertMember(memberEmail.trim(), memberRole);
      setMemberEmail('');
      await loadMembers();
      setMessage('Workspace member access updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update member.');
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setError(null);
    setMessage(null);
    try {
      await removeMember(memberId);
      await loadMembers();
      setMessage('Member removed from workspace.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove member.');
    }
  };

  const handleLogout = async () => {
    await signOutUser();
    navigate('/login');
  };

  return (
    <AppLayout
      title="Settings"
      subtitle="Manage your profile, active workspace, role permissions, and authenticated session."
    >
      <div className="max-w-3xl space-y-6">
        {error && (
          <div className="p-4 rounded-md border border-[#e11d484d] bg-[#e11d481a] text-sm text-[#ff3355] flex items-center gap-3">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {message && (
          <div className="p-4 rounded-md border border-[#1f4d2e] bg-[#0d1f14] text-sm text-[#86efac]">
            {message}
          </div>
        )}

        {/* User Profile & Role */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5">
          <h2 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531] mb-4">
            User Profile & Account
          </h2>
          <dl className="divide-y divide-[#232531] text-sm">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#858797]">Display Name</dt>
              <dd className="text-[#f8fafc] font-medium">{session?.user?.displayName || '—'}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#858797]">Account Email</dt>
              <dd className="text-[#f8fafc] font-mono text-xs">{session?.user?.email}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#858797]">Workspace Role</dt>
              <dd className="text-[#f8fafc] font-medium">{roleLabel(session?.role)}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#858797]">Member Since</dt>
              <dd className="text-[#c8cbd8] text-xs tabular-nums">
                {formatDateTime(session?.user?.createdAt)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Workspace Information */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <h2 className="text-xs font-display font-semibold text-[#f8fafc] pb-2.5 border-b border-white/10">
            Workspace Information
          </h2>

          {session && session.organizations.length > 1 && (
            <div>
              <label className="block text-xs text-[#c8cbd8] mb-1.5">Active Workspace</label>
              <GlassSelect
                value={session.organization.id}
                onChange={(val) => void changeWorkspace(val)}
                options={session.organizations.map((org) => ({
                  value: org.id,
                  label: `${org.name} (${roleLabel(org.role)})`,
                }))}
              />
            </div>
          )}

          <form onSubmit={handleSaveWorkspace} className="space-y-4">
            <div>
              <label className="block text-xs text-[#c8cbd8] mb-1.5">Workspace Name</label>
              <input
                type="text"
                disabled={!ownerAccess}
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                className="bob-input"
              />
            </div>
            <div>
              <label className="block text-xs text-[#c8cbd8] mb-1.5">Description</label>
              <textarea
                rows={2}
                disabled={!ownerAccess}
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
                className="bob-input"
              />
            </div>
            {ownerAccess && (
              <button type="submit" disabled={savingWs} className="bob-btn-primary">
                {savingWs ? 'Saving...' : 'Save Workspace'}
              </button>
            )}
          </form>

          <form
            onSubmit={handleCreateWorkspace}
            className="pt-4 border-t border-[#232531] flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={newWsName}
              onChange={(e) => setNewWsName(e.target.value)}
              placeholder="Create a separate isolated workspace..."
              className="bob-input flex-1"
            />
            <button type="submit" disabled={creatingWs || !newWsName.trim()} className="bob-btn-secondary">
              <Plus className="w-3.5 h-3.5" />
              {creatingWs ? 'Creating...' : 'Create Workspace'}
            </button>
          </form>
        </section>

        {/* Workspace Members (RBAC) */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <h2 className="text-xs font-semibold text-[#f8fafc] pb-3 border-b border-[#232531]">
            Workspace Members & Roles
          </h2>

          {ownerAccess && (
            <form onSubmit={handleAddMember} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="email"
                required
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="Authorized member email"
                className="bob-input flex-1"
              />
              <GlassSelect
                value={memberRole}
                onChange={(val) => setMemberRole(val as WorkspaceRole)}
                options={[
                  { value: 'investigator', label: 'Investigator' },
                  { value: 'analyst', label: 'Analyst' },
                  { value: 'viewer', label: 'Viewer' },
                  { value: 'owner', label: 'Owner' },
                ]}
                className="w-[150px] shrink-0"
              />
              <button type="submit" disabled={addingMember} className="bob-btn-secondary">
                {addingMember ? 'Saving...' : 'Assign Role'}
              </button>
            </form>
          )}

          <div className="divide-y divide-white/8 border border-white/10 rounded-2xl overflow-hidden">
            {members.map((m) => (
              <div key={m.id} className="px-4 py-3 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <div className="text-[#f8fafc] font-medium truncate">
                    {m.displayName || m.email}
                  </div>
                  <div className="text-xs text-[#858797] font-mono truncate">{m.email}</div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-[#c8cbd8]">{roleLabel(m.role)}</span>
                  {ownerAccess && m.userId !== session?.user?.id && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveMember(m.id)}
                      className="p-1 text-[#858797] hover:text-[#ff3355] cursor-pointer"
                      aria-label={`Remove ${m.email}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Session Management */}
        <section className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xs font-semibold text-[#f8fafc]">Session Management</h2>
            <p className="text-xs text-[#858797] mt-1">
              Signed in via verified token session. Sign out when finished on shared devices.
            </p>
          </div>
          <button type="button" onClick={handleLogout} className="bob-btn-danger">
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </section>
      </div>
    </AppLayout>
  );
}
