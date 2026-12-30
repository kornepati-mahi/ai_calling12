const config = require('../config/env');
const { insert, query, queryOne, update } = require('../config/db');
const { AppError } = require('../utils/errors');
const realtime = require('./realtime');
const { executeCall, getEmployeeContext } = require('./callService');
const { sendCampaignCompleteEmail } = require('./mail');
const { getWallet } = require('./credits');

let redis = null;
let Queue = null;
let Worker = null;
let queue = null;
let worker = null;

const activeCampaigns = new Map();

async function getRedis() {
  if (redis || !config.redisUrl) return redis;
  const IORedis = require('ioredis');
  redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
  const BullMQ = require('bullmq');
  Queue = BullMQ.Queue;
  Worker = BullMQ.Worker;
  return redis;
}

// ---- locks ----
const memoryLocks = new Map();

async function acquirePhoneLock(orgId, phone, ttlMs = 120000) {
  const key = `${orgId}:${phone}`;
  const expiresAt = memoryLocks.get(key);
  if (expiresAt && expiresAt > Date.now()) return false;
  memoryLocks.set(key, Date.now() + ttlMs);
  return true;
}

function releasePhoneLock(orgId, phone) {
  memoryLocks.delete(`${orgId}:${phone}`);
}

/**
 * Count truly active in-flight calls so a campaign NEVER exceeds its
 * concurrency limit (or blasts all 100 numbers at once). Stale rows from
 * dropped carrier webhooks age out automatically so the queue cannot stall.
 */
async function countActiveCampaignSlots(orgId, campaignId, maxCallDurationSec = 300) {
  const staleCallSec = Math.max(180, Number(maxCallDurationSec || 300) + 120);
  const ringStaleSec = 120;

  // Expire truly stale "calling" leads (lost hangup webhook) so the campaign can finish.
  const staleLeads = await query(
    `SELECT cl.lead_id
       FROM campaign_leads cl
      WHERE cl.campaign_id = ?
        AND cl.status = 'calling'
        AND cl.called_at IS NOT NULL
        AND cl.called_at < DATE_SUB(NOW(), INTERVAL ? SECOND)`,
    [campaignId, staleCallSec]
  );
  if (staleLeads.length) {
    for (const sl of staleLeads) {
      await update(
        `UPDATE campaign_leads
            SET status = 'failed', last_error = 'call_timeout_no_webhook'
          WHERE campaign_id = ? AND lead_id = ? AND status = 'calling'`,
        [campaignId, sl.lead_id]
      );
    }
    console.warn(`[campaign] Expired ${staleLeads.length} stale 'calling' lead(s) on campaign ${campaignId}.`);
  }

  // Also close stale preparing/ringing/connected rows for this campaign.
  await update(
    `UPDATE calls
        SET status = 'failed', error = COALESCE(error, 'call_timeout_no_webhook'), ended_at = NOW()
      WHERE organization_id = ?
        AND campaign_id = ?
        AND (
          (status IN ('preparing', 'ringing') AND created_at < DATE_SUB(NOW(), INTERVAL ? SECOND))
          OR (status IN ('connected', 'in_progress') AND created_at < DATE_SUB(NOW(), INTERVAL ? SECOND))
        )`,
    [orgId, campaignId, ringStaleSec, staleCallSec]
  ).catch(() => {});

  // Org-wide active calls (respects carrier concurrent_calls_limit across all campaigns).
  const activeRow = await queryOne(
    `SELECT COUNT(*) AS c
       FROM calls
      WHERE organization_id = ?
        AND (
          (status IN ('preparing', 'ringing') AND created_at >= DATE_SUB(NOW(), INTERVAL ? SECOND))
          OR (status IN ('connected', 'in_progress') AND created_at >= DATE_SUB(NOW(), INTERVAL ? SECOND))
        )`,
    [orgId, ringStaleSec, staleCallSec]
  );
  const callingLeadsRow = await queryOne(
    `SELECT COUNT(*) AS c
       FROM campaign_leads
      WHERE campaign_id = ? AND status = 'calling'`,
    [campaignId]
  );

  return Math.max(Number(activeRow?.c || 0), Number(callingLeadsRow?.c || 0));
}

