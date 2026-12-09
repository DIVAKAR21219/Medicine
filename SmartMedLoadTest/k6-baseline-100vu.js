import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8080').replace(/\/+$/, '');
const VUS = Number(__ENV.K6_VUS || 100);
const DURATION = __ENV.K6_DURATION || '1m';

const steadyTrend = new Trend('suite_steady_state', true);
const rampTrend = new Trend('suite_ramp_up', true);
const peakTrend = new Trend('suite_peak_load', true);
const concurrentTrend = new Trend('suite_concurrent_schedule', true);
const latencyTrend = new Trend('suite_latency_sim', true);

const suitePassed = {
  steady_state: new Counter('passed_steady_state'),
  ramp_up: new Counter('passed_ramp_up'),
  peak_load: new Counter('passed_peak_load'),
  concurrent_schedule: new Counter('passed_concurrent_schedule'),
  latency_sim: new Counter('passed_latency_sim'),
};

const suiteFailed = {
  steady_state: new Counter('failed_steady_state'),
  ramp_up: new Counter('failed_ramp_up'),
  peak_load: new Counter('failed_peak_load'),
  concurrent_schedule: new Counter('failed_concurrent_schedule'),
  latency_sim: new Counter('failed_latency_sim'),
};

export const options = {
  vus: VUS,
  duration: DURATION,
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<1500'],
  },
};

function recordSuite(key, trend, res, ok) {
  trend.add(res.timings.duration);
  if (ok) {
    suitePassed[key].add(1);
  } else {
    suiteFailed[key].add(1);
  }
}

export default function () {
  const today = new Date().toISOString().slice(0, 10);

  // 1. Steady State
  const healthRes = http.get(`${BASE_URL}/api/health`);
  const steadyOk = check(healthRes, {
    'steady: health 200': (r) => r.status === 200,
  });
  recordSuite('steady_state', steadyTrend, healthRes, steadyOk);

  // 2. Ramp-up (Schedule & Settings Reads)
  const listRes = http.get(`${BASE_URL}/api/reminders?filter=today&date=${today}`);
  const rampOk = check(listRes, {
    'ramp: reminders 200': (r) => r.status === 200,
  });
  recordSuite('ramp_up', rampTrend, listRes, rampOk);

  // 3. Peak Load (Create + Cleanup)
  const payload = JSON.stringify({
    name: `LoadMed-${__VU}-${__ITER}`,
    dose: '1 tablet',
    category: 'Tablet',
    time: '09:00',
    startDate: today,
    endDate: '',
    notes: 'k6 baseline load test',
  });
  const createRes = http.post(`${BASE_URL}/api/reminders`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });
  let createdId = '';
  try {
    createdId = JSON.parse(createRes.body).id || '';
  } catch (_) {
    createdId = '';
  }
  const peakOk = check(createRes, {
    'peak: create 201': (r) => r.status === 201 && Boolean(createdId),
  });
  recordSuite('peak_load', peakTrend, createRes, peakOk);

  // 4. Concurrent Schedule & Dose Log
  if (createdId) {
    const logRes = http.post(
      `${BASE_URL}/api/reminders/${createdId}/log`,
      JSON.stringify({ status: 'taken', date: today }),
      { headers: { 'Content-Type': 'application/json' }, tags: { name: 'POST /api/reminders/:id/log' } }
    );
    const concOk = check(logRes, {
      'concurrent: log dose 200': (r) => r.status === 200,
    });
    recordSuite('concurrent_schedule', concurrentTrend, logRes, concOk);

    http.del(`${BASE_URL}/api/reminders/${createdId}`, null, {
      tags: { name: 'DELETE /api/reminders/:id' },
    });
  } else {
    const statsRes = http.get(`${BASE_URL}/api/stats?date=${today}`);
    const concOk = check(statsRes, {
      'concurrent: stats fallback 200': (r) => r.status === 200,
    });
    recordSuite('concurrent_schedule', concurrentTrend, statsRes, concOk);
  }

  // 5. Latency Simulation (Frontend Assets & Export)
  const uiRes = http.get(`${BASE_URL}/`);
  const latOk = check(uiRes, {
    'latency: frontend 200': (r) => r.status === 200,
  });
  recordSuite('latency_sim', latencyTrend, uiRes, latOk);

  sleep(0.25);
}

export function handleSummary(data) {
  return {
    'reports/k6-summary.json': JSON.stringify(data, null, 2),
  };
}
