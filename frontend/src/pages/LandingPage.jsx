import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Gauge,
  Home,
  Leaf,
  ShieldCheck,
  Sun,
  Zap,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../hooks/useAuth';
import { fetchDashboardSummary } from '../api/dashboardApi';
import { formatKwh, getRoleHomePath } from '../utils/formatters';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Solar Generation & Metering',
    description:
      'Prosumer and hybrid households log rooftop solar generation and electricity demand through assigned active smart meters.',
    icon: Sun,
    tone: 'bg-amber-50 text-amber-600 border-amber-200',
  },
  {
    step: '02',
    title: 'Period-Matched Energy Balance',
    description:
      'SolarGrid calculates household surplus and deficit within the same reporting period rather than blending unrelated lifetime totals.',
    icon: Activity,
    tone: 'bg-emerald-50 text-emerald-600 border-emerald-200',
  },
  {
    step: '03',
    title: 'Verified P2P Contracts',
    description:
      'Eligible prosumers with active meters trade surplus kWh directly with neighboring households under database-enforced seller rules.',
    icon: Zap,
    tone: 'bg-blue-50 text-blue-600 border-blue-200',
  },
  {
    step: '04',
    title: 'Monthly Settlement Accounting',
    description:
      'Every kilowatt-hour settled is reconciled transactionally against agreed contract limits with transparent PENDING, PAID, and FAILED tracking.',
    icon: FileCheck2,
    tone: 'bg-slate-100 text-slate-800 border-slate-200',
  },
];

const BENEFITS = [
  {
    title: 'Local Clean Energy Circulation',
    detail:
      'Surplus rooftop generation stays inside the neighborhood microgrid, lowering transmission losses and grid dependency.',
    icon: Leaf,
  },
  {
    title: 'Database-Enforced Integrity',
    detail:
      'Built directly on MySQL constraints and the CHECK_SELLER trigger so ineligible sellers and self-trades are blocked at the database layer.',
    icon: ShieldCheck,
  },
  {
    title: 'One-Meter-Per-Household Traceability',
    detail:
      'Every generation and consumption entry traces back to a unique smart meter and household role (PROSUMER, CONSUMER, or BOTH).',
    icon: Gauge,
  },
  {
    title: 'Role-Scoped Access Control',
    detail:
      'Dedicated portals for Grid Administrators, Prosumers, and Consumers keep household records isolated and actionable.',
    icon: Home,
  },
];

