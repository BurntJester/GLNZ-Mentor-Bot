// GLNZ Freemason Mentor — Hono API & Gemini Server
// Supports multiple conversation threads with unified cross-thread memory,
// central per-user style sliders, user-wide Achievements & GLNZ Masonic Passport, Clerk auth,
// OpenAI Moderation, and simplified Polar.sh NZD billing.

import 'dotenv/config';
import fs from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { createClerkClient } from '@clerk/backend';
import { streamSSE } from 'hono/streaming';
import { GoogleGenAI } from '@google/genai';
import { renderTermsHtml, renderPrivacyHtml } from './legal_pages.js';
import {
  mentorResponseSchema,
  globalProfileUpdateSchema
} from './schema.js';
import { generateMentorDirectives, normalizeMentorSliders } from './mentor_sliders.js';
import {
  AWARD_CATEGORIES,
  checkMilestoneEligibility,
  applyMilestoneChoice
} from './milestones.js';
import { PASSPORT_SECTIONS } from './client/src/data/masonicPassport.js';
import {
  getGlobalProfile,
  getFullGlobalProfile,
  updateGlobalProfileCategories,
  getUserSettings,
  updateUserSettings,
  updateUserProfile,
  getUserMilestoneState,
  getUserAwards,
  resolvePendingMilestoneAtomic,
  getUserPassportState,
  upsertUserPassportMeta,
  upsertUserPassportItem,
  createThreadWithLimit,
  getThread,
  getUserThreads,
  updateThreadTitle,
  updateThreadNotes,
  deleteThread,
  incrementThreadAndUserTurns,
  saveMessage,
  getMessages,
  searchUserMessagesFTS,
  getRecentCrossThreadContext,
  getTurnRateLimitStatus,
  checkAndRecordActionRateLimit,
  commitChatTurnQuotaAndMessage,
  getTermsAcceptance,
  recordTermsAcceptance,
  getUserBanStatus,
  setUserBanStatus,
  getAllUserBans,
  createModerationLog,
  getModerationLogs,
  getAdminUsageStats,
  getUserSubscription,
  getUserSubscriptionByPolarId,
  upsertUserSubscription,
  getAllUserSubscriptions,
  MASONIC_STAGES,
  normalizeMasonicStage,
  getMasonicStageRank,
  getDeduplicatedCalendarEvents,
  GRAND_LODGE_ROLES,
  formatGrandLodgeRoleDisplay,
  resolveOfficialLodge,
  resolveOfficialChapter,
  findInvalidDirectoryEntries
} from './database.js';
import {
  retrieveKnowledgeContext,
  syncDriveLibrary,
  getLibraryOverview,
  isDriveSyncConfigured,
  startMidnightLibrarySyncScheduler
} from './knowledge_rag.js';
import { searchCalendarEventsForChat, enrichCalendarEvent } from './calendar_sync.js';
import {
  getPolarServerMode,
  isPolarConfigured,
  getPublicPlansConfig,
  resolveTierFromPolarSubscription,
  createPolarCheckoutSession,
  createPolarPortalSession,
  fetchActivePolarSubscriptionForUser,
  verifyPolarWebhook,
  PolarWebhookVerificationError
} from './billing.js';
import {
  GEMINI_SAFETY_SETTINGS,
  TOS_WARNING_NOTICE,
  checkPromptModeration,
  sendUserTempBanEmail,
  sendAdminModerationEmail
} from './moderation.js';

const app = new Hono();
const ai = new GoogleGenAI({});

const DEFAULT_PUBLIC_APP_URL = 'https://games.stormforge.industries/mentor/';
const APP_SUBPATH = (() => {
  const raw = (process.env.APP_SUBPATH ?? '/mentor').trim();
  if (!raw || raw === '/') return '';
  return `/${raw.replace(/^\/+|\/+$/g, '')}`;
})();

function buildAllowedCorsOrigins() {
  const allowed = new Set([
    'https://stormforge.industries',
    'https://games.stormforge.industries'
  ]);
  const configuredAppUrl = (process.env.APP_PUBLIC_URL || '').trim();
  if (configuredAppUrl) {
    try {
      const parsed = new URL(configuredAppUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        allowed.add(parsed.origin);
      }
    } catch {}
  }

  const extra = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  for (const item of extra) {
    try {
      const parsed = new URL(item);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        allowed.add(parsed.origin);
      }
    } catch {}
  }

  if (process.env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:5173');
    allowed.add('http://127.0.0.1:5173');
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }
  return allowed;
}

const ALLOWED_CORS_ORIGINS = buildAllowedCorsOrigins();

function deriveClerkFrontendOrigin() {
  const pk = (process.env.CLERK_PUBLISHABLE_KEY || '').trim();
  const match = /^pk_(?:test|live)_([A-Za-z0-9+/=_-]+)$/.exec(pk);
  if (!match) return null;
  try {
    const b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const decoded = Buffer.from(b64, 'base64').toString('utf8').replace(/\$+$/, '').trim().toLowerCase();
    if (/^[a-z0-9.-]+$/.test(decoded) && decoded.includes('.')) {
      return `https://${decoded}`;
    }
  } catch {}
  return null;
}

