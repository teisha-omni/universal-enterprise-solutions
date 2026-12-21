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
  return {
    serverErrors: count(zone.errors, () => true),
    unsuccessfulPosts: count(zone.capture, status => status < 200 || status >= 300)
  };
}

export async function monitor(env, scheduledTime) {
  if (!env.CF_ANALYTICS_TOKEN || !/^[a-f0-9]{32}$/i.test(env.CF_ZONE_ID || '')) {
    throw new Error('UES health requires CF_ZONE_ID and CF_ANALYTICS_TOKEN');
  }
  const flags = new Set();
  const windows = [];
  for (let offset = 5; offset <= 95; offset += 15) {
    const end = new Date(scheduledTime - offset * 60000).toISOString();
    const start = new Date(scheduledTime - (offset + 30) * 60000).toISOString();
    try {
      const result = await inspect(env, start, end);
      windows.push({ start, end, ...result });
      if (result.serverErrors >= 5) flags.add('server');
      if (result.unsuccessfulPosts) flags.add('capture');
    } catch (error) {
      // Never log provider messages, request headers or response bodies.
      const reason = error instanceof CheckFailure ? error.message
        : error?.name === 'TimeoutError' ? 'timeout'
        : error instanceof SyntaxError ? 'invalid_json' : 'request_or_response';
      windows.push({ start, end, unavailable: true, reason });
      flags.add('unavailable');
    }
  }
  console.log(JSON.stringify({ message: 'ues-health', event: 'ues-health', windows }));
  if (!flags.size) return;

  // Resend requires an identical payload for every reuse of an idempotency key.
  const hour = new Date(scheduledTime).toISOString().slice(0, 13);
  const issues = [...flags].sort().join('-');
  const accepted = await sendEmail(env, {
    from: 'UES Notifications <notifications@' + DOMAIN + '>',
    to: [ADMIN],
    subject: 'UES health review needed — ' + issues,
    text: [
      'Check the ues-health entries in Cloudflare Worker logs for the UTC hour ' + hour + '.',
      'Checks cover the preceding two hours with a five-minute reporting delay.',
      flags.has('server') && 'At least five server errors in one 30-minute interval.',
      flags.has('capture') && 'A form POST returned a non-2xx status. Check validation and lead records.',
      flags.has('unavailable') && 'Analytics unavailable for one or more intervals.'
    ].filter(Boolean).join('\n')
  }, 'ues-health-' + hour + '-' + issues);
  if (!accepted) throw new Error('UES health alert delivery unconfirmed');
  throw new Error('UES health review needed: ' + issues);
}
