// The Three Degrees mastery-tutoring course — shared by both server
// (database.js, index.js) and client (AchievementsPanel.jsx, MentorInterface.jsx).
// Pure ES module with no DOM or Node dependencies.

import {
  THREE_DEGREES_CODES,
  THREE_DEGREES_UNIT_ORDER,
  THREE_DEGREES_CURRICULUM,
  THREE_DEGREES_BY_CODE,
  THREE_DEGREES_UNITS_BY_CODE,
  THREE_DEGREES_SECTIONS_BY_CODE,
  THREE_DEGREES_TOTAL_SECTIONS,
  THREE_DEGREES_TOTAL_UNITS,
  getThreeDegreesUnitCurriculum
} from './threeDegreesCurriculum.js';

export {
  THREE_DEGREES_CODES,
  THREE_DEGREES_UNIT_ORDER,
  THREE_DEGREES_CURRICULUM,
  THREE_DEGREES_BY_CODE,
  THREE_DEGREES_UNITS_BY_CODE,
  THREE_DEGREES_SECTIONS_BY_CODE,
  THREE_DEGREES_TOTAL_SECTIONS,
  THREE_DEGREES_TOTAL_UNITS,
  getThreeDegreesUnitCurriculum
};

export const THREE_DEGREES_COURSE_KEY = 'three_degrees';

export const THREE_DEGREES_GLOBAL_RULES =
  'Keep every turn concise, introduce only one concept or question per message, and never lecture for multiple paragraphs. Never reference or ask for private modes of recognition, esoteric ritual secrets, or confidential Lodge matters.';

export const THREE_DEGREES_UNITS = [
  {
    unitNumber: 1,
    key: 'context_ceremony',
    title: 'Context and Ceremony',
    shortSummary: 'Historical origins, symbolic progression, and scope of the degree',
    directive:
      'Guide the Brother through the historical context, symbolic progression, and boundaries of this degree one concept per turn. Probe gently through dialogue until you are genuinely confident they understand how this degree sits in Craft history and progression without touching restricted modes of recognition.',
    completionCriteria:
      'Confident the Brother genuinely matches the unit Graduate Outcome for Context and Ceremony in their own words.'
  },
  {
    unitNumber: 2,
    key: 'tools_regalia',
    title: 'Tools and Regalia',
    shortSummary: 'Working tools, apron symbolism, and practical moral lessons',
    directive:
      "Teach the symbolism and distinct moral lessons of the degree's apron and working tools one concept per turn using concrete examples, probing understanding so each tool retains its distinct meaning rather than collapsing into vague slogans.",
    completionCriteria:
      'Confident the Brother genuinely matches the unit Graduate Outcome for Tools and Regalia, distinguishing each tool and applying them accurately.'
  },
  {
    unitNumber: 3,
    key: 'tracing_board_allegory',
    title: 'Tracing Board and Allegory',
    shortSummary: 'Emblems, allegory, and coherent moral architecture',
    directive:
      'Explore the Tracing Board emblems and moral allegory of the degree one element at a time, connecting them into a coherent guide to personal conduct rather than disconnected trivia, strictly without disclosing private modes of recognition. Challenge superficial answers constructively.',
    completionCriteria:
      'Confident the Brother genuinely matches the unit Graduate Outcome for Tracing Board and Allegory as a unified moral reading in their own words.'
  },
  {
    unitNumber: 4,
    key: 'charges_ethics',
    title: 'Charges and Ethics',
    shortSummary: 'Daily ethical duties, fraternal discretion, and Lodge harmony',
    directive:
      'Explore the ethical charges, fraternal duties, and practical daily application of the degree through realistic everyday, workplace, or fraternal scenarios—asking one focused question per turn and probing for grounded reasoning rather than platitudes.',
    completionCriteria:
      'Confident the Brother genuinely matches the unit Graduate Outcome for Charges and Ethics across realistic ethical situations.'
  },
  {
    unitNumber: 5,
    key: 'lodge_life_duties',
    title: 'Lodge Life and Duties',
    shortSummary: 'GLNZ Lodge protocol, constitutional standing, and service',
    directive:
      'Walk through practical GLNZ Lodge protocol, officer roles, constitutional rights and limits under the GLNZ Book of Constitution, mentoring, and preparation or stewardship relevant to this degree—one concept or question per turn until you are confident the Brother grasps how to live this stage well in a Lodge.',
    completionCriteria:
      'Confident the Brother genuinely matches the unit Graduate Outcome for Lodge Life and Duties in GLNZ practice.'
  }
];

