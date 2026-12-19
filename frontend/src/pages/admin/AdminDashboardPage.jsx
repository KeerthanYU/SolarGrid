import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  FileCheck2,
  Gauge,
  Home,
  Repeat,
  Sun,
  Zap,
} from 'lucide-react';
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
  fetchDashboardConsumption,
  fetchDashboardGeneration,
  fetchDashboardSummary,
  fetchDashboardTrading,
  fetchRecentActivity,
} from '../../api/dashboardApi';
import { getApiErrorMessage } from '../../api/client';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/DataState';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { formatCurrency, formatDate, formatKwh } from '../../utils/formatters';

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

export default function AdminDashboardPage() {
  const [summary, setSummary] = useState(null);
  const [genData, setGenData] = useState(null);
  const [consData, setConsData] = useState(null);
  const [tradingData, setTradingData] = useState(null);
  const [recent, setRecent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, genRes, consRes, tradRes, actRes] = await Promise.all([
        fetchDashboardSummary(),
        fetchDashboardGeneration(),
        fetchDashboardConsumption(),
        fetchDashboardTrading(),
        fetchRecentActivity({ limit: 6 }),
      ]);
      setSummary(sumRes);
      setGenData(genRes);
      setConsData(consRes);
      setTradingData(tradRes);
      setRecent(actRes);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load admin dashboard metrics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const dailyComparison = useMemo(
    () => mergeDailySeries(genData?.daily, consData?.daily),
    [genData, consData]
  );

  if (loading) {
    return <LoadingState label="Loading neighborhood microgrid overview..." />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadDashboard} />;
  }

  const periodInfo = summary?.calculatedPeriodBalance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Microgrid Administration Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live database metrics across households, meters, energy flows, P2P contracts, and settlements.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/admin/households"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Manage Households
          </Link>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            P2P Marketplace
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Registered Households"
          value={summary?.totalHouseholds ?? 0}
          subtitle={`${summary?.householdRoles?.PROSUMER ?? 0} Prosumer · ${summary?.householdRoles?.CONSUMER ?? 0} Consumer · ${summary?.householdRoles?.BOTH ?? 0} Both`}
          icon={Home}
          tone="navy"
        />
        <StatCard
          title="Smart Meters"
          value={`${summary?.activeMeters ?? 0} / ${summary?.totalMeters ?? 0}`}
          subtitle={`Active: ${summary?.meterStatuses?.ACTIVE ?? 0} · Inactive: ${summary?.meterStatuses?.INACTIVE ?? 0} · Maint: ${summary?.meterStatuses?.MAINTENANCE ?? 0}`}
          icon={Gauge}
          tone="green"
        />
        <StatCard
          title="Total Energy Generated"
          value={formatKwh(summary?.totalGeneration)}
          subtitle="Cumulative stored ENERGY_GENERATION records"
          icon={Sun}
          tone="amber"
        />
        <StatCard
          title="Total Energy Consumed"
          value={formatKwh(summary?.totalConsumption)}
          subtitle="Cumulative stored ENERGY_CONSUMPTION records"
          icon={Zap}
          tone="blue"
        />
        <StatCard
          title="Calculated Period Surplus"
          value={formatKwh(periodInfo?.surplusInPeriod)}
          subtitle={`Period: ${periodInfo?.reportingPeriod?.label || 'N/A'} · Period Deficit: ${formatKwh(periodInfo?.deficitInPeriod)}`}
          icon={Activity}
          tone="green"
        />
        <StatCard
          title="Active P2P Contracts"
          value={summary?.activeContracts ?? 0}
          subtitle={`Total Units Agreed: ${formatKwh(summary?.totalUnitsAgreed)} · Settled: ${formatKwh(summary?.settlementSummary?.totalUnitsTransferred)}`}
          icon={Repeat}
          tone="navy"
        />
      </div>

      {/* Settlement Breakdown + Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Generation vs. Consumption Trend
              </h2>
              <p className="text-xs text-slate-500">
                Daily microgrid generation (kWh) compared against electricity demand (kWh)
              </p>
            </div>
            <Link
              to="/analytics"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              Full Analytics →
            </Link>
          </div>

          {dailyComparison.length === 0 ? (
            <EmptyState
              title="No energy records yet"
              description="Add generation or consumption meter entries to visualize daily microgrid trends."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyComparison}>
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
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="generation"
                    name="Solar Generation"
                    fill="#f59e0b"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="consumption"
                    name="Consumption"
                    fill="#2563eb"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Settlement & Trading Status Summary */}
        <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">
              Settlement & Contract Ledger
            </h2>
            <FileCheck2 className="h-4 w-4 text-slate-400" />
          </div>

          <div className="space-y-3 text-sm">
            {['PAID', 'PENDING', 'FAILED'].map((status) => {
              const entry = summary?.settlementSummary?.byStatus?.[status] || {
                count: 0,
                units: 0,
              };
              return (
                <div
                  key={status}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <StatusBadge value={status} />
                    <span className="text-xs text-slate-600">{entry.count} record(s)</span>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatKwh(entry.units)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-2 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Contract Breakdown
            </p>
            <div className="mt-2.5 space-y-2 text-xs">
              {(tradingData?.contractsByStatus || []).map((row) => (
                <div key={row.status} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StatusBadge value={row.status} />
                    <span className="text-slate-600">{row.contractCount} contracts</span>
                  </div>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatKwh(row.totalUnitsAgreed)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Link
            to="/settlements"
            className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Open Settlement Ledger
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Recent P2P Contracts
            </h2>
            <Link
              to="/marketplace"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              View All →
            </Link>
          </div>
          {!recent?.recentContracts?.length ? (
            <div className="p-5">
              <EmptyState title="No contracts recorded" />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.recentContracts.map((c) => (
                <div
                  key={c.ContractID}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {c.SellerOwnerName || `House #${c.SellerHouseID}`} →{' '}
                      {c.BuyerOwnerName || `House #${c.BuyerHouseID}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      Contract #{c.ContractID} · {formatDate(c.ContractDate)} ·{' '}
                      {formatCurrency(c.PricePerUnit)}/kWh
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatKwh(c.UnitsAgreed)}
                    </span>
                    <StatusBadge value={c.ContractStatus} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Recent Monthly Settlements
            </h2>
            <Link
              to="/settlements"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              View All →
            </Link>
          </div>
          {!recent?.recentSettlements?.length ? (
            <div className="p-5">
              <EmptyState title="No settlements recorded" />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recent.recentSettlements.map((s) => (
                <div
                  key={s.SettlementID}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {s.SettlementMonth} · Contract #{s.ContractID}
                    </p>
                    <p className="text-xs text-slate-500">
                      {s.SellerOwnerName || `House #${s.SellerHouseID}`} →{' '}
                      {s.BuyerOwnerName || `House #${s.BuyerHouseID}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900 tabular-nums">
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
    </div>
  );
}