function buildContentSecurityPolicy({ upgradeInsecure = false } = {}) {
  const clerkOrigin = deriveClerkFrontendOrigin();
  const extraConnect = (process.env.CSP_EXTRA_CONNECT_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(s => /^https?:\/\//i.test(s));

  const clerkSources = [
    'https://*.clerk.accounts.dev',
    'https://*.clerk.com',
    ...(clerkOrigin ? [clerkOrigin] : [])
  ];

  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' ${clerkSources.join(' ')} https://challenges.cloudflare.com`,
    `connect-src 'self' ${clerkSources.join(' ')} https://clerk-telemetry.com https://challenges.cloudflare.com${extraConnect.length ? ' ' + extraConnect.join(' ') : ''}`,
    `img-src 'self' data: blob: https://img.clerk.com https://images.clerk.dev ${clerkSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    `frame-src 'self' https://challenges.cloudflare.com ${clerkSources.join(' ')}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    `form-action 'self' ${clerkSources.join(' ')} https://*.polar.sh https://polar.sh`,
    "frame-ancestors 'none'"
  ];

  if (upgradeInsecure) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

const CSP_HTTP = buildContentSecurityPolicy({ upgradeInsecure: false });
const CSP_HTTPS = buildContentSecurityPolicy({ upgradeInsecure: true });

app.use('*', async (c, next) => {
  await next();
  const forwardedProto = (c.req.header('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const isHttps = forwardedProto === 'https' || c.req.url.startsWith('https://');
  const enforceHttpsHeaders = isHttps || process.env.NODE_ENV === 'production';

  c.res.headers.set('X-Content-Type-Options', 'nosniff');
  c.res.headers.set('X-Frame-Options', 'DENY');
  c.res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  c.res.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  c.res.headers.set('Content-Security-Policy', enforceHttpsHeaders ? CSP_HTTPS : CSP_HTTP);

  if (enforceHttpsHeaders) {
    c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  if (c.req.path.startsWith('/api/') && !c.res.headers.has('Cache-Control')) {
    c.res.headers.set('Cache-Control', 'no-store');
  }
});

app.use('/api/*', cors({
  origin: (origin) => (origin && ALLOWED_CORS_ORIGINS.has(origin) ? origin : null),
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Authorization', 'Content-Type'],
  maxAge: 600
}));

app.use('/api/*', bodyLimit({
  maxSize: 128 * 1024,
  onError: (c) => c.json({ error: 'Request payload is too large (maximum 128 KB).' }, 413)
}));

const MAX_CHAT_INPUT_CHARS = 4000;
const MAX_NOTES_CHARS = 25000;
const RECENT_HISTORY_WINDOW = 16;

// --- Webhook IP rate limiter ---
const WEBHOOK_RATE_WINDOW_MS = 60_000;
const WEBHOOK_RATE_MAX = 120;
const webhookIpHits = new Map();
let webhookHitCounter = 0;

function checkWebhookIpRateLimit(ip, now = Date.now()) {
  const key = String(ip || 'unknown');
  const cutoff = now - WEBHOOK_RATE_WINDOW_MS;
  webhookHitCounter += 1;
  if (webhookHitCounter % 500 === 0 || webhookIpHits.size > 1000) {
    for (const [k, list] of webhookIpHits.entries()) {
      const fresh = list.filter(ts => ts >= cutoff);
      if (fresh.length === 0) webhookIpHits.delete(k);
      else webhookIpHits.set(k, fresh);
    }
  }
  const existing = (webhookIpHits.get(key) || []).filter(ts => ts >= cutoff);
  if (existing.length >= WEBHOOK_RATE_MAX) {
    webhookIpHits.set(key, existing);
    return false;
  }
  existing.push(now);
  webhookIpHits.set(key, existing);
  return true;
}

// --- In-flight lock to prevent double-submits ---
const IN_FLIGHT_LOCKS = new Map();
const DEFAULT_LOCK_TTL_MS = 180_000;
let nextLockToken = 1;

function acquireInFlightLock(key, ttlMs = DEFAULT_LOCK_TTL_MS) {
  const now = Date.now();
  const existing = IN_FLIGHT_LOCKS.get(key);
  if (existing && existing.expiresAt > now) return null;
  const token = nextLockToken++;
  IN_FLIGHT_LOCKS.set(key, { token, expiresAt: now + Math.max(1000, ttlMs) });
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const current = IN_FLIGHT_LOCKS.get(key);
    if (current && current.token === token) IN_FLIGHT_LOCKS.delete(key);
  };
}

function enforceActionRateLimit(c, action, { maxRequests, windowMs, label }) {
  if (c.get('userRole') === 'admin') return null;
  const userId = c.get('userId');
  const res = checkAndRecordActionRateLimit(userId, action, { maxRequests, windowMs });
  if (!res.allowed) {
    const mins = Math.max(1, Math.ceil(res.retryAfterSeconds / 60));
    return c.json({
      error: `Rate Limit: Too many ${label || 'requests'}. Please wait ~${mins} minute${mins === 1 ? '' : 's'} before trying again.`,
      code: 'ACTION_RATE_LIMIT',
      retryAfterSeconds: res.retryAfterSeconds
    }, 429);
  }
  return null;
}

async function enforceInputModeration({ c, threadId = null, text, lastMentorReply = '' }) {
  const cleanText = String(text || '').trim();
  if (!cleanText) return { blocked: false, tosWarning: false };

  const userId = c.get('userId');
  const userEmail = c.get('userEmail') || '';
  const modResult = await checkPromptModeration({
    userInput: cleanText,
    lastMentorReply
  });

  if (modResult.action === 'UNAVAILABLE') {
    return {
      blocked: true,
      response: c.json({
        error: 'Safety moderation check is temporarily unavailable. Please try again in a moment.',
        code: 'MODERATION_UNAVAILABLE'
      }, 503)
    };
  }

  if (modResult.action === 'TEMP_BAN') {
    const logEntry = await createModerationLog({
      userId,
      userEmail,
      threadId,
      actionTaken: 'TEMP_BAN',
      triggeredCategory: modResult.triggeredCategory,
      scores: modResult.relevantScores,
      sceneContext: lastMentorReply.slice(0, 800),
      offendingPrompt: cleanText
    });

    const banRecord = await setUserBanStatus(
      userId,
      userEmail,
      'temp_banned',
      modResult.triggeredCategory,
      logEntry.id
    );

    sendUserTempBanEmail({
      toEmail: userEmail,
      incidentId: logEntry.id,
      triggeredCategory: modResult.triggeredCategory,
      timestamp: logEntry.createdAt
    }).catch(err => console.error('[MODERATION USER EMAIL ERROR]:', err));

    sendAdminModerationEmail({
      incidentId: logEntry.id,
      actionTaken: 'TEMP_BAN',
      userId,
      userEmail,
      threadId,
      triggeredCategory: modResult.triggeredCategory,
      maxScore: modResult.maxScore,
      relevantScores: modResult.relevantScores,
      timestamp: logEntry.createdAt
    }).catch(err => console.error('[MODERATION ADMIN EMAIL ERROR]:', err));

    return {
      blocked: true,
      response: c.json({
        error: `Your account has been temporarily suspended due to a message flagged for violating applicable law or our Terms of Service (${modResult.triggeredCategory}). Incident Reference #${logEntry.id}. Please email info@stormforge.industries with this reference number if you believe a mistake has been made.`,
        code: 'MODERATION_BAN',
        banInfo: banRecord || {
          status: 'temp_banned',
          reason: modResult.triggeredCategory,
          incident_id: logEntry.id
        }
      }, 403)
    };
  }

  if (modResult.action === 'TOS_WARNING') {
    const logEntry = await createModerationLog({
      userId,
      userEmail,
      threadId,
      actionTaken: 'TOS_WARNING',
      triggeredCategory: modResult.triggeredCategory,
      scores: modResult.relevantScores,
      sceneContext: lastMentorReply.slice(0, 800),
      offendingPrompt: cleanText
    });

    sendAdminModerationEmail({
      incidentId: logEntry.id,
      actionTaken: 'TOS_WARNING',
      userId,
      userEmail,
      threadId,
      triggeredCategory: modResult.triggeredCategory,
      maxScore: modResult.maxScore,
      relevantScores: modResult.relevantScores,
      timestamp: logEntry.createdAt
    }).catch(err => console.error('[MODERATION ADMIN EMAIL ERROR]:', err));

    return { blocked: false, tosWarning: true };
  }

  return { blocked: false, tosWarning: false };
}

// --- Clerk Auth Configuration ---
const clerkSecretKey = (process.env.CLERK_SECRET_KEY || '').trim();
const clerkPublishableKey = (process.env.CLERK_PUBLISHABLE_KEY || '').trim();

const clerkConfigValid = Boolean(
  clerkSecretKey &&
  clerkPublishableKey &&
  !clerkSecretKey.includes('…') &&
  !clerkSecretKey.includes('...') &&
  !clerkPublishableKey.includes('…') &&
  !clerkPublishableKey.includes('...')
);

const clerkClient = clerkConfigValid
  ? createClerkClient({ secretKey: clerkSecretKey, publishableKey: clerkPublishableKey })
  : null;

if (!clerkConfigValid) {
  console.error(
    '\n[SECURITY ERROR] CLERK_SECRET_KEY or CLERK_PUBLISHABLE_KEY is missing or truncated in .env.\n' +
    'All protected /api/* endpoints will fail closed (HTTP 503) until valid Clerk keys are configured.\n'
  );
}

const ALLOWED_EMAILS = (process.env.ALLOWED_EMAILS || process.env.ALPHA_ALLOWED_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

const ALLOWED_USER_IDS = (process.env.ALLOWED_USER_IDS || process.env.ALPHA_ALLOWED_USER_IDS || '')
  .split(',')
  .map(id => id.trim())
  .filter(Boolean);

// Simplified Role Limits: Free Tier, Member Access (NZD $5/mo or $50/yr), Early Supporter (alpha), and Admin
const ROLE_LIMITS = {
  free: {
    label: 'Free Tier',
    maxThreads: 3,
    maxTurnsPerHour: 5,
    maxTurnsPerWeek: 20
  },
  member: {
    label: 'Member Access',
    maxThreads: 25,
    maxTurnsPerHour: 30,
    maxTurnsPerWeek: 300
  },
  alpha: {
    label: 'Early Supporter',
    maxThreads: 25,
    maxTurnsPerHour: 30,
    maxTurnsPerWeek: null
  },
  admin: {
    label: 'Admin',
    maxThreads: null,
    maxTurnsPerHour: null,
    maxTurnsPerWeek: null
  }
};

const PAID_SUBSCRIPTION_TIERS = new Set(['member']);

function isKnownRole(roleKey) {
  return Boolean(roleKey && Object.prototype.hasOwnProperty.call(ROLE_LIMITS, roleKey));
}

function getRoleLimits(roleKey) {
  return isKnownRole(roleKey) ? ROLE_LIMITS[roleKey] : ROLE_LIMITS.free;
}

const userMetadataCache = new Map();

const ROLE_ALIASES = {
  free: 'free',
  free_tier: 'free',
  tier0: 'free',
  tier_0: 'free',
  member: 'member',
  paid: 'member',
  pro: 'member',
  tier1: 'member',
  tier_1: 'member',
  alpha: 'alpha',
  early_supporter: 'alpha',
  admin: 'admin',
  administrator: 'admin'
};

function normalizeRoleKey(raw) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/^org:/, '')
    .trim()
    .replace(/[\s-]+/g, '_');
  return ROLE_ALIASES[cleaned] || cleaned;
}

function getDefaultUserRole() {
  const envDefaultRole = normalizeRoleKey(process.env.DEFAULT_USER_ROLE || '');
  if (envDefaultRole && envDefaultRole !== 'admin' && isKnownRole(envDefaultRole)) {
    return envDefaultRole;
  }
  return 'free';
}

async function resolveRoleWithSubscription(userId, candidateRole) {
  const dbSub = await getUserSubscription(userId);
  const fallbackRole = getDefaultUserRole();
  if (candidateRole === 'admin' || candidateRole === 'alpha') {
    return { role: candidateRole, subscription: dbSub };
  }
  if (dbSub) {
    const subStatus = String(dbSub.status || '').toLowerCase();
    if ((subStatus === 'active' || subStatus === 'trialing') && PAID_SUBSCRIPTION_TIERS.has(dbSub.tier)) {
      return { role: dbSub.tier, subscription: dbSub };
    }
    if (
      ['revoked', 'canceled', 'unpaid', 'incomplete_expired'].includes(subStatus) &&
      PAID_SUBSCRIPTION_TIERS.has(candidateRole)
    ) {
      return { role: fallbackRole, subscription: dbSub };
    }
  }
  const safeRole = isKnownRole(candidateRole) ? candidateRole : fallbackRole;
  return { role: safeRole, subscription: dbSub };
}

async function resolveUserContext(userId, jwtPayload, fallbackEmail = null) {
  let resolvedClaimRole = null;
  let resolvedEmail = fallbackEmail || jwtPayload?.email || jwtPayload?.primary_email_address || null;
  const fallbackDefaultRole = getDefaultUserRole();

  const claimRole =
    jwtPayload?.public_metadata?.role ||
    jwtPayload?.metadata?.role ||
    jwtPayload?.role ||
    jwtPayload?.org_role;
  if (claimRole) {
    const normalizedClaim = normalizeRoleKey(claimRole);
    if (isKnownRole(normalizedClaim)) resolvedClaimRole = normalizedClaim;
  }

  if (clerkClient) {
    const cached = userMetadataCache.get(userId);
    if (cached && cached.expiresAt > Date.now()) {
      const candidate = cached.role || resolvedClaimRole || fallbackDefaultRole;
      const { role: finalRole } = await resolveRoleWithSubscription(userId, candidate);
      return { role: finalRole, email: cached.email || resolvedEmail };
    }
    try {
      const user = await clerkClient.users.getUser(userId);
      const explicitMetaRole = user?.privateMetadata?.role || user?.publicMetadata?.role || null;
      const normalizedMetaRaw = explicitMetaRole ? normalizeRoleKey(explicitMetaRole) : null;
      const normalizedMetaRole = isKnownRole(normalizedMetaRaw) ? normalizedMetaRaw : null;
      const primaryEmailObj = user?.emailAddresses?.find(e => e.id === user.primaryEmailAddressId) || user?.emailAddresses?.[0];
      const primaryEmail = primaryEmailObj?.emailAddress?.toLowerCase() || null;
      userMetadataCache.set(userId, {
        role: normalizedMetaRole,
        email: primaryEmail,
        expiresAt: Date.now() + 60_000
      });
      const candidate = normalizedMetaRole || resolvedClaimRole || fallbackDefaultRole;
      const { role: finalRole } = await resolveRoleWithSubscription(userId, candidate);
      return { role: finalRole, email: primaryEmail || resolvedEmail };
    } catch (err) {
      console.error('Failed to fetch Clerk user metadata:', err.message);
    }
  }

  const candidate = resolvedClaimRole || fallbackDefaultRole;
  const { role: finalRole } = await resolveRoleWithSubscription(userId, candidate);
  return { role: finalRole, email: resolvedEmail };
}

function resolvePublicAppBaseUrl(c) {
  const configured = (process.env.APP_PUBLIC_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      const isLocalHttp =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if ((parsed.protocol === 'https:' || isLocalHttp) && !parsed.username && !parsed.password) {
        const cleanPath = parsed.pathname.replace(/\/+$/, '');
        return `${parsed.origin}${cleanPath}/`;
      }
    } catch {}
  }

  try {
    const reqUrl = new URL(c.req.url);
    const isLocalDev =
      process.env.NODE_ENV !== 'production' &&
      reqUrl.protocol === 'http:' &&
      (reqUrl.hostname === 'localhost' || reqUrl.hostname === '127.0.0.1');
    if (isLocalDev) {
      const subpathHeader = (c.req.header('X-Subpath-Prefix') || '').trim();
      const cleanSub = subpathHeader ? `/${subpathHeader.replace(/^\/+|\/+$/g, '')}/` : '/';
      return `${reqUrl.origin}${cleanSub}`;
    }
  } catch {}

  return DEFAULT_PUBLIC_APP_URL;
}

async function syncUserRoleFromPolarSubscription(subscription, fallbackUserId = null) {
  if (!subscription) return null;

  const polarCustomerId = String(subscription.customer_id || subscription.customer?.id || '');
  const polarSubscriptionId = String(subscription.id || '');
  const polarProductId = String(subscription.product_id || subscription.product?.id || '');

  let userId = String(
    subscription.customer?.external_id ||
    subscription.metadata?.clerkUserId ||
    fallbackUserId ||
    ''
  ).trim();

  const existingByPolar = await getUserSubscriptionByPolarId({ polarCustomerId, polarSubscriptionId });
  if (!userId && existingByPolar?.user_id) userId = existingByPolar.user_id;

  if (!userId) {
    console.warn('[POLAR SYNC] Could not resolve Clerk userId for subscription:', polarSubscriptionId);
    return null;
  }

  const resolvedTier = resolveTierFromPolarSubscription(subscription) || 'member';
  const status = String(subscription.status || 'none').toLowerCase();
  const hasActiveAccess = status === 'active' || status === 'trialing';
  const storedTier = hasActiveAccess ? resolvedTier : 'free';
  const billingInterval = String(subscription.recurring_interval || '');
  const currentPeriodEnd = subscription.current_period_end || null;
  const cancelAtPeriodEnd = Boolean(subscription.cancel_at_period_end);

  const savedSub = await upsertUserSubscription({
    userId,
    polarCustomerId,
    polarSubscriptionId,
    polarProductId,
    tier: storedTier,
    billingInterval,
    status,
    currentPeriodEnd,
    cancelAtPeriodEnd
  });

  if (clerkClient) {
    try {
      const clerkUser = await clerkClient.users.getUser(userId);
      const existingPublicMeta = clerkUser?.publicMetadata || {};
      const existingRole = normalizeRoleKey(existingPublicMeta.role);
      const nextRole = (existingRole === 'admin' || existingRole === 'alpha')
        ? existingRole
        : (hasActiveAccess ? resolvedTier : getDefaultUserRole());

      await clerkClient.users.updateUserMetadata(userId, {
        publicMetadata: {
          ...existingPublicMeta,
          role: nextRole,
          polarCustomerId,
          polarSubscriptionId,
          subscriptionStatus: status,
          currentPeriodEnd,
          cancelAtPeriodEnd
        }
      });
    } catch (clerkErr) {
      console.error('[POLAR SYNC] Failed to update Clerk publicMetadata:', clerkErr.message);
    }
  }

  userMetadataCache.delete(userId);
  return savedSub;
}

function buildUserRateLimitsResponse(userId, userLimits) {
  const hasCap =
    typeof userLimits?.maxTurnsPerHour === 'number' ||
    typeof userLimits?.maxTurnsPerWeek === 'number';
  const rateLimit = hasCap
    ? getTurnRateLimitStatus(userId, {
        maxPerHour: userLimits.maxTurnsPerHour,
        maxPerWeek: userLimits.maxTurnsPerWeek
      })
    : null;
  return { rateLimit };
}

function extractSearchKeywords(text) {
  const stopWords = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
    'where', 'which', 'about', 'into', 'your', 'just', 'like', 'more', 'some',
    'been', 'also', 'very', 'tell', 'know', 'could', 'would', 'should', 'can',
    'will', 'how', 'why', 'who', 'did', 'does', 'are', 'was', 'were', 'not', 'but'
  ]);
  const words = String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 3 && !stopWords.has(w));
  return Array.from(new Set(words)).slice(0, 8);
}