export const THREE_DEGREES = [
  {
    key: 'ea',
    code: THREE_DEGREES_CODES.ea,
    degreeNumber: 1,
    title: 'Entered Apprentice',
    subtitle: 'First Degree',
    minStage: 'ea',
    minStageRank: 1,
    minStageLabel: 'Entered Apprentice',
    stageBadge: 'EA+',
    shortSummary: 'Moral foundation, working tools of self-refinement, First Degree Tracing Board, and entering GLNZ Lodge life.',
    achievementKey: 'three_degrees_ea',
    achievementTitle: 'Entered Apprentice — The Three Degrees',
    achievementDescription: 'Completed all five mastery units (Context and Ceremony, Tools and Regalia, Tracing Board and Allegory, Charges and Ethics, Lodge Life and Duties) in the First Degree.'
  },
  {
    key: 'fc',
    code: THREE_DEGREES_CODES.fc,
    degreeNumber: 2,
    title: 'Fellow Craft',
    subtitle: 'Second Degree',
    minStage: 'fc',
    minStageRank: 2,
    minStageLabel: 'Fellow Craft Mason',
    stageBadge: 'FC+',
    shortSummary: 'Disciplined intellectual inquiry, the Square, Level, and Plumb Rule, the Winding Staircase, and active Lodge contribution.',
    achievementKey: 'three_degrees_fc',
    achievementTitle: 'Fellow Craft — The Three Degrees',
    achievementDescription: 'Completed all five mastery units (Context and Ceremony, Tools and Regalia, Tracing Board and Allegory, Charges and Ethics, Lodge Life and Duties) in the Second Degree.'
  },
  {
    key: 'mm',
    code: THREE_DEGREES_CODES.mm,
    degreeNumber: 3,
    title: 'Master Mason',
    subtitle: 'Third Degree',
    minStage: 'mm',
    minStageRank: 3,
    minStageLabel: 'Master Mason',
    stageBadge: 'MM+',
    shortSummary: 'Maturity, the Skirret, Pencil, and Compasses, the Hiramic Allegory, stewardship, and full constitutional responsibilities.',
    achievementKey: 'three_degrees_mm',
    achievementTitle: 'Master Mason — The Three Degrees',
    achievementDescription: 'Completed all five mastery units (Context and Ceremony, Tools and Regalia, Tracing Board and Allegory, Charges and Ethics, Lodge Life and Duties) in the Third Degree.'
  }
];

export const THREE_DEGREES_BY_KEY = Object.fromEntries(
  THREE_DEGREES.map(degree => [degree.key, degree])
);

export const THREE_DEGREES_UNITS_BY_KEY = Object.fromEntries(
  THREE_DEGREES_UNITS.map(unit => [unit.key, unit])
);

export function getThreeDegreesLessonKey(degreeKey, unitKey) {
  return `${degreeKey}:${unitKey}`;
}

export function getThreeDegreesLessonDescriptor(course, degreeKey, unitKey) {
  if (course !== THREE_DEGREES_COURSE_KEY) return null;
  const degree = THREE_DEGREES_BY_KEY[degreeKey];
  const unit = THREE_DEGREES_UNITS_BY_KEY[unitKey];
  if (!degree || !unit) return null;
  const unitCurriculum = getThreeDegreesUnitCurriculum(degree.key, unit.key);
  return {
    course: THREE_DEGREES_COURSE_KEY,
    courseTitle: 'The Three Degrees',
    lessonKey: getThreeDegreesLessonKey(degree.key, unit.key),
    degreeCode: degree.code,
    unitCode: unitCurriculum?.unitCode || `${degree.code}-U${unit.unitNumber}`,
    sections: unitCurriculum?.sections || [],
    graduateOutcome: unitCurriculum?.graduateOutcome || '',
    degree,
    unit
  };
}

