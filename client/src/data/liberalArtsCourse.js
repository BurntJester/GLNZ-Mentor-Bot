// Seven Liberal Arts & Sciences mastery-tutoring course — shared by both server
// (database.js, index.js) and client (AchievementsPanel.jsx, MentorInterface.jsx).
// Pure ES module with no DOM or Node dependencies.

import {
  LIBERAL_ARTS_ART_CODES,
  LIBERAL_ARTS_CURRICULUM,
  CURRICULUM_ARTS_BY_CODE,
  CURRICULUM_UNITS_BY_CODE,
  CURRICULUM_SECTIONS_BY_CODE,
  CURRICULUM_TOTAL_SECTIONS,
  CURRICULUM_TOTAL_UNITS,
  getUnitCurriculum
} from './liberalArtsCurriculum.js';

export {
  LIBERAL_ARTS_ART_CODES,
  LIBERAL_ARTS_CURRICULUM,
  CURRICULUM_ARTS_BY_CODE,
  CURRICULUM_UNITS_BY_CODE,
  CURRICULUM_SECTIONS_BY_CODE,
  CURRICULUM_TOTAL_SECTIONS,
  CURRICULUM_TOTAL_UNITS,
  getUnitCurriculum
};

export const LIBERAL_ARTS_COURSE_KEY = 'liberal_arts';

export const LIBERAL_ARTS_GLOBAL_RULES =
  'Keep every turn concise, introduce only one concept or question per message, and never lecture for multiple paragraphs.';

export const LIBERAL_ARTS_STAGES = [
  {
    stageNumber: 1,
    key: 'origins',
    title: 'Origins',
    shortSummary: 'Classical problem solved and place in the Craft',
    directive:
      'Explain the classical problem the art solved and its place in the Craft. Keep it high-level; no drills or allegory. Probe gently through dialogue until you are genuinely confident the Brother understands why this art arose and what role it plays in the Craft—not merely repeating your phrasing back.',
    completionCriteria:
      'You are confident the Brother genuinely matches the unit Graduate Outcome for Origins—understanding the classical purpose of this Liberal Art and its place in the Craft, demonstrated clearly in their own words.'
  },
  {
    stageNumber: 2,
    key: 'principles',
    title: 'Principles',
    shortSummary: 'Core mechanics, vocabulary, and conceptual grasp',
    directive:
      'Teach the core mechanics and vocabulary one concept per turn with concrete examples, staying strictly secular and mechanical with no moralising. Use brief follow-up questions or examples to probe understanding rather than treating it as a rote quiz. Complete only once you are genuinely confident the Brother understands how the core principles and terms actually work.',
    completionCriteria:
      'You are confident the Brother genuinely matches the unit Graduate Outcome for Principles—able to explain or apply the core secular mechanics and key vocabulary accurately in context, not merely guessing or echoing definitions.'
  },
  {
    stageNumber: 3,
    key: 'practice',
    title: 'Practice',
    shortSummary: 'Interactive applied exercises with guided hints',
    directive:
      'Guide the Brother through interactive, progressively richer exercises suited to the art, giving hints rather than answers and keeping explanations brief. Use the exercises to build and test real working competence rather than treating them as a box-ticking drill. Complete only once you are confident the Brother can independently apply the art and understands why their solutions work.',
    completionCriteria:
      'You are confident the Brother genuinely matches the unit Graduate Outcome for Practice—having worked through applied exercises and demonstrated sound reasoning behind their answers rather than guessing or being walked to the answer.'
  },
  {
    stageNumber: 4,
    key: 'allegory',
    title: 'Allegory',
    shortSummary: 'Mechanics linked to ethical and Masonic symbolism',
    directive:
      'Explore how the art\'s actual mechanics connect to ethical life and Masonic symbolism without referencing esoteric secrets or modes of recognition. Challenge superficial answers or platitudes constructively. Complete only once you are confident the Brother genuinely grasps how the real workings of this art illuminate ethical conduct and Masonic symbolism.',
    completionCriteria:
      'You are confident the Brother genuinely matches the unit Graduate Outcome for Allegory—articulating a grounded symbolic link between this Liberal Art\'s actual mechanics and ethical/Masonic conduct in their own words rather than a generic platitude.'
  },
  {
    stageNumber: 5,
    key: 'mastery',
    title: 'Mastery',
    shortSummary: 'Modern application and cross-art synthesis',
    directive:
      'Explore a realistic modern scenario requiring the art, and guide the Brother to connect this art to at least one other Liberal Art and defend their reasoning. Push back gently on shallow links. Complete only once you are confident the Brother genuinely understands how to bring this art to bear on a real modern problem and how it works in concert with the wider Seven Liberal Arts.',
    completionCriteria:
      'You are confident the Brother genuinely matches the unit Graduate Outcome for Mastery—applying this Liberal Art thoughtfully to a realistic modern scenario AND connecting it meaningfully to other Liberal Arts with clear, defended reasoning.'
  }
];

