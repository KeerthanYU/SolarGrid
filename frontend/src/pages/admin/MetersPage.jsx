import { useCallback, useEffect, useState } from 'react';
import { Gauge, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { listHouseholds } from '../../api/householdApi';
import { createMeter, deleteMeter, listMeters, updateMeter } from '../../api/meterApi';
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
import { formatDate, getTodayIsoDate } from '../../utils/formatters';

export default function MetersPage() {
  const [meters, setMeters] = useState([]);
  const [households, setHouseholds] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    houseId: '',
    meterNumber: '',
    installationDate: getTodayIsoDate(),
    meterStatus: 'ACTIVE',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadMetersAndHouses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (statusFilter) params.status = statusFilter;
      if (searchQuery) params.search = searchQuery;

      const [metersRes, housesRes] = await Promise.all([
        listMeters(params),
        listHouseholds({ page: 1, limit: 100 }),
      ]);
      setMeters(metersRes.data || []);
      setPagination(metersRes.pagination || null);
      setHouseholds(housesRes.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load smart meters.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, searchQuery]);

  useEffect(() => {
    loadMetersAndHouses();
  }, [loadMetersAndHouses]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  };

  const openCreateModal = () => {
    const unassignedHouse = households.find((h) => !h.MeterID);
    setEditing(null);
    setForm({
      houseId: unassignedHouse ? String(unassignedHouse.HouseID) : '',
      meterNumber: '',
      installationDate: getTodayIsoDate(),
      meterStatus: 'ACTIVE',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (meter) => {
    setEditing(meter);
    setForm({
      houseId: meter.HouseID ? String(meter.HouseID) : '',
      meterNumber: meter.MeterNumber,
      installationDate: meter.InstallationDate,
      meterStatus: meter.MeterStatus,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        houseId: form.houseId ? Number(form.houseId) : null,
        meterNumber: form.meterNumber.trim(),
        installationDate: form.installationDate,
        meterStatus: form.meterStatus,
      };
      if (editing) {
        await updateMeter(editing.MeterID, payload);
        setSuccessMsg(`Updated Smart Meter ${payload.meterNumber}.`);
      } else {
        const created = await createMeter(payload);
        setSuccessMsg(`Registered Smart Meter ${created.MeterNumber}.`);
      }
      setModalOpen(false);
      await loadMetersAndHouses();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save smart meter.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (meter) => {
    const confirmed = window.confirm(
      `Delete Smart Meter ${meter.MeterNumber}? Associated generation and consumption entries will also be removed via CASCADE.`
    );
    if (!confirmed) return;

    setError('');
    setSuccessMsg('');
    try {
      await deleteMeter(meter.MeterID);
      setSuccessMsg(`Deleted Smart Meter ${meter.MeterNumber}.`);
      await loadMetersAndHouses();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to delete smart meter.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Smart Meter Management
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage one-to-one household smart meters, installation dates, and operational statuses.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Assign Smart Meter
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <form onSubmit={handleSearch} className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by meter number or owner name..."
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
          <label htmlFor="meter-status-filter" className="text-xs font-semibold text-slate-600">
            Meter Status:
          </label>
          <select
            id="meter-status-filter"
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
            <option value="MAINTENANCE">MAINTENANCE</option>
          </select>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadMetersAndHouses} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg('')} />

      {loading ? (
        <LoadingState label="Loading smart meters..." />
      ) : meters.length === 0 ? (
        <EmptyState
          icon={Gauge}
          title="No smart meters found"
          description="Assign a new smart meter to an existing household or adjust your filter."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Meter ID</th>
                  <th className="px-4 py-3">Meter Number</th>
                  <th className="px-4 py-3">Household</th>
                  <th className="px-4 py-3">Installation Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meters.map((m) => (
                  <tr key={m.MeterID} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      #{m.MeterID}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                      {m.MeterNumber}
                    </td>
                    <td className="px-4 py-3">
                      {m.HouseID ? (
                        <div>
                          <span className="font-medium text-slate-900">
                            {m.OwnerName || `House #${m.HouseID}`}
                          </span>{' '}
                          <span className="text-xs text-slate-500">(#{m.HouseID})</span>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Unassigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(m.InstallationDate)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={m.MeterStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit meter"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(m)}
                          className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          title="Delete meter"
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

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Smart Meter #${editing.MeterID}` : 'Assign Smart Meter'}
        subtitle="Database enforces a unique 1:1 relationship per Household."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={formError} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Household
            </label>
            <select
              required
              value={form.houseId}
              onChange={(e) => setForm((f) => ({ ...f, houseId: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="">Select household...</option>
              {households.map((h) => {
                const takenByOther = h.MeterID && (!editing || editing.HouseID !== h.HouseID);
                return (
                  <option key={h.HouseID} value={h.HouseID}>
                    #{h.HouseID} · {h.OwnerName} ({h.Role})
                    {takenByOther ? ` [Has ${h.MeterNumber}]` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Meter Number
            </label>
            <input
              type="text"
              required
              maxLength={30}
              value={form.meterNumber}
              onChange={(e) => setForm((f) => ({ ...f, meterNumber: e.target.value }))}
              placeholder="e.g. MTR1006"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Installation Date
              </label>
              <input
                type="date"
                required
                value={form.installationDate}
                onChange={(e) => setForm((f) => ({ ...f, installationDate: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Meter Status
              </label>
              <select
                value={form.meterStatus}
                onChange={(e) => setForm((f) => ({ ...f, meterStatus: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="MAINTENANCE">MAINTENANCE</option>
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
              {saving ? 'Saving...' : editing ? 'Save Meter' : 'Assign Meter'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
