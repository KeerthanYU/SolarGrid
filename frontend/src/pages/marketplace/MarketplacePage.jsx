import { useCallback, useEffect, useState } from 'react';
import { Eye, Plus, Repeat, Sun, Trash2 } from 'lucide-react';
import {
  createContract,
  deleteContract,
  getContract,
  listContracts,
  listTradingParticipants,
  updateContract,
} from '../../api/contractApi';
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
import {
  formatCurrency,
  formatDate,
  formatKwh,
  getTodayIsoDate,
} from '../../utils/formatters';

export default function MarketplacePage() {
  const { user } = useAuth();
  const isAdmin = user?.userRole === 'ADMIN';
  const isConsumer = user?.userRole === 'CONSUMER';
  const isProsumer = user?.userRole === 'PROSUMER';

  const [participants, setParticipants] = useState({
    reportingPeriod: null,
    eligibleSellers: [],
    potentialBuyers: [],
  });
  const [contracts, setContracts] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Create Contract Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [prosumerSide, setProsumerSide] = useState('SELL'); // 'SELL' | 'BUY'
  const [form, setForm] = useState({
    sellerHouseId: '',
    buyerHouseId: '',
    contractDate: getTodayIsoDate(),
    unitsAgreed: '',
    pricePerUnit: '',
    contractStatus: 'ACTIVE',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Contract Details Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedContract, setSelectedContract] = useState(null);

  const loadMarketplace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const contractParams = { page, limit: 10 };
      if (statusFilter) contractParams.status = statusFilter;
      if (startDate) contractParams.startDate = startDate;
      if (endDate) contractParams.endDate = endDate;

      const [partRes, contractsRes] = await Promise.all([
        listTradingParticipants(),
        listContracts(contractParams),
      ]);

      setParticipants(
        partRes || { reportingPeriod: null, eligibleSellers: [], potentialBuyers: [] }
      );
      setContracts(contractsRes.data || []);
      setPagination(contractsRes.pagination || null);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load P2P marketplace data.'));
    } finally {
      setLoading(false);
    }
  }, [endDate, page, startDate, statusFilter]);

  useEffect(() => {
    loadMarketplace();
  }, [loadMarketplace]);

  const openCreateModal = (preselectedSellerId = '') => {
    const defaultSeller = preselectedSellerId
      ? String(preselectedSellerId)
      : isProsumer
      ? String(user.houseId)
      : participants.eligibleSellers[0]?.houseId
      ? String(participants.eligibleSellers[0].houseId)
      : '';

    const differentBuyer = participants.potentialBuyers.find(
      (b) => String(b.houseId) !== defaultSeller
    );

    const defaultBuyer = isConsumer
      ? String(user.houseId)
      : differentBuyer
      ? String(differentBuyer.houseId)
      : participants.potentialBuyers[0]?.houseId
      ? String(participants.potentialBuyers[0].houseId)
      : '';

    setProsumerSide(preselectedSellerId && isProsumer ? 'BUY' : 'SELL');
    setForm({
      sellerHouseId:
        preselectedSellerId && isProsumer ? String(preselectedSellerId) : defaultSeller,
      buyerHouseId:
        preselectedSellerId && isProsumer ? String(user.houseId) : defaultBuyer,
      contractDate: getTodayIsoDate(),
      unitsAgreed: '',
      pricePerUnit: '5.00',
      contractStatus: 'ACTIVE',
    });
    setFormError('');
    setCreateOpen(true);
  };

  const handleProsumerSideChange = (side) => {
    setProsumerSide(side);
    if (side === 'SELL') {
      setForm((f) => ({
        ...f,
        sellerHouseId: String(user.houseId),
        buyerHouseId: participants.potentialBuyers[0]?.houseId
          ? String(participants.potentialBuyers[0].houseId)
          : '',
      }));
    } else {
      setForm((f) => ({
        ...f,
        sellerHouseId: participants.eligibleSellers[0]?.houseId
          ? String(participants.eligibleSellers[0].houseId)
          : '',
        buyerHouseId: String(user.houseId),
      }));
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        sellerHouseId: Number(form.sellerHouseId),
        buyerHouseId: Number(form.buyerHouseId),
        contractDate: form.contractDate,
        unitsAgreed: Number(form.unitsAgreed),
        pricePerUnit: Number(form.pricePerUnit),
        contractStatus: isAdmin ? form.contractStatus : 'ACTIVE',
      };
      const created = await createContract(payload);
      setSuccessMsg(
        `Created P2P Contract #${created.ContractID} (${formatKwh(created.UnitsAgreed)} @ ${formatCurrency(created.PricePerUnit)}/kWh).`
      );
      setCreateOpen(false);
      await loadMarketplace();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to create P2P contract.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (contractId, nextStatus) => {
    setError('');
    setSuccessMsg('');
    try {
      await updateContract(contractId, { contractStatus: nextStatus });
      setSuccessMsg(`Contract #${contractId} updated to ${nextStatus}.`);
      await loadMarketplace();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to update contract status.'));
    }
  };

  const handleDelete = async (contractId) => {
    const confirmed = window.confirm(
      `Delete Contract #${contractId}? Any linked settlements will also be removed via CASCADE.`
    );
    if (!confirmed) return;

    setError('');
    setSuccessMsg('');
    try {
      await deleteContract(contractId);
      setSuccessMsg(`Contract #${contractId} deleted.`);
      await loadMarketplace();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to delete contract.'));
    }
  };

  const openContractDetails = async (contractId) => {
    setDetailModalOpen(true);
    setDetailLoading(true);
    setSelectedContract(null);
    try {
      const detail = await getContract(contractId);
      setSelectedContract(detail);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load contract details.'));
      setDetailModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const estimatedTotal =
    Number(form.unitsAgreed || 0) > 0 && Number(form.pricePerUnit || 0) > 0
      ? Number(form.unitsAgreed) * Number(form.pricePerUnit)
      : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            P2P Energy Marketplace & Contracts
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Discover eligible prosumers with active meters and manage peer-to-peer solar trading agreements.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          New P2P Contract
        </button>
      </div>

      <ErrorBanner message={error} onRetry={loadMarketplace} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg('')} />

      {loading ? (
        <LoadingState label="Loading eligible sellers and P2P contracts..." />
      ) : (
        <>
          {/* Eligible Sellers Strip */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sun className="h-5 w-5 text-amber-500" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Eligible Neighborhood Sellers
                  </h2>
                  <p className="text-xs text-slate-500">
                    Period: {participants.reportingPeriod?.label || 'Latest'} · Only PROSUMER / BOTH households with ACTIVE meters qualify under CHECK_SELLER
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                {participants.eligibleSellers.length} Eligible
              </span>
            </div>

            {participants.eligibleSellers.length === 0 ? (
              <EmptyState
                title="No other eligible sellers found"
                description="Households must have Role PROSUMER or BOTH and an ACTIVE smart meter."
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {participants.eligibleSellers.map((seller) => (
                  <div
                    key={seller.houseId}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {seller.ownerName}{' '}
                            <span className="text-xs text-slate-500">(#{seller.houseId})</span>
                          </p>
                          <p className="text-xs text-slate-500">{seller.address}</p>
                        </div>
                        <StatusBadge value={seller.householdRole} />
                      </div>

                      <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                        <span className="font-mono">{seller.meterNumber}</span>
                        <StatusBadge value={seller.meterStatus} />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3">
                      <div>
                        <p className="text-[11px] font-medium uppercase text-slate-500">
                          Period Surplus
                        </p>
                        <p className="font-display text-base font-bold text-emerald-700 tabular-nums">
                          {formatKwh(seller.surplusUnits)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openCreateModal(seller.houseId)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Buy Energy
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Contract Filters */}
          <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-600">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setPage(1);
                  setStatusFilter(e.target.value);
                }}
                className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">From Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setPage(1);
                  setStartDate(e.target.value);
                }}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600">To Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setPage(1);
                  setEndDate(e.target.value);
                }}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setPage(1);
                setStatusFilter('');
                setStartDate('');
                setEndDate('');
              }}
              className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Reset
            </button>
          </div>

          {/* Contracts Table */}
          {contracts.length === 0 ? (
            <EmptyState
              icon={Repeat}
              title="No P2P contracts found"
              description="Create a new P2P trading contract or adjust your filter criteria."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Contract</th>
                      <th className="px-4 py-3">Seller → Buyer</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Units Agreed</th>
                      <th className="px-4 py-3">Price / kWh</th>
                      <th className="px-4 py-3">Settled / Remaining</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contracts.map((c) => {
                      const canComplete =
                        c.ContractStatus === 'ACTIVE' &&
                        (isAdmin || (isProsumer && c.SellerHouseID === user?.houseId));
                      const canCancel =
                        c.ContractStatus === 'ACTIVE' &&
                        (isAdmin ||
                          c.SellerHouseID === user?.houseId ||
                          c.BuyerHouseID === user?.houseId);

                      return (
                        <tr key={c.ContractID} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                            #{c.ContractID}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">
                              {c.SellerOwnerName || `House #${c.SellerHouseID}`} →{' '}
                              {c.BuyerOwnerName || `House #${c.BuyerHouseID}`}
                            </p>
                            <p className="text-xs text-slate-500">
                              #{c.SellerHouseID} → #{c.BuyerHouseID}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{formatDate(c.ContractDate)}</td>
                          <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                            {formatKwh(c.UnitsAgreed)}
                          </td>
                          <td className="px-4 py-3 text-slate-700 tabular-nums">
                            {formatCurrency(c.PricePerUnit)}
                          </td>
                          <td className="px-4 py-3 text-xs tabular-nums">
                            <span className="font-semibold text-emerald-700">
                              {formatKwh(c.SettledUnits)}
                            </span>
                            <span className="text-slate-400"> / </span>
                            <span className="text-slate-600">{formatKwh(c.RemainingUnits)} left</span>
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge value={c.ContractStatus} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openContractDetails(c.ContractID)}
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                                title="View contract details"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              {canComplete && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(c.ContractID, 'COMPLETED')}
                                  className="rounded-lg border border-blue-200 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                                >
                                  Complete
                                </button>
                              )}
                              {canCancel && (
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(c.ContractID, 'CANCELLED')}
                                  className="rounded-lg border border-amber-200 px-2 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50"
                                >
                                  Cancel
                                </button>
                              )}
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDelete(c.ContractID)}
                                  className="rounded-lg border border-slate-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                  title="Delete contract"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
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
        </>
      )}

      {/* Create Contract Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Peer-to-Peer Energy Contract"
        subtitle="Validated by application rules, CHK_DIFFERENT_HOUSES, and MySQL CHECK_SELLER trigger."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <ErrorBanner message={formError} />

          {isProsumer && (
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => handleProsumerSideChange('SELL')}
                className={`rounded-md py-2 ${
                  prosumerSide === 'SELL' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                Sell My Surplus Energy
              </button>
              <button
                type="button"
                onClick={() => handleProsumerSideChange('BUY')}
                className={`rounded-md py-2 ${
                  prosumerSide === 'BUY' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                Buy From Neighbor
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Seller Household
            </label>
            {isProsumer && prosumerSide === 'SELL' ? (
              <input
                type="text"
                disabled
                value={`House #${user.houseId} · ${user.name} (Your Household)`}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700"
              />
            ) : (
              <select
                required
                value={form.sellerHouseId}
                onChange={(e) => setForm((f) => ({ ...f, sellerHouseId: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Select eligible seller...</option>
                {participants.eligibleSellers.map((s) => (
                  <option key={s.houseId} value={s.houseId}>
                    #{s.houseId} · {s.ownerName} ({s.householdRole}, Surplus: {formatKwh(s.surplusUnits)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Buyer Household
            </label>
            {isConsumer || (isProsumer && prosumerSide === 'BUY') ? (
              <input
                type="text"
                disabled
                value={`House #${user.houseId} · ${user.name} (Your Household)`}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-700"
              />
            ) : (
              <select
                required
                value={form.buyerHouseId}
                onChange={(e) => setForm((f) => ({ ...f, buyerHouseId: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              >
                <option value="">Select buyer household...</option>
                {participants.potentialBuyers.map((b) => (
                  <option key={b.houseId} value={b.houseId}>
                    #{b.houseId} · {b.ownerName} ({b.householdRole}, Deficit: {formatKwh(b.deficitUnits)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Contract Date
              </label>
              <input
                type="date"
                required
                value={form.contractDate}
                onChange={(e) => setForm((f) => ({ ...f, contractDate: e.target.value }))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Units (kWh)
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={form.unitsAgreed}
                onChange={(e) => setForm((f) => ({ ...f, unitsAgreed: e.target.value }))}
                placeholder="10.00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Price / kWh (₹)
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={form.pricePerUnit}
                onChange={(e) => setForm((f) => ({ ...f, pricePerUnit: e.target.value }))}
                placeholder="5.00"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          {estimatedTotal > 0 && (
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-emerald-900">Estimated Total Contract Value:</span>
              <span className="font-display text-sm font-bold text-emerald-800 tabular-nums">
                {formatCurrency(estimatedTotal)}
              </span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create Contract'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contract Detail Modal */}
      <Modal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={
          selectedContract
            ? `P2P Contract #${selectedContract.ContractID}`
            : 'Loading Contract...'
        }
        maxWidth="max-w-xl"
      >
        {detailLoading ? (
          <LoadingState label="Loading contract & settlement ledger..." />
        ) : (
          selectedContract && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-xs text-slate-500">Seller</p>
                  <p className="font-semibold text-slate-900">
                    #{selectedContract.SellerHouseID} · {selectedContract.SellerOwnerName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Buyer</p>
                  <p className="font-semibold text-slate-900">
                    #{selectedContract.BuyerHouseID} · {selectedContract.BuyerOwnerName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Units Agreed</p>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatKwh(selectedContract.UnitsAgreed)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Remaining Unsettled</p>
                  <p className="font-semibold text-emerald-700 tabular-nums">
                    {formatKwh(selectedContract.RemainingUnits)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Rate / Total Value</p>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(selectedContract.PricePerUnit)} ·{' '}
                    {formatCurrency(selectedContract.TotalContractValue)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Contract Status</p>
                  <div className="mt-0.5">
                    <StatusBadge value={selectedContract.ContractStatus} />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-600">
                  Linked Monthly Settlements
                </h3>
                {!selectedContract.settlements?.length ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No monthly settlements have been recorded for this contract yet.
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                    {selectedContract.settlements.map((s) => (
                      <div
                        key={s.SettlementID}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">
                            #{s.SettlementID} · {s.SettlementMonth}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold tabular-nums">
                            {formatKwh(s.UnitsTransferred)}
                          </span>
                          <StatusBadge value={s.SettlementStatus} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