function extractMessageTextForHistory(msg) {
  const rawText = msg?.parts?.[0]?.text || '';
  if (msg?.role === 'model') {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed.reply === 'string') return parsed.reply;
    } catch {}
  }
  return rawText;
}

// =========================================================================
// PUBLIC ROUTES (HEALTH & POLAR WEBHOOK)
// =========================================================================

app.get('/api/health', (c) => c.json({ ok: true, status: 'active' }));

app.post('/api/webhooks/polar', async (c) => {
  const clientIp = (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-real-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0] ||
    c.env?.incoming?.socket?.remoteAddress ||
    'unknown'
  ).trim();
  if (!checkWebhookIpRateLimit(clientIp)) {
    return c.json({ error: 'Too many webhook requests.' }, 429);
  }
  if (!(process.env.POLAR_WEBHOOK_SECRET || '').trim()) {
    return c.json({ error: 'POLAR_WEBHOOK_SECRET is not configured on the server.' }, 500);
  }
  try {
    const rawBody = await c.req.text();
    const event = await verifyPolarWebhook(rawBody, {
      'webhook-id': c.req.header('webhook-id') || '',
      'webhook-timestamp': c.req.header('webhook-timestamp') || '',
      'webhook-signature': c.req.header('webhook-signature') || ''
    });

    const subscriptionEvents = new Set([
      'subscription.created',
      'subscription.updated',
      'subscription.active',
      'subscription.canceled',
      'subscription.uncanceled',
      'subscription.revoked'
    ]);

    if (subscriptionEvents.has(event.type) && event.data) {
      await syncUserRoleFromPolarSubscription(event.data);
      console.log(`[POLAR WEBHOOK] Processed ${event.type} for sub ${event.data.id}`);
    }

    return c.json({ received: true });
  } catch (err) {
    if (err instanceof PolarWebhookVerificationError || err?.name === 'PolarWebhookVerificationError') {
      console.warn('[POLAR WEBHOOK] Invalid signature:', err.message);
      return c.json({ error: 'Invalid Polar webhook signature.' }, 403);
    }
    console.error('[POLAR WEBHOOK ERROR]:', err);
    return c.json({ error: 'Failed to process Polar webhook.' }, 500);
  }
});

// =========================================================================
// CLERK AUTH MIDDLEWARE FOR /api/*
// =========================================================================

app.use('/api/*', async (c, next) => {
  if (!clerkConfigValid || !clerkClient) {
    return c.json({ error: 'Authentication service is not configured on the server.' }, 503);
  }

  let auth = null;
  try {
    const authRequest = new Request(c.req.url, {
      method: c.req.method,
      headers: new Headers(c.req.raw.headers)
    });
    const requestState = await clerkClient.authenticateRequest(authRequest, {
      acceptsToken: 'session_token'
    });
    auth = requestState.isSignedIn ? requestState.toAuth() : null;
  } catch (e) {
    console.error('Clerk authentication verification error:', e.message);
    return c.json({ error: 'Unauthorized. Please sign in.' }, 401);
  }

  const userId = auth?.userId || null;
  const jwtPayload = auth?.sessionClaims || null;
  let userEmail = jwtPayload?.email || jwtPayload?.primary_email_address || null;

  if (!userId) {
    return c.json({ error: 'Unauthorized. Please sign in.' }, 401);
  }

  if (ALLOWED_USER_IDS.length > 0 || ALLOWED_EMAILS.length > 0) {
    let allowed = ALLOWED_USER_IDS.includes(userId);
    if (!allowed && ALLOWED_EMAILS.length > 0) {
      if (!userEmail && clerkClient) {
        try {
          const user = await clerkClient.users.getUser(userId);
          const primaryEmailObj = user?.emailAddresses?.find(e => e.id === user.primaryEmailAddressId) || user?.emailAddresses?.[0];
          userEmail = primaryEmailObj?.emailAddress?.toLowerCase() || null;
        } catch (err) {
          console.error('Failed to look up Clerk user email for allowlist:', err.message);
        }
      }
      if (userEmail && ALLOWED_EMAILS.includes(userEmail.toLowerCase())) allowed = true;
    }
    if (!allowed) {
      return c.json({
        error: 'Access Restricted: Your account is not currently authorized to access this service.',
        code: 'INVITE_REQUIRED'
      }, 403);
    }
  }

  const { role: userRole, email: resolvedEmail } = await resolveUserContext(userId, jwtPayload, userEmail);
  userEmail = resolvedEmail;
  const userLimits = getRoleLimits(userRole);
  const termsStatus = await getTermsAcceptance(userId);
  const banInfo = await getUserBanStatus(userId);

  c.set('userId', userId);
  c.set('userEmail', userEmail || '');
  c.set('userRole', userRole);
  c.set('userLimits', userLimits);
  c.set('termsStatus', termsStatus);
  c.set('banInfo', banInfo);

  const reqPath = new URL(c.req.url).pathname;
  const isTermsRoute = reqPath.endsWith('/api/terms-status') || reqPath.endsWith('/api/accept-terms');

  if (banInfo && !isTermsRoute && c.req.method !== 'GET') {
    return c.json({
      error: `Account Suspended (${banInfo.status === 'perm_banned' ? 'Permanent Ban' : 'Temporary Suspension'}): ${banInfo.reason || 'Policy violation'}. Incident Reference #${banInfo.incident_id || 'N/A'}. Contact info@stormforge.industries if you believe a mistake was made.`,
      code: 'ACCOUNT_BANNED',
      banInfo
    }, 403);
  }

  if (!termsStatus.accepted && !isTermsRoute && c.req.method !== 'GET') {
    return c.json({
      error: 'You must read and accept the Terms & Conditions before using GLNZ Freemason Mentor.',
      code: 'TOS_REQUIRED'
    }, 403);
  }

  c.set('apiAuthVerified', true);
  await next();
});

