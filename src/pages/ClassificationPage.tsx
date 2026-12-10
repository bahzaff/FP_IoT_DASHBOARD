import React, { useEffect, useState } from 'react';
import Papa from 'papaparse';
import {
  ClassificationMode,
  CsvImportSummary,
  DEFAULT_RAW_RULE_THRESHOLDS,
  SoilClassificationResult,
  SoilRuleThresholds,
} from '../types/sensor';
import { useSensorSession } from '../context/SensorSessionContext';
import { parseAcquisitionCsvText } from '../utils/csvHelper';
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

  // Classification config
  const [mode, setMode] = useState<ClassificationMode>('rule');
  const [thresholds, setThresholds] = useState<SoilRuleThresholds>(DEFAULT_RAW_RULE_THRESHOLDS);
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
        `Menerima ${transferredDataset.rows.length} baris langsung dari halaman Live Monitoring.`
      );
      clearTransferredDataset();
    }
  }, [transferredDataset, clearTransferredDataset]);

  // Auto-load from Neon DB / recorded session if Page 2 is opened directly with no CSV yet
  useEffect(() => {
    if (!dataset && !transferredDataset && allRecordedRows.length > 0) {
      const mapped = allRecordedRows.map((r) => ({
        timestamp: r.timestamp,
        session_code: r.session_code,
        group_code: r.group_code,
        phase: r.phase,
        mq2: r.mq2,
        mq3: r.mq3,
        mq4: r.mq4,
        mq8: r.mq8,
        mq135: r.mq135,
        ...(r.base_mq2 !== undefined
          ? {
              base_mq2: r.base_mq2,
              base_mq3: r.base_mq3 ?? 0,
              base_mq4: r.base_mq4 ?? 0,
              base_mq8: r.base_mq8 ?? 0,
              base_mq135: r.base_mq135 ?? 0,
            }
          : {}),
      }));
      loadRowsIntoState(
        mapped,
        `neon_db_sync_${mapped.length}baris.csv`,
        `Otomatis memuat ${mapped.length} baris terbaru dari ${
          dbConnected ? 'Neon PostgreSQL' : 'Penyimpanan Lokal'
        }.`
      );
    }
  }, [dataset, transferredDataset, allRecordedRows, dbConnected]);

  const handleLoadFromNeon = async () => {
    await refreshFromNeon();
    if (allRecordedRows.length > 0) {
      const mapped = allRecordedRows.map((r) => ({
        timestamp: r.timestamp,
        session_code: r.session_code,
        group_code: r.group_code,
        phase: r.phase,
        mq2: r.mq2,
        mq3: r.mq3,
        mq4: r.mq4,
        mq8: r.mq8,
        mq135: r.mq135,
        ...(r.base_mq2 !== undefined
          ? {
              base_mq2: r.base_mq2,
              base_mq3: r.base_mq3 ?? 0,
              base_mq4: r.base_mq4 ?? 0,
              base_mq8: r.base_mq8 ?? 0,
              base_mq135: r.base_mq135 ?? 0,
            }
          : {}),
      }));
      loadRowsIntoState(
        mapped,
        `neon_db_sync_${mapped.length}baris.csv`,
        `Berhasil memuat ulang ${mapped.length} baris terbaru dari Neon PostgreSQL.`
      );
    }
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
        'Tidak ada baris fase "sampling" pada CSV ini. Matikan filter fase sampling jika ingin mengklasifikasi semua baris.'
      );
      return;
    }

    try {
      if (mode === 'rule') {
        const res = runSoilRuleClassification(rowsToClassify, thresholds, soilGroups);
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
          knnNormalize
        );
        setResult(res);
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Gagal menjalankan klasifikasi.');
    }
  };

  return (
    <div className="space-y-5">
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

      {dataset && (
        <LocationComparisonSection rows={dataset.rows} soilGroups={soilGroups} />
      )}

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

      {result && dataset && (
        <ClassificationResultsView
          result={result}
          soilGroups={soilGroups}
          sourceFileName={dataset.fileName}
        />
      )}
    </div>
  );
};
