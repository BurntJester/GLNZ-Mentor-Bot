// Handles Polar.sh Merchant of Record billing integration, tier definitions (NZD),
// Checkout & Customer Portal session creation, subscription syncing, and webhook verification.

import { createPolar, webhooks } from '@polar-sh/sdk/2026-10';

export const SUBSCRIPTION_TIERS = {
  free: {
    id: 'free',
    label: 'Free Tier',
    tagline: 'Try the Freemason Mentor with starter weekly access.',
    currency: 'NZD',
    monthlyNzd: 0,
    annualNzd: 0,
    maxThreads: 3,
    maxTurnsPerHour: 5,
    maxTurnsPerWeek: 20,
    coursesEnabled: false
  },
  member: {
    id: 'member',
    label: 'Member Access',
    tagline: 'Full ongoing access to the Freemason Mentor, all interactive Mastery Courses, and higher weekly quotas.',
    currency: 'NZD',
    monthlyNzd: 5,
    annualNzd: 50,
    maxThreads: 25,
    maxTurnsPerHour: 30,
    maxTurnsPerWeek: 300,
    coursesEnabled: true
  }
};

function getProductEnvMap() {
  return {
    member: {
      month: (process.env.POLAR_PRODUCT_MEMBER_MONTHLY || '').trim(),
      year: (process.env.POLAR_PRODUCT_MEMBER_ANNUAL || '').trim()
    }
  };
}

export function getConfiguredMentorProductIds() {
  const map = getProductEnvMap();
  return new Set([map.member.month, map.member.year].filter(Boolean));
}

export function isMentorPolarSubscription(subscription) {
  if (!subscription) return false;
  const productId = String(subscription.product_id || subscription.product?.id || '').trim();
  const configuredIds = getConfiguredMentorProductIds();
  if (configuredIds.size > 0) {
    return Boolean(productId && configuredIds.has(productId));
  }
  const appTag = String(
    subscription.metadata?.app ||
    subscription.product?.metadata?.app ||
    ''
  ).trim().toLowerCase();
  return appTag === 'glnz-mentor';
}

export function getPolarServerMode() {
  return String(process.env.POLAR_SERVER || '').trim().toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
}

export function isPolarConfigured() {
  return Boolean((process.env.POLAR_ACCESS_TOKEN || '').trim());
}

function getPolarClient() {
  const token = (process.env.POLAR_ACCESS_TOKEN || '').trim();
  if (!token) {
    throw new Error('Polar billing is not configured yet (POLAR_ACCESS_TOKEN missing).');
  }
  return createPolar({
    accessToken: token,
    environment: getPolarServerMode()
  });
}

export function getProductIdForPlan(tier, interval = 'month') {
  const normalizedTier = normalizeTierValue(tier) || 'member';
  const normalizedInterval = String(interval || '').toLowerCase() === 'year' ? 'year' : 'month';
  const map = getProductEnvMap();
  return map[normalizedTier]?.[normalizedInterval] || '';
}

export function getPublicPlansConfig() {
  const map = getProductEnvMap();
  return Object.values(SUBSCRIPTION_TIERS).map(plan => ({
    ...plan,
    monthlyAvailable: Boolean(map[plan.id]?.month),
    annualAvailable: Boolean(map[plan.id]?.year)
  }));
}

function normalizeTierValue(rawTier) {
  const val = String(rawTier || '').trim().toLowerCase();
  if (val === 'member' || val === 'mentor_member' || val === 'paid' || val === 'pro') {
    return 'member';
  }
  return null;
}

export function resolveTierFromPolarSubscription(subscription) {
  if (!isMentorPolarSubscription(subscription)) return null;

  const productId = String(subscription.product_id || subscription.product?.id || '').trim();
  const configuredIds = getConfiguredMentorProductIds();
  if (productId && configuredIds.has(productId)) {
    return 'member';
  }

  const productMetaTier = normalizeTierValue(subscription.product?.metadata?.tier);
  if (productMetaTier) return productMetaTier;

  const subMetaTier = normalizeTierValue(subscription.metadata?.tier);
  if (subMetaTier) return subMetaTier;

  return null;
}