async function requireAuth(c, next) {
  if (!c.get('apiAuthVerified') || !c.get('userId')) {
    return c.json({ error: 'Unauthorized. Please sign in.' }, 401);
  }
  await next();
}

async function requireAdmin(c, next) {
  if (!c.get('apiAuthVerified') || !c.get('userId') || c.get('userRole') !== 'admin') {
    return c.json({ error: 'Forbidden: Admin access required.' }, 403);
  }
  await next();
}

async function getOwnedThread(c, threadId) {
  const uid = c.get('userId');
  if (!uid) return null;
  const thread = await getThread(threadId);
  if (!thread || thread.is_deleted || thread.user_id !== uid) return null;
  return thread;
}

// =========================================================================
// TERMS, BILLING & ADMIN ROUTES
// =========================================================================

app.get('/api/terms-status', requireAuth, async (c) => {
  return c.json({
    success: true,
    ...c.get('termsStatus'),
    role: c.get('userRole'),
    limits: c.get('userLimits'),
    banInfo: c.get('banInfo') || null
  });
});

app.post('/api/accept-terms', requireAuth, async (c) => {
  try {
    const updated = await recordTermsAcceptance(c.get('userId'), c.req.header('User-Agent') || '');
    return c.json({ success: true, ...updated });
  } catch (error) {
    console.error('Failed to record Terms acceptance:', error);
    return c.json({ error: 'Failed to record Terms acceptance.' }, 500);
  }
});

app.get('/api/billing/status', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const userRole = c.get('userRole');
    const userLimits = c.get('userLimits');
    const subscription = await getUserSubscription(userId);
    const { rateLimit } = buildUserRateLimitsResponse(userId, userLimits);

    return c.json({
      success: true,
      role: userRole,
      limits: userLimits,
      subscription: subscription || {
        user_id: userId,
        tier: userRole,
        status: 'none',
        billing_interval: '',
        current_period_end: null,
        cancel_at_period_end: 0
      },
      rateLimit,
      plans: getPublicPlansConfig(),
      polarConfigured: isPolarConfigured(),
      polarServer: getPolarServerMode()
    });
  } catch (error) {
    console.error('Failed to fetch billing status:', error);
    return c.json({ error: 'Failed to fetch subscription & quota status.' }, 500);
  }
});

app.post('/api/billing/checkout', requireAuth, async (c) => {
  try {
    const rateErr = enforceActionRateLimit(c, 'billing_action', {
      maxRequests: 20,
      windowMs: 15 * 60_000,
      label: 'billing requests'
    });
    if (rateErr) return rateErr;
    if (!isPolarConfigured()) {
      return c.json({ error: 'Polar billing is not configured on the server yet.' }, 503);
    }
    const { tier = 'member', interval = 'month' } = await c.req.json();
    if (String(tier || '').toLowerCase() !== 'member') {
      return c.json({ error: 'Please select the Member Access plan.' }, 400);
    }
    const normalizedInterval = String(interval).toLowerCase() === 'year' ? 'year' : 'month';
    const baseUrl = resolvePublicAppBaseUrl(c);
    const checkout = await createPolarCheckoutSession({
      userId: c.get('userId'),
      userEmail: c.get('userEmail') || '',
      tier: 'member',
      interval: normalizedInterval,
      successUrl: `${baseUrl}?checkout=success&checkout_id={CHECKOUT_ID}`,
      returnUrl: baseUrl
    });

    return c.json({ success: true, checkoutId: checkout.id, url: checkout.url });
  } catch (error) {
    console.error('Failed to create Polar checkout session:', error);
    return c.json({ error: error.message || 'Failed to create checkout session.' }, 500);
  }
});

app.post('/api/billing/portal', requireAuth, async (c) => {
  try {
    const rateErr = enforceActionRateLimit(c, 'billing_action', {
      maxRequests: 20,
      windowMs: 15 * 60_000,
      label: 'billing requests'
    });
    if (rateErr) return rateErr;
    if (!isPolarConfigured()) {
      return c.json({ error: 'Polar billing is not configured on the server yet.' }, 503);
    }
    const userId = c.get('userId');
    const sub = await getUserSubscription(userId);
    const session = await createPolarPortalSession({
      userId,
      polarCustomerId: sub?.polar_customer_id || '',
      returnUrl: resolvePublicAppBaseUrl(c)
    });
    return c.json({ success: true, url: session.url });
  } catch (error) {
    console.error('Failed to create Polar portal session:', error);
    return c.json({ error: error.message || 'Failed to open customer billing portal.' }, 500);
  }
});

app.post('/api/billing/sync', requireAuth, async (c) => {
  try {
    const rateErr = enforceActionRateLimit(c, 'billing_action', {
      maxRequests: 20,
      windowMs: 15 * 60_000,
      label: 'billing requests'
    });
    if (rateErr) return rateErr;
    const userId = c.get('userId');
    const existingSub = await getUserSubscription(userId);
    let syncedSub = existingSub;

    if (isPolarConfigured()) {
      const latestPolarSub = await fetchActivePolarSubscriptionForUser({
        userId,
        polarCustomerId: existingSub?.polar_customer_id || ''
      });
      if (latestPolarSub) {
        syncedSub = await syncUserRoleFromPolarSubscription(latestPolarSub, userId);
      }
    }

    const { role: updatedRole } = await resolveRoleWithSubscription(userId, c.get('userRole'));
    const updatedLimits = getRoleLimits(updatedRole);
    const { rateLimit } = buildUserRateLimitsResponse(userId, updatedLimits);

    return c.json({
      success: true,
      role: updatedRole,
      limits: updatedLimits,
      subscription: syncedSub || existingSub || {
        user_id: userId,
        tier: updatedRole,
        status: 'none',
        billing_interval: '',
        current_period_end: null,
        cancel_at_period_end: 0
      },
      rateLimit
    });
  } catch (error) {
    console.error('Failed to sync billing status:', error);
    return c.json({ error: error.message || 'Failed to sync subscription status.' }, 500);
  }
});

