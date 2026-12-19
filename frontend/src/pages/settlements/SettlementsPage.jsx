import { useCallback, useEffect, useState } from 'react';
import { FileCheck2, Pencil, Plus, Search } from 'lucide-react';
import { listContracts } from '../../api/contractApi';
import {
  createSettlement,
  listSettlements,
  updateSettlement,
} from '../../api/settlementApi';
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
import { formatCurrency, formatKwh } from '../../utils/formatters';

function getCurrentMonthLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function SettlementsPage() {
  const { user } = useAuth();
  const isAdmin = user?.userRole === 'ADMIN';

  const [settlements, setSettlements] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [monthInput, setMonthInput] = useState('');
  const [monthQuery, setMonthQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [contractFilter, setContractFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    contractId: '',
    settlementMonth: getCurrentMonthLabel(),
    unitsTransferred: '',
    settlementStatus: 'PENDING',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (monthQuery) params.month = monthQuery;
      if (statusFilter) params.status = statusFilter;
      if (contractFilter) params.contractId = Number(contractFilter);

      const tasks = [listSettlements(params)];
      if (isAdmin) {
        tasks.push(listContracts({ page: 1, limit: 100 }));
      }
      const [settRes, contractRes] = await Promise.all(tasks);
      setSettlements(settRes.data || []);
      setPagination(settRes.pagination || null);
      if (contractRes) {
        setContracts(contractRes.data || []);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load monthly settlements.'));
    } finally {
      setLoading(false);
    }
  }, [contractFilter, isAdmin, monthQuery, page, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleMonthSearch = (e) => {
    e.preventDefault();
    setPage(1);
    setMonthQuery(monthInput.trim());
  };

  const openCreateModal = () => {
    const eligibleContract = contracts.find((c) => c.ContractStatus !== 'CANCELLED');
    setEditing(null);
    setForm({
      contractId: eligibleContract ? String(eligibleContract.ContractID) : '',
      settlementMonth: getCurrentMonthLabel(),
      unitsTransferred: '',
      settlementStatus: 'PENDING',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (settlement) => {
    setEditing(settlement);
    setForm({
      contractId: String(settlement.ContractID),
      settlementMonth: settlement.SettlementMonth,
      unitsTransferred: String(settlement.UnitsTransferred),
      settlementStatus: settlement.SettlementStatus,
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
        await updateSettlement(editing.SettlementID, {
          settlementMonth: form.settlementMonth.trim(),
          unitsTransferred: Number(form.unitsTransferred),
          settlementStatus: form.settlementStatus,
        });
        setSuccessMsg(`Updated Settlement #${editing.SettlementID}.`);
      } else {
        const created = await createSettlement({
          contractId: Number(form.contractId),
          settlementMonth: form.settlementMonth.trim(),
          unitsTransferred: Number(form.unitsTransferred),
          settlementStatus: form.settlementStatus,
        });
        setSuccessMsg(
          `Recorded Settlement #${created.SettlementID} (${formatKwh(created.UnitsTransferred)}).`
        );
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save settlement record.'));
    } finally {
      setSaving(false);
    }
  };

  const selectedContractObj = contracts.find(
    (c) => String(c.ContractID) === String(form.contractId)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Monthly Settlement Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Reconcile units transferred under P2P contracts with transactional unit-limit enforcement.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Record Settlement
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <form onSubmit={handleMonthSearch} className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={monthInput}
              onChange={(e) => setMonthInput(e.target.value)}
              placeholder="Filter by month (e.g. February 2026)..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Filter
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="number"
            min="1"
            value={contractFilter}
            onChange={(e) => {
              setPage(1);
              setContractFilter(e.target.value);
            }}
            placeholder="Contract #"
            className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          />

          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="PAID">PAID</option>
            <option value="FAILED">FAILED</option>
          </select>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg('')} />

      {loading ? (
        <LoadingState label="Loading monthly settlements..." />
      ) : settlements.length === 0 ? (
        <EmptyState
          icon={FileCheck2}
          title="No settlement records found"
          description="Monthly settlements appear once recorded against active or completed P2P contracts."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Settlement ID</th>
                  <th className="px-4 py-3">Contract Route</th>
                  <th className="px-4 py-3">Month</th>
                  <th className="px-4 py-3">Transferred / Agreed</th>
                  <th className="px-4 py-3">Value (₹)</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {settlements.map((s) => (
                  <tr key={s.SettlementID} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      #{s.SettlementID}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        Contract #{s.ContractID} ·{' '}
                        {s.SellerOwnerName || `House #${s.SellerHouseID}`} →{' '}
                        {s.BuyerOwnerName || `House #${s.BuyerHouseID}`}
                      </p>
                      <p className="text-xs text-slate-500">
                        Contract Status: {s.ContractStatus}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">{s.SettlementMonth}</td>
                    <td className="px-4 py-3 tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {formatKwh(s.UnitsTransferred)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {' '}
                        / {formatKwh(s.UnitsAgreed)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      {s.SettlementValue !== null ? formatCurrency(s.SettlementValue) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={s.SettlementStatus} />
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Edit settlement"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar pagination={pagination} onPageChange={setPage} />
        </div>
      )}

      {/* Admin Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing ? `Edit Settlement #${editing.SettlementID}` : 'Record Monthly Settlement'
        }
        subtitle="Cumulative non-FAILED UnitsTransferred cannot exceed the contract's UnitsAgreed."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <ErrorBanner message={formError} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              P2P Contract
            </label>
            <select
              required
              disabled={Boolean(editing)}
              value={form.contractId}
              onChange={(e) => setForm((f) => ({ ...f, contractId: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">Select contract...</option>
              {contracts
                .filter((c) => (editing ? true : c.ContractStatus !== 'CANCELLED'))
                .map((c) => (
                  <option key={c.ContractID} value={c.ContractID}>
                    #{c.ContractID} · {c.SellerOwnerName} → {c.BuyerOwnerName} (Remaining:{' '}
                    {formatKwh(c.RemainingUnits)})
                  </option>
                ))}
            </select>
            {selectedContractObj && !editing && (
              <p className="mt-1 text-xs text-emerald-700">
                Agreed: {formatKwh(selectedContractObj.UnitsAgreed)} · Already Settled:{' '}
                {formatKwh(selectedContractObj.SettledUnits)} · Remaining:{' '}
                <strong>{formatKwh(selectedContractObj.RemainingUnits)}</strong>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Settlement Month
              </label>
              <input
                type="text"
                required
                maxLength={20}
                value={form.settlementMonth}
                onChange={(e) => setForm((f) => ({ ...f, settlementMonth: e.target.value }))}
                placeholder="e.g. February 2026"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Units Transferred (kWh)
              </label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={form.unitsTransferred}
                onChange={(e) => setForm((f) => ({ ...f, unitsTransferred: e.target.value }))}
                placeholder="8.00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Settlement Status
            </label>
            <select
              value={form.settlementStatus}
              onChange={(e) => setForm((f) => ({ ...f, settlementStatus: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="PENDING">PENDING</option>
              <option value="PAID">PAID</option>
              <option value="FAILED">FAILED</option>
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
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Settlement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
