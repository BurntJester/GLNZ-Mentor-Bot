// Official GLNZ Masonic Passport structure — shared by both server (database.js, index.js)
// and client (AchievementsPanel.jsx). Pure ES module with no DOM or Node dependencies.

export const PASSPORT_META_INFO = {
  title: 'Masonic Passport',
  subtitle: 'This is your personal record of your Masonic development.',
  aim: 'To assist you with gaining a solid foundation of knowledge to offer you the best opportunity to fully understand Freemasonry and what it can offer you.'
};

export const PASSPORT_SECTIONS = [
  {
    key: 'entered_apprentice',
    title: 'Entered Apprentice',
    shortLabel: 'EA',
    degreeDateField: 'initiated_date',
    degreeDateLabel: 'Initiated',
    subtitle: 'First Degree development milestones',
    achievementKey: 'passport_entered_apprentice',
    achievementTitle: 'Entered Apprentice Passport',
    achievementDescription: 'Completed all Entered Apprentice activities in the GLNZ Masonic Passport.',
    items: [
      {
        key: 'ea_masonica',
        label: 'Become connected on Masonica and have it explained to you'
      },
      {
        key: 'ea_craftsmans_chisel',
        label: 'Introduced to the Education opportunity offered in The Craftsman\u2019s Chisel accessed through Masonica'
      },
      {
        key: 'ea_discuss_initiation',
        label: 'Discuss the Initiation Ceremony and its meaning'
      },
      {
        key: 'ea_observe_first_degree',
        label: 'Observe another First Degree'
      },
      {
        key: 'ea_explain_test_questions',
        label: 'Introduce and Explain the First Degree Test Questions',
        detail: 'Using the \u2018Explanation of the Test Question for the First Degree\u2019 in The Craftsman\u2019s Chisel'
      },
      {
        key: 'ea_rehearse_test_questions',
        label: 'Rehearse the Test Questions with your Mentor'
      },
      {
        key: 'ea_lodge_history_etiquette',
        label: 'Discuss your Lodge\u2019s history, traditions, customs, Masonic culture and etiquette'
      },
      {
        key: 'ea_second_degree_rehearsal',
        label: 'Attend the Second Degree rehearsal to answer Test Questions'
      },
      {
        key: 'ea_installation_eaf',
        label: 'Attend an Installation as an EAF'
      },
      {
        key: 'ea_visit_lodge_mentor',
        label: 'Visit another Lodge\u2019s meeting with Mentor'
      },
      {
        key: 'ea_regional_coordinator_nymg',
        label: 'Connect with the Regional Coordinator for the New and Young Masons Group'
      }
    ]
  },
  {
    key: 'fellow_craft',
    title: 'Fellow Craft',
    shortLabel: 'FC',
    degreeDateField: 'passed_date',
    degreeDateLabel: 'Passed',
    subtitle: 'Second Degree development milestones',
    achievementKey: 'passport_fellow_craft',
    achievementTitle: 'Fellow Craft Passport',
    achievementDescription: 'Completed all Fellow Craft activities in the GLNZ Masonic Passport.',
    items: [
      {
        key: 'fc_discuss_ceremony',
        label: 'Discuss the Fellow Craft Ceremony and its meaning'
      },
      {
        key: 'fc_observe_second_degree',
        label: 'Observe another Second Degree'
      },
      {
        key: 'fc_explain_test_questions',
        label: 'Introduce and Explain the Second Degree Test Questions',
        detail: 'Using the \u2018Explanation of the Test Question for the Second Degree\u2019 in The Craftsman\u2019s Chisel'
      },
      {
        key: 'fc_rehearse_test_questions',
        label: 'Rehearse the Test Questions with Mentor'
      },
      {
        key: 'fc_third_degree_rehearsal',
        label: 'Attend the Third Degree rehearsal to answer Test Questions'
      },
      {
        key: 'fc_installation_fcfm',
        label: 'Attend an Installation as an FCFM'
      },
      {
        key: 'fc_short_charge',
        label: 'Present a short Charge during a live degree, e.g. Let Me Add / Charter Charge'
      }
    ]
  },
  {
    key: 'master_mason',
    title: 'Master Mason',
    shortLabel: 'MM',
    degreeDateField: 'raised_date',
    degreeDateLabel: 'Raised',
    subtitle: 'Third Degree development milestones',
    achievementKey: 'passport_master_mason',
    achievementTitle: 'Master Mason Passport',
    achievementDescription: 'Completed all Master Mason activities in the GLNZ Masonic Passport.',
    items: [
      {
        key: 'mm_discuss_ceremony',
        label: 'Discuss the Master Mason Ceremony and its meaning'
      },
      {
        key: 'mm_observe_third_degree',
        label: 'Observe another Third Degree'
      },
      {
        key: 'mm_explain_test_questions',
        label: 'Introduce and Explain the Test Questions'
      },
      {
        key: 'mm_rehearse_test_questions',
        label: 'Rehearse the Test Questions with Mentor'
      },
      {
        key: 'mm_installation_mm',
        label: 'Attend an Installation as a MM'
      },
      {
        key: 'mm_progressing_options',
        label: 'Discuss the options for progressing as a Master Mason, e.g. deliver charges and/or taking office'
      },
      {
        key: 'mm_standing_committee',
        label: 'Attend the Standing Committee meeting'
      },
      {
        key: 'mm_short_charge',
        label: 'Present a short Charge during a live degree, e.g. Charter Charge'
      },
      {
        key: 'mm_research_lodge',
        label: 'Attend the meeting of a Research Lodge'
      }
    ]
  },
  {
    key: 'further_activities',
    title: 'Further Activities',
    shortLabel: 'Further',
    degreeDateField: null,
    degreeDateLabel: null,
    subtitle: 'Through your Masonic career',
    achievementKey: 'passport_further_activities',
    achievementTitle: 'Further Masonic Studies',
    achievementDescription: 'Completed all Further Activities in the GLNZ Masonic Passport.',
    items: [
      {
        key: 'fa_lodge_layout_symbols',
        label: 'Explain the layout within the Lodge and the symbols found therein'
      },
      {
        key: 'fa_junior_officers',
        label: 'Explain the responsibility of the Junior Officers of the Lodge'
      },
      {
        key: 'fa_senior_officers',
        label: 'Explain the responsibility of the Senior Officers of the Lodge'
      },
      {
        key: 'fa_offices_plan',
        label: 'Develop a plan for progressing through the Offices of the Lodge, if you wish to take this opportunity'
      },
      {
        key: 'fa_masonic_education',
        label: 'Attend a Masonic Education meeting'
      },
      {
        key: 'fa_grand_lodge_officers',
        label: 'Explain Grand Lodge, the Officers of Grand Lodge, their responsibility and regalia'
      },
      {
        key: 'fa_history_freemasonry',
        label: 'Start learning about the history of Freemasonry'
      },
      {
        key: 'fa_other_orders',
        label: 'Introduce the opportunity of the Other Orders in Freemasonry'
      }
    ]
  }
];