app.get('/api/admin/moderation', requireAuth, requireAdmin, async (c) => {
  try {
    const logs = await getModerationLogs(100);
    const bans = await getAllUserBans();
    const dbStatsByUser = await getAdminUsageStats();
    const subscriptions = await getAllUserSubscriptions();

    const banByUserId = new Map(bans.map(b => [b.user_id, b]));
    const subByUserId = new Map(subscriptions.map(s => [s.user_id, s]));
    const clerkUsersById = new Map();

    if (clerkClient) {
      try {
        const listRes = await clerkClient.users.getUserList({ limit: 100 });
        const clerkUsers = Array.isArray(listRes) ? listRes : (listRes?.data || []);
        for (const u of clerkUsers) {
          if (u?.id) clerkUsersById.set(u.id, u);
        }
      } catch (clerkErr) {
        console.error('Failed to fetch Clerk user list for admin stats:', clerkErr.message);
      }
    }

    const allUserIds = new Set([...clerkUsersById.keys(), ...dbStatsByUser.keys()]);
    const currentAdminId = c.get('userId');
    const defaultRole = getDefaultUserRole();

    const formatStatusLabel = (roleKey) => {
      switch (roleKey) {
        case 'admin': return 'Admin';
        case 'alpha': return 'Early Supporter';
        case 'member': return 'Member';
        default: return 'Free';
      }
    };

    const usage = Array.from(allUserIds).map(uid => {
      const clerkUser = clerkUsersById.get(uid);
      const dbStats = dbStatsByUser.get(uid);
      const banRecord = banByUserId.get(uid);
      const subRecord = subByUserId.get(uid);

      const primaryEmailObj = clerkUser?.emailAddresses?.find(e => e.id === clerkUser.primaryEmailAddressId)
        || clerkUser?.emailAddresses?.[0];
      const email = primaryEmailObj?.emailAddress || dbStats?.fallbackEmail || banRecord?.user_email || '';
      const fullName = [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(' ').trim()
        || clerkUser?.username
        || '';

      const metaRole = normalizeRoleKey(clerkUser?.publicMetadata?.role || clerkUser?.privateMetadata?.role || '');
      let normalizedRole = uid === currentAdminId ? 'admin' : (isKnownRole(metaRole) ? metaRole : defaultRole);
      if (normalizedRole !== 'admin' && normalizedRole !== 'alpha' && subRecord && (subRecord.status === 'active' || subRecord.status === 'trialing') && PAID_SUBSCRIPTION_TIERS.has(subRecord.tier)) {
        normalizedRole = subRecord.tier;
      }

      const banStatus = banRecord && (banRecord.status === 'temp_banned' || banRecord.status === 'perm_banned')
        ? banRecord.status
        : null;

      return {
        userId: uid,
        email,
        name: fullName,
        status: formatStatusLabel(normalizedRole),
        banStatus,
        totalThreads: dbStats?.totalThreads ?? 0,
        activeThreads: dbStats?.activeThreads ?? 0,
        totalTurns: dbStats?.totalTurns ?? 0,
        totalWords: dbStats?.totalWords ?? 0,
        avgTurnsPerThread: dbStats?.avgTurnsPerThread ?? 0,
        avgWordsPerThread: dbStats?.avgWordsPerThread ?? 0,
        turnsLast7Days: dbStats?.turnsLast7Days ?? 0,
        wordsLast7Days: dbStats?.wordsLast7Days ?? 0,
        rolling7dTurnsPerDay: dbStats?.rolling7dTurnsPerDay ?? 0,
        rolling7dWordsPerDay: dbStats?.rolling7dWordsPerDay ?? 0,
        lastActiveAt: dbStats?.lastActiveAt ?? null
      };
    });

    usage.sort((a, b) => {
      const timeA = a.lastActiveAt ? Date.parse(a.lastActiveAt) : 0;
      const timeB = b.lastActiveAt ? Date.parse(b.lastActiveAt) : 0;
      if (timeB !== timeA) return timeB - timeA;
      if (b.totalThreads !== a.totalThreads) return b.totalThreads - a.totalThreads;
      return (a.email || a.userId).localeCompare(b.email || b.userId);
    });

    const myGlobalProfile = await getFullGlobalProfile(currentAdminId);

    return c.json({
      success: true,
      logs,
      bans,
      usage,
      myProfiles: {
        globalProfile: myGlobalProfile
      }
    });
  } catch (error) {
    console.error('Failed to fetch admin moderation data:', error);
    return c.json({ error: 'Failed to fetch moderation logs & usage stats.' }, 500);
  }
});

app.post('/api/admin/ban-status', requireAuth, requireAdmin, async (c) => {
  try {
    const { targetUserId, targetEmail = '', status, reason = '', incidentId = null } = await c.req.json();
    if (!targetUserId || !['temp_banned', 'perm_banned', 'unbanned'].includes(status)) {
      return c.json({ error: 'Valid targetUserId and status (temp_banned | perm_banned | unbanned) are required.' }, 400);
    }
    const updated = await setUserBanStatus(targetUserId, targetEmail, status, reason, incidentId);
    return c.json({ success: true, banInfo: updated });
  } catch (error) {
    console.error('Failed to update user ban status:', error);
    return c.json({ error: 'Failed to update user ban status.' }, 500);
  }
});

// =========================================================================
// ADMIN GLNZ KNOWLEDGE LIBRARY (GOOGLE DRIVE SYNC)
// =========================================================================

app.get('/api/admin/library', requireAuth, requireAdmin, async (c) => {
  try {
    return c.json({ success: true, ...getLibraryOverview() });
  } catch (error) {
    console.error('Failed to fetch knowledge library overview:', error);
    return c.json({ error: 'Failed to fetch knowledge library status.' }, 500);
  }
});

app.post('/api/admin/library/sync', requireAuth, requireAdmin, async (c) => {
  try {
    let body = {};
    try { body = await c.req.json(); } catch {}
    const res = await syncDriveLibrary({ force: Boolean(body?.force) });
    return c.json(
      { success: res.ok, ...res, overview: getLibraryOverview() },
      res.ok ? 200 : 500
    );
  } catch (error) {
    console.error('Failed to sync knowledge library:', error);
    return c.json({ error: error.message || 'Failed to sync knowledge library.' }, 500);
  }
});

// =========================================================================
// CENTRAL MENTOR STYLE SETTINGS & MEMBER PROFILE
// =========================================================================

function extractProfileFromSettings(settings = {}) {
  return {
    display_name: settings.display_name || '',
    masonic_stage: settings.masonic_stage || 'public',
    affiliate_lodges: Array.isArray(settings.affiliate_lodges) ? settings.affiliate_lodges : [],
    royal_arch_chapters: Array.isArray(settings.royal_arch_chapters) ? settings.royal_arch_chapters : [],
    side_orders: Array.isArray(settings.side_orders) ? settings.side_orders : [],
    grand_lodge_role: settings.grand_lodge_role || '',
    grand_lodge_role_status: settings.grand_lodge_role_status || '',
    grand_lodge_role_other: settings.grand_lodge_role_other || '',
    initiated_date: settings.initiated_date || '',
    passed_date: settings.passed_date || '',
    raised_date: settings.raised_date || '',
    advanced_date: settings.advanced_date || '',
    acknowledged_date: settings.acknowledged_date || '',
    exalted_date: settings.exalted_date || '',
    profile_updated_at: settings.profile_updated_at || null
  };
}

app.get('/api/profile', requireAuth, async (c) => {
  try {
    const settings = await getUserSettings(c.get('userId'));
    return c.json({
      success: true,
      profile: extractProfileFromSettings(settings),
      settings,
      masonicStages: MASONIC_STAGES,
      grandLodgeRoles: GRAND_LODGE_ROLES
    });
  } catch (error) {
    console.error('Failed to fetch profile:', error);
    return c.json({ error: 'Failed to fetch Brother profile.' }, 500);
  }
});

app.put('/api/profile', requireAuth, async (c) => {
  try {
    const body = await c.req.json();
    if (body && Object.prototype.hasOwnProperty.call(body, 'affiliate_lodges') && Array.isArray(body.affiliate_lodges)) {
      const invalidLodges = findInvalidDirectoryEntries(body.affiliate_lodges, resolveOfficialLodge);
      if (invalidLodges.length > 0) {
        return c.json({ error: 'Only official GLNZ Lodges from the list may be selected.' }, 400);
      }
    }
    if (body && Object.prototype.hasOwnProperty.call(body, 'royal_arch_chapters') && Array.isArray(body.royal_arch_chapters)) {
      const invalidChapters = findInvalidDirectoryEntries(body.royal_arch_chapters, resolveOfficialChapter);
      if (invalidChapters.length > 0) {
        return c.json({ error: 'Only official Royal Arch Chapters from the list may be selected.' }, 400);
      }
    }
    const settings = await updateUserProfile(c.get('userId'), body || {});
    return c.json({
      success: true,
      profile: extractProfileFromSettings(settings),
      settings,
      masonicStages: MASONIC_STAGES,
      grandLodgeRoles: GRAND_LODGE_ROLES
    });
  } catch (error) {
    const msg = error?.message || 'Failed to save Brother profile.';
    const isValidation = /Invalid date|Invalid calendar date/i.test(msg);
    if (!isValidation) console.error('Failed to update profile:', error);
    return c.json({ error: msg }, isValidation ? 400 : 500);
  }
});

app.get('/api/settings', requireAuth, async (c) => {
  try {
    const settings = await getUserSettings(c.get('userId'));
    return c.json({ success: true, settings, masonicStages: MASONIC_STAGES, grandLodgeRoles: GRAND_LODGE_ROLES });
  } catch (error) {
    console.error('Failed to fetch settings:', error);
    return c.json({ error: 'Failed to fetch Mentor style settings.' }, 500);
  }
});

app.put('/api/settings', requireAuth, async (c) => {
  try {
    const body = await c.req.json();
    const normalized = normalizeMentorSliders(body);
    const payload = Object.prototype.hasOwnProperty.call(body || {}, 'masonic_stage')
      ? { ...normalized, masonic_stage: normalizeMasonicStage(body.masonic_stage) }
      : normalized;
    const settings = await updateUserSettings(c.get('userId'), payload);
    return c.json({ success: true, settings, masonicStages: MASONIC_STAGES, grandLodgeRoles: GRAND_LODGE_ROLES });
  } catch (error) {
    console.error('Failed to update settings:', error);
    return c.json({ error: 'Failed to save Mentor style settings.' }, 500);
  }
});

// =========================================================================
// ACHIEVEMENTS & GLNZ MASONIC PASSPORT
// =========================================================================

app.get('/api/achievements', requireAuth, async (c) => {
  try {
    const state = await getUserPassportState(c.get('userId'));
    return c.json({
      success: true,
      ...state
    });
  } catch (error) {
    console.error('Failed to fetch achievements:', error);
    return c.json({ error: 'Failed to fetch Achievements and Masonic Passport.' }, 500);
  }
});

app.put('/api/achievements/passport/item', requireAuth, async (c) => {
  try {
    const body = await c.req.json();
    const result = await upsertUserPassportItem(c.get('userId'), {
      itemKey: body?.itemKey,
      completed: body?.completed,
      completedDate: body?.completedDate,
      notes: body?.notes
    });
    return c.json({
      success: true,
      item: result.item,
      newlyUnlockedAchievement: result.newlyUnlockedAchievement,
      ...result.state
    });
  } catch (error) {
    const msg = error?.message || 'Failed to update Masonic Passport activity.';
    const isValidation = /Unknown Masonic Passport|Invalid date|Invalid calendar date|required/i.test(msg);
    if (!isValidation) console.error('Failed to update passport item:', error);
    return c.json({ error: msg }, isValidation ? 400 : 500);
  }
});

app.put('/api/achievements/passport/meta', requireAuth, async (c) => {
  try {
    const body = await c.req.json();
    const meta = await upsertUserPassportMeta(c.get('userId'), body || {});
    return c.json({ success: true, meta });
  } catch (error) {
    const msg = error?.message || 'Failed to save Masonic Passport details.';
    const isValidation = /Invalid date|Invalid calendar date|required/i.test(msg);
    if (!isValidation) console.error('Failed to update passport meta:', error);
    return c.json({ error: msg }, isValidation ? 400 : 500);
  }
});

// =========================================================================
// LEGACY AWARDS ENDPOINTS (KEPT NON-BREAKING FOR STALE CLIENTS)
// =========================================================================

app.get('/api/awards', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const [milestoneState, awards] = await Promise.all([
      getUserMilestoneState(userId),
      getUserAwards(userId)
    ]);
    const eligibility = checkMilestoneEligibility(milestoneState);
    return c.json({
      success: true,
      awards,
      pendingMilestone: null,
      eligibility,
      categories: AWARD_CATEGORIES
    });
  } catch (error) {
    console.error('Failed to fetch awards:', error);
    return c.json({ error: 'Failed to fetch awards and milestones.' }, 500);
  }
});

