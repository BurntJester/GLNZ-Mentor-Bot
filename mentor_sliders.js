// Central Mentor Style Sliders — stored once per user and applied across all conversation threads.

export const DEFAULT_MENTOR_SLIDERS = {
  slider_length: 0,
  slider_prose: 0,
  slider_depth: 0,
  slider_tone: 0
};

export function clampSlider(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(-100, Math.min(100, Math.round(num)));
}

export function normalizeMentorSliders(raw = {}) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MENTOR_SLIDERS };
  }
  return {
    slider_length: clampSlider(raw.slider_length ?? raw.length ?? 0),
    slider_prose: clampSlider(raw.slider_prose ?? raw.prose ?? 0),
    slider_depth: clampSlider(raw.slider_depth ?? raw.depth ?? 0),
    slider_tone: clampSlider(raw.slider_tone ?? raw.tone ?? 0)
  };
}

function getThreshold(value) {
  const v = clampSlider(value);
  if (v < -75) return -3;
  if (v < -25) return -2;
  if (v < 0) return -1;
  if (v === 0) return 0;
  if (v <= 25) return 1;
  if (v <= 75) return 2;
  return 3;
}

export function generateMentorDirectives(lengthOrObj = 0, prose = 0, depth = 0, tone = 0) {
  const normalized =
    lengthOrObj && typeof lengthOrObj === 'object'
      ? normalizeMentorSliders(lengthOrObj)
      : normalizeMentorSliders({
          slider_length: lengthOrObj,
          slider_prose: prose,
          slider_depth: depth,
          slider_tone: tone
        });

  const directives = [];

  // 1. Response Length (-100 Concise to +100 Detailed)
  const lenT = getThreshold(normalized.slider_length);
  if (lenT <= -2) {
    directives.push('LENGTH: Be very concise and focused. Aim for 2-4 crisp sentences or tight bullet points.');
  } else if (lenT === -1) {
    directives.push('LENGTH: Keep explanations brief and well-edited, avoiding unnecessary elaboration.');
  } else if (lenT === 1) {
    directives.push('LENGTH: Provide moderately thorough explanations with clear context and examples.');
  } else if (lenT >= 2) {
    directives.push('LENGTH: Be comprehensive and expansive. Offer rich historical/symbolic context, well-structured sections, and thoughtful examples.');
  }

  // 2. Prose / Voice (-100 Plain & Modern to +100 Traditional & Reflective)
  const proseT = getThreshold(normalized.slider_prose);
  if (proseT <= -2) {
    directives.push('PROSE: Use plain, modern, matter-of-fact English. Avoid archaic phrasing, metaphor, or flourish.');
  } else if (proseT === -1) {
    directives.push('PROSE: Use clear, contemporary, conversational language with minimal ornament.');
  } else if (proseT === 1) {
    directives.push('PROSE: Use dignified, reflective phrasing that echoes the thoughtful cadence of Craft literature.');
  } else if (proseT >= 2) {
    directives.push('PROSE: Use traditional, dignified, and reflective Masonic prose—measured, literary, and evocative while staying clear and respectful.');
  }

  // 3. Depth (-100 Practical & Introductory to +100 Deep & Philosophical)
  const depthT = getThreshold(normalized.slider_depth);
  if (depthT <= -2) {
    directives.push('DEPTH: Keep things accessible, practical, and introductory—ideal for a newer Brother. Avoid unexplained jargon.');
  } else if (depthT === -1) {
    directives.push('DEPTH: Emphasize practical takeaways and everyday Lodge application over abstract theory.');
  } else if (depthT === 1) {
    directives.push('DEPTH: Explore symbolic layers, comparative history, and deeper meaning alongside practical insight.');
  } else if (depthT >= 2) {
    directives.push('DEPTH: Engage at a scholarly, deeply philosophical level—unpack allegory, lineage, constitutional nuance, and reflective questions.');
  }

  // 4. Guidance Style (-100 Warm & Encouraging to +100 Direct & Socratic)
  const toneT = getThreshold(normalized.slider_tone);
  if (toneT <= -2) {
    directives.push('GUIDANCE STYLE: Be warmly encouraging, reassuring, and supportive—celebrate curiosity and steady progress.');
  } else if (toneT === -1) {
    directives.push('GUIDANCE STYLE: Maintain a friendly, approachable, brotherly tone.');
  } else if (toneT === 1) {
    directives.push('GUIDANCE STYLE: Be direct and inquisitive—gently test assumptions and invite the Brother to think through the answer.');
  } else if (toneT >= 2) {
    directives.push('GUIDANCE STYLE: Adopt a crisp, Socratic mentoring style—challenge the Brother constructively with probing questions and encourage independent reflection rather than handing out easy conclusions.');
  }

  if (directives.length === 0) return '';

  return `\n\nCENTRAL MENTOR STYLE DIRECTIVES (applies across all threads):\n- ${directives.join('\n- ')}`;
}
