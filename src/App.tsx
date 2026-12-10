import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SensorSessionProvider } from './context/SensorSessionContext';
import { AppShell } from './components/Layout/AppShell';
import { LiveMonitoringPage } from './pages/LiveMonitoringPage';
import { LogbookPage } from './pages/LogbookPage';
import { ClassificationPage } from './pages/ClassificationPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <SensorSessionProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<LiveMonitoringPage />} />
            <Route path="/logbook" element={<LogbookPage />} />
            <Route path="/classification" element={<ClassificationPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </SensorSessionProvider>
    </BrowserRouter>
  );
};

export default App;