async function syncCampaignCounters(campaignId) {
  const row = await queryOne(
    `SELECT
       COUNT(*) AS total,
       SUM(status IN ('pending', 'retry')) AS pending,
       SUM(status = 'completed') AS completed,
       SUM(status = 'failed') AS failed,
       SUM(status IN ('calling', 'completed', 'failed')) AS processed
     FROM campaign_leads
     WHERE campaign_id = ?`,
    [campaignId]
  );
  if (!row) return;
  await update(
    `UPDATE campaigns
        SET total_leads = ?, pending_leads = ?, completed_leads = ?, failed_leads = ?, processed_leads = ?
      WHERE id = ?`,
    [
      Number(row.total || 0),
      Number(row.pending || 0),
      Number(row.completed || 0),
      Number(row.failed || 0),
      Number(row.processed || 0),
      campaignId,
    ]
  ).catch(() => {});
}

// ---- working hours check ----
function isWithinWorkingHours(campaign) {
  if (!campaign.schedule) return true;
  let sched = campaign.schedule;
  if (typeof sched === 'string') {
    try { sched = JSON.parse(sched); } catch { return true; }
  }

  const now = new Date();
  // Check day of week
  const dayName = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][now.getDay()];
  if (sched.days && Array.isArray(sched.days) && sched.days.length > 0) {
    const activeDays = sched.days.map((d) => String(d).toLowerCase().slice(0, 3));
    if (!activeDays.includes(dayName)) return false;
  }

  // Check working hours (e.g. "09:00" to "19:00")
  const start = sched.startTime || sched.working_hours_start || '09:00';
  const end = sched.endTime || sched.working_hours_end || '20:00';

  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [startH, startM] = start.split(':').map(Number);
  const [endH, endM] = end.split(':').map(Number);

  const startMinutes = (startH || 9) * 60 + (startM || 0);
  const endMinutes = (endH || 20) * 60 + (endM || 0);

  return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
}

// ---- campaign lifecycle ----
async function startCampaign(orgId, campaignId) {
  const campaign = await queryOne('SELECT * FROM campaigns WHERE id = ? AND organization_id = ?', [campaignId, orgId]);
  if (!campaign) throw new AppError('Campaign not found', 404, 'NOT_FOUND');
  if (campaign.status === 'calling') return campaign;

  await update('UPDATE campaigns SET status = "calling", started_at = NOW() WHERE id = ?', [campaignId]);
  const trigger = config.redisUrl ? processViaBullMQ : processViaMemory;
  activeCampaigns.set(campaignId, { orgId, status: 'calling', cancel: false });
  trigger(orgId, campaignId).catch((err) => console.error('[campaign] Engine error:', err));

  realtime.emit(orgId, 'campaign.started', { campaignId, name: campaign.name, status: 'calling' });
  return { ...campaign, status: 'calling' };
}

async function pauseCampaign(orgId, campaignId) {
  const campaign = await queryOne('SELECT * FROM campaigns WHERE id = ? AND organization_id = ?', [campaignId, orgId]);
  if (!campaign) throw new AppError('Campaign not found', 404, 'NOT_FOUND');
  await update('UPDATE campaigns SET status = "paused", paused_at = NOW() WHERE id = ?', [campaignId]);
  if (activeCampaigns.has(campaignId)) activeCampaigns.get(campaignId).cancel = true;
  realtime.emit(orgId, 'campaign.paused', { campaignId, name: campaign.name });
  return { ...campaign, status: 'paused' };
}

