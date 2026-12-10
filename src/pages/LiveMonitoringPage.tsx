import React from 'react';
import { TopAcquisitionBar } from '../components/Monitor/TopAcquisitionBar';
import { ExperimentWorkflowPanel } from '../components/Monitor/ExperimentWorkflowPanel';
import { MetricCardsRow } from '../components/Monitor/MetricCardsRow';
import { RealTimeChartCard } from '../components/Monitor/RealTimeChartCard';
import { MeasurementLogbookPanel } from '../components/Monitor/MeasurementLogbookPanel';

export const LiveMonitoringPage: React.FC = () => {
  return (
    <div className="space-y-5">
      {/* 1. Top Control & Connection Bar + Active Session (G0_U1..G3_U3) */}
      <TopAcquisitionBar />

      {/* 2. Guided 4-Phase Experiment Controller (Pre-heating, Baseline, Sampling, Purging) */}
      <ExperimentWorkflowPanel />

      {/* 3. Live KPI Cards (5 MQ Sensors + 1 Progress Akuisisi Card) */}
      <MetricCardsRow />

      {/* 4. Real-Time Multi-Line Chart (90 pts, dashed Baseline Awal reference lines) */}
      <RealTimeChartCard />

      {/* 5. Lembar Catatan Pengukuran (12 Sesi) & Raw JSON Log */}
      <MeasurementLogbookPanel />
    </div>
  );
};