export default function LandingPage() {
  const { user, isAuthenticated } = useAuth();
  const [liveSummary, setLiveSummary] = useState(null);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated) {
      setLiveSummary(null);
      return undefined;
    }
    fetchDashboardSummary()
      .then((data) => {
        if (active) setLiveSummary(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const dashboardHref = user ? getRoleHomePath(user.userRole) : '/login';

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" aria-label="SolarGrid Home">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#how-it-works" className="hover:text-slate-900">
              How It Works
            </a>
            <a href="#benefits" className="hover:text-slate-900">
              Community Benefits
            </a>
            <a href="#roles" className="hover:text-slate-900">
              Microgrid Roles
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to={dashboardHref}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-lg px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:inline-flex"
                >
                  Sign In
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
                >
                  Explore Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-slate-50/70">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-20">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <Sun className="h-3.5 w-3.5 text-amber-500" />
              Powering Communities Through Shared Solar Energy
            </div>

            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Peer-to-Peer Solar Energy Trading for Connected Neighborhoods
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              SolarGrid connects rooftop solar producers and energy-consuming households on a
              single transparent microgrid platform—tracking smart meter records, period-matched
              energy balances, peer-to-peer contracts, and monthly settlements.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to={dashboardHref}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700"
              >
                {isAuthenticated ? 'Go to Your Dashboard' : 'Explore Dashboard'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                How P2P Trading Works
              </a>
            </div>
          </div>

          {/* Right Panel: Live Authenticated Snapshot OR Authentic Architecture Overview */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {liveSummary ? 'Live Microgrid Snapshot' : 'Platform Overview'}
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold text-slate-900">
                    {liveSummary
                      ? liveSummary.scope === 'MICROGRID'
                        ? 'Neighborhood Microgrid Metrics'
                        : `Household #${liveSummary.houseId} Summary`
                      : 'MySQL-Backed Energy Ledger'}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  {liveSummary ? 'Live DB' : 'Verified Schema'}
                </span>
              </div>

              {liveSummary ? (
                <div className="mt-5 grid grid-cols-2 gap-3.5">
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
                    <p className="text-xs font-medium text-amber-800">Total Generation</p>
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {formatKwh(liveSummary.totalGeneration)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                    <p className="text-xs font-medium text-blue-800">Total Consumption</p>
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {formatKwh(liveSummary.totalConsumption)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <p className="text-xs font-medium text-emerald-800">Period Surplus</p>
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {formatKwh(liveSummary.calculatedPeriodBalance?.surplusInPeriod)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-medium text-slate-600">Active Contracts</p>
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {liveSummary.activeContracts}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/50 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Sun className="h-5 w-5 text-amber-500" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Solar Generation</p>
                        <p className="text-xs text-slate-600">Logged per active meter (kWh)</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-amber-700">PROSUMER / BOTH</span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Zap className="h-5 w-5 text-blue-600" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">Demand & Deficit</p>
                        <p className="text-xs text-slate-600">Period-matched load monitoring</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-blue-700">ALL HOUSEHOLDS</span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900">P2P Trading & Settlement</p>
                        <p className="text-xs text-slate-600">Protected by CHECK_SELLER trigger</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-700">MySQL Ledger</span>
                  </div>

                  <p className="pt-1 text-center text-xs text-slate-500">
                    Sign in to view real-time database metrics from <code className="font-mono text-slate-700">solar_microgrid_db</code>.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
            End-to-End Microgrid Workflow
          </p>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            How Peer-to-Peer Solar Trading Works
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Every step maps directly to normalized relational records in MySQL—preserving smart meter
            traceability, contract eligibility, and monthly settlement accuracy.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-lg border ${item.tone}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-display text-xs font-bold text-slate-400">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-base font-bold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Benefits */}
      <section id="benefits" className="border-y border-slate-200 bg-slate-50/70">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              Platform Capabilities
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Built for Neighborhood Transparency & DBMS Correctness
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {BENEFITS.map((benefit) => {
              const Icon = benefit.icon;
              return (
                <div
                  key={benefit.title}
                  className="flex gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-emerald-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {benefit.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {benefit.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Microgrid Roles */}
      <section id="roles" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">
              Role-Based Portals
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Dedicated Experience for Every Microgrid Participant
            </h2>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Get Started
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <span className="inline-flex rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
              ADMIN
            </span>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
              Grid Administrator
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Full operational control over households, 1:1 smart meters, user accounts, P2P contracts,
              monthly settlements, and neighborhood-wide analytics.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-white p-6 shadow-sm">
            <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
              PROSUMER
            </span>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
              Solar Producer / Hybrid
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Monitors rooftop generation, household demand, period-matched surplus kWh, P2P trading
              offers, and monthly settlement progress.
            </p>
          </div>

          <div className="rounded-xl border border-blue-200 bg-white p-6 shadow-sm">
            <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-600/20">
              CONSUMER
            </span>
            <h3 className="mt-4 font-display text-lg font-bold text-slate-900">
              Energy Consumer
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Tracks household electricity consumption, discovers eligible solar sellers with active
              meters, creates purchase contracts, and reviews settlements.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-900 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <Logo dark />
          <p className="text-xs">
            SOLARGRID — P2P Neighborhood Solar Microgrid Management System · Powering Communities Through Shared Solar Energy
          </p>
        </div>
      </footer>
    </div>
  );
}
