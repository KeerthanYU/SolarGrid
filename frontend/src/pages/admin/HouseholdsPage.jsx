import { useCallback, useEffect, useState } from 'react';
import { Home, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  createHousehold,
  deleteHousehold,
  listHouseholds,
  updateHousehold,
} from '../../api/householdApi';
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

const INITIAL_FORM = { ownerName: '', address: '', role: 'PROSUMER' };

export default function HouseholdsPage() {
  const [households, setHouseholds] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadHouseholds = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (searchQuery) params.search = searchQuery;
      if (roleFilter) params.role = roleFilter;
      const res = await listHouseholds(params);
      setHouseholds(res.data || []);
      setPagination(res.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load households.'));
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery, roleFilter]);

  useEffect(() => {
    loadHouseholds();
  }, [loadHouseholds]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const openCreateModal = () => {
    setEditing(null);
    setForm(INITIAL_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (house) => {
    setEditing(house);
    setForm({
      ownerName: house.OwnerName,
      address: house.Address,
      role: house.Role,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (editing) {
        await updateHousehold(editing.HouseID, form);
        setSuccessMsg(`Updated Household #${editing.HouseID} (${form.ownerName}).`);
      } else {
        const created = await createHousehold(form);
        setSuccessMsg(`Registered Household #${created.HouseID} (${created.OwnerName}).`);
      }
      setModalOpen(false);
      await loadHouseholds();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save household.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (house) => {
    const confirmed = window.confirm(
      `Delete Household #${house.HouseID} (${house.OwnerName})? This will be blocked if user accounts or trading contracts reference it.`
    );
    if (!confirmed) return;

    setError('');
    setSuccessMsg('');
    try {
      await deleteHousehold(house.HouseID);
      setSuccessMsg(`Household #${house.HouseID} deleted successfully.`);
      await loadHouseholds();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to delete household.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Household Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Register neighborhood participants, manage energy participation roles, and view linked smart meters.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add Household
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <form onSubmit={handleSearchSubmit} className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by owner name, address, or HouseID..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Search
          </button>
        </form>

        <div className="flex items-center gap-2">
          <label htmlFor="role-filter" className="text-xs font-semibold text-slate-600">
            Energy Role:
          </label>
          <select
            id="role-filter"
            value={roleFilter}
            onChange={(e) => {
              setPage(1);
              setRoleFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All Roles</option>
            <option value="PROSUMER">PROSUMER</option>
            <option value="CONSUMER">CONSUMER</option>
            <option value="BOTH">BOTH</option>
          </select>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadHouseholds} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg('')} />

      {loading ? (
        <LoadingState label="Loading households..." />
      ) : households.length === 0 ? (
        <EmptyState
          icon={Home}
          title="No households match your criteria"
          description="Try clearing your search filters or register a new household."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">House ID</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Address</th>
                  <th className="px-4 py-3">Energy Role</th>
                  <th className="px-4 py-3">Assigned Meter</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {households.map((h) => (
                  <tr key={h.HouseID} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      #{h.HouseID}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{h.OwnerName}</td>
                    <td className="px-4 py-3 text-slate-600">{h.Address}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={h.Role} />
                    </td>
                    <td className="px-4 py-3">
                      {h.MeterID ? (
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-800">
                            {h.MeterNumber}
                          </span>
                          <StatusBadge value={h.MeterStatus} />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">No meter assigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(h)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit household"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(h)}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete household"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar pagination={pagination} onPageChange={setPage} />
        </div>
      )}

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Household #${editing.HouseID}` : 'Register New Household'}
        subtitle="HOUSEHOLD.Role defines solar production/consumption eligibility."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={formError} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Owner Name
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.ownerName}
              onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))}
              placeholder="e.g. Rahul Sharma"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Address
            </label>
            <input
              type="text"
              required
              maxLength={200}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="e.g. Whitefield, Bangalore"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Household Energy Role
            </label>
            <select
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="PROSUMER">PROSUMER (Generates & sells surplus)</option>
              <option value="CONSUMER">CONSUMER (Consumes & buys energy)</option>
              <option value="BOTH">BOTH (Generates, consumes, buys & sells)</option>
            </select>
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Household'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