export const LIBERAL_ARTS = [
  {
    key: 'grammar',
    code: LIBERAL_ARTS_ART_CODES.grammar,
    title: 'Grammar',
    group: 'Trivium',
    shortSummary: 'The structure of language, clarity of meaning, and disciplined expression.',
    classicalProblem: 'preserving exact meaning across speech, writing, and generations before ideas could be argued or taught',
    achievementKey: 'liberal_art_grammar',
    achievementTitle: 'Grammar — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Grammar.'
  },
  {
    key: 'rhetoric',
    code: LIBERAL_ARTS_ART_CODES.rhetoric,
    title: 'Rhetoric',
    group: 'Trivium',
    shortSummary: 'Persuasion, audience awareness, and moving reason with clarity and restraint.',
    classicalProblem: 'turning true or useful ideas into speech that actually informs and persuades free citizens in public life',
    achievementKey: 'liberal_art_rhetoric',
    achievementTitle: 'Rhetoric — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Rhetoric.'
  },
  {
    key: 'logic',
    code: LIBERAL_ARTS_ART_CODES.logic,
    title: 'Logic',
    group: 'Trivium',
    shortSummary: 'Valid reasoning, sound evidence, and distinguishing truth from persuasive fallacy.',
    classicalProblem: 'separating genuinely valid conclusions from sophistry, contradiction, and sloppy reasoning',
    achievementKey: 'liberal_art_logic',
    achievementTitle: 'Logic — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Logic.'
  },
  {
    key: 'arithmetic',
    code: LIBERAL_ARTS_ART_CODES.arithmetic,
    title: 'Arithmetic',
    group: 'Quadrivium',
    shortSummary: 'Number, proportion, counting, and the abstract discipline of quantity.',
    classicalProblem: 'measuring trade, time, taxation, and proportion reliably without relying on guesswork',
    achievementKey: 'liberal_art_arithmetic',
    achievementTitle: 'Arithmetic — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Arithmetic.'
  },
  {
    key: 'geometry',
    code: LIBERAL_ARTS_ART_CODES.geometry,
    title: 'Geometry',
    group: 'Quadrivium',
    shortSummary: 'Space, form, magnitude, and the foundational art of operative and speculative Masonry.',
    classicalProblem: 're-measuring land, laying straight foundations, and constructing stable structures in three-dimensional space',
    achievementKey: 'liberal_art_geometry',
    achievementTitle: 'Geometry — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Geometry.'
  },
  {
    key: 'music',
    code: LIBERAL_ARTS_ART_CODES.music,
    title: 'Music',
    group: 'Quadrivium',
    shortSummary: 'Harmony, ratio in time, cadence, and ordered resonance.',
    classicalProblem: 'understanding why some intervals and rhythms resolve in harmony while others clash into discord',
    achievementKey: 'liberal_art_music',
    achievementTitle: 'Music — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Music.'
  },
  {
    key: 'astronomy',
    code: LIBERAL_ARTS_ART_CODES.astronomy,
    title: 'Astronomy',
    group: 'Quadrivium',
    shortSummary: 'Number in space and time: celestial order, calendars, and navigation.',
    classicalProblem: 'tracking seasons, navigating vast seas, and locating human life within a lawful, measurable cosmos',
    achievementKey: 'liberal_art_astronomy',
    achievementTitle: 'Astronomy — Seven Liberal Arts',
    achievementDescription: 'Completed all five mastery units (Origins, Principles, Practice, Allegory, Mastery) in Astronomy.'
  }
];

