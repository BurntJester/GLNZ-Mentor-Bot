// LLM-inferred MBTI Personality Tendencies — stored per user in global_profiles.mbti_json.
// Qualitative descriptions are strictly descriptive about the Brother (never prescriptive to the LLM).
// Evidence-tier deltas are mapped deterministically here so single turns cannot cause large swings.

export const MBTI_NEUTRAL_BOUND = 10; // Neutral band: -10 to +10 inclusive

export const MBTI_STRENGTH_DELTAS = {
  moderate: 3,
  strong: 6,
  very_strong: 9
};

export const MBTI_STRENGTHS = Object.keys(MBTI_STRENGTH_DELTAS);

export const MBTI_AXES = [
  {
    id: 'ie',
    title: 'Introversion ↔ Extraversion',
    leftPole: 'introversion',
    leftCode: 'I',
    leftLabel: 'Introversion',
    rightPole: 'extraversion',
    rightCode: 'E',
    rightLabel: 'Extraversion',
    description: 'Whether the Brother draws energy more from private reflection or outward fellowship and discussion.'
  },
  {
    id: 'sn',
    title: 'Sensing ↔ Intuition',
    leftPole: 'sensing',
    leftCode: 'S',
    leftLabel: 'Sensing',
    rightPole: 'intuition',
    rightCode: 'N',
    rightLabel: 'Intuition',
    description: 'Whether the Brother engages more naturally with concrete facts and specifics or abstract patterns and symbolic themes.'
  },
  {
    id: 'tf',
    title: 'Thinking ↔ Feeling',
    leftPole: 'thinking',
    leftCode: 'T',
    leftLabel: 'Thinking',
    rightPole: 'feeling',
    rightCode: 'F',
    rightLabel: 'Feeling',
    description: 'Whether the Brother evaluates questions more through analytical logic and principles or values, empathy, and human harmony.'
  },
  {
    id: 'jp',
    title: 'Judging ↔ Perceiving',
    leftPole: 'judging',
    leftCode: 'J',
    leftLabel: 'Judging',
    rightPole: 'perceiving',
    rightCode: 'P',
    rightLabel: 'Perceiving',
    description: 'Whether the Brother gravitates more toward structured closure and clear order or open-ended exploration and flexibility.'
  }
];

export const MBTI_POLES = MBTI_AXES.flatMap(axis => [axis.leftPole, axis.rightPole]);

const MBTI_AXIS_BY_ID = new Map(MBTI_AXES.map(axis => [axis.id, axis]));