export function isTrustedPolarUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'polar.sh' || host.endsWith('.polar.sh');
  } catch {
    return false;
  }
}

export async function createPolarCheckoutSession({
  userId,
  userEmail = '',
  tier = 'member',
  interval = 'month',
  successUrl,
  returnUrl
}) {
  const normalizedTier = normalizeTierValue(tier) || 'member';
  const productId = getProductIdForPlan(normalizedTier, interval);
  if (!productId) {
    throw new Error(`No Polar Product ID configured for ${normalizedTier} (${interval}). Set POLAR_PRODUCT_MEMBER_${interval === 'year' ? 'ANNUAL' : 'MONTHLY'}.`);
  }

  const polar = getPolarClient();
  const payload = {
    products: [productId],
    currency: 'nzd',
    external_customer_id: String(userId),
    metadata: {
      app: 'glnz-mentor',
      clerkUserId: String(userId),
      tier: normalizedTier,
      interval: String(interval === 'year' ? 'year' : 'month')
    },
    success_url: successUrl,
    return_url: returnUrl
  };
  if (userEmail) {
    payload.customer_email = String(userEmail);
  }

  const checkout = await polar.checkouts.create(payload);
  if (!isTrustedPolarUrl(checkout?.url)) {
    throw new Error('Received an untrusted checkout URL from Polar.');
  }
  return {
    id: checkout.id,
    url: checkout.url
  };
}

export async function createPolarPortalSession({ userId, polarCustomerId = '', returnUrl = undefined }) {
  const polar = getPolarClient();
  const body = polarCustomerId
    ? { customer_id: String(polarCustomerId), ...(returnUrl ? { return_url: returnUrl } : {}) }
    : { external_customer_id: String(userId), ...(returnUrl ? { return_url: returnUrl } : {}) };

  const session = await polar.customerSessions.create(body);
  if (!isTrustedPolarUrl(session?.customer_portal_url)) {
    throw new Error('Received an untrusted customer portal URL from Polar.');
  }
  return {
    id: session.id,
    url: session.customer_portal_url
  };
}

export async function fetchActivePolarSubscriptionForUser({ userId, polarCustomerId = '' }) {
  if (!isPolarConfigured()) return null;
  const polar = getPolarClient();

  let items = [];
  if (userId) {
    try {
      const res = await polar.subscriptions.list({
        external_customer_id: String(userId),
        limit: 50
      });
      const rawItems = Array.isArray(res?.items) ? res.items : [];
      items = rawItems.filter(isMentorPolarSubscription);
    } catch (err) {
      console.warn('[POLAR SYNC] Lookup by external_customer_id failed:', err.message);
    }
  }

  if (items.length === 0 && polarCustomerId) {
    try {
      const res = await polar.subscriptions.list({
        customer_id: String(polarCustomerId),
        limit: 50
      });
      const rawItems = Array.isArray(res?.items) ? res.items : [];
      items = rawItems.filter(isMentorPolarSubscription);
    } catch (err) {
      console.warn('[POLAR SYNC] Lookup by customer_id failed:', err.message);
    }
  }

  if (items.length === 0) return null;

  const priorityStatuses = new Set(['active', 'trialing']);
  const sorted = [...items].sort((a, b) => {
    const aActive = priorityStatuses.has(a.status) ? 1 : 0;
    const bActive = priorityStatuses.has(b.status) ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;
    const aTime = Date.parse(a.modified_at || a.created_at || '') || 0;
    const bTime = Date.parse(b.modified_at || b.created_at || '') || 0;
    return bTime - aTime;
  });

  return sorted[0] || null;
}

export async function verifyPolarWebhook(rawBody, headers) {
  const secret = (process.env.POLAR_WEBHOOK_SECRET || '').trim();
  if (!secret) {
    throw new Error('POLAR_WEBHOOK_SECRET is not configured.');
  }
  return webhooks.validateEvent(rawBody, headers, secret);
}

export const PolarWebhookVerificationError = webhooks.PolarWebhookVerificationError;
export const PolarWebhookUnknownTypeError = webhooks.PolarWebhookUnknownTypeError;
