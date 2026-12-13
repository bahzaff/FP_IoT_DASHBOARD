import React from 'react';
import { StickyControlBar } from '../components/Monitor/StickyControlBar';
import { SessionStatusBar } from '../components/Monitor/SessionStatusBar';
import { ExperimentWorkflowPanel } from '../components/Monitor/ExperimentWorkflowPanel';
import { MetricCardsRow } from '../components/Monitor/MetricCardsRow';
import { RealTimeChartCard } from '../components/Monitor/RealTimeChartCard';
import { AdvancedPanel } from '../components/Monitor/AdvancedPanel';

export const LiveMonitoringPage: React.FC = () => (
  <>
    <StickyControlBar />
    <SessionStatusBar />
    <ExperimentWorkflowPanel />
    <MetricCardsRow />
    <RealTimeChartCard />
    <AdvancedPanel />
  </>
);