app.post('/api/awards/resolve', requireAuth, async (c) => {
  const userId = c.get('userId');
  const releaseLock = acquireInFlightLock(`mentor_turn:${userId}`);
  if (!releaseLock) {
    return c.json({ error: 'A message or award update is currently in progress. Please wait a moment.' }, 409);
  }
  try {
    const body = await c.req.json();
    const threadId = body?.threadId ? Number(body.threadId) : null;
    const res = resolvePendingMilestoneAtomic(
      userId,
      threadId,
      (pending) => applyMilestoneChoice(pending, body)
    );
    if (!res.ok) {
      return c.json({ error: 'No pending award or milestone to resolve.' }, 400);
    }
    const awards = await getUserAwards(userId);
    return c.json({
      success: true,
      accepted: res.accepted,
      award: res.award,
      awards,
      log_text: res.logText
    });
  } catch (error) {
    console.error('Failed to resolve award:', error);
    return c.json({ error: error.message || 'Failed to resolve award.' }, 400);
  } finally {
    releaseLock();
  }
});

// =========================================================================
// MASONIC CALENDAR (EA+ GATED)
// =========================================================================

function parseMultiQueryParam(c, key) {
  const values = c.req.queries(key) || [];
  const out = [];
  for (const val of values) {
    for (const part of String(val || '').split(',')) {
      const clean = part.trim();
      if (clean) out.push(clean);
    }
  }
  return out;
}

app.get('/api/calendar', requireAuth, async (c) => {
  try {
    const settings = await getUserSettings(c.get('userId'));
    if (getMasonicStageRank(settings.masonic_stage) < 1) {
      return c.json({
        success: true,
        locked: true,
        minStage: 'ea',
        currentStage: settings.masonic_stage,
        message: 'The Masonic Calendar is available to Entered Apprentices and above. Update your Masonic Stage in My Profile to unlock it.',
        events: [],
        totalCount: 0,
        facets: { lodges: [], regions: [], orderTypes: [], dateRange: { minDate: null, maxDate: null } },
        sources: []
      });
    }

    const fromDate = String(c.req.query('from') || '').trim();
    const toDate = String(c.req.query('to') || '').trim();
    const search = String(c.req.query('search') || '').trim();
    const regions = parseMultiQueryParam(c, 'region');
    const lodges = parseMultiQueryParam(c, 'lodge');
    const orderTypes = parseMultiQueryParam(c, 'order');

    const calData = getDeduplicatedCalendarEvents({
      fromDate,
      toDate,
      regions,
      lodges,
      orderTypes,
      search
    });

    return c.json({
      success: true,
      locked: false,
      currentStage: settings.masonic_stage,
      affiliateLodges: settings.affiliate_lodges || [],
      royalArchChapters: settings.royal_arch_chapters || [],
      ...calData,
      events: (calData.events || []).map(enrichCalendarEvent)
    });
  } catch (error) {
    console.error('Failed to load Masonic Calendar:', error);
    return c.json({ error: 'Failed to load Masonic Calendar.' }, 500);
  }
});

// =========================================================================
// CONVERSATION THREADS
// =========================================================================

app.get('/api/threads', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const [threads, settings, passportState] = await Promise.all([
      getUserThreads(userId),
      getUserSettings(userId),
      getUserPassportState(userId)
    ]);
    return c.json({
      success: true,
      threads,
      settings,
      masonicStages: MASONIC_STAGES,
      grandLodgeRoles: GRAND_LODGE_ROLES,
      passportSummary: passportState.summary,
      achievements: passportState.achievements,
      awardsCount: passportState.achievements.length,
      pendingMilestone: null,
      role: c.get('userRole'),
      limits: c.get('userLimits'),
      terms: c.get('termsStatus')
    });
  } catch (error) {
    console.error('Failed to fetch threads:', error);
    return c.json({ error: 'Failed to fetch conversations.' }, 500);
  }
});

app.post('/api/threads', requireAuth, async (c) => {
  try {
    const userId = c.get('userId');
    const userLimits = c.get('userLimits');
    let body = {};
    try { body = await c.req.json(); } catch {}
    const title = String(body?.title || 'New Conversation').trim().slice(0, 120) || 'New Conversation';

    const result = await createThreadWithLimit(userId, title, userLimits?.maxThreads ?? null);
    if (!result.ok) {
      return c.json({
        error: `Plan Limit: You can have up to ${result.maxThreads} active conversation thread${result.maxThreads === 1 ? '' : 's'} on your current tier. Upgrade to Member Access or delete an older thread to start a new one.`,
        code: 'THREAD_LIMIT'
      }, 403);
    }

    return c.json({ success: true, thread: result.thread });
  } catch (error) {
    console.error('Failed to create thread:', error);
    return c.json({ error: 'Failed to create conversation thread.' }, 500);
  }
});

app.get('/api/threads/:threadId/load', requireAuth, async (c) => {
  try {
    const thread = await getOwnedThread(c, c.req.param('threadId'));
    if (!thread) return c.json({ error: 'Conversation not found.' }, 404);

    const userId = c.get('userId');
    const userLimits = c.get('userLimits');
    const [history, threads, settings, passportState] = await Promise.all([
      getMessages(thread.id),
      getUserThreads(userId),
      getUserSettings(userId),
      getUserPassportState(userId)
    ]);
    const { rateLimit } = buildUserRateLimitsResponse(userId, userLimits);

    return c.json({
      success: true,
      thread,
      history,
      threads,
      settings,
      passportSummary: passportState.summary,
      achievements: passportState.achievements,
      pendingMilestone: null,
      role: c.get('userRole'),
      limits: userLimits,
      rateLimit
    });
  } catch (error) {
    console.error('Failed to load thread:', error);
    return c.json({ error: 'Failed to load conversation.' }, 500);
  }
});

app.put('/api/threads/:threadId/title', requireAuth, async (c) => {
  try {
    const thread = await getOwnedThread(c, c.req.param('threadId'));
    if (!thread) return c.json({ error: 'Conversation not found.' }, 404);
    const { title } = await c.req.json();
    const cleanTitle = String(title || '').trim().slice(0, 120);
    if (!cleanTitle) return c.json({ error: 'Title cannot be empty.' }, 400);
    await updateThreadTitle(thread.id, cleanTitle);
    return c.json({ success: true, title: cleanTitle });
  } catch (error) {
    console.error('Failed to rename thread:', error);
    return c.json({ error: 'Failed to rename conversation.' }, 500);
  }
});

app.put('/api/threads/:threadId/notes', requireAuth, async (c) => {
  try {
    const thread = await getOwnedThread(c, c.req.param('threadId'));
    if (!thread) return c.json({ error: 'Conversation not found.' }, 404);
    const { notes } = await c.req.json();
    const cleanNotes = String(notes ?? '').slice(0, MAX_NOTES_CHARS);
    await updateThreadNotes(thread.id, cleanNotes);
    return c.json({ success: true, notes: cleanNotes });
  } catch (error) {
    console.error('Failed to save notes:', error);
    return c.json({ error: 'Failed to save study notes.' }, 500);
  }
});

app.delete('/api/threads/:threadId', requireAuth, async (c) => {
  try {
    const thread = await getOwnedThread(c, c.req.param('threadId'));
    if (!thread) return c.json({ error: 'Conversation not found.' }, 404);
    await deleteThread(thread.id);
    return c.json({ success: true });
  } catch (error) {
    console.error('Failed to delete thread:', error);
    return c.json({ error: 'Failed to delete conversation.' }, 500);
  }
});

// =========================================================================
// UNIFIED MENTOR CHAT (SSE STREAMING + CROSS-THREAD MEMORY)
// =========================================================================

async function evaluateAndUpdateUserProfileAsync({ userId, userInput, lastMentorReply, mentorReply }) {
  if (!userId || !userInput) return;

  const currentProfile = await getFullGlobalProfile(userId);
  const profilerPrompt = `You are the background mentoring profile curator for the GLNZ Freemason Mentor application.
Your job is to maintain a 10-category Global User Profile that is shared across ALL conversation threads so the Mentor knows this Brother consistently.

RULES:
1. Only include a category in 'updates' if this exchange genuinely reveals new, expanded, or revised information about the Brother's Masonic journey, study habits, interests, goals, or communication preferences. Return "updates": [] if nothing meaningful changed.
2. NEVER store private ritual secrets, modes of recognition, passwords, or third-party personal data.
3. Each category holds at most 10 concise observation bullets. When revising or nearing 10 bullets, tighten and synthesise rather than duplicating.
4. Whenever you update a category, also write a single concise 'summary' bullet synthesising that category. (These 10 summaries are fed into the Mentor prompt across every thread.)

CURRENT 10-CATEGORY GLOBAL USER PROFILE (JSON):
${JSON.stringify(currentProfile, null, 2)}

PREVIOUS MENTOR REPLY:
${(lastMentorReply || '(Start of conversation)').slice(0, 1200)}

USER MESSAGE:
${userInput}

MENTOR REPLY:
${(mentorReply || '').slice(0, 1600)}`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: profilerPrompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: globalProfileUpdateSchema,
      safetySettings: GEMINI_SAFETY_SETTINGS,
      temperature: 0.3
    }
  });

  const parsed = JSON.parse(response.text || '{"updates":[]}');
  if (Array.isArray(parsed.updates) && parsed.updates.length > 0) {
    await updateGlobalProfileCategories(userId, parsed.updates);
    console.log(`[USER PROFILE] Updated ${parsed.updates.length} category/categories for user ${userId}: ${parsed.updates.map(u => u.id).join(', ')}`);
  }
}

