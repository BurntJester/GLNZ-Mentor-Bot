/**
 * GLNZ Freemason Mentor — Brethren Awards & Milestones Engine
 * Tracks user-wide study milestones earned across all conversation threads.
 */

export const AWARD_CATEGORIES = [
  { key: 'ritual_craft', label: 'Ritual & Craftsmanship' },
  { key: 'symbolism_philosophy', label: 'Symbolism & Philosophy' },
  { key: 'history_constitution', label: 'GLNZ History & Constitution' },
  { key: 'brotherly_reflection', label: 'Personal Growth & Reflection' }
];

export const MINOR_MILESTONE_COOLDOWN = 10;
export const MAJOR_MILESTONE_COOLDOWN = 30;

export function getAwardCategoryLabel(categoryKey) {
  return AWARD_CATEGORIES.find(c => c.key === categoryKey)?.label || categoryKey || 'Craft Study';
}

export function checkMilestoneEligibility(milestoneState) {
  const totalTurns = Number(milestoneState?.total_turns) || 0;
  const lastMinor = Number(milestoneState?.last_minor_milestone_turn) || 0;
  const lastMajor = Number(milestoneState?.last_major_milestone_turn) || 0;
  const hasPending = Boolean(milestoneState?.pending_milestone);

  const minorGap = totalTurns - lastMinor;
  const majorGap = totalTurns - lastMajor;

  const minorEligible = !hasPending && totalTurns >= MINOR_MILESTONE_COOLDOWN && minorGap >= MINOR_MILESTONE_COOLDOWN;
  const majorEligible = !hasPending && totalTurns >= MAJOR_MILESTONE_COOLDOWN && majorGap >= MAJOR_MILESTONE_COOLDOWN;

  return {
    totalTurns,
    hasPending,
    minorEligible,
    majorEligible,
    minorTurnsRemaining: Math.max(0, MINOR_MILESTONE_COOLDOWN - minorGap),
    majorTurnsRemaining: Math.max(0, MAJOR_MILESTONE_COOLDOWN - majorGap)
  };
}

/**
 * Validates the Mentor's requested milestone tier against user-wide cooldowns.
 */
export function resolveMilestoneTier(requestedTier, milestoneState) {
  if (!requestedTier || requestedTier === 'none') return 'none';
  const eligibility = checkMilestoneEligibility(milestoneState);
  if (eligibility.hasPending) return 'none';

  if (requestedTier === 'major') {
    if (eligibility.majorEligible) return 'major';
    return eligibility.minorEligible ? 'minor' : 'none';
  }

  if (requestedTier === 'minor') {
    return eligibility.minorEligible ? 'minor' : 'none';
  }

  return 'none';
}

/**
 * Applies a Brother's decision (accept / decline) on a pending Award/Milestone.
 */
export function applyMilestoneChoice(pendingMilestone, choicePayload) {
  if (!pendingMilestone || !pendingMilestone.tier) {
    throw new Error('No pending award or milestone found.');
  }

  const { action } = choicePayload || {};
  const tierLabel = pendingMilestone.tier === 'major' ? 'Major Distinction' : 'Study Milestone';

  if (action === 'decline') {
    return {
      accepted: false,
      award: null,
      logText: `${tierLabel} declined — "${pendingMilestone.award?.title || 'Award'}" was not added to your profile.`
    };
  }

  if (action === 'accept') {
    const proposed = pendingMilestone.award || {};
    const title = String(proposed.title || '').trim();
    const category = AWARD_CATEGORIES.some(c => c.key === proposed.category)
      ? proposed.category
      : AWARD_CATEGORIES[0].key;
    const categoryLabel = getAwardCategoryLabel(category);
    const description = String(proposed.description || pendingMilestone.reason || '').trim();
    const rationale = String(proposed.rationale || pendingMilestone.reason || '').trim();

    if (!title) {
      throw new Error('Pending award proposal is missing a title.');
    }

    return {
      accepted: true,
      award: {
        tier: pendingMilestone.tier === 'major' ? 'major' : 'minor',
        category,
        categoryLabel,
        title,
        description,
        rationale
      },
      logText: `${tierLabel} Earned — ${title} (${categoryLabel})`
    };
  }

  throw new Error('Invalid award action. Expected "accept" or "decline".');
}
