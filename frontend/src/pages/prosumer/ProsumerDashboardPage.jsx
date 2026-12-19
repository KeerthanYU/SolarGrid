import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Gauge, Repeat, Sun, Zap } from 'lucide-react';
import {
  Area,
  AreaChart,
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
  fetchRecentActivity,
} from '../../api/dashboardApi';
import { getApiErrorMessage } from '../../api/client';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/DataState';
import { StatCard } from '../../components/StatCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../hooks/useAuth';
import { formatCurrency, formatDate, formatKwh } from '../../utils/formatters';

function mergeSeries(genDaily = [], consDaily = []) {
  const map = new Map();
  for (const g of genDaily) {
    map.set(g.date, { date: g.date, generation: Number(g.totalUnits || 0), consumption: 0 });
  }
  for (const c of consDaily) {
    const row = map.get(c.date) || { date: c.date, generation: 0, consumption: 0 };
    row.consumption = Number(c.totalUnits || 0);
    map.set(c.date, row);
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export default function ProsumerDashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [genData, setGenData] = useState(null);
  const [consData, setConsData] = useState(null);
  const [recent, setRecent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProsumerDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, genRes, consRes, actRes] = await Promise.all([
        fetchDashboardSummary(),
        fetchDashboardGeneration(),
        fetchDashboardConsumption(),
        fetchRecentActivity({ limit: 6 }),
      ]);
      setSummary(sumRes);
      setGenData(genRes);
      setConsData(consRes);
      setRecent(actRes);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load prosumer dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProsumerDashboard();
  }, [loadProsumerDashboard]);

  const mergedTrend = useMemo(
    () => mergeSeries(genData?.daily, consData?.daily),
    [genData, consData]
  );

  if (loading) {
    return <LoadingState label="Loading your household solar telemetry..." />;
  }

  if (error) {
    return <ErrorBanner message={error} onRetry={loadProsumerDashboard} />;
  }

  const period = summary?.calculatedPeriodBalance;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Prosumer Portal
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
            Log Generation / Demand
          </Link>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Trade Energy
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Generated Units"
          value={formatKwh(summary?.totalGeneration)}
          subtitle="Stored solar generation for your meter"
          icon={Sun}
          tone="amber"
        />
        <StatCard
          title="Total Consumed Units"
          value={formatKwh(summary?.totalConsumption)}
          subtitle="Stored household electricity demand"
          icon={Zap}
          tone="blue"
        />
        <StatCard
          title="Period Surplus Energy"
          value={formatKwh(period?.surplusInPeriod)}
          subtitle={`Period ${period?.reportingPeriod?.label || 'N/A'} (${formatKwh(period?.generatedInPeriod)} gen - ${formatKwh(period?.consumedInPeriod)} cons)`}
          icon={Activity}
          tone="green"
        />
        <StatCard
          title="Active P2P Contracts"
          value={summary?.activeContracts ?? 0}
          subtitle={`Agreed: ${formatKwh(summary?.totalUnitsAgreed)} · Settled: ${formatKwh(summary?.settlementSummary?.totalUnitsTransferred)}`}
          icon={Repeat}
          tone="navy"
        />
      </div>

      {/* Meter Alert if not ACTIVE */}
      {user?.meter && user.meter.meterStatus !== 'ACTIVE' && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Gauge className="h-5 w-5 shrink-0 text-amber-600" />
          <span>
            Your smart meter <strong>{user.meter.meterNumber}</strong> is currently{' '}
            <strong>{user.meter.meterStatus}</strong>. Per the database{' '}
            <code>CHECK_SELLER</code> rule, an <strong>ACTIVE</strong> meter is required to
            initiate new sales contracts.
          </span>
        </div>
      )}

      {/* Charts */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Household Energy Generation vs. Consumption
            </h2>
            <p className="text-xs text-slate-500">
              Daily kWh generated by your solar array compared with household consumption
            </p>
          </div>
          <Link
            to="/analytics"
            className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
          >
            Detailed Analytics →
          </Link>
        </div>

        {mergedTrend.length === 0 ? (
          <EmptyState
            title="No energy readings recorded for your household yet"
            description="Record solar generation or consumption readings from the Energy Monitoring page."
          />
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mergedTrend}>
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
                <Area
                  type="monotone"
                  dataKey="generation"
                  name="Solar Generation"
                  stroke="#f59e0b"
                  fill="#fef3c7"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="consumption"
                  name="Electricity Consumption"
                  stroke="#2563eb"
                  fill="#dbeafe"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Recent Contracts & Settlements */}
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
              Manage Contracts →
            </Link>
          </div>
          {!recent?.recentContracts?.length ? (
            <div className="p-5">
              <EmptyState title="No contracts found for your household" />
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
                      {c.SellerHouseID === user?.houseId
                        ? `Sold to ${c.BuyerOwnerName || `House #${c.BuyerHouseID}`}`
                        : `Bought from ${c.SellerOwnerName || `House #${c.SellerHouseID}`}`}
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
              Recent Settlements
            </h2>
            <Link
              to="/settlements"
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
            >
              View Settlements →
            </Link>
          </div>
          {!recent?.recentSettlements?.length ? (
            <div className="p-5">
              <EmptyState title="No settlements found for your household" />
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
