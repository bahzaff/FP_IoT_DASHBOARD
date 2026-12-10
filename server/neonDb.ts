import { neon } from '@neondatabase/serverless';

export interface DbSensorReading {
  id: string;
  timestamp: string;
  timeLabel: string;
  session_code: string;
  group_code: string;
  phase: string;
  mq2: number;
  mq3: number;
  mq4: number;
  mq8: number;
  mq135: number;
  base_mq2?: number;
  base_mq3?: number;
  base_mq4?: number;
  base_mq8?: number;
  base_mq135?: number;
}

export interface DbSessionLogEntry {
  sessionNumber: number;
  code: string;
  groupCode: string;
  date: string;
  location: string;
  startTime: string;
  endTime: string;
  baseline: {
    mq2: number;
    mq3: number;
    mq4: number;
    mq8: number;
    mq135: number;
  } | null;
  purgingDurationSec: number;
  sampleCount: number;
  baselineCount: number;
  notes: string;
  completed: boolean;
}

export interface DbSoilGroup {
  code: string;
  name: string;
  description: string;
  color: string;
}

export function createNeonClient(rawDatabaseUrl: string) {
  // Neon HTTP SQL driver works cleanly over HTTPS without channel_binding parameter issues
  const cleanUrl = rawDatabaseUrl.replace(/&?channel_binding=require/gi, '');
  const sql = neon(cleanUrl);
  let initialized = false;

  async function ensureTables() {
    if (initialized) return;

    await sql`
      CREATE TABLE IF NOT EXISTS sensor_readings (
        id TEXT PRIMARY KEY,
        timestamp TEXT NOT NULL,
        time_label TEXT NOT NULL,
        session_code TEXT NOT NULL,
        group_code TEXT NOT NULL,
        phase TEXT NOT NULL,
        mq2 DOUBLE PRECISION NOT NULL,
        mq3 DOUBLE PRECISION NOT NULL,
        mq4 DOUBLE PRECISION NOT NULL,
        mq8 DOUBLE PRECISION NOT NULL,
        mq135 DOUBLE PRECISION NOT NULL,
        base_mq2 DOUBLE PRECISION,
        base_mq3 DOUBLE PRECISION,
        base_mq4 DOUBLE PRECISION,
        base_mq8 DOUBLE PRECISION,
        base_mq135 DOUBLE PRECISION,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS session_logbook (
        code TEXT PRIMARY KEY,
        session_number INTEGER NOT NULL,
        group_code TEXT NOT NULL,
        date TEXT DEFAULT '',
        location TEXT DEFAULT '',
        start_time TEXT DEFAULT '',
        end_time TEXT DEFAULT '',
        baseline_json JSONB,
        purging_duration_sec INTEGER DEFAULT 0,
        sample_count INTEGER DEFAULT 0,
        baseline_count INTEGER DEFAULT 0,
        notes TEXT DEFAULT '',
        completed BOOLEAN DEFAULT FALSE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS soil_groups (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        color TEXT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

    initialized = true;
  }

  async function fetchFullState() {
    await ensureTables();

    const readingRows = await sql`
      SELECT
        id, timestamp, time_label, session_code, group_code, phase,
        mq2, mq3, mq4, mq8, mq135,
        base_mq2, base_mq3, base_mq4, base_mq8, base_mq135
      FROM sensor_readings
      ORDER BY created_at ASC, timestamp ASC
    `;

    const logbookRows = await sql`
      SELECT
        code, session_number, group_code, date, location,
        start_time, end_time, baseline_json,
        purging_duration_sec, sample_count, baseline_count,
        notes, completed
      FROM session_logbook
      ORDER BY session_number ASC
    `;

    const groupRows = await sql`
      SELECT code, name, description, color
      FROM soil_groups
      ORDER BY code ASC
    `;

    const readings: DbSensorReading[] = readingRows.map((r: Record<string, unknown>) => ({
      id: String(r.id),
      timestamp: String(r.timestamp),
      timeLabel: String(r.time_label),
      session_code: String(r.session_code),
      group_code: String(r.group_code),
      phase: String(r.phase),
      mq2: Number(r.mq2),
      mq3: Number(r.mq3),
      mq4: Number(r.mq4),
      mq8: Number(r.mq8),
      mq135: Number(r.mq135),
      ...(r.base_mq2 !== null && r.base_mq2 !== undefined ? { base_mq2: Number(r.base_mq2) } : {}),
      ...(r.base_mq3 !== null && r.base_mq3 !== undefined ? { base_mq3: Number(r.base_mq3) } : {}),
      ...(r.base_mq4 !== null && r.base_mq4 !== undefined ? { base_mq4: Number(r.base_mq4) } : {}),
      ...(r.base_mq8 !== null && r.base_mq8 !== undefined ? { base_mq8: Number(r.base_mq8) } : {}),
      ...(r.base_mq135 !== null && r.base_mq135 !== undefined
        ? { base_mq135: Number(r.base_mq135) }
        : {}),
    }));

    const logbook: DbSessionLogEntry[] = logbookRows.map((l: Record<string, unknown>) => ({
      code: String(l.code),
      sessionNumber: Number(l.session_number),
      groupCode: String(l.group_code),
      date: String(l.date ?? ''),
      location: String(l.location ?? ''),
      startTime: String(l.start_time ?? ''),
      endTime: String(l.end_time ?? ''),
      baseline: (l.baseline_json as DbSessionLogEntry['baseline']) ?? null,
      purgingDurationSec: Number(l.purging_duration_sec ?? 0),
      sampleCount: Number(l.sample_count ?? 0),
      baselineCount: Number(l.baseline_count ?? 0),
      notes: String(l.notes ?? ''),
      completed: Boolean(l.completed),
    }));

    const soilGroups: DbSoilGroup[] = groupRows.map((g: Record<string, unknown>) => ({
      code: String(g.code),
      name: String(g.name),
      description: String(g.description),
      color: String(g.color),
    }));

    return { readings, logbook, soilGroups };
  }

  async function insertReading(r: DbSensorReading) {
    await ensureTables();
    await sql`
      INSERT INTO sensor_readings (
        id, timestamp, time_label, session_code, group_code, phase,
        mq2, mq3, mq4, mq8, mq135,
        base_mq2, base_mq3, base_mq4, base_mq8, base_mq135
      ) VALUES (
        ${r.id}, ${r.timestamp}, ${r.timeLabel}, ${r.session_code}, ${r.group_code}, ${r.phase},
        ${r.mq2}, ${r.mq3}, ${r.mq4}, ${r.mq8}, ${r.mq135},
        ${r.base_mq2 ?? null}, ${r.base_mq3 ?? null}, ${r.base_mq4 ?? null},
        ${r.base_mq8 ?? null}, ${r.base_mq135 ?? null}
      )
      ON CONFLICT (id) DO NOTHING
    `;
  }

  async function upsertLogbookEntries(entries: DbSessionLogEntry[]) {
    await ensureTables();
    for (const e of entries) {
      const baseJson = e.baseline ? JSON.stringify(e.baseline) : null;
      await sql`
        INSERT INTO session_logbook (
          code, session_number, group_code, date, location,
          start_time, end_time, baseline_json,
          purging_duration_sec, sample_count, baseline_count,
          notes, completed, updated_at
        ) VALUES (
          ${e.code}, ${e.sessionNumber}, ${e.groupCode}, ${e.date}, ${e.location},
          ${e.startTime}, ${e.endTime}, ${baseJson}::jsonb,
          ${e.purgingDurationSec}, ${e.sampleCount}, ${e.baselineCount},
          ${e.notes}, ${e.completed}, NOW()
        )
        ON CONFLICT (code) DO UPDATE SET
          session_number = EXCLUDED.session_number,
          group_code = EXCLUDED.group_code,
          date = EXCLUDED.date,
          location = EXCLUDED.location,
          start_time = EXCLUDED.start_time,
          end_time = EXCLUDED.end_time,
          baseline_json = EXCLUDED.baseline_json,
          purging_duration_sec = EXCLUDED.purging_duration_sec,
          sample_count = EXCLUDED.sample_count,
          baseline_count = EXCLUDED.baseline_count,
          notes = EXCLUDED.notes,
          completed = EXCLUDED.completed,
          updated_at = NOW()
      `;
    }
  }

  async function upsertSoilGroups(groups: DbSoilGroup[]) {
    await ensureTables();
    for (const g of groups) {
      await sql`
        INSERT INTO soil_groups (code, name, description, color, updated_at)
        VALUES (${g.code}, ${g.name}, ${g.description}, ${g.color}, NOW())
        ON CONFLICT (code) DO UPDATE SET
          name = EXCLUDED.name,
          description = EXCLUDED.description,
          color = EXCLUDED.color,
          updated_at = NOW()
      `;
    }
  }

  async function deleteSessionData(code?: string, phaseOnly?: string, clearAll?: boolean) {
    await ensureTables();
    if (clearAll) {
      await sql`DELETE FROM sensor_readings`;
      await sql`DELETE FROM session_logbook`;
      return;
    }
    if (code && phaseOnly) {
      await sql`DELETE FROM sensor_readings WHERE session_code = ${code} AND phase = ${phaseOnly}`;
      return;
    }
    if (code) {
      await sql`DELETE FROM sensor_readings WHERE session_code = ${code}`;
      await sql`DELETE FROM session_logbook WHERE code = ${code}`;
    }
  }

  return {
    ensureTables,
    fetchFullState,
    insertReading,
    upsertLogbookEntries,
    upsertSoilGroups,
    deleteSessionData,
  };
}
