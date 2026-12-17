import React, { useEffect, useState } from 'react';
import Papa from 'papaparse';
import {
  ClassificationMode,
  CsvImportSummary,
  DEFAULT_DELTA_RULE_THRESHOLDS,
  SoilClassificationResult,
  SoilRuleThresholds,
  TOTAL_SESI,
} from '../types/sensor';
import { useSensorSession } from '../context/SensorSessionContext';
import { parseAcquisitionCsvText } from '../utils/csvHelper';
import { toDatasetRow } from '../utils/dataSource';
import { generateTrainingDataset } from '../utils/sampleDataset';
import { runSoilKnnClassification, runSoilRuleClassification } from '../utils/soilClassifier';
import { CsvUploaderCard } from '../components/Classification/CsvUploaderCard';
import { LocationComparisonSection } from '../components/Classification/LocationComparisonSection';
import { ClassifierConfigCard } from '../components/Classification/ClassifierConfigCard';
import { ClassificationResultsView } from '../components/Classification/ClassificationResultsView';

export const ClassificationPage: React.FC = () => {
  const {
    soilGroups,
    transferredDataset,
    clearTransferredDataset,
    allRecordedRows,
    dbConnected,
    refreshFromNeon,
  } = useSensorSession();

  const [dataset, setDataset] = useState<CsvImportSummary | null>(null);
  const [onlySamplingPhase, setOnlySamplingPhase] = useState<boolean>(true);
  const [sourceBanner, setSourceBanner] = useState<string | null>(null);

  // Classification config (default: pakai Gap Sampling - Baseline agar baseline tinggi tidak bias)
  const [mode, setMode] = useState<ClassificationMode>('rule');
  const [thresholds, setThresholds] = useState<SoilRuleThresholds>(DEFAULT_DELTA_RULE_THRESHOLDS);
  const [knnK, setKnnK] = useState<number>(5);
  const [knnNormalize, setKnnNormalize] = useState<boolean>(true);
  const [useBuiltInTraining, setUseBuiltInTraining] = useState<boolean>(true);
  const [customTrainSummary, setCustomTrainSummary] = useState<CsvImportSummary | null>(null);
  const [trainLabelCol, setTrainLabelCol] = useState<string>('label');

  const [result, setResult] = useState<SoilClassificationResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const loadRowsIntoState = (
    rows: Record<string, string | number>[],
    fileName: string,
    banner: string
  ) => {
    try {
      const csvText = Papa.unparse(rows);
      const summary = parseAcquisitionCsvText(csvText, fileName);
      setDataset(summary);
      setResult(null);
      setRunError(null);
      setSourceBanner(banner);
    } catch {
      // ignore invalid rows
    }
  };

  // Auto-receive dataset transferred via "Send to Classification" from Page 1
  useEffect(() => {
    if (transferredDataset && transferredDataset.rows.length > 0) {
      loadRowsIntoState(
        transferredDataset.rows,
        transferredDataset.fileName,
        `Menerima ${transferredDataset.rows.length} baris langsung dari Catatan ${TOTAL_SESI} sesi.`
      );
      clearTransferredDataset();
    }
  }, [transferredDataset, clearTransferredDataset]);

  const loadStoredRows = () => {
    const mapped = allRecordedRows.map(toDatasetRow);
    const simulated = mapped.filter((r) => r.source === 'simulator').length;
    loadRowsIntoState(
      mapped,
      `data_tersimpan_${mapped.length}baris.csv`,
      `Memuat ${mapped.length} baris dari ${dbConnected ? 'database Neon' : 'browser ini'}${
        simulated ? `, termasuk ${simulated} baris data simulator` : ''
      }.`
    );
  };

  // Buka halaman tanpa CSV: pakai data yang sudah terekam
  useEffect(() => {
    if (!dataset && !transferredDataset && allRecordedRows.length > 0) loadStoredRows();
  }, [dataset, transferredDataset, allRecordedRows, dbConnected]);

  const handleLoadFromNeon = async () => {
    await refreshFromNeon();
    if (allRecordedRows.length > 0) loadStoredRows();
  };

  const handleDatasetLoaded = (summary: CsvImportSummary) => {
    setDataset(summary);
    setResult(null);
    setRunError(null);
    setSourceBanner(null);
  };

  const handleRun = () => {
    if (!dataset) return;
    setRunError(null);

    const rowsToClassify =
      onlySamplingPhase && dataset.hasPhaseColumn
        ? dataset.rows.filter((r) => String(r.phase).toLowerCase().trim() === 'sampling')
        : dataset.rows;

    if (!rowsToClassify.length) {
      setRunError(
        'Tidak ada baris fase "sampling" di data ini. Matikan centang "Hanya fase sampling" untuk memakai semua baris.'
      );
      return;
    }

    try {
      if (mode === 'rule') {
        const res = runSoilRuleClassification(
          rowsToClassify,
          thresholds,
          soilGroups,
          dataset.rows
        );
        setResult(res);
      } else {
        const trainRows = useBuiltInTraining
          ? generateTrainingDataset()
          : customTrainSummary?.rows ?? [];
        const labelCol = useBuiltInTraining ? 'label' : trainLabelCol;
        const res = runSoilKnnClassification(
          rowsToClassify,
          trainRows,
          labelCol,
          soilGroups,
          knnK,
          knnNormalize,
          dataset.rows,
          thresholds.useDeltaBaseline
        );
        setResult(res);
      }
      window.scrollTo(0, 0);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Gagal menjalankan klasifikasi.');
    }
  };

  return (
    <div className="space-y-5">
      {result && dataset && (
        <ClassificationResultsView
          result={result}
          soilGroups={soilGroups}
          sourceFileName={dataset.fileName}
        >
          <LocationComparisonSection rows={dataset.rows} soilGroups={soilGroups} />
        </ClassificationResultsView>
      )}

      <CsvUploaderCard
        dataset={dataset}
        onlySamplingPhase={onlySamplingPhase}
        onOnlySamplingPhaseChange={setOnlySamplingPhase}
        onDatasetLoaded={handleDatasetLoaded}
        onLoadFromNeon={() => void handleLoadFromNeon()}
        neonRowCount={allRecordedRows.length}
        dbConnected={dbConnected}
        sourceBanner={sourceBanner}
      />

      <ClassifierConfigCard
        mode={mode}
        onModeChange={setMode}
        soilGroups={soilGroups}
        hasBaselineColumns={Boolean(dataset?.hasBaselineColumns)}
        thresholds={thresholds}
        onThresholdsChange={setThresholds}
        knnK={knnK}
        onKnnKChange={setKnnK}
        knnNormalize={knnNormalize}
        onKnnNormalizeChange={setKnnNormalize}
        useBuiltInTraining={useBuiltInTraining}
        onUseBuiltInTrainingChange={setUseBuiltInTraining}
        customTrainSummary={customTrainSummary}
        onCustomTrainLoaded={setCustomTrainSummary}
        trainLabelCol={trainLabelCol}
        onTrainLabelColChange={setTrainLabelCol}
        canRun={Boolean(dataset)}
        onRun={handleRun}
        runError={runError}
      />
    </div>
  );
};
