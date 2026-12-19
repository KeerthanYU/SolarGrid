import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import DashboardLayout from './layouts/DashboardLayout';
import { ProtectedRoute } from './routes/ProtectedRoute';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import HouseholdsPage from './pages/admin/HouseholdsPage';
import MetersPage from './pages/admin/MetersPage';
import UsersPage from './pages/admin/UsersPage';
import ProsumerDashboardPage from './pages/prosumer/ProsumerDashboardPage';
import ConsumerDashboardPage from './pages/consumer/ConsumerDashboardPage';
import EnergyMonitoringPage from './pages/analytics/EnergyMonitoringPage';
import AnalyticsPage from './pages/analytics/AnalyticsPage';
import MarketplacePage from './pages/marketplace/MarketplacePage';
import SettlementsPage from './pages/settlements/SettlementsPage';
import { getRoleHomePath } from './utils/formatters';

function RoleDashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getRoleHomePath(user?.userRole)} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Admin Portal */}
          <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/households" element={<HouseholdsPage />} />
              <Route path="/admin/meters" element={<MetersPage />} />
              <Route path="/admin/users" element={<UsersPage />} />
            </Route>
          </Route>

          {/* Prosumer Portal */}
          <Route element={<ProtectedRoute allowedRoles={['PROSUMER']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/prosumer" element={<ProsumerDashboardPage />} />
            </Route>
          </Route>

          {/* Consumer Portal */}
          <Route element={<ProtectedRoute allowedRoles={['CONSUMER']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/consumer" element={<ConsumerDashboardPage />} />
            </Route>
          </Route>

          {/* Shared Authenticated Operational Modules */}
          <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'PROSUMER', 'CONSUMER']} />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<RoleDashboardRedirect />} />
              <Route path="/energy" element={<EnergyMonitoringPage />} />
              <Route path="/marketplace" element={<MarketplacePage />} />
              <Route path="/settlements" element={<SettlementsPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