export const PASSPORT_SECTIONS_BY_KEY = Object.fromEntries(
  PASSPORT_SECTIONS.map(section => [section.key, section])
);

export const PASSPORT_ITEMS_BY_KEY = Object.fromEntries(
  PASSPORT_SECTIONS.flatMap(section =>
    section.items.map(item => [
      item.key,
      { ...item, sectionKey: section.key }
    ])
  )
);

export const PASSPORT_TOTAL_ITEMS = PASSPORT_SECTIONS.reduce(
  (sum, section) => sum + section.items.length,
  0
);

export function computePassportSectionsSummary(progressMap = {}) {
  let completedItems = 0;
  let completedSections = 0;

  const sections = PASSPORT_SECTIONS.map(section => {
    const totalCount = section.items.length;
    const completedCount = section.items.reduce(
      (count, item) => count + (progressMap[item.key]?.completed ? 1 : 0),
      0
    );
    const isComplete = totalCount > 0 && completedCount === totalCount;
    const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    completedItems += completedCount;
    if (isComplete) completedSections += 1;

    return {
      key: section.key,
      title: section.title,
      shortLabel: section.shortLabel,
      degreeDateField: section.degreeDateField,
      degreeDateLabel: section.degreeDateLabel,
      subtitle: section.subtitle,
      achievementKey: section.achievementKey,
      achievementTitle: section.achievementTitle,
      achievementDescription: section.achievementDescription,
      completedCount,
      totalCount,
      isComplete,
      percent
    };
  });

  const totalSections = PASSPORT_SECTIONS.length;
  const overallPercent = PASSPORT_TOTAL_ITEMS > 0
    ? Math.round((completedItems / PASSPORT_TOTAL_ITEMS) * 100)
    : 0;

  return {
    sections,
    summary: {
      completedItems,
      totalItems: PASSPORT_TOTAL_ITEMS,
      completedSections,
      totalSections,
      percent: overallPercent
    }
  };
}