export const LIBERAL_ARTS_BY_KEY = Object.fromEntries(
  LIBERAL_ARTS.map(art => [art.key, art])
);

export const LIBERAL_ARTS_STAGES_BY_KEY = Object.fromEntries(
  LIBERAL_ARTS_STAGES.map(stage => [stage.key, stage])
);

export const LIBERAL_ARTS_TOTAL_UNITS = LIBERAL_ARTS.length * LIBERAL_ARTS_STAGES.length;

export function getLiberalArtsLessonKey(artKey, stageKey) {
  return `${artKey}:${stageKey}`;
}

export function getLiberalArtsLessonDescriptor(course, artKey, stageKey) {
  if (course !== LIBERAL_ARTS_COURSE_KEY) return null;
  const art = LIBERAL_ARTS_BY_KEY[artKey];
  const stage = LIBERAL_ARTS_STAGES_BY_KEY[stageKey];
  if (!art || !stage) return null;
  const unitCurriculum = getUnitCurriculum(art.key, stage.key);
  return {
    course: LIBERAL_ARTS_COURSE_KEY,
    lessonKey: getLiberalArtsLessonKey(art.key, stage.key),
    artCode: art.code,
    unitCode: unitCurriculum?.unitCode || `${art.code}-U${stage.stageNumber}`,
    sections: unitCurriculum?.sections || [],
    graduateOutcome: unitCurriculum?.graduateOutcome || '',
    art,
    stage
  };
}

/**
 * Strictly scopes the Graduate Profile for a unit lesson context window:
 * - ID codes of sections completed ONLY in THIS unit
 * - Other completed units ONLY in THIS same Art
 * - Other completed ENTIRE Arts (never individual units or sections of other Arts)
 */
export function buildLessonGraduateContext(graduateProfile, artKey, stageKey) {
  const unitCurriculum = getUnitCurriculum(artKey, stageKey);
  const completedSectionsMap = graduateProfile?.completed_sections || {};
  const completedUnitsMap = graduateProfile?.completed_units || {};
  const completedArtsMap = graduateProfile?.completed_arts || {};

  const completedSectionCodesInUnit = (unitCurriculum?.sections || [])
    .map(sec => sec.code)
    .filter(code => Boolean(completedSectionsMap[code]));

  const otherCompletedUnitsInSameArt = LIBERAL_ARTS_STAGES
    .filter(stage => stage.key !== stageKey)
    .map(stage => {
      const otherCurr = getUnitCurriculum(artKey, stage.key);
      if (!otherCurr || !completedUnitsMap[otherCurr.unitCode]) return null;
      return {
        code: otherCurr.unitCode,
        stageKey: stage.key,
        stageNumber: stage.stageNumber,
        title: stage.title
      };
    })
    .filter(Boolean);

  const otherCompletedEntireArts = LIBERAL_ARTS
    .filter(art => art.key !== artKey && Boolean(completedArtsMap[art.code]))
    .map(art => ({
      code: art.code,
      artKey: art.key,
      title: art.title
    }));

  return {
    unitCode: unitCurriculum?.unitCode || '',
    completedSectionCodesInUnit,
    otherCompletedUnitsInSameArt,
    otherCompletedEntireArts
  };
}

export function buildLiberalArtsThreadTitle(art, stage) {
  return `${art.title} · ${stage.stageNumber}. ${stage.title}`;
}

