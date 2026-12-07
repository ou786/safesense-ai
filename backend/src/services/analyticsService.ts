import type { QueryResultRow } from 'pg';

import { query } from '../db/pool';
import type { AnalyticsOverview, AnalyticsTrends, RiskLevel, TrendPoint } from '../types';

type Row<T> = T & QueryResultRow;

export async function getOverview(): Promise<AnalyticsOverview> {
  const { rows } = await query<Row<AnalyticsOverview>>(`
    SELECT
      (SELECT count(*) FROM workers)::int AS total_workers,
      (SELECT count(DISTINCT worker_id) FROM telemetry
        WHERE created_at > now() - interval '2 minutes')::int AS active_workers,
      (SELECT count(*) FROM alerts)::int AS total_alerts,
      (SELECT count(*) FROM alerts WHERE status <> 'resolved')::int AS open_alerts,
      (SELECT count(*) FROM alerts
        WHERE severity = 'critical' AND status <> 'resolved')::int AS critical_alerts,
      (SELECT count(*) FROM telemetry
        WHERE is_anomaly AND created_at > now() - interval '24 hours')::int AS anomalies_detected,
      (SELECT count(*) FROM telemetry
        WHERE created_at > now() - interval '24 hours')::int AS readings_24h,
      (SELECT avg(heart_rate) FROM telemetry
        WHERE created_at > now() - interval '15 minutes')::float8 AS avg_heart_rate,
      (SELECT avg(body_temperature) FROM telemetry
        WHERE created_at > now() - interval '15 minutes')::float8 AS avg_body_temperature
  `);

  const overview = rows[0];
  if (!overview) throw new Error('Overview query returned no rows');
  return overview;
}

/** Time-bucketed averages plus alert counts, zero-filled so charts show gaps as zero activity. */
export async function getTrends(windowMinutes: number, bucketMinutes: number): Promise<AnalyticsTrends> {
  const { rows } = await query<Row<TrendPoint>>(
    `WITH params AS (
       SELECT now() - make_interval(mins => $1::int) AS start_ts,
              make_interval(mins => $2::int) AS step
     ),
     buckets AS (
       SELECT generate_series(p.start_ts, now(), p.step) AS bucket FROM params p
     ),
     reading_agg AS (
       SELECT b.bucket,
              count(t.id)::int AS readings,
              avg(t.heart_rate)::float8 AS avg_heart_rate,
              avg(t.body_temperature)::float8 AS avg_body_temperature,
              count(t.id) FILTER (WHERE t.is_anomaly)::int AS anomalies
         FROM buckets b
         CROSS JOIN params p
         LEFT JOIN telemetry t
           ON t.created_at >= b.bucket AND t.created_at < b.bucket + p.step
        GROUP BY b.bucket
     ),
     alert_agg AS (
       SELECT b.bucket, count(a.id)::int AS alerts
         FROM buckets b
         CROSS JOIN params p
         LEFT JOIN alerts a
           ON a.created_at >= b.bucket AND a.created_at < b.bucket + p.step
        GROUP BY b.bucket
     )
     SELECT to_char(r.bucket, 'HH24:MI') AS label,
            r.bucket,
            r.readings,
            r.avg_heart_rate,
            r.avg_body_temperature,
            r.anomalies,
            coalesce(a.alerts, 0)::int AS alerts
       FROM reading_agg r
       JOIN alert_agg a USING (bucket)
      ORDER BY r.bucket`,
    [windowMinutes, bucketMinutes],
  );

  const distribution = await query<{ risk_level: RiskLevel; count: number }>(
    `SELECT risk_level, count(*)::int AS count
       FROM telemetry
      WHERE created_at > now() - interval '24 hours'
      GROUP BY risk_level`,
  );

  const riskDistribution: Record<RiskLevel, number> = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };
  for (const row of distribution.rows) {
    riskDistribution[row.risk_level] = row.count;
  }

  return {
    window_minutes: windowMinutes,
    bucket_minutes: bucketMinutes,
    points: rows,
    risk_distribution: riskDistribution,
  };
}
