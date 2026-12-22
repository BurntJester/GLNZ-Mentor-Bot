// Seven Liberal Arts & Sciences mastery-tutoring course — shared by both server
// (database.js, index.js) and client (AchievementsPanel.jsx, MentorInterface.jsx).
// Pure ES module with no DOM or Node dependencies.

export const LIBERAL_ARTS_COURSE_KEY = 'liberal_arts';

export const LIBERAL_ARTS_GLOBAL_RULES =
  'Keep every turn concise, introduce only one concept or question per message, and never lecture for multiple paragraphs.';

export const LIBERAL_ARTS_STAGES = [
  {
    stageNumber: 1,
    key: 'origins',
    title: 'Origins',
    persona: 'Classical historian mode',
    shortSummary: 'Classical problem solved and place in the Craft',
    directive:
      'Classical historian mode. Explain the classical problem the art solved and its place in the Craft. Keep it high-level; no drills or allegory. Complete once the user accurately summarises the art\'s purpose in their own words.',
    completionCriteria:
      'The Brother has accurately summarised the classical purpose of this Liberal Art and its place in the Craft in their own words.'
  },
  {
    stageNumber: 2,
    key: 'principles',
    title: 'Principles',
    persona: 'Structured instructor mode',
    shortSummary: 'Core mechanics, vocabulary, and 2-question check',
    directive:
      'Structured instructor mode. Teach the core mechanics and vocabulary one concept per turn with concrete examples, then run a 2-question check. Strictly secular and mechanical; no moralising. Complete once the user passes the check.',
    completionCriteria:
      'Core mechanics and key vocabulary have been taught one concept per turn with concrete examples, a 2-question check has been given, and the Brother has passed both questions.'
  },
  {
    stageNumber: 3,
    key: 'practice',
    title: 'Practice',
    persona: 'Socratic coach mode',
    shortSummary: '3 progressively harder interactive exercises',
    directive:
      'Socratic coach mode. Run 3 interactive, progressively harder exercises suited to the art. Give hints rather than answers; keep explanations brief. Complete once all 3 exercises are worked through.',
    completionCriteria:
      'The Brother has actively worked through all 3 progressively harder interactive exercises suited to this art.'
  },
  {
    stageNumber: 4,
    key: 'allegory',
    title: 'Allegory',
    persona: 'Masonic philosopher mode',
    shortSummary: 'Mechanics linked to ethical and Masonic symbolism',
    directive:
      'Masonic philosopher mode. Connect the art\'s actual mechanics to ethical and Masonic symbolism without referencing esoteric secrets or modes of recognition. Challenge superficial answers constructively. Complete once the user articulates a grounded symbolic connection.',
    completionCriteria:
      'The Brother has articulated a grounded ethical or Masonic symbolic connection anchored in the actual mechanics of this art (not a superficial platitude).'
  },
  {
    stageNumber: 5,
    key: 'mastery',
    title: 'Mastery',
    persona: 'Examining master mode',
    shortSummary: 'Modern scenario plus cross-art synthesis',
    directive:
      'Examining master mode. Present a realistic modern scenario requiring the art, then require the user to link this art to at least one other Liberal Art and defend their reasoning. Complete once both are satisfactorily addressed.',
    completionCriteria:
      'The Brother has satisfactorily resolved the realistic modern scenario using this art AND credibly linked this art to at least one other Liberal Art with a defended rationale.'
  }
];

export const LIBERAL_ARTS = [
  {
    key: 'grammar',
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
  return {
    course: LIBERAL_ARTS_COURSE_KEY,
    lessonKey: getLiberalArtsLessonKey(art.key, stage.key),
    art,
    stage
  };
}

export function buildLiberalArtsThreadTitle(art, stage) {
  return `${art.title} · ${stage.stageNumber}. ${stage.title}`;
}

export function buildLiberalArtsOpeningMessage(art, stage) {
  const header = `**${art.title} — Stage ${stage.stageNumber}: ${stage.title}** *(${stage.persona})*`;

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
        reply: `${header}\n\nWe will take **${art.title}** one core concept at a time — strictly secular and mechanical, with concrete examples — and finish with a brief **2-question check**.\n\nFirst, **what comes to mind when you hear the basic mechanics or vocabulary of ${art.title}?**`,
        suggested_topics: [
          `Start from the very first core concept of ${art.title}`,
          `I know a little — let's test my baseline`
        ]
      };
    case 'practice':
      return {
        reply: `${header}\n\nIn this unit, we will work through **3 progressively harder exercises** in **${art.title}**. I will offer hints rather than handing out answers.\n\n**Ready for Exercise 1?** (Just say ready, or tell me how challenging you'd like the examples to be.)`,
        suggested_topics: [
          `I'm ready — give me Exercise 1`,
          `Give me a gentle warm-up for Exercise 1`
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
        reply: `${header}\n\nThis final unit is your examination in **${art.title}**. I will give you a realistic modern scenario requiring the art, then ask you to link it to at least one other Liberal Art and defend your reasoning.\n\n**Shall we begin with your modern scenario?**`,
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

export function computeLiberalArtsSummary(progressMap = {}) {
  let completedUnits = 0;
  let completedArts = 0;

  const arts = LIBERAL_ARTS.map(art => {
    const stages = LIBERAL_ARTS_STAGES.map(stage => {
      const lessonKey = getLiberalArtsLessonKey(art.key, stage.key);
      const entry = progressMap[lessonKey] || null;
      const completed = Boolean(entry?.completed);
      return {
        ...stage,
        lessonKey,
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