export function buildLiberalArtsOpeningMessage(art, stage) {
  const header = `**${art.title} — Stage ${stage.stageNumber}: ${stage.title}**`;

  switch (stage.key) {
    case 'origins':
      return {
        reply: `${header}\n\nIn the classical world, **${art.title}** (${art.group}) arose to solve a practical problem: ${art.classicalProblem}. That is why Freemasonry still groups it among the Seven Liberal Arts and Sciences.\n\nBefore we go further: **what do you think would break down first if a Craft or community ignored ${art.title}?**`,
        suggested_topics: [
          `Give me a quick historical example of ${art.title}`,
          `Why does the ${art.group} start with this art?`
        ]
      };
    case 'principles':
      return {
        reply: `${header}\n\nWe will explore the core mechanics and vocabulary of **${art.title}** one concept at a time — strictly secular and mechanical, with concrete examples — checking in along the way to make sure each idea clicks.\n\nFirst, **what comes to mind when you hear the basic mechanics or vocabulary of ${art.title}?**`,
        suggested_topics: [
          `Start from the very first core concept of ${art.title}`,
          `I know a little — let's explore where my grasp stands`
        ]
      };
    case 'practice':
      return {
        reply: `${header}\n\nIn this unit, we will work through **progressively richer applied exercises** in **${art.title}**, using hints rather than handing out answers, until you feel genuinely confident applying it.\n\n**Ready to start with your first exercise?** (Tell me if you'd like it gentle or challenging.)`,
        suggested_topics: [
          `I'm ready — give me the first exercise`,
          `Start with a gentle warm-up exercise`
        ]
      };
    case 'allegory':
      return {
        reply: `${header}\n\nNow we connect the actual mechanics of **${art.title}** to ethical and Masonic symbolism — grounded in how the art really works, without platitudes or esoteric secrets.\n\n**Which real feature or rule of ${art.title} strikes you as the clearest mirror for personal character?**`,
        suggested_topics: [
          `Remind me of one key mechanic of ${art.title}`,
          `Let me propose a symbolic connection`
        ]
      };
    case 'mastery':
      return {
        reply: `${header}\n\nIn this final unit, we put **${art.title}** to work on a realistic modern scenario and explore how it connects with at least one other Liberal Art — reasoning through both together.\n\n**Shall we begin with your modern scenario?**`,
        suggested_topics: [
          `Yes, present the modern scenario`,
          `Quickly list the other six Liberal Arts first`
        ]
      };
    default:
      return {
        reply: `${header}\n\nWelcome to your lesson on **${art.title}** (${stage.title}). **Are you ready to begin?**`,
        suggested_topics: [`Yes, let's begin`, `Give me a one-sentence overview`]
      };
  }
}

export function computeLiberalArtsSummary(progressMap = {}, graduateProfile = null) {
  let completedUnits = 0;
  let completedArts = 0;
  const completedSectionsMap = graduateProfile?.completed_sections || {};

  const arts = LIBERAL_ARTS.map(art => {
    const stages = LIBERAL_ARTS_STAGES.map(stage => {
      const lessonKey = getLiberalArtsLessonKey(art.key, stage.key);
      const entry = progressMap[lessonKey] || null;
      const completed = Boolean(entry?.completed);
      const unitCurriculum = getUnitCurriculum(art.key, stage.key);
      const sections = unitCurriculum?.sections || [];
      const completedSectionCodes = sections
        .map(s => s.code)
        .filter(code => Boolean(completedSectionsMap[code]));

      return {
        ...stage,
        lessonKey,
        unitCode: unitCurriculum?.unitCode || `${art.code}-U${stage.stageNumber}`,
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

    const completedCount = stages.reduce((sum, s) => sum + (s.completed ? 1 : 0), 0);
    const totalCount = LIBERAL_ARTS_STAGES.length;
    const isComplete = completedCount === totalCount;
    const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    completedUnits += completedCount;
    if (isComplete) completedArts += 1;

    return {
      ...art,
      stages,
      completedCount,
      totalCount,
      isComplete,
      percent
    };
  });

  const totalArts = LIBERAL_ARTS.length;
  const percent = LIBERAL_ARTS_TOTAL_UNITS > 0
    ? Math.round((completedUnits / LIBERAL_ARTS_TOTAL_UNITS) * 100)
    : 0;

  return {
    arts,
    summary: {
      completedUnits,
      totalUnits: LIBERAL_ARTS_TOTAL_UNITS,
      completedArts,
      totalArts,
      percent
    }
  };
}
