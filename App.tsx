import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { AppQueryProvider } from './contexts/AppQueryProvider';
import ClientArea from './pages/ClientArea';
import PartnerArea from './pages/PartnerArea';
import AdminArea from './pages/AdminArea';
import PwaInstallModal from './components/PwaInstallModal';
import InfinitePayReturn from './pages/InfinitePayReturn';

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<ClientArea />} />
      <Route path="/parceiros" element={<PartnerArea />} />
      <Route path="/pagamento/infinitepay" element={<InfinitePayReturn />} />
      <Route path="/admin" element={<AdminArea />} />
      <Route path="/admin/login" element={<Navigate to="/parceiros" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function SessionRoutes() {
  const { user } = useAuth();
  return (
    <React.Fragment key={user?.id ?? 'anonymous'}>
      <AppQueryProvider>
        <AppRoutes />
      </AppQueryProvider>
    </React.Fragment>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SessionRoutes />
        <PwaInstallModal />
      </AuthProvider>
    </ThemeProvider>
  );
}
