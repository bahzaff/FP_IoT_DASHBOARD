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
  const { soilGroups, transferredDataset, clearTransferredDataset } = useSensorSession();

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

  // Auto-receive dataset transferred via "Send to Classification" from Page 1
  useEffect(() => {
    if (transferredDataset && transferredDataset.rows.length > 0) {
      try {
        const csvText = Papa.unparse(transferredDataset.rows);
        const summary = parseAcquisitionCsvText(csvText, transferredDataset.fileName);
        setDataset(summary);
        setResult(null);
        setRunError(null);
        setSourceBanner(
          `Menerima ${summary.totalRows} baris langsung dari halaman Live Monitoring (${summary.samplingRowsCount} baris fase sampling).`
        );
        clearTransferredDataset();
      } catch {
        // ignore
      }
    }
  }, [transferredDataset, clearTransferredDataset]);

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
