// src/App.tsx
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { HumanIntelligencePage } from './pages/HumanIntelligencePage.tsx';
import { HumanProfilePage } from './pages/HumanProfilePage.tsx';
import { VehicleIntelligencePage } from './pages/VehicleIntelligencePage.tsx';
import { VehicleProfilePage } from './pages/VehicleProfilePage.tsx';
import { SearchDatabasePage } from './pages/SearchDatabasePage.tsx';
import { ReportsPage } from './pages/ReportsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { BrandLogo } from './components/common/BrandLogo.tsx';
import type { ReactNode } from 'react';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { firebaseUser, session, loading, error, signOutUser } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#08090d] flex flex-col items-center justify-center gap-4 text-[#c8cbd8]">
        <BrandLogo size={38} />
        <div className="text-xs tracking-wide font-medium">Loading authorized workspace...</div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-[#08090d] flex items-center justify-center p-6">
        <div className="max-w-md w-full glass-panel rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <BrandLogo size={28} />
            <h1 className="text-base font-display font-semibold text-[#f8fafc]">Workspace Session Error</h1>
          </div>
          <p className="text-sm text-[#c8cbd8]">
            {error || 'Unable to verify your workspace membership.'}
          </p>
          <button type="button" onClick={() => void signOutUser()} className="bob-btn-secondary">
            Sign out and retry
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/humans"
            element={
              <ProtectedRoute>
                <HumanIntelligencePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/humans/:id"
            element={
              <ProtectedRoute>
                <HumanProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vehicles"
            element={
              <ProtectedRoute>
                <VehicleIntelligencePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vehicles/:id"
            element={
              <ProtectedRoute>
                <VehicleProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/search"
            element={
              <ProtectedRoute>
                <SearchDatabasePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute>
                <SettingsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