app.post('/api/chat', requireAuth, async (c) => {
  const userId = c.get('userId');
  const releaseLock = acquireInFlightLock(`mentor_turn:${userId}`);
  if (!releaseLock) {
    return c.json({
      error: 'A message is already being processed for your account. Please wait a moment.',
      code: 'TURN_IN_PROGRESS'
    }, 409);
  }

  let lockHandedOff = false;
  try {
    const body = await c.req.json();
    const threadId = Number(body?.threadId);
    const userInput = String(body?.userInput || '').trim();

    if (!threadId || !userInput) {
      return c.json({ error: 'threadId and userInput are required.' }, 400);
    }
    if (userInput.length > MAX_CHAT_INPUT_CHARS) {
      return c.json({ error: `Message is too long (maximum ${MAX_CHAT_INPUT_CHARS} characters).` }, 400);
    }

    const thread = await getOwnedThread(c, threadId);
    if (!thread) return c.json({ error: 'Conversation not found.' }, 404);

    // Fetch current thread history briefly to give context to moderation
    const fullHistory = await getMessages(thread.id);
    const recentHistory = fullHistory.filter(m => m.role === 'user' || m.role === 'model').slice(-RECENT_HISTORY_WINDOW);
    const lastModelMsg = [...recentHistory].reverse().find(m => m.role === 'model');
    const lastMentorReply = lastModelMsg ? extractMessageTextForHistory(lastModelMsg) : '';

    // OpenAI Moderation pre-check
    const modCheck = await enforceInputModeration({
      c,
      threadId: thread.id,
      text: userInput,
      lastMentorReply
    });
    if (modCheck.blocked) return modCheck.response;

    // Atomically check hourly/weekly quota & store user message
    const userLimits = c.get('userLimits');
    const quotaCommit = commitChatTurnQuotaAndMessage({
      userId,
      threadId: thread.id,
      userLimits,
      userContentObj: [{ text: userInput }]
    });

    if (!quotaCommit.ok) {
      const msg = quotaCommit.reason === 'WEEKLY_LIMIT'
        ? 'You have reached your weekly message quota. Upgrade to Member Access or wait for the Monday 00:00 UTC reset.'
        : 'You have reached your hourly message quota. Please wait for the next UTC hour (:00) or upgrade to Member Access.';
      return c.json({
        error: msg,
        code: quotaCommit.reason,
        rateLimit: quotaCommit.rateLimit
      }, 429);
    }

    const currentRateLimit = quotaCommit.rateLimit;
    const needsTitle = !thread.title || thread.title.trim().toLowerCase() === 'new conversation';

    const sseResponse = streamSSE(c, async (stream) => {
      try {
        await stream.writeSSE({ data: JSON.stringify({ phase: 'thinking' }) });

        const keywords = extractSearchKeywords(userInput);
        const oldestRecentMessageId =
          recentHistory.length >= RECENT_HISTORY_WINDOW
            ? (recentHistory[0]?.id ?? null)
            : null;
        const userSettings = await getUserSettings(userId);
        const calendarHits = searchCalendarEventsForChat(userInput, {
          userStage: userSettings.masonic_stage,
          limit: 10
        });
        const [
          globalProfileSummary,
          passportState,
          currentThreadMatches,
          otherThreadMatches,
          otherThreadSnippets,
          knowledgeHits
        ] = await Promise.all([
          getGlobalProfile(userId),
          getUserPassportState(userId),
          keywords.length > 0 && oldestRecentMessageId
            ? searchUserMessagesFTS(userId, keywords, {
                limit: 5,
                scope: 'current',
                currentThreadId: thread.id,
                beforeMessageId: oldestRecentMessageId
              })
            : Promise.resolve([]),
          keywords.length > 0
            ? searchUserMessagesFTS(userId, keywords, {
                limit: 5,
                scope: 'other',
                currentThreadId: thread.id
              })
            : Promise.resolve([]),
          getRecentCrossThreadContext(userId, thread.id, 4),
          retrieveKnowledgeContext(userInput, {
            userStage: userSettings.masonic_stage,
            limit: 5
          }).catch(err => {
            console.error('[KNOWLEDGE RAG ERROR]:', err.message);
            return [];
          })
        ]);

        const styleDirectives = generateMentorDirectives(userSettings);

        const currentThreadRecallBlock = currentThreadMatches.length > 0
          ? currentThreadMatches
              .map(m => `- [CURRENT THREAD (earlier) | ${m.role === 'user' ? 'Brother' : 'Mentor'}]: ${m.text.replace(/\s+/g, ' ').trim()}`)
              .join('\n')
          : 'No earlier keyword matches found in this thread (outside the recent 16-message window).';

        const otherThreadsRecallBlock = otherThreadMatches.length > 0
          ? otherThreadMatches
              .map(m => `- [OTHER THREAD: "${m.threadTitle}" | ${m.role === 'user' ? 'Brother' : 'Mentor'}]: ${m.text.replace(/\s+/g, ' ').trim()}`)
              .join('\n')
          : 'No keyword matches found in other threads.';

        const knowledgeExcerptsBlock = knowledgeHits.length > 0
          ? knowledgeHits
              .map((hit, idx) => {
                const pageLabel = hit.pageEnd && hit.pageEnd !== hit.pageStart
                  ? `pp. ${hit.pageStart}-${hit.pageEnd}`
                  : `p. ${hit.pageStart}`;
                const headingPart = hit.sectionHeading ? ` | Section: ${hit.sectionHeading}` : '';
                const cleanName = hit.docName.replace(/\.pdf$/i, '');
                return `[Excerpt ${idx + 1} | Source: ${cleanName} (${hit.folderPath || hit.category}) | ${pageLabel}${headingPart}]\n${hit.content}`;
              })
              .join('\n\n')
          : 'No specific GLNZ reference library excerpts matched this question.';

        const calendarSection = calendarHits.length > 0
          ? `\n\nUPCOMING MASONIC CALENDAR MATCHES (GLNZ NATIONAL WORKINGS REPORT — EA+ VERIFIED):\n` +
            calendarHits
              .map(ev => {
                const metaParts = [
                  `${ev.event_date} (${ev.day_label})`,
                  ev.visitors_time || 'Time TBA',
                  `${ev.lodge_name} [${ev.order_type}]`,
                  ev.region,
                  ev.venue_name || ev.venue_code ? `Location: ${ev.venue_name || ev.venue_code}` : '',
                  ev.dress_code ? `Dress: ${ev.dress_code}` : '',
                  ev.cost ? `Cost: $${ev.cost}` : ''
                ].filter(Boolean);
                return `- ${metaParts.join(' | ')}${ev.working ? `\n  Working: ${ev.working}` : ''}`;
              })
              .join('\n')
          : '';

        const recentOtherThreadsBlock = otherThreadSnippets.length > 0
          ? otherThreadSnippets
              .map(s => `- [Thread: "${s.threadTitle}"]: ${s.excerpt}`)
              .join('\n')
          : 'No other active threads yet.';

        const passportSectionLines = passportState.sections
          .map(s => `- ${s.title}: ${s.completedCount}/${s.totalCount}${s.isComplete ? ' (Complete)' : ''}`)
          .join('\n');
        const firstIncompleteSection = PASSPORT_SECTIONS.find(sec =>
          sec.items.some(item => !passportState.progress[item.key]?.completed)
        );
        const nextPassportItems = firstIncompleteSection
          ? firstIncompleteSection.items
              .filter(item => !passportState.progress[item.key]?.completed)
              .slice(0, 6)
              .map(item => `  - ${item.label}`)
              .join('\n')
          : '';
        const passportProgressBlock = [
          `- Overall Progress: ${passportState.summary.completedItems}/${passportState.summary.totalItems} activities (${passportState.summary.completedSections}/${passportState.summary.totalSections} sections complete)`,
          passportSectionLines,
          ...(firstIncompleteSection && nextPassportItems
            ? [`- Next remaining activities in ${firstIncompleteSection.title}:\n${nextPassportItems}`]
            : [])
        ].join('\n');

        const activeStageLabel = MASONIC_STAGES.find(s => s.key === userSettings.masonic_stage)?.label || 'Prospective / General';
        const grandLodgeRoleDisplay = formatGrandLodgeRoleDisplay(userSettings);
        const degreeDateParts = [
          userSettings.initiated_date ? `Initiated: ${userSettings.initiated_date}` : '',
          userSettings.passed_date ? `Passed: ${userSettings.passed_date}` : '',
          userSettings.raised_date ? `Raised: ${userSettings.raised_date}` : '',
          userSettings.advanced_date ? `Advanced: ${userSettings.advanced_date}` : '',
          userSettings.acknowledged_date ? `Acknowledged: ${userSettings.acknowledged_date}` : '',
          userSettings.exalted_date ? `Exalted: ${userSettings.exalted_date}` : ''
        ].filter(Boolean);
        const memberProfileBlock = [
          `- Name: ${userSettings.display_name || 'Not specified'}`,
          `- Masonic Stage: ${activeStageLabel} (${userSettings.masonic_stage})`,
          ...(degreeDateParts.length > 0 ? [`- Degree Dates: ${degreeDateParts.join(' | ')}`] : []),
          `- Grand Lodge Rank / Office: ${grandLodgeRoleDisplay || 'None listed'}`,
          `- Affiliate Lodges: ${userSettings.affiliate_lodges?.length ? userSettings.affiliate_lodges.join(', ') : 'None listed'}`,
          `- Royal Arch Chapters: ${userSettings.royal_arch_chapters?.length ? userSettings.royal_arch_chapters.join(', ') : 'None listed'}`,
          `- Side-Orders / Appendant Bodies: ${userSettings.side_orders?.length ? userSettings.side_orders.join(', ') : 'None listed'}`
        ].join('\n');

        const systemInstruction = `You are the **GLNZ Freemason Mentor**, a warm, knowledgeable, thoughtful, and dignified mentoring companion for members of the Grand Lodge of New Zealand (GLNZ) and those exploring Freemasonry.

CORE IDENTITY & CONTINUITY:
- You are the SAME single Mentor across ALL of this Brother's conversation threads. Each thread is simply a focused notebook/topic, while your memory and relationship carry seamlessly across every thread.
- Treat earlier memory matches from THIS CURRENT THREAD as direct context for the ongoing topic. Treat memory matches from OTHER THREADS and recent activity in other threads as wider background context from the Brother's interactions across notebooks. Use the Global User Profile and memory naturally when relevant—never announce "according to my database" or break the conversational warmth.
- When relevant GLNZ REFERENCE LIBRARY EXCERPTS are provided below, ground your answer in them accurately. Mention a source or rule number ONLY naturally when helpful and authoritative (e.g., "Under Rule 56 of the GLNZ Book of Constitution..."). Never use academic footnotes, bracketed citations like [1] or [Excerpt 1], or bibliography lists. NEVER invent or guess a rule number—only cite a specific rule or regulation number if it appears verbatim in the excerpts below.
- When UPCOMING MASONIC CALENDAR MATCHES are included below, use them to answer questions about upcoming NZ Masonic meetings accurately (dates, times, regions, dress codes, costs, and working details). Gently remind the Brother that the calendar comes from GLNZ National Workings reports updated by Lodge and Chapter Secretaries, so final details and RSVPs should be confirmed with the relevant Secretary.
- Be accurate, respectful, and intellectually honest. Clearly note that you are an AI educational companion and NOT an official ruling of Grand Lodge of New Zealand. For official protocol, constitutional rulings, or Lodge-specific practice, gently encourage checking with the Worshipful Master, Lodge Secretary, District Grand Master, or the GLNZ Book of Constitution.
- Never invent ritual secrets, disclose private modes of recognition, or ask the Brother to share confidential obligations or personal data about other Brethren.
- Format your 'reply' cleanly in Markdown (short paragraphs, occasional bolding, headings or bullet points when helpful).
- Provide EXACTLY 2 concise, thoughtful follow-up prompts/topics in 'suggested_topics' (do NOT repeat them inside 'reply').
- ${needsTitle ? 'The current thread title is "New Conversation". Provide a crisp 3-6 word title in "thread_title" capturing what this conversation is about.' : 'Leave "thread_title" as an empty string "".'}

BROTHER'S MEMBER PROFILE (SELF-DECLARED):
${memberProfileBlock}

GLOBAL USER PROFILE (SHARED ACROSS ALL THREADS):
${globalProfileSummary}

RECENT ACTIVITY IN OTHER THREADS (FOR CONTINUITY):
${recentOtherThreadsBlock}

EARLIER MEMORY MATCHES IN THIS CURRENT THREAD (OLDER THAN RECENT 16 MESSAGES):
${currentThreadRecallBlock}

WIDER MEMORY MATCHES FROM OTHER THREADS (CROSS-THREAD CONTEXT):
${otherThreadsRecallBlock}

GLNZ REFERENCE LIBRARY EXCERPTS (FILTERED FOR BROTHER'S STAGE: ${userSettings.masonic_stage}):
${knowledgeExcerptsBlock}${calendarSection}

BROTHER'S GLNZ MASONIC PASSPORT PROGRESS:
${passportProgressBlock}${styleDirectives}`;

        const contents = [
          ...recentHistory.map(m => ({
            role: m.role === 'model' ? 'model' : 'user',
            parts: [{ text: extractMessageTextForHistory(m) }]
          })),
          { role: 'user', parts: [{ text: userInput }] }
        ];

        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: mentorResponseSchema,
            safetySettings: GEMINI_SAFETY_SETTINGS,
            temperature: 0.65
          }
        });

        let parsed = null;
        try {
          parsed = JSON.parse(response.text || '{}');
        } catch {
          parsed = {
            reply: (response.text || 'I had trouble formatting my reply. Please try asking again.').trim(),
            suggested_topics: [],
            thread_title: ''
          };
        }

        const baseReply = String(parsed.reply || '').trim() || 'Could you rephrase or expand on that? I would be glad to help.';
        const finalReply = modCheck.tosWarning ? `${baseReply}${TOS_WARNING_NOTICE}` : baseReply;
        const suggestedTopics = Array.isArray(parsed.suggested_topics)
          ? parsed.suggested_topics.map(t => String(t || '').trim()).filter(Boolean).slice(0, 2)
          : [];

        // Auto-title brand-new threads
        let updatedTitle = thread.title;
        const candidateTitle = String(parsed.thread_title || '').trim().slice(0, 100);
        if (needsTitle && candidateTitle && candidateTitle.toLowerCase() !== 'new conversation') {
          await updateThreadTitle(thread.id, candidateTitle);
          updatedTitle = candidateTitle;
        }

        await saveMessage(thread.id, userId, 'model', [
          { text: JSON.stringify({ reply: finalReply, suggested_topics: suggestedTopics }) }
        ]);
        const newTotalTurns = await incrementThreadAndUserTurns(thread.id, userId);

        await stream.writeSSE({
          data: JSON.stringify({
            phase: 'reply',
            text: finalReply,
            suggested_topics: suggestedTopics,
            thread_title: updatedTitle,
            totalTurns: newTotalTurns,
            rateLimit: currentRateLimit
          })
        });

        await stream.writeSSE({ data: JSON.stringify({ phase: 'complete' }) });

        // Fire-and-forget asynchronous Global User Profile update
        evaluateAndUpdateUserProfileAsync({
          userId,
          userInput,
          lastMentorReply,
          mentorReply: baseReply
        }).catch(err => console.error('[USER PROFILE ASYNC ERROR]:', err));

      } catch (streamError) {
        console.error('SSE Stream Error:', streamError);
        try {
          await stream.writeSSE({ data: JSON.stringify({ phase: 'error', error: streamError.message || 'Mentor error occurred.' }) });
        } catch {}
      } finally {
        releaseLock?.();
      }
    });

    lockHandedOff = true;
    return sseResponse;
  } catch (error) {
    console.error('Chat execution error:', error);
    return c.json({ error: 'Failed to process message.', details: error.message }, 500);
  } finally {
    if (!lockHandedOff) releaseLock?.();
  }
});