async function getNextLeads(orgId, campaignId, limit = 10) {
  const rows = await query(
    `SELECT cl.id AS cl_id, cl.status, cl.attempt_count, l.*
     FROM campaign_leads cl
     JOIN leads l ON l.id = cl.lead_id
     WHERE cl.campaign_id = ? AND cl.status IN ('pending','retry') AND l.organization_id = ?
     ORDER BY cl.id ASC
     LIMIT ?`,
    [campaignId, orgId, limit]
  );
  return rows;
}

/**
 * Resolve how many calls this account may place at once.
 *
 * The authoritative source is the account object from GET /api/v1/auth/me,
 * which reports cps_limit (calls per second) and concurrent_calls_limit. The
 * campaign's own concurrency column is client-supplied and unbounded, so
 * without this clamp a campaign set to 500 would fire 500 simultaneous
 * POST /Call/ requests and be rejected by the carrier.
 */
async function resolveCapacity(orgId, requested) {
  const wanted = Math.max(1, Number(requested) || 3);
  let cpsLimit = null;
  let concurrentLimit = null;
  let cpsRemaining = null;

  try {
    const { getTelephonyProvider } = require('../providers');
    const account = await getTelephonyProvider().getAccountInfo();
    if (!account.error) {
      cpsLimit = Number.isFinite(account.cpsLimit) ? account.cpsLimit : null;
      concurrentLimit = Number.isFinite(account.concurrentCallsLimit) ? account.concurrentCallsLimit : null;
    }
  } catch (err) {
    console.warn('[campaign] Could not read carrier capacity, falling back to the requested concurrency:', err.message);
  }

  try {
    const wallet = await getWallet(orgId);
    if (wallet) cpsRemaining = Number.isFinite(wallet.cps_limit) ? wallet.cps_limit : null;
  } catch {
    /* wallet limits are optional */
  }

  // Never exceed what the carrier allows; when the account is prepaid the
  // effective limit is whichever of the two is smaller.
  let effective = wanted;
  const ceilings = [concurrentLimit, cpsRemaining].filter((n) => Number.isFinite(n) && n > 0);
  if (ceilings.length) effective = Math.min(effective, ...ceilings);

  return {
    effective,
    cpsLimit,
    concurrentLimit,
    cpsRemaining,
    throttled: effective < wanted,
  };
}

/**
 * Place a batch of campaign leads with a single documented bulk request.
 *
 * Vobiz accepts up to 1000 destinations in one POST, separated by `<`. Each
 * destination gets its own call_uuid, delivered on its callbacks, so the
 * matching calls rows are created up front and reconciled on the `To` field
 * by /vobiz/bulk-stream. Returns the per-lead outcome rows.
 */
async function dialBulkBatch({ orgId, campaignId, campaign, employee, leads, from }) {
  const { getTelephonyProvider } = require('../providers');
  const telephony = getTelephonyProvider();

  if (typeof telephony.makeBulkCall !== 'function') {
    throw new Error('The configured telephony provider does not support bulk dialling.');
  }

  // One calls row per destination, created before the dial so the answer
  // callback can join on the destination number.
  const rows = [];
  for (const lead of leads) {
    const { callId, row } = await createCampaignCall({ orgId, campaignId, employee, lead, from });
    rows.push({ lead, callId, row });
  }

  const result = await telephony.makeBulkCall({
    to: leads.map((l) => l.phone),
    from,
    employee,
    campaignId,
    callerName: campaign.name || employee.name,
  });

  // Store the single batch request_uuid against every row; the per-destination
  // call_uuid arrives on the callbacks and is written to carrier_call_uuid.
  for (const { lead, row } of rows) {
    await update('UPDATE calls SET request_id = ? WHERE id = ?', [result.requestUuid, row.id]);
    await update('UPDATE campaign_leads SET status = "calling", called_at = NOW() WHERE campaign_id = ? AND lead_id = ?', [campaignId, lead.id]);
  }
  await syncCampaignCounters(campaignId);

  console.log(
    `[campaign] Bulk dial fired for campaign ${campaignId}: ${result.count} destinations in one request ` +
    `(request_uuid=${result.requestUuid})`
  );

  return { rows, requestUuid: result.requestUuid, count: result.count };
}