/**
 * Strictly scopes the Graduate Profile for a Three Degrees unit lesson context window:
 * - ID codes of sections completed ONLY in THIS unit
 * - Other completed units ONLY in THIS same Degree
 * - Other completed ENTIRE Degrees (never individual units or sections of other Degrees,
 *   and never Liberal Arts records)
 */
export function buildThreeDegreesGraduateContext(graduateProfile, degreeKey, unitKey) {
  const unitCurriculum = getThreeDegreesUnitCurriculum(degreeKey, unitKey);
  const completedSectionsMap = graduateProfile?.completed_sections || {};
  const completedUnitsMap = graduateProfile?.completed_units || {};
  const completedDegreesMap = graduateProfile?.completed_degrees || {};

  const completedSectionCodesInUnit = (unitCurriculum?.sections || [])
    .map(sec => sec.code)
    .filter(code => Boolean(completedSectionsMap[code]));

  const otherCompletedUnitsInSameDegree = THREE_DEGREES_UNITS
    .filter(unit => unit.key !== unitKey)
    .map(unit => {
      const otherCurr = getThreeDegreesUnitCurriculum(degreeKey, unit.key);
      if (!otherCurr || !completedUnitsMap[otherCurr.unitCode]) return null;
      return {
        code: otherCurr.unitCode,
        unitKey: unit.key,
        unitNumber: unit.unitNumber,
        title: unit.title
      };
    })
    .filter(Boolean);

  const otherCompletedEntireDegrees = THREE_DEGREES
    .filter(degree => degree.key !== degreeKey && Boolean(completedDegreesMap[degree.code]))
    .map(degree => ({
      code: degree.code,
      degreeKey: degree.key,
      title: degree.title
    }));

  return {
    unitCode: unitCurriculum?.unitCode || '',
    completedSectionCodesInUnit,
    otherCompletedUnitsInSameDegree,
    otherCompletedEntireDegrees
  };
}

export function buildThreeDegreesThreadTitle(degree, unit) {
  return `${degree.title} · ${unit.unitNumber}. ${unit.title}`;
}