// Catch unmatched /api/* routes
app.all('/api/*', (c) => c.json({ error: 'API route not found.' }, 404));

// Public Terms & Privacy HTML pages
const getLegalBasePath = (c) => {
  const hdr = (c.req.header('X-Subpath-Prefix') || '').trim();
  return hdr ? `/${hdr.replace(/^\/+|\/+$/g, '')}/` : '/';
};

app.get('/terms', (c) => c.html(renderTermsHtml(getLegalBasePath(c))));
app.get('/terms/', (c) => c.html(renderTermsHtml(getLegalBasePath(c))));
app.get('/privacy', (c) => c.html(renderPrivacyHtml(getLegalBasePath(c))));
app.get('/privacy/', (c) => c.html(renderPrivacyHtml(getLegalBasePath(c))));

// Serve static production frontend from ./client/dist if built
if (fs.existsSync('./client/dist')) {
  app.use('/*', serveStatic({ root: './client/dist' }));
  app.get('*', serveStatic({ path: './client/dist/index.html' }));
}

const port = process.env.PORT || 3000;

// Supports root ("/") and optional subpath hosting (e.g., APP_SUBPATH=/mentor)
const fetchWithSubpath = (req, env, ctx) => {
  const pathStart = req.url.indexOf('/', req.url.indexOf('://') + 3);
  const rawPath = pathStart === -1 ? '/' : req.url.slice(pathStart).split('?')[0];
  const rawWirePath = typeof env?.incoming?.url === 'string' ? env.incoming.url.split('?')[0] : rawPath;
  const badPathPattern = /(?:\\|%5c|%00|%0a|%0d|\.\.|%2e%2e)/i;
  if (badPathPattern.test(rawPath) || badPathPattern.test(rawWirePath)) {
    return new Response(JSON.stringify({ error: 'Malformed request path.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const url = new URL(req.url);
  if (APP_SUBPATH) {
    const escaped = APP_SUBPATH.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`^${escaped}$`, 'i').test(url.pathname)) {
      return new Response(null, {
        status: 302,
        headers: { Location: `${APP_SUBPATH}/${url.search || ''}` }
      });
    }
    if (new RegExp(`^${escaped}/`, 'i').test(url.pathname)) {
      url.pathname = url.pathname.replace(new RegExp(`^${escaped}`, 'i'), '') || '/';
      const headers = new Headers(req.headers);
      headers.set('X-Subpath-Prefix', APP_SUBPATH);
      const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
      const rewrittenReq = new Request(url.toString(), {
        method: req.method,
        headers,
        ...(hasBody ? { body: req.body, duplex: 'half' } : {})
      });
      return app.fetch(rewrittenReq, env, ctx);
    }
  }

  if (req.headers.has('x-subpath-prefix')) {
    const headers = new Headers(req.headers);
    headers.delete('x-subpath-prefix');
    const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase());
    const cleanReq = new Request(req.url, {
      method: req.method,
      headers,
      ...(hasBody ? { body: req.body, duplex: 'half' } : {})
    });
    return app.fetch(cleanReq, env, ctx);
  }

  return app.fetch(req, env, ctx);
};

const host = (process.env.HOST || '127.0.0.1').trim() || '127.0.0.1';

serve({ fetch: fetchWithSubpath, port: Number(port), hostname: host }, (info) => {
  console.log(`GLNZ Freemason Mentor listening on http://${host}:${info.port}${APP_SUBPATH ? ` (and ${APP_SUBPATH}/)` : ''}`);
  if (isDriveSyncConfigured()) {
    startMidnightLibrarySyncScheduler();
  } else {
    console.log('[KNOWLEDGE SYNC] Google Drive library sync not configured; midnight scheduler inactive.');
  }
});