async function processViaMemory(orgId, campaignId) {
  const state = activeCampaigns.get(campaignId);
  const campaign = await queryOne('SELECT * FROM campaigns WHERE id = ? AND organization_id = ?', [campaignId, orgId]);
  if (!campaign) return;
  const { employee } = await getEmployeeContext(orgId, campaign.employee_id).catch(() => ({ employee: null }));
  if (!employee) {
    await update('UPDATE campaigns SET status = "failed" WHERE id = ?', [campaignId]);
    return;
  }

  const capacity = await resolveCapacity(orgId, campaign.concurrency);
  const concurrency = capacity.effective;
  const cpsLimit = Math.max(0.2, Number(capacity.cpsLimit) || 1);
  // Minimum gap between consecutive REST dial requests so we never trip carrier CPS limits.
  const minDialGapMs = Math.max(1050, Math.ceil(1000 / cpsLimit) + 100);
  if (capacity.throttled) {
    console.log(
      `[campaign] Campaign ${campaignId} requested concurrency ${campaign.concurrency}, clamped to ${concurrency} ` +
      `by carrier capacity (cps_limit=${capacity.cpsLimit}, concurrent_calls_limit=${capacity.concurrentLimit}).`
    );
    await update('UPDATE campaigns SET concurrency = ? WHERE id = ?', [concurrency, campaignId]).catch(() => {});
  }
  console.log(`[campaign] Running campaign ${campaignId}: concurrency=${concurrency}, cpsLimit=${cpsLimit}, minDialGapMs=${minDialGapMs}`);

  const maxRetries = employee.retry_attempts || 2;
  const maxCallDurationSec = Number(employee.max_call_duration) || 300;
  const config = require('../config/env');
  const activeProvider = (config.telephonyProvider || 'vobiz').toLowerCase();
  const phoneNumbers = await query(
    "SELECT * FROM phone_numbers WHERE organization_id = ? AND status = 'active' AND provider = ? ORDER BY id ASC LIMIT 1",
    [orgId, activeProvider]
  );
  const from = phoneNumbers[0]?.number || (activeProvider === 'vobiz' ? config.providers?.vobiz?.phoneNumber : null) || null;
  let lastDialAt = 0;

  // Controlled slot-and-CPS dialing loop:
  // NEVER dials the next batch until active in-flight calls drop below `concurrency`,
  // and spaces individual REST dials by `minDialGapMs` so cps_limit is respected.
  while (state && !state.cancel) {
    // Respect pause/status changes made from API or another worker.
    const liveCamp = await queryOne('SELECT status FROM campaigns WHERE id = ?', [campaignId]);
    if (!liveCamp || liveCamp.status !== 'calling') {
      console.log(`[campaign] Campaign ${campaignId} status is now "${liveCamp?.status || 'deleted'}". Stopping loop.`);
      break;
    }

    // Enforce operating hours
    if (!isWithinWorkingHours(campaign)) {
      console.log(`[campaign] Outside operating hours for campaign ${campaignId}. Pausing run until schedule window.`);
      await update('UPDATE campaigns SET status = "scheduled" WHERE id = ?', [campaignId]);
      break;
    }

    // Check how many calls are currently active BEFORE picking more leads!
    const inFlight = await countActiveCampaignSlots(orgId, campaignId, maxCallDurationSec);
    const availableSlots = Math.max(0, concurrency - inFlight);
    if (availableSlots === 0) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }

    const candidates = await getNextLeads(orgId, campaignId, availableSlots * 3);
    if (!candidates.length) {
      // Wait for currently active calls to finish before marking campaign completed.
      if (inFlight > 0) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      break;
    }

    // Properly await async phone locks (previously `.filter(acquirePhoneLock)` always kept truthy Promises!).
    const slots = [];
    for (const lead of candidates) {
      if (slots.length >= availableSlots) break;
      const locked = await acquirePhoneLock(orgId, lead.phone);
      if (locked) slots.push(lead);
    }
    if (!slots.length) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }

    // Only use VoBiz single-request bulk dial when explicitly enabled AND cps_limit can absorb the whole batch.
    // Defaulting to paced per-lead dialing guarantees exact per-call webhook matching, transcripts, and CPS compliance.
    const canBulkDial = slots.length > 1
      && cpsLimit >= slots.length
      && process.env.CAMPAIGN_BULK_DIAL === 'true';

    if (canBulkDial) {
      try {
        await dialBulkBatch({ orgId, campaignId, campaign, employee, leads: slots, from });
        lastDialAt = Date.now();
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      } catch (bulkErr) {
        console.warn(
          `[campaign] Bulk dial failed for campaign ${campaignId} (${bulkErr.message}); skipping immediate re-dial to avoid double-calling.`
        );
        for (const lead of slots) {
          releasePhoneLock(orgId, lead.phone);
          await handleLeadRetry(campaignId, lead, maxRetries, bulkErr.message);
        }
        await syncCampaignCounters(campaignId);
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      } finally {
        slots.forEach((lead) => releasePhoneLock(orgId, lead.phone));
      }
    }

    // Dial sequentially with strict CPS spacing (`minDialGapMs` between each call).
    for (const lead of slots) {
      if (!state || state.cancel) {
        releasePhoneLock(orgId, lead.phone);
        continue;
      }
      const waitMs = Math.max(0, lastDialAt + minDialGapMs - Date.now());
      if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));

      try {
        const { callId, row } = await createCampaignCall({ orgId, campaignId, employee, lead, from });
        lastDialAt = Date.now();
        await executeCall({
          org: { id: orgId, name: campaign.name },
          employee,
          phoneNumber: lead.phone,
          from,
          campaignId,
          leadId: lead.id,
          callDbId: row.id,
          callId,
        });

        await update(
          'UPDATE campaign_leads SET status = "calling", called_at = NOW() WHERE campaign_id = ? AND lead_id = ?',
          [campaignId, lead.id]
        );
      } catch (err) {
        console.error(`[campaign] Lead call failed: ${lead.phone}`, err.message);
        await handleLeadRetry(campaignId, lead, maxRetries, err.message);
      } finally {
        releasePhoneLock(orgId, lead.phone);
      }
    }

    await syncCampaignCounters(campaignId);
    await new Promise((r) => setTimeout(r, 1500));
  }

  await syncCampaignCounters(campaignId);

  // Campaign complete summary and notification (only when zero pending/retry/calling remain!)
  const remaining = await queryOne(
    `SELECT COUNT(*) AS c FROM campaign_leads WHERE campaign_id = ? AND status IN ('pending', 'retry', 'calling')`,
    [campaignId]
  );
  const finalCamp = await queryOne('SELECT * FROM campaigns WHERE id = ?', [campaignId]);
  if (finalCamp && state && !state.cancel && Number(remaining?.c || 0) === 0) {
    await update('UPDATE campaigns SET status = "completed", completed_at = NOW() WHERE id = ? AND status = "calling"', [campaignId]);
    activeCampaigns.delete(campaignId);
    realtime.emit(orgId, 'campaign.completed', { campaignId, name: finalCamp.name });

    const totalCalls = (finalCamp.completed_leads || 0) + (finalCamp.failed_leads || 0);
    sendCampaignCompleteEmail({
      campaignTitle: finalCamp.name,
      totalCalls: finalCamp.total_leads || totalCalls,
      completedCalls: finalCamp.completed_leads || 0,
      totalCost: 0,
    }).catch(() => {});
  } else if (state?.cancel) {
    activeCampaigns.delete(campaignId);
  }
}