export function buildThreeDegreesOpeningMessage(degree, unit) {
  const header = `**${degree.title} (${degree.subtitle}) — Unit ${unit.unitNumber}: ${unit.title}**`;
  const article = /^[aeiou]/i.test(degree.title) ? 'an' : 'a';

  switch (unit.key) {
    case 'context_ceremony':
      return {
        reply: `${header}\n\nWe will explore the historical roots, symbolic arc, and scope of the **${degree.title}** (${degree.subtitle}) — keeping strictly to open Masonic history, ethics, and philosophy rather than private modes of recognition.\n\nTo begin: **in your own words, what do you see as the central purpose of the ${degree.title} degree within Craft Freemasonry?**`,
        suggested_topics: [
          `Outline the historical origins of the ${degree.title} degree`,
          `How does it connect to the wider progression of Craft Masonry?`
        ]
      };
    case 'tools_regalia':
      return {
        reply: `${header}\n\nHere we examine the **${degree.title}** Apron and working tools one at a time, focusing on what makes each tool's moral lesson distinct and practical.\n\nTo start: **which working tool or piece of regalia from the ${degree.subtitle} stays with you most clearly, and why?**`,
        suggested_topics: [
          `Start with the ${degree.title} Apron symbolism`,
          `Walk through the working tools one by one`
        ]
      };
    case 'tracing_board_allegory':
      return {
        reply: `${header}\n\nWe will work through the emblems and moral allegory of the **${degree.subtitle}** Tracing Board as one connected framework for personal conduct — strictly without touching restricted ritual secrets.\n\n**Which emblem or theme from this degree's Tracing Board would you like to unpack first?**`,
        suggested_topics: [
          `Start with the foundational emblem of this Tracing Board`,
          `Give me a quick map of the symbols we'll cover`
        ]
      };
    case 'charges_ethics':
      return {
        reply: `${header}\n\nThis unit looks at how the charges and ethics of ${article} **${degree.title}** translate into realistic choices at home, at work, and in Lodge — beyond slogans.\n\n**Think of an everyday moment where Craft values are genuinely tested: what makes living up to them harder in practice than in theory?**`,
        suggested_topics: [
          `Give me a realistic ethical scenario to work through`,
          `Review the core charges for the ${degree.subtitle}`
        ]
      };
    case 'lodge_life_duties':
      return {
        reply: `${header}\n\nWe will cover practical GLNZ Lodge protocol, officer roles, constitutional standing under the Book of Constitution, and how to contribute well as ${article} **${degree.title}**.\n\n**What part of Lodge life or protocol at this stage are you most curious to sharpen or clarify?**`,
        suggested_topics: [
          `Walk through key GLNZ expectations for this degree`,
          `Explain the constitutional rights and responsibilities here`
        ]
      };
    default:
      return {
        reply: `${header}\n\nWelcome to your lesson on **${degree.title}** (${unit.title}). **Are you ready to begin?**`,
        suggested_topics: [`Yes, let's begin`, `Give me a one-sentence overview`]
      };
  }
}

export function computeThreeDegreesSummary(progressMap = {}, graduateProfile = null) {
  let completedUnits = 0;
  let completedDegrees = 0;
  const completedSectionsMap = graduateProfile?.completed_sections || {};

  const degrees = THREE_DEGREES.map(degree => {
    const units = THREE_DEGREES_UNITS.map(unit => {
      const lessonKey = getThreeDegreesLessonKey(degree.key, unit.key);
      const entry = progressMap[lessonKey] || null;
      const completed = Boolean(entry?.completed);
      const unitCurriculum = getThreeDegreesUnitCurriculum(degree.key, unit.key);
      const sections = unitCurriculum?.sections || [];
      const completedSectionCodes = sections
        .map(s => s.code)
        .filter(code => Boolean(completedSectionsMap[code]));

      return {
        ...unit,
        lessonKey,
        unitCode: unitCurriculum?.unitCode || `${degree.code}-U${unit.unitNumber}`,
        sections: sections.map(s => ({
          code: s.code,
          sectionNumber: s.sectionNumber,
          text: s.text,
          completed: Boolean(completedSectionsMap[s.code])
        })),
        totalSectionCount: sections.length,
        completedSectionCount: completedSectionCodes.length,
        completedSectionCodes,
        graduateOutcome: unitCurriculum?.graduateOutcome || '',
        completed,
        completed_at: entry?.completed_at || null,
        thread_id: entry?.thread_id || null,
        completion_note: entry?.completion_note || ''
      };
    });

    const completedCount = units.reduce((sum, u) => sum + (u.completed ? 1 : 0), 0);
    const totalCount = THREE_DEGREES_UNITS.length;
    const isComplete = completedCount === totalCount;
    const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    completedUnits += completedCount;
    if (isComplete) completedDegrees += 1;

    return {
      ...degree,
      units,
      completedCount,
      totalCount,
      isComplete,
      percent
    };
  });

  const totalDegrees = THREE_DEGREES.length;
  const percent = THREE_DEGREES_TOTAL_UNITS > 0
    ? Math.round((completedUnits / THREE_DEGREES_TOTAL_UNITS) * 100)
    : 0;

  return {
    degrees,
    summary: {
      completedUnits,
      totalUnits: THREE_DEGREES_TOTAL_UNITS,
      completedDegrees,
      totalDegrees,
      percent
    }
  };
}
