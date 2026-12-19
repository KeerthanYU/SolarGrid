import { useCallback, useEffect, useState } from 'react';
import { Plus, UserCheck, UserX, Users } from 'lucide-react';
import { createUser, listUsers, updateUserStatus } from '../../api/authApi';
import { listHouseholds } from '../../api/householdApi';
import { getApiErrorMessage } from '../../api/client';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  PaginationBar,
  SuccessBanner,
} from '../../components/DataState';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [households, setHouseholds] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    userRole: 'PROSUMER',
    houseId: '',
    accountStatus: 'ACTIVE',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (roleFilter) params.role = roleFilter;
      if (statusFilter) params.status = statusFilter;

      const [usersRes, housesRes] = await Promise.all([
        listUsers(params),
        listHouseholds({ page: 1, limit: 100 }),
      ]);
      setUsers(usersRes.data || []);
      setPagination(usersRes.pagination || null);
      setHouseholds(housesRes.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load user accounts.'));
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateModal = () => {
    setForm({
      name: '',
      email: '',
      password: '',
      userRole: 'PROSUMER',
      houseId: households[0] ? String(households[0].HouseID) : '',
      accountStatus: 'ACTIVE',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const created = await createUser({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        userRole: form.userRole,
        houseId: Number(form.houseId),
        accountStatus: form.accountStatus,
      });
      setSuccessMsg(`Created ${created.userRole} account for ${created.email}.`);
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to create user account.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (account) => {
    const nextStatus = account.accountStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setError('');
    setSuccessMsg('');
    try {
      await updateUserStatus(account.userId, nextStatus);
      setSuccessMsg(`Account ${account.email} updated to ${nextStatus}.`);
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to update account status.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            User Account Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Provision PROSUMER and CONSUMER login accounts linked to verified households.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Provision User Account
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <label htmlFor="user-role-filter" className="text-xs font-semibold text-slate-600">
            App Role:
          </label>
          <select
            id="user-role-filter"
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All Roles</option>
            <option value="ADMIN">ADMIN</option>
            <option value="PROSUMER">PROSUMER</option>
            <option value="CONSUMER">CONSUMER</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="user-status-filter" className="text-xs font-semibold text-slate-600">
            Status:
          </label>
          <select
            id="user-status-filter"
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
          </select>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg('')} />

      {loading ? (
        <LoadingState label="Loading user accounts..." />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No user accounts found"
          description="Provision a PROSUMER or CONSUMER login account or adjust your filters."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">App Role</th>
                  <th className="px-4 py-3">Linked Household</th>
                  <th className="px-4 py-3">Account Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.userId === currentUser?.userId;
                  return (
                    <tr key={u.userId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={u.userRole} />
                      </td>
                      <td className="px-4 py-3">
                        {u.houseId ? (
                          <div>
                            <span className="font-medium text-slate-900">
                              #{u.houseId} · {u.household?.ownerName}
                            </span>
                            {u.household?.role && (
                              <span className="ml-2">
                                <StatusBadge value={u.household.role} />
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">System Admin (No HouseID)</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={u.accountStatus} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isSelf ? (
                          <span className="text-xs font-medium text-slate-400">Current Session</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u)}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                              u.accountStatus === 'ACTIVE'
                                ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                                : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                            }`}
                          >
                            {u.accountStatus === 'ACTIVE' ? (
                              <>
                                <UserX className="h-3.5 w-3.5" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5" />
                                Activate
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar pagination={pagination} onPageChange={setPage} />
        </div>
      )}

      {/* Provision User Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Provision Household User Account"
        subtitle="Only PROSUMER and CONSUMER accounts can be created here; admin accounts require CLI bootstrap."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={formError} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Full Name
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Email Address
            </label>
            <input
              type="email"
              required
              maxLength={150}
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Initial Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Application Role
              </label>
              <select
                value={form.userRole}
                onChange={(e) => setForm((f) => ({ ...f, userRole: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="PROSUMER">PROSUMER</option>
                <option value="CONSUMER">CONSUMER</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Linked Household
              </label>
              <select
                required
                value={form.houseId}
                onChange={(e) => setForm((f) => ({ ...f, houseId: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Select household...</option>
                {households.map((h) => (
                  <option key={h.HouseID} value={h.HouseID}>
                    #{h.HouseID} · {h.OwnerName} ({h.Role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