async function handleLeadRetry(campaignId, lead, maxRetries, errorReason) {
  const currentAttempts = (lead.attempt_count || 0) + 1;
  if (currentAttempts < maxRetries) {
    console.log(`[campaign] Queuing lead ${lead.phone} for retry (attempt ${currentAttempts}/${maxRetries})`);
    await update(
      'UPDATE campaign_leads SET status = "retry", attempt_count = ?, last_error = ?, called_at = NOW() WHERE campaign_id = ? AND lead_id = ?',
      [currentAttempts, (errorReason || '').slice(0, 400), campaignId, lead.id]
    );
  } else {
    console.log(`[campaign] Lead ${lead.phone} exhausted max retries (${currentAttempts}/${maxRetries}). Marked failed.`);
    await update(
      'UPDATE campaign_leads SET status = "failed", attempt_count = ?, last_error = ?, called_at = NOW() WHERE campaign_id = ? AND lead_id = ?',
      [currentAttempts, (errorReason || '').slice(0, 400), campaignId, lead.id]
    );
    await syncCampaignCounters(campaignId);
  }
}

async function createCampaignCall({ orgId, campaignId, employee, lead, from }) {
  const { generateId } = require('../utils/helpers');
  const callId = generateId('call');
  const requestId = generateId('req');
  const r = await insert(
    `INSERT INTO calls (call_id, organization_id, campaign_id, employee_id, lead_id, phone_number, direction, status, request_id) VALUES (?,?,?,?,?,?,?,?,?)`,
    [callId, orgId, campaignId, employee.id, lead.id, lead.phone, 'outbound', 'preparing', requestId]
  );
  await update('UPDATE campaign_leads SET status = "calling", called_at = NOW() WHERE campaign_id = ? AND lead_id = ?', [campaignId, lead.id]);
  return { callId, row: { id: r.insertId } };
}

