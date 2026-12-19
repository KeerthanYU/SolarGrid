import { useCallback, useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  fetchDashboardConsumption,
  fetchDashboardEnergyBalance,
  fetchDashboardGeneration,
  fetchDashboardTrading,
} from '../../api/dashboardApi';
import { listHouseholds } from '../../api/householdApi';
import { getApiErrorMessage } from '../../api/client';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/DataState';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency, formatKwh } from '../../utils/formatters';

export default function AnalyticsPage() {
  const { user } = useAuth();
  const isAdmin = user?.userRole === 'ADMIN';

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [houseFilter, setHouseFilter] = useState('');

  const [households, setHouseholds] = useState([]);
  const [genData, setGenData] = useState(null);
  const [consData, setConsData] = useState(null);
  const [tradingData, setTradingData] = useState(null);
  const [balanceData, setBalanceData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rangeParams = {};
      if (startDate) rangeParams.startDate = startDate;
      if (endDate) rangeParams.endDate = endDate;
      if (isAdmin && houseFilter) rangeParams.houseId = Number(houseFilter);

      const balanceParams = { ...rangeParams };
      if (monthFilter && !startDate && !endDate) {
        balanceParams.month = monthFilter;
      }

      const tasks = [
        fetchDashboardGeneration(rangeParams),
        fetchDashboardConsumption(rangeParams),
        fetchDashboardTrading({
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        }),
        fetchDashboardEnergyBalance(balanceParams),
      ];
      if (isAdmin) {
        tasks.push(listHouseholds({ page: 1, limit: 100 }));
      }

      const [genRes, consRes, tradRes, balRes, hhRes] = await Promise.all(tasks);
      setGenData(genRes);
      setConsData(consRes);
      setTradingData(tradRes);
      setBalanceData(balRes);
      if (hhRes) {
        setHouseholds(hhRes.data || []);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load analytics reports.'));
    } finally {
      setLoading(false);
    }
  }, [endDate, houseFilter, isAdmin, monthFilter, startDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Reports & Energy Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            SQL-aggregated generation, consumption, P2P trading, and period-matched surplus/deficit analytics.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="block text-xs font-semibold text-slate-600">Start Date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">End Date</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600">
            Balance Month (YYYY-MM)
          </label>
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            disabled={Boolean(startDate || endDate)}
            className="mt-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-100"
          />
        </div>
        {isAdmin && (
          <div>
            <label className="block text-xs font-semibold text-slate-600">Household</label>
            <select
              value={houseFilter}
              onChange={(e) => setHouseFilter(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="">All Households</option>
              {households.map((h) => (
                <option key={h.HouseID} value={h.HouseID}>
                  #{h.HouseID} · {h.OwnerName}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setStartDate('');
            setEndDate('');
            setMonthFilter('');
            setHouseFilter('');
          }}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          Reset
        </button>
      </div>

      <ErrorBanner message={error} onRetry={loadAnalytics} />

      {loading ? (
        <LoadingState label="Running SQL analytics aggregations..." />
      ) : (
        <>
          {/* Generation & Consumption Trend Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-slate-900">
                Solar Generation Trend (kWh)
              </h2>
              <p className="mb-4 text-xs text-slate-500">Daily solar output across selected filter</p>
              {!genData?.daily?.length ? (
                <EmptyState title="No solar generation records in range" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={genData.daily}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} unit=" kWh" />
                      <Tooltip formatter={(val) => formatKwh(val)} />
                      <Line
                        type="monotone"
                        dataKey="totalUnits"
                        name="Generation"
                        stroke="#f59e0b"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-slate-900">
                Electricity Consumption Trend (kWh)
              </h2>
              <p className="mb-4 text-xs text-slate-500">Daily demand across selected filter</p>
              {!consData?.daily?.length ? (
                <EmptyState title="No consumption records in range" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={consData.daily}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} unit=" kWh" />
                      <Tooltip formatter={(val) => formatKwh(val)} />
                      <Line
                        type="monotone"
                        dataKey="totalUnits"
                        name="Consumption"
                        stroke="#2563eb"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Surplus/Deficit by Household & Trading Activity */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-slate-900">
                Household Surplus vs. Deficit ({balanceData?.reportingPeriod?.label || 'N/A'})
              </h2>
              <p className="mb-4 text-xs text-slate-500">
                Period-matched surplus (green) and deficit (amber) per household
              </p>
              {!balanceData?.households?.length ? (
                <EmptyState title="No household balance records available" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={balanceData.households}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="ownerName" tick={{ fontSize: 11, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} unit=" kWh" />
                      <Tooltip formatter={(val) => formatKwh(val)} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="surplusUnits"
                        name="Surplus (kWh)"
                        fill="#16a34a"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="deficitUnits"
                        name="Deficit (kWh)"
                        fill="#f59e0b"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-display text-base font-bold text-slate-900">
                P2P Energy Trading Activity
              </h2>
              <p className="mb-4 text-xs text-slate-500">
                Daily contracted volume (kWh) across P2P_CONTRACT records
              </p>
              {!tradingData?.dailyTrading?.length ? (
                <EmptyState title="No trading contracts in selected range" />
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={tradingData.dailyTrading}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#64748b' }} unit=" kWh" />
                      <Tooltip
                        formatter={(val, name) =>
                          name === 'Total Value' ? formatCurrency(val) : formatKwh(val)
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="totalUnitsAgreed"
                        name="Units Agreed (kWh)"
                        fill="#0f172a"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Household Breakdown Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-4">
              <BarChart3 className="h-4 w-4 text-emerald-600" />
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Monthly Household Energy Summary
                </h2>
                <p className="text-xs text-slate-500">
                  Grouped strictly by Household and Calendar Month
                </p>
              </div>
            </div>

            {!balanceData?.monthlyHistory?.length ? (
              <div className="p-5">
                <EmptyState title="No monthly breakdown records available" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Month</th>
                      <th className="px-4 py-3">Household</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Generated</th>
                      <th className="px-4 py-3">Consumed</th>
                      <th className="px-4 py-3">Surplus</th>
                      <th className="px-4 py-3">Deficit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {balanceData.monthlyHistory.map((row) => (
                      <tr
                        key={`${row.periodMonth}-${row.houseId}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {row.periodMonth}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          #{row.houseId} · {row.ownerName}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={row.householdRole} />
                        </td>
                        <td className="px-4 py-3 text-amber-700 tabular-nums">
                          {formatKwh(row.generatedUnits)}
                        </td>
                        <td className="px-4 py-3 text-blue-700 tabular-nums">
                          {formatKwh(row.consumedUnits)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700 tabular-nums">
                          {formatKwh(row.surplusUnits)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-rose-700 tabular-nums">
                          {formatKwh(row.deficitUnits)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
