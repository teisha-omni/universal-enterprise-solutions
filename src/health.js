import { ensureSignals, rejectionDetail } from './signals.js';
import { ADMIN, DOMAIN, sendEmail } from './capture.js';

export const HEALTH_CRON = '3,18,33,48 * * * *';
const query = `
query Health($zone: string!, $start: Time!, $end: Time!) {
 viewer { zones(filter:{zoneTag:$zone}) {
   total: httpRequestsAdaptiveGroups(limit:1, filter:{
     datetime_geq:$start, datetime_lt:$end, requestSource:"eyeball"
   }) { count }
   errors: httpRequestsAdaptiveGroups(limit:100, filter:{
     datetime_geq:$start, datetime_lt:$end, requestSource:"eyeball",
     edgeResponseStatus_geq:500, edgeResponseStatus_lt:600
   }) { count dimensions { edgeResponseStatus } }
   capture: httpRequestsAdaptiveGroups(limit:100, filter:{
     datetime_geq:$start, datetime_lt:$end, requestSource:"eyeball",
     clientRequestPath:"/api/capture", clientRequestHTTPMethodName:"POST"
   }) { count dimensions { edgeResponseStatus } }
 } }
}
`;

class CheckFailure extends Error {}

function graphqlReason(errors) {
  if (!Array.isArray(errors)) return 'invalid_errors';
  const message = errors.map(e => e?.message).join(' ');
  if (/authentic|permission|denied|unauthorized|forbidden|invalid token/i.test(message)) return 'access';
  if (/rate limit|too many requests/i.test(message)) return 'rate_limit';
  if (/datetime|timestamp|time range|parse time/i.test(message)) return 'time_filter';
  return 'graphql';
}

function count(rows, include) {
  if (!Array.isArray(rows) || rows.length >= 100) throw new CheckFailure('incomplete_rows');
  return rows.reduce((sum, row) => {
    const status = row.dimensions.edgeResponseStatus;
    if (!Number.isInteger(status) || !Number.isSafeInteger(row.count) || row.count < 0) {
      throw new CheckFailure('invalid_row');
    }
    return sum + (include(status) ? row.count : 0);
  }, 0);
}

async function inspect(env, start, end) {
  const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query, variables: { zone: env.CF_ZONE_ID, start, end } }),
    signal: AbortSignal.timeout(8000),
    // Workers rejects 'error' at our compatibility date. Reject 3xx below without following.
    redirect: 'manual'
  });
  if (!response.ok) throw new CheckFailure('http_' + response.status);
  const { data, errors } = await response.json() ?? {};
  if (errors != null && (!Array.isArray(errors) || errors.length)) {
    throw new CheckFailure(graphqlReason(errors));
  }
  if (data?.viewer?.zones?.length !== 1) throw new CheckFailure('zone_result');
  const zone = data.viewer.zones[0];
  const unsuccessfulPosts = count(zone.capture, status => status < 200 || status >= 300);
  const captureStatuses = {};
  for (const { count: hits, dimensions: { edgeResponseStatus: status } } of zone.capture) {
    if (hits && (status < 200 || status >= 300)) captureStatuses[status] = hits;
  }
  return { serverErrors: count(zone.errors, () => true), unsuccessfulPosts, captureStatuses };
}

export async function monitor(env, scheduledTime) {
  if (!env.CF_ANALYTICS_TOKEN || !/^[a-f0-9]{32}$/i.test(env.CF_ZONE_ID || '')) {
    throw new Error('UES health requires CF_ZONE_ID and CF_ANALYTICS_TOKEN');
  }
  if (env.DB) {
    try {
      await ensureSignals(env.DB);
      await env.DB.prepare('DELETE FROM capture_signals WHERE minute < ?')
        .bind(Math.floor(scheduledTime / 60000) - 1440).run();
    } catch {
      console.warn('ues-health signal_cleanup_unavailable');
    }
  }
  const cutoff = Math.floor(scheduledTime / 60000) * 60000;
  const windows = [];
  for (let offset = 5; offset <= 110; offset += 15) {
    const end = new Date(cutoff - offset * 60000).toISOString();
    const start = new Date(cutoff - (offset + 15) * 60000).toISOString();
    try {
      const result = await inspect(env, start, end);
      windows.push({ start, end, ...result });
    } catch (error) {
      // Never log provider messages, request headers or response bodies.
      const reason = error instanceof CheckFailure ? error.message
        : error?.name === 'TimeoutError' ? 'timeout'
        : error instanceof SyntaxError ? 'invalid_json' : 'request_or_response';
      windows.push({ start, end, unavailable: true, reason });
    }
  }
  // Windows are newest first. Keep the newest occurrence per category.
  const alerts = new Map();
  function flag(kind, severity, at, detail) {
    if (!alerts.has(kind)) alerts.set(kind, { kind, severity, at, detail });
  }
  for (const [i, w] of windows.entries()) {
    if (w.unavailable) {
      flag('unavailable', 'Warning', new Date(scheduledTime).toISOString().slice(0, 13),
        'Analytics unavailable. Check ues-health logs for this UTC hour.');
      continue;
    }
    const older = windows[i + 1];
    if (w.serverErrors && w.serverErrors + (older?.serverErrors ?? 0) >= 5) {
      flag('server', 'Critical', w.start, 'At least five server errors within 30 minutes. Check the indicated interval and the preceding 15 minutes.');
    }
    for (const status of Object.keys(w.captureStatuses)) {
      if (status === '415') {
        w.informational = 'unsupported_media_type';
        continue;
      }
      if (status === '403' && !alerts.has('capture-403')) {
        flag('capture-403', 'Warning', w.start, 'Form POST returned HTTP 403. ' +
          await rejectionDetail(env.DB, w.start));
        continue;
      }
      const critical = Number(status) >= 500;
      flag('capture-' + status, critical ? 'Critical' : 'Warning', w.start,
        'Form POST returned HTTP ' + status + '. ' + (critical
          ? 'Check Worker errors, storage and saved records immediately.'
          : 'Check capture logs for validation or security rejections. A lost lead is unconfirmed.'));
    }
  }
  console.log(JSON.stringify({ message: 'ues-health', event: 'ues-health', windows,
    alerts: [...alerts.keys()] }));
  if (!alerts.size) return;

  // Each provider key must always have the same payload, even on delayed retries.
  let failed = false;
  const ordered = [...alerts.values()].sort((a,b) => Number(a.severity === 'Warning') - Number(b.severity === 'Warning'));
  for (const [index, alert] of ordered.entries()) {
    if (index) await new Promise(resolve => setTimeout(resolve, 550));
    const { kind, severity, at, detail } = alert;
    const accepted = await sendEmail(env, {
      from: 'UES Notifications <notifications@' + DOMAIN + '>',
      to: [ADMIN],
      subject: 'UES health ' + severity + ' — ' + kind,
      text: detail + '\n' + (kind === 'unavailable' ? 'UTC hour ' : '15-minute interval starting ') + at
    }, 'ues-health-v2-' + kind + '-' + at);
    if (!accepted) failed = true;
  }
  if (failed) throw new Error('UES health alert delivery unconfirmed');
  throw new Error('UES health review needed: ' + [...alerts.keys()].join(', '));
}