async function processViaBullMQ(orgId, campaignId) {
  if (!Queue || !Worker) {
    await processViaMemory(orgId, campaignId);
    return;
  }
  queue = queue || new Queue('campaigns', { connection: redis });
  await queue.add('campaign', { orgId, campaignId }, { removeOnComplete: true, attempts: 1 });
  worker = worker || new Worker('campaigns', async (job) => {
    await processViaMemory(job.data.orgId, job.data.campaignId);
  }, { connection: redis, concurrency: 3 });
}

// -----------------------------------------------------------------------------
// Background Campaign Scheduler Loop (checks every 30 seconds)
// -----------------------------------------------------------------------------
let schedulerTimer = null;

function startScheduler() {
  if (schedulerTimer) return;
  console.log('[scheduler] Campaign scheduler loop initialized (interval: 30s)');

  schedulerTimer = setInterval(async () => {
    try {
      // Find campaigns with status 'scheduled' or 'draft' that have a schedule config
      const scheduledCampaigns = await query(
        `SELECT * FROM campaigns WHERE status IN ('scheduled', 'pending') AND schedule IS NOT NULL`
      );

      for (const camp of scheduledCampaigns) {
        let sched = camp.schedule;
        if (typeof sched === 'string') {
          try { sched = JSON.parse(sched); } catch { continue; }
        }

        if (sched?.mode === 'later' || sched?.startTime) {
          if (sched?.date && new Date(sched.date).getTime() > Date.now()) {
            continue; // Not yet time to start
          }
          if (isWithinWorkingHours(camp)) {
            console.log(`[scheduler] Auto-starting scheduled campaign "${camp.name}" (ID: ${camp.id})`);
            await startCampaign(camp.organization_id, camp.id);
          }
        }
      }
    } catch (err) {
      console.warn('[scheduler] Loop warning:', err.message);
    }
  }, 30000);
}

async function stopAll() {
  if (schedulerTimer) clearInterval(schedulerTimer);
  try {
    await worker?.close();
    await queue?.close();
  } catch { }
}

module.exports = {
  startCampaign,
  pauseCampaign,
  activeCampaigns,
  startScheduler,
  isWithinWorkingHours,
  countActiveCampaignSlots,
  syncCampaignCounters,
  acquirePhoneLock,
  releasePhoneLock,
  resolveCapacity,
  stopAll,
};