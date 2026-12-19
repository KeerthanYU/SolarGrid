import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Plus, Sun, Zap } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  createConsumption,
  createGeneration,
  listConsumption,
  listGeneration,
} from '../../api/energyApi';
import {
  fetchDashboardConsumption,
  fetchDashboardEnergyBalance,
  fetchDashboardGeneration,
} from '../../api/dashboardApi';
import { listMeters } from '../../api/meterApi';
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
import { formatDate, formatKwh, getTodayIsoDate } from '../../utils/formatters';

function mergeDailySeries(genDaily = [], consDaily = []) {
  const map = new Map();
  for (const g of genDaily) {
    map.set(g.date, { date: g.date, generation: Number(g.totalUnits || 0), consumption: 0 });
  }
  for (const c of consDaily) {
    const existing = map.get(c.date) || { date: c.date, generation: 0, consumption: 0 };
    existing.consumption = Number(c.totalUnits || 0);
    map.set(c.date, existing);
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export default function EnergyMonitoringPage() {
  const { user } = useAuth();
  const isAdmin = user?.userRole === 'ADMIN';
  const canViewGeneration = user?.userRole === 'ADMIN' || user?.userRole === 'PROSUMER';

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [houseFilter, setHouseFilter] = useState('');

  const [meters, setMeters] = useState([]);
  const [genPage, setGenPage] = useState(1);
  const [consPage, setConsPage] = useState(1);
  const [genRecords, setGenRecords] = useState([]);
  const [genPagination, setGenPagination] = useState(null);
  const [consRecords, setConsRecords] = useState([]);
  const [consPagination, setConsPagination] = useState(null);
  const [genChart, setGenChart] = useState([]);
  const [consChart, setConsChart] = useState([]);
  const [balanceData, setBalanceData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [modalMode, setModalMode] = useState(null); // 'generation' | 'consumption' | null
  const [recordForm, setRecordForm] = useState({
    meterId: '',
    date: getTodayIsoDate(),
    units: '',
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadEnergyData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const commonFilter = {};
      if (startDate) commonFilter.startDate = startDate;
      if (endDate) commonFilter.endDate = endDate;
      if (isAdmin && houseFilter) commonFilter.houseId = Number(houseFilter);

      const tasks = [
        listConsumption({ ...commonFilter, page: consPage, limit: 8 }),
        fetchDashboardConsumption(commonFilter),
        fetchDashboardEnergyBalance(commonFilter),
        listMeters({ page: 1, limit: 100 }),
      ];

      if (canViewGeneration) {
        tasks.push(listGeneration({ ...commonFilter, page: genPage, limit: 8 }));
        tasks.push(fetchDashboardGeneration(commonFilter));
      }

      const results = await Promise.all(tasks);
      const [consListRes, consChartRes, balRes, metersRes] = results;

      setConsRecords(consListRes.data || []);
      setConsPagination(consListRes.pagination || null);
      setConsChart(consChartRes?.daily || []);
      setBalanceData(balRes || null);
      setMeters(metersRes.data || []);

      if (canViewGeneration) {
        const genListRes = results[4];
        const genChartRes = results[5];
        setGenRecords(genListRes.data || []);
        setGenPagination(genListRes.pagination || null);
        setGenChart(genChartRes?.daily || []);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load energy monitoring records.'));
    } finally {
      setLoading(false);
    }
  }, [canViewGeneration, consPage, endDate, genPage, houseFilter, isAdmin, startDate]);

  useEffect(() => {
    loadEnergyData();
  }, [loadEnergyData]);

  const combinedChart = useMemo(
    () => mergeDailySeries(genChart, consChart),
    [genChart, consChart]
  );

  const openLogModal = (mode) => {
    const defaultMeterId = user?.meter?.meterId
      ? String(user.meter.meterId)
      : meters[0]?.MeterID
      ? String(meters[0].MeterID)
      : '';

    setModalMode(mode);
    setRecordForm({
      meterId: defaultMeterId,
      date: getTodayIsoDate(),
      units: '',
    });
    setFormError('');
  };

  const handleCreateRecord = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      if (modalMode === 'generation') {
        const created = await createGeneration({
          meterId: recordForm.meterId ? Number(recordForm.meterId) : undefined,
          generationDate: recordForm.date,
          unitsGenerated: Number(recordForm.units),
        });
        setSuccessMsg(
          `Logged ${formatKwh(created.UnitsGenerated)} solar generation for ${created.MeterNumber}.`
        );
      } else {
        const created = await createConsumption({
          meterId: recordForm.meterId ? Number(recordForm.meterId) : undefined,
          consumptionDate: recordForm.date,
          unitsConsumed: Number(recordForm.units),
        });
        setSuccessMsg(
          `Logged ${formatKwh(created.UnitsConsumed)} consumption for ${created.MeterNumber}.`
        );
      }
      setModalMode(null);
      await loadEnergyData();
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to record energy entry.'));
    } finally {
      setSaving(false);
    }
  };

  const resetFilters = () => {
    setStartDate('');
    setEndDate('');
    setHouseFilter('');
    setGenPage(1);
    setConsPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Energy Monitoring & Balance
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect stored meter records from MySQL and compare period-matched generation against consumption.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canViewGeneration && (
            <button
              type="button"
              onClick={() => openLogModal('generation')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600"
            >
              <Plus className="h-3.5 w-3.5" />
              Log Generation
            </button>
          )}
          <button
            type="button"
            onClick={() => openLogModal('consumption')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Consumption
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setGenPage(1);
              setConsPage(1);
              setStartDate(e.target.value);
            }}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setGenPage(1);
              setConsPage(1);
              setEndDate(e.target.value);
            }}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        {isAdmin && (
          <div>
            <label className="block text-xs font-semibold text-slate-600">Household</label>
            <select
              value={houseFilter}
              onChange={(e) => {
                setGenPage(1);
                setConsPage(1);
                setHouseFilter(e.target.value);
              }}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="">All Households</option>
              {meters
                .filter((m) => m.HouseID)
                .map((m) => (
                  <option key={m.MeterID} value={m.HouseID}>
                    #{m.HouseID} · {m.OwnerName} ({m.MeterNumber})
                  </option>
                ))}
            </select>
          </div>
        )}
        <button
          type="button"
          onClick={resetFilters}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Reset Filters
        </button>
      </div>

      <ErrorBanner message={error} onRetry={loadEnergyData} />
      <SuccessBanner message={successMsg} onDismiss={() => setSuccessMsg('')} />

      {loading ? (
        <LoadingState label="Loading meter records and energy balance..." />
      ) : (
        <>
          {/* Combined Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Generation vs. Consumption Trend
                </h2>
                <p className="text-xs text-slate-500">
                  Based on recorded ENERGY_GENERATION and ENERGY_CONSUMPTION database rows
                </p>
              </div>
              {balanceData?.reportingPeriod && (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  Period: {balanceData.reportingPeriod.label}
                </span>
              )}
            </div>

            {combinedChart.length === 0 ? (
              <EmptyState title="No chart data in selected range" />
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={combinedChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748b' }} unit=" kWh" />
                    <Tooltip formatter={(val) => formatKwh(val)} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {canViewGeneration && (
                      <Bar
                        dataKey="generation"
                        name="Generated (kWh)"
                        fill="#f59e0b"
                        radius={[4, 4, 0, 0]}
                      />
                    )}
                    <Bar
                      dataKey="consumption"
                      name="Consumed (kWh)"
                      fill="#2563eb"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Calculated Period Energy Balance */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-600" />
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Calculated Household Energy Balance ({balanceData?.reportingPeriod?.label || 'N/A'})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Surplus = Generation − Consumption within the matching reporting period
                  </p>
                </div>
              </div>
              {balanceData?.totals && (
                <div className="flex flex-wrap gap-3 text-xs font-semibold">
                  <span className="text-emerald-700">
                    Period Surplus: {formatKwh(balanceData.totals.surplusUnits)}
                  </span>
                  <span className="text-amber-700">
                    Period Deficit: {formatKwh(balanceData.totals.deficitUnits)}
                  </span>
                </div>
              )}
            </div>

            {!balanceData?.households?.length ? (
              <div className="p-5">
                <EmptyState title="No household balance data for this period" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Household</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Generated</th>
                      <th className="px-4 py-3">Consumed</th>
                      <th className="px-4 py-3">Surplus</th>
                      <th className="px-4 py-3">Deficit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {balanceData.households.map((h) => (
                      <tr key={h.houseId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-900">
                          #{h.houseId} · {h.ownerName}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={h.householdRole} />
                        </td>
                        <td className="px-4 py-3 text-amber-700 tabular-nums">
                          {formatKwh(h.generatedUnits)}
                        </td>
                        <td className="px-4 py-3 text-blue-700 tabular-nums">
                          {formatKwh(h.consumedUnits)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700 tabular-nums">
                          {formatKwh(h.surplusUnits)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-rose-700 tabular-nums">
                          {formatKwh(h.deficitUnits)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Separate Generation and Consumption Tables */}
          <div className={`grid gap-6 ${canViewGeneration ? 'lg:grid-cols-2' : 'lg:grid-cols-1'}`}>
            {canViewGeneration && (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                  <Sun className="h-4 w-4 text-amber-500" />
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Solar Generation Records
                  </h2>
                </div>
                {genRecords.length === 0 ? (
                  <div className="p-5">
                    <EmptyState title="No solar generation records found" />
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Date</th>
                            <th className="px-4 py-3">Household / Meter</th>
                            <th className="px-4 py-3 text-right">Generated</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {genRecords.map((g) => (
                            <tr key={g.GenerationID} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3 text-slate-700">
                                {formatDate(g.GenerationDate)}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium text-slate-900">{g.OwnerName}</p>
                                <p className="font-mono text-xs text-slate-500">{g.MeterNumber}</p>
                              </td>
                              <td className="px-4 py-3 text-right font-semibold text-amber-700 tabular-nums">
                                {formatKwh(g.UnitsGenerated)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <PaginationBar pagination={genPagination} onPageChange={setGenPage} />
                  </>
                )}
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
                <Zap className="h-4 w-4 text-blue-600" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Electricity Consumption Records
                </h2>
              </div>
              {consRecords.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="No consumption records found" />
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Household / Meter</th>
                          <th className="px-4 py-3 text-right">Consumed</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {consRecords.map((c) => (
                          <tr key={c.ConsumptionID} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 text-slate-700">
                              {formatDate(c.ConsumptionDate)}
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium text-slate-900">{c.OwnerName}</p>
                              <p className="font-mono text-xs text-slate-500">{c.MeterNumber}</p>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-blue-700 tabular-nums">
                              {formatKwh(c.UnitsConsumed)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationBar pagination={consPagination} onPageChange={setConsPage} />
                </>
              )}
            </div>
          </div>
        </>
      )}

      {/* Log Generation / Consumption Modal */}
      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={
          modalMode === 'generation'
            ? 'Record Solar Energy Generation'
            : 'Record Electricity Consumption'
        }
        subtitle="Entries are persisted directly to the MySQL ENERGY_GENERATION / ENERGY_CONSUMPTION table."
      >
        <form onSubmit={handleCreateRecord} className="space-y-4">
          <ErrorBanner message={formError} />

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              Smart Meter
            </label>
            <select
              required
              disabled={!isAdmin}
              value={recordForm.meterId}
              onChange={(e) => setRecordForm((f) => ({ ...f, meterId: e.target.value }))}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              <option value="">Select smart meter...</option>
              {meters
                .filter((m) =>
                  modalMode === 'generation'
                    ? ['PROSUMER', 'BOTH'].includes(m.HouseholdRole)
                    : true
                )
                .map((m) => (
                  <option key={m.MeterID} value={m.MeterID}>
                    {m.MeterNumber} · #{m.HouseID} {m.OwnerName} ({m.MeterStatus})
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Date
              </label>
              <input
                type="date"
                required
                value={recordForm.date}
                onChange={(e) => setRecordForm((f) => ({ ...f, date: e.target.value }))}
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
                min="0"
                step="0.01"
                value={recordForm.units}
                onChange={(e) => setRecordForm((f) => ({ ...f, units: e.target.value }))}
                placeholder="e.g. 14.50"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