const MBTI_DESCRIPTIONS = {
  ie: {
    '-3': {
      bandLabel: 'Strongly Introverted',
      fullDescription: 'Strongly oriented toward private reflection, quiet study, and inner depth rather than outward socialising or group energy.',
      summaryDescription: 'Strongly introspective and drawn to private study and quiet reflection.'
    },
    '-2': {
      bandLabel: 'Clearly Introverted',
      fullDescription: 'Clearly tends toward self-paced contemplation, focused personal reflection, and one-to-one depth over group-heavy engagement.',
      summaryDescription: 'Clearly reflective and inclined toward private, self-paced thought.'
    },
    '-1': {
      bandLabel: 'Leaning Introverted',
      fullDescription: 'Mildly inclined toward quiet personal reflection and independent processing alongside occasional fellowship.',
      summaryDescription: 'Mildly reflective and comfortable processing ideas privately.'
    },
    '0': {
      bandLabel: 'Balanced / Not yet established',
      fullDescription: 'Balanced or not yet established between private reflection and communal Lodge fellowship.',
      summaryDescription: ''
    },
    '1': {
      bandLabel: 'Leaning Extraverted',
      fullDescription: 'Mildly energised by fellowship, Lodge conversation, and sharing ideas aloud with other Brethren.',
      summaryDescription: 'Mildly energised by fellowship and shared brotherly conversation.'
    },
    '2': {
      bandLabel: 'Clearly Extraverted',
      fullDescription: 'Clearly draws energy from communal Lodge life, active participation, visiting, and talking ideas through with others.',
      summaryDescription: 'Clearly fellowship-oriented and energised by active Lodge dialogue.'
    },
    '3': {
      bandLabel: 'Strongly Extraverted',
      fullDescription: 'Strongly people- and community-energised, thriving in lively brotherhood, group engagement, and outgoing Masonic participation.',
      summaryDescription: 'Strongly outgoing and energised by active fellowship and group exchange.'
    }
  },
  sn: {
    '-3': {
      bandLabel: 'Strongly Sensing',
      fullDescription: 'Strongly grounded in concrete detail, tangible facts, step-by-step specifics, and direct practical experience over abstract speculation.',
      summaryDescription: 'Strongly concrete and anchored in tangible facts and practical specifics.'
    },
    '-2': {
      bandLabel: 'Clearly Sensing',
      fullDescription: 'Clearly prefers factual precision, historical specifics, clear procedures, and real-world Lodge application over speculative abstraction.',
      summaryDescription: 'Clearly practical and inclined toward concrete detail and factual clarity.'
    },
    '-1': {
      bandLabel: 'Leaning Sensing',
      fullDescription: 'Mildly inclined toward grounded facts, tangible Lodge examples, and observable specifics alongside broader ideas.',
      summaryDescription: 'Mildly practical and comfortable starting with concrete examples.'
    },
    '0': {
      bandLabel: 'Balanced / Not yet established',
      fullDescription: 'Balanced or not yet established between concrete specifics and abstract or symbolic exploration.',
      summaryDescription: ''
    },
    '1': {
      bandLabel: 'Leaning Intuition',
      fullDescription: 'Mildly drawn to patterns, symbolic threads, and wider conceptual connections beyond literal specifics.',
      summaryDescription: 'Mildly conceptual and interested in broader symbolic connections.'
    },
    '2': {
      bandLabel: 'Clearly Intuition',
      fullDescription: 'Clearly oriented toward big-picture patterns, allegorical layers, and underlying meaning rather than rote detail.',
      summaryDescription: 'Clearly conceptual and drawn to big-picture patterns and allegory.'
    },
    '3': {
      bandLabel: 'Strongly Intuition',
      fullDescription: 'Strongly big-picture and pattern-driven, naturally connecting symbols, philosophical frameworks, and cross-degree ideas.',
      summaryDescription: 'Strongly symbolic and big-picture, drawn to abstract connections.'
    }
  },
  tf: {
    '-3': {
      bandLabel: 'Strongly Thinking',
      fullDescription: 'Strongly objective, analytical, and principle-driven, relying on rigorous logic, clear cause-and-effect, and structural consistency.',
      summaryDescription: 'Strongly analytical, objective, and guided by logical consistency.'
    },
    '-2': {
      bandLabel: 'Clearly Thinking',
      fullDescription: 'Clearly values structured reasoning, impartial principles, constitutional or historical precision, and direct analysis over emotional appeal.',
      summaryDescription: 'Clearly analytical and drawn to structured logic and clear principles.'
    },
    '-1': {
      bandLabel: 'Leaning Thinking',
      fullDescription: 'Mildly inclined toward clear reasoning, objective distinctions, and logical coherence when weighing questions.',
      summaryDescription: 'Mildly analytical and appreciative of clear, objective reasoning.'
    },
    '0': {
      bandLabel: 'Balanced / Not yet established',
      fullDescription: 'Balanced or not yet established between analytical reasoning and values- or people-centred reflection.',
      summaryDescription: ''
    },
    '1': {
      bandLabel: 'Leaning Feeling',
      fullDescription: 'Mildly attuned to human warmth, brotherly harmony, and how Craft principles affect real lives and relationships.',
      summaryDescription: 'Mildly values-driven and attentive to warmth and brotherly context.'
    },
    '2': {
      bandLabel: 'Clearly Feeling',
      fullDescription: 'Clearly motivated by empathy, moral values, brotherly harmony, and personal meaning in relationships and Lodge life.',
      summaryDescription: 'Clearly values-centred and attuned to empathy, harmony, and human meaning.'
    },
    '3': {
      bandLabel: 'Strongly Feeling',
      fullDescription: 'Strongly relational and ethics-driven, deeply oriented toward brotherly care, lived moral values, and emotional resonance.',
      summaryDescription: 'Strongly relational, empathetic, and guided by lived human values.'
    }
  },
  jp: {
    '-3': {
      bandLabel: 'Strongly Judging',
      fullDescription: 'Strongly organised, decisive, and closure-oriented, valuing clear plans, ordered frameworks, and definite conclusions.',
      summaryDescription: 'Strongly structured, organised, and inclined toward clear closure.'
    },
    '-2': {
      bandLabel: 'Clearly Judging',
      fullDescription: 'Clearly prefers orderly progression, definite answers, coherent frameworks, and a sense of resolution over open-ended ambiguity.',
      summaryDescription: 'Clearly structured and inclined toward orderly progression and resolution.'
    },
    '-1': {
      bandLabel: 'Leaning Judging',
      fullDescription: 'Mildly appreciative of clear organisation, logical sequence, and tidy takeaways.',
      summaryDescription: 'Mildly structured and appreciative of orderly, tidy framing.'
    },
    '0': {
      bandLabel: 'Balanced / Not yet established',
      fullDescription: 'Balanced or not yet established between structured closure and open-ended exploration.',
      summaryDescription: ''
    },
    '1': {
      bandLabel: 'Leaning Perceiving',
      fullDescription: 'Mildly enjoys flexible discussion, alternative angles, and space to explore side paths as curiosity arises.',
      summaryDescription: 'Mildly exploratory and open to varied angles and flexible pacing.'
    },
    '2': {
      bandLabel: 'Clearly Perceiving',
      fullDescription: 'Clearly prefers open-ended inquiry, adaptable pacing, and weighing multiple interpretations before settling on a conclusion.',
      summaryDescription: 'Clearly exploratory and comfortable with flexible, open-ended inquiry.'
    },
    '3': {
      bandLabel: 'Strongly Perceiving',
      fullDescription: 'Strongly open-ended, curious, and spontaneous, preferring discovery and multiple viewpoints over rigid checklists or fixed closure.',
      summaryDescription: 'Strongly open-ended and drawn to discovery and multiple viewpoints.'
    }
  }
};

