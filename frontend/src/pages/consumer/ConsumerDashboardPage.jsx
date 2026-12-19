import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Repeat, Sun, TrendingDown, Zap } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchDashboardConsumption, fetchDashboardSummary } from '../../api/dashboardApi';
import { listContracts, listEligibleSellers } from '../../api/contractApi';
import { getApiErrorMessage } from '../../api/client';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/DataState';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency, formatDate, formatKwh } from '../../utils/formatters';

export default function ConsumerDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [consData, setConsData] = useState(null);
  const [sellersInfo, setSellersInfo] = useState({ reportingPeriod: null, sellers: [] });
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadConsumerDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, consRes, sellersRes, contractsRes] = await Promise.all([
        fetchDashboardSummary(),
        fetchDashboardConsumption(),
        listEligibleSellers(),
        listContracts({ page: 1, limit: 8 }),
      ]);
      setSummary(sumRes);
      setConsData(consRes);
      setSellersInfo(sellersRes || { reportingPeriod: null, sellers: [] });
      setContracts(contractsRes.data || []);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load consumer dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConsumerDashboard();
  }, [loadConsumerDashboard]);

  if (loading) {
    return <LoadingState label="Loading your household demand and available solar sellers..." />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadConsumerDashboard} />;
  }

  const period = summary?.calculatedPeriodBalance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Consumer Portal
            </h1>
            {user?.household?.role && <StatusBadge value={user.household.role} />}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Household #{user?.houseId} · {user?.household?.address}
            {user?.meter && ` · Smart Meter ${user.meter.meterNumber} (${user.meter.meterStatus})`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/energy"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Consumption Log
          </Link>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Buy Solar Energy
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Consumed Units"
          value={formatKwh(summary?.totalConsumption)}
          subtitle="Cumulative meter consumption records"
          icon={Zap}
          tone="blue"
        />
        <StatCard
          title="Period Energy Deficit"
          value={formatKwh(period?.deficitInPeriod)}
          subtitle={`Reporting period: ${period?.reportingPeriod?.label || 'N/A'}`}
          icon={TrendingDown}
          tone="amber"
        />
        <StatCard
          title="Active Purchase Contracts"
          value={summary?.activeContracts ?? 0}
          subtitle={`Total Units Agreed: ${formatKwh(summary?.totalUnitsAgreed)}`}
          icon={Repeat}
          tone="navy"
        />
        <StatCard
          title="Eligible Solar Sellers"
          value={sellersInfo.sellers.length}
          subtitle="PROSUMER / BOTH houses with ACTIVE meters"
          icon={Sun}
          tone="green"
        />
      </div>

      {/* Consumption Chart + Eligible Sellers */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Household Electricity Consumption
              </h2>
              <p className="text-xs text-slate-500">
                Daily recorded consumption in kWh for House #{user?.houseId}
              </p>
            </div>
            <Link
              to="/energy"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              View Records →
            </Link>
          </div>

          {!consData?.daily?.length ? (
            <EmptyState
              title="No consumption entries yet"
              description="Consumption records logged for your meter will appear here."
            />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={consData.daily}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} unit=" kWh" />
                  <Tooltip
                    formatter={(val) => formatKwh(val)}
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid #e2e8f0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="totalUnits"
                    name="Consumed Units"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Available Eligible Sellers */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Available Solar Sellers
              </h2>
              <p className="text-xs text-slate-500">
                Period: {sellersInfo.reportingPeriod?.label || 'Latest'}
              </p>
            </div>
            <Link
              to="/marketplace"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              Create Contract →
            </Link>
          </div>

          {sellersInfo.sellers.length === 0 ? (
            <EmptyState title="No eligible sellers currently active" />
          ) : (
            <div className="space-y-3 overflow-y-auto">
              {sellersInfo.sellers.map((s) => (
                <div
                  key={s.houseId}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {s.ownerName} <span className="text-xs text-slate-500">(#{s.houseId})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.address} · {s.meterNumber}
                      </p>
                    </div>
                    <StatusBadge value={s.householdRole} />
                  </div>
                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/80 pt-2 text-xs">
                    <span className="text-slate-600">Period Surplus:</span>
                    <span className="font-bold text-emerald-700 tabular-nums">
                      {formatKwh(s.surplusUnits)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Purchase History */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Energy Purchase History
          </h2>
          <Link
            to="/settlements"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
          >
            View Settlements →
          </Link>
        </div>

        {contracts.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No purchase contracts yet"
              description="Visit the P2P Marketplace to purchase surplus solar energy from an eligible neighborhood seller."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Contract</th>
                  <th className="px-4 py-3">Seller</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Units Agreed</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Settled</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {contracts.map((c) => (
                  <tr key={c.ContractID} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      #{c.ContractID}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {c.SellerOwnerName || `House #${c.SellerHouseID}`}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{formatDate(c.ContractDate)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums">
                      {formatKwh(c.UnitsAgreed)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 tabular-nums">
                      {formatCurrency(c.PricePerUnit)}/kWh
                    </td>
                    <td className="px-4 py-3 text-slate-700 tabular-nums">
                      {formatKwh(c.SettledUnits)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={c.ContractStatus} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