export function clampMbtiScore(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-100, Math.min(100, Math.round(num)));
}

export function getMbtiTier(score) {
  const s = clampMbtiScore(score);
  if (s >= -MBTI_NEUTRAL_BOUND && s <= MBTI_NEUTRAL_BOUND) return 0;
  if (s <= -71) return -3;
  if (s <= -41) return -2;
  if (s <= -11) return -1;
  if (s >= 71) return 3;
  if (s >= 41) return 2;
  return 1;
}

function sanitizeEvidenceText(raw) {
  return String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

function parseRawMbtiObject(rawInput) {
  if (!rawInput) return {};
  if (typeof rawInput === 'string') {
    if (rawInput.trim() === '') return {};
    try {
      const parsed = JSON.parse(rawInput);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof rawInput === 'object' && !Array.isArray(rawInput) ? rawInput : {};
}

export function normalizeMbtiProfile(rawInput) {
  const parsed = parseRawMbtiObject(rawInput);
  let establishedCount = 0;
  let typeHint = '';

  const axes = MBTI_AXES.map(axis => {
    const entry = parsed[axis.id] && typeof parsed[axis.id] === 'object' ? parsed[axis.id] : {};
    const score = clampMbtiScore(entry.score ?? 0);
    const tier = getMbtiTier(score);
    const desc = MBTI_DESCRIPTIONS[axis.id][String(tier)] || MBTI_DESCRIPTIONS[axis.id]['0'];

    if (tier !== 0) establishedCount += 1;
    typeHint += tier < 0 ? axis.leftCode : tier > 0 ? axis.rightCode : '–';

    const rawCount = Number(entry.update_count ?? entry.updateCount ?? 0);
    const updateCount = Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0;
    const rawLastDelta = Number(entry.last_delta ?? entry.lastDelta ?? 0);
    const lastDelta = Number.isFinite(rawLastDelta) ? Math.round(rawLastDelta) : 0;
    const rawStrength = String(entry.last_strength ?? entry.lastStrength ?? '').trim();
    const lastStrength = Object.prototype.hasOwnProperty.call(MBTI_STRENGTH_DELTAS, rawStrength)
      ? rawStrength
      : '';
    const lastEvidence = sanitizeEvidenceText(entry.last_evidence ?? entry.lastEvidence ?? '');
    const lastUpdatedAt = typeof (entry.last_updated_at ?? entry.lastUpdatedAt) === 'string'
      ? String(entry.last_updated_at ?? entry.lastUpdatedAt).trim()
      : null;

    return {
      ...axis,
      score,
      tier,
      bandLabel: desc.bandLabel,
      fullDescription: desc.fullDescription,
      summaryDescription: desc.summaryDescription,
      updateCount,
      lastDelta,
      lastStrength,
      lastEvidence,
      lastUpdatedAt: lastUpdatedAt || null
    };
  });

  return {
    axes,
    establishedCount,
    typeHint
  };
}

export function applyMbtiUpdatesToState(rawCurrent, mbtiUpdates, nowIso = new Date().toISOString()) {
  const current = normalizeMbtiProfile(rawCurrent);
  const persisted = {};
  for (const axis of current.axes) {
    persisted[axis.id] = {
      score: axis.score,
      update_count: axis.updateCount,
      last_delta: axis.lastDelta,
      last_strength: axis.lastStrength,
      last_evidence: axis.lastEvidence,
      last_updated_at: axis.lastUpdatedAt
    };
  }

  if (!Array.isArray(mbtiUpdates) || mbtiUpdates.length === 0) {
    return { changed: false, applied: [], serializedObject: persisted };
  }

  const seenAxes = new Set();
  const applied = [];

  for (const upd of mbtiUpdates) {
    if (!upd || typeof upd !== 'object') continue;
    const axisId = String(upd.axis || '').trim().toLowerCase();
    if (!axisId || seenAxes.has(axisId)) continue;

    const axisDef = MBTI_AXIS_BY_ID.get(axisId);
    if (!axisDef) continue;

    const strength = String(upd.strength || '').trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(MBTI_STRENGTH_DELTAS, strength)) continue;

    const pole = String(upd.pole || '').trim().toLowerCase();
    let sign = 0;
    if (pole === axisDef.leftPole) sign = -1;
    else if (pole === axisDef.rightPole) sign = 1;
    else continue;

    seenAxes.add(axisId);
    const step = sign * MBTI_STRENGTH_DELTAS[strength];
    const entry = persisted[axisId];
    const prevScore = entry.score;
    const nextScore = clampMbtiScore(prevScore + step);
    const actualDelta = nextScore - prevScore;
    const evidence = sanitizeEvidenceText(upd.evidence);

    entry.score = nextScore;
    entry.update_count += 1;
    entry.last_delta = actualDelta;
    entry.last_strength = strength;
    entry.last_evidence = evidence;
    entry.last_updated_at = nowIso;

    applied.push({
      axis: axisId,
      pole,
      strength,
      requestedDelta: step,
      actualDelta,
      previousScore: prevScore,
      newScore: nextScore,
      previousTier: getMbtiTier(prevScore),
      newTier: getMbtiTier(nextScore),
      evidence
    });
  }

  return {
    changed: applied.length > 0,
    applied,
    serializedObject: persisted
  };
}

export function formatMbtiProfileForReasoning(mbtiProfile) {
  const normalized = Array.isArray(mbtiProfile?.axes) ? mbtiProfile : normalizeMbtiProfile(mbtiProfile);
  if (normalized.establishedCount === 0) {
    return 'No strong personality tendencies observed yet (all 4 MBTI axes are within the balanced/neutral range).';
  }
  return normalized.axes
    .map(axis => `- ${axis.title} (${axis.bandLabel}): ${axis.fullDescription}`)
    .join('\n');
}

export function formatMbtiProfileSummary(mbtiProfile) {
  const normalized = Array.isArray(mbtiProfile?.axes) ? mbtiProfile : normalizeMbtiProfile(mbtiProfile);
  const established = normalized.axes.filter(axis => axis.tier !== 0 && axis.summaryDescription);
  if (established.length === 0) {
    return 'No strong personality tendencies observed yet.';
  }
  return established
    .map(axis => `- ${axis.title} (${axis.bandLabel}): ${axis.summaryDescription}`)
    .join('\n');
}
