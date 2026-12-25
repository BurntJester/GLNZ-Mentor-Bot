// The Three Degrees Curriculum, Lesson Plans & Graduate Outcomes.
// Pure ES module shared by server (database.js, index.js) and client (AchievementsPanel.jsx).
//
// Canonical ID Code Scheme:
// - Degree:  TD-XX          (e.g. TD-EA, TD-FC, TD-MM)
// - Unit:    TD-XX-U#       (e.g. TD-EA-U1)
// - Section: TD-XX-U#-S#    (e.g. TD-EA-U1-S1)

export const THREE_DEGREES_CODES = {
  ea: 'TD-EA',
  fc: 'TD-FC',
  mm: 'TD-MM'
};

export const THREE_DEGREES_UNIT_ORDER = [
  'context_ceremony',
  'tools_regalia',
  'tracing_board_allegory',
  'charges_ethics',
  'lodge_life_duties'
];

const RAW_CURRICULUM = {
  ea: {
    context_ceremony: {
      unitNumber: 1,
      sections: [
        'Operative roots versus speculative Craft: the historical transition from medieval apprentices bound to learn stonework under a Master to speculative Entered Apprentices entering a structured moral and philosophical fraternity.',
        'Symbolic arc of Initiation: approaching in humility and trust, moving symbolically from darkness into light, and entering a voluntary moral commitment rather than a coerced oath.',
        'The Three Great Lights (Volume of the Sacred Law, Square, and Compasses) and the Three Lesser Lights (Sun, Moon, and Master of the Lodge) as the moral and administrative foundation of a regular Lodge.',
        'The boundary of secrecy: distinguishing esoteric modes of recognition (kept strictly within the tiled Lodge) from the public history, ethics, and allegorical meaning of the degree.'
      ],
      graduateOutcome:
        'Explains the shift from operative apprenticeship to speculative Craft Masonry, articulates the symbolic meaning of moving from darkness to light and taking a voluntary commitment, identifies the Three Great Lights and Three Lesser Lights accurately, and draws a clear line between restricted modes of recognition and open Masonic philosophy.'
    },
    tools_regalia: {
      unitNumber: 2,
      sections: [
        'The Entered Apprentice Apron: the distinguishing badge of a Mason, symbolising innocence, integrity of conduct, and the bond of friendship across social rank.',
        'The North-East Corner Charge: standing symbolically as the foundation stone of the moral edifice and establishing the practical duty of charity and relief towards those in genuine distress.',
        'The 24-inch Gauge (deliberate stewardship of daily time across labour, service, refreshment, and rest) and the Common Gavel (removing rough habits, temper, and moral superfluities).',
        'The Chisel (representing education, perseverance, and steady self-refinement) and how all three First Degree working tools operate together to transform the Rough Ashlar towards the Perfect Ashlar.'
      ],
      graduateOutcome:
        'Explains the symbolic meaning of the Entered Apprentice Apron and the North-East Corner Charge, distinguishes the individual lessons of the 24-inch Gauge, Common Gavel, and Chisel, and explains how they work together to refine personal character.'
    },
    tracing_board_allegory: {
      unitNumber: 3,
      sections: [
        'Symbolic orientation and support of the Lodge: East to West and North to South as emblems of universality, supported by the three great pillars of Wisdom (to contrive), Strength (to support), and Beauty (to adorn).',
        "Jacob's Ladder and its three principal rounds (Faith, Hope, and Charity) as a framework for moral aspiration, trust, and active benevolence.",
        'The Mosaic Pavement (the chequered reality of prosperity and adversity in human life), the Indented or Tessellated Border (the care and community surrounding us), and the Blazing Star (guiding conscience and light).',
        'The Rough Ashlar, Perfect Ashlar, and Point within a Circle as complementary emblems of raw human potential, disciplined character, and living within clear moral boundaries.'
      ],
      graduateOutcome:
        "Interprets the core emblems of the First Degree Tracing Board (Lodge orientation, Wisdom/Strength/Beauty, Jacob's Ladder, Mosaic Pavement, Indented Border, Blazing Star, Ashlars, and Point within a Circle) as coherent guides to personal conduct rather than disconnected trivia."
    },
    charges_ethics: {
      unitNumber: 4,
      sections: [
        "The three great duties in the Charge after Initiation: duty to the Supreme Being (reverence and humility), to one's neighbour (acting on the square and dealing fairly), and to oneself (temperance and self-mastery).",
        'The three Grand Principles of Craft Masonry (Brotherly Love, Relief, and Truth) practised as concrete daily habits rather than abstract mottos.',
        'Civil allegiance and the Antient Charges: obeying lawful authority, keeping partisan politics and sectarian religious disputes outside the Lodge door, and maintaining good repute in the wider community.',
        'Silence, prudence, and circumspection: explaining Freemasonry honestly and plainly to family, friends, and colleagues while maintaining Lodge confidentiality and fraternal discretion.'
      ],
      graduateOutcome:
        'Articulates the three great duties from the Charge after Initiation, applies Brotherly Love, Relief, and Truth to realistic daily situations, explains why politics and sectarian religion are excluded from Lodge meetings, and formulates a clear, honest, obligation-safe explanation of Freemasonry for a non-Mason.'
    },
    lodge_life_duties: {
      unitNumber: 5,
      sections: [
        'GLNZ Lodge layout and core officer functions (Worshipful Master, Senior and Junior Wardens, Deacons, Inner Guard, and Tyler), showing how stations exist to maintain order and harmony rather than personal status.',
        'Essential Lodge etiquette and floor protocol: punctuality, appropriate dress, addressing the Chair, saluting properly, and refraining from private debate across the Lodge room.',
        'Standing, rights, and limits of an Entered Apprentice under the GLNZ Book of Constitution and Lodge By-laws (attending First Degree workings, learning Craft customs, and understanding why voting and office-bearing come later).',
        'Engaging actively with a Lodge Mentor, studying the First Degree questions for genuine comprehension rather than mechanical recital, and preparing meaningfully for Passing.'
      ],
      graduateOutcome:
        'Identifies the key officers and etiquette expectations of a GLNZ Lodge, accurately states the standing and limits of an Entered Apprentice under the Book of Constitution and Lodge By-laws, and demonstrates how to engage proactively with a Mentor in preparation for Passing.'
    }
  },
  fc: {
    context_ceremony: {
      unitNumber: 1,
      sections: [
        'Operative journeymen versus speculative Fellow Crafts: the historical craftsman who had proved basic competence, earned wages, and travelled to refine his skill under different masters.',
        'The Fellow Craft degree as a discrete stage of maturity: shifting from moral foundation (youth) to the active study of the hidden mysteries of nature and science (manhood).',
        'The symbolic progression of Passing: moving from the initial reception of light towards disciplined intellectual inquiry, self-testing, and earned advancement.',
        'Necessary sequence of the degrees: why moral grounding (Entered Apprentice) must precede intellectual expansion (Fellow Craft) so knowledge serves wisdom and restraint rather than vanity.'
      ],
      graduateOutcome:
        'Explains the historical journeyman background of the Fellow Craft, articulates why the Second Degree shifts focus from basic moral foundation to disciplined intellectual inquiry, and explains why moral character must underpin the pursuit of knowledge.'
    },
    tools_regalia: {
      unitNumber: 2,
      sections: [
        'The Fellow Craft Apron: what the visual change in regalia signifies regarding earned responsibility, active labour, and progression within the Craft.',
        'The Square as the emblem of morality: testing actions and decisions against a consistent, objective standard of fairness rather than shifting convenience.',
        'The Level as the emblem of equality: recognising shared human worth and equal standing before moral law, independent of external rank, wealth, or title.',
        "The Plumb Rule as the emblem of justness and uprightness: walking uprightly in one's station and resisting bias, favouritism, or compromise under pressure."
      ],
      graduateOutcome:
        'Explains what the Fellow Craft Apron signifies about active labour and standing, and applies the Square (morality), Level (equality), and Plumb Rule (uprightness) accurately to concrete ethical dilemmas without collapsing them into vague synonyms.'
    },
    tracing_board_allegory: {
      unitNumber: 3,
      sections: [
        "The two great Pillars at the entrance of King Solomon's Temple as symbols of strength, stability, and establishment guarding the passage into deeper instruction.",
        'The Winding Staircase (ascending in groups of three, five, and seven steps): representing Lodge governance, the Five Orders of Architecture and Five Human Senses, and the Seven Liberal Arts and Sciences.',
        "The Middle Chamber and the Fellow Craft's wages (Corn, Wine, and Oil, alongside the emblem of Plenty): symbolising nourishment, refreshment, joy, and the intangible rewards of honest effort.",
        'The central emblem of Geometry and the Grand Geometrician of the Universe: recognising rational order, proportion, and lawfulness across both physical nature and ethical conduct.'
      ],
      graduateOutcome:
        'Explains the interconnected symbolism of the Second Degree Tracing Board, covering the Porchway Pillars, the 3-5-7 progression of the Winding Staircase, the Middle Chamber and Fellow Craft wages (Corn, Wine, Oil, and Plenty), and Geometry as an emblem of cosmic and moral order.'
    },
    charges_ethics: {
      unitNumber: 4,
      sections: [
        'The intellectual duty of the Fellow Craft: cultivating disciplined curiosity, critical reasoning, and ongoing study rather than treating initiation as finished knowledge.',
        'Applying the Second Degree tools to everyday and workplace life: practising commercial fairness (Square), respectful impartiality across hierarchies (Level), and ethical consistency under pressure (Plumb Rule).',
        'Balancing fraternal equality with genuine merit: respecting earned competence and Lodge office while rejecting both snobbery and sycophancy.',
        'Guarding against unexamined belief: applying observation and clear reasoning to separate verifiable truth from rumour, prejudice, or hasty consensus.'
      ],
      graduateOutcome:
        "Articulates the Fellow Craft's responsibility for lifelong learning and critical discernment, applies fairness, equality, and uprightness to realistic workplace or civic tensions, and explains how merit and fraternal equality coexist cleanly."
    },
    lodge_life_duties: {
      unitNumber: 5,
      sections: [
        "Active participation in First and Second Degree workings in a GLNZ Lodge, including understanding how attentive support on the floor elevates a candidate's experience.",
        'Informal leadership by example: welcoming visitors, supporting Entered Apprentices in the refectory and Lodge room, and contributing constructively to Lodge harmony.',
        "Visiting other Lodges as a Fellow Craft under GLNZ practice: proper vouching or accompaniment, observing variations in ritual respectfully, and representing one's mother Lodge well.",
        'Constitutional expectations for advancement under the GLNZ Book of Constitution and preparing thoughtfully for the reflective themes and responsibilities of the Third Degree.'
      ],
      graduateOutcome:
        'Explains how a Fellow Craft contributes constructively to First and Second Degree workings, supports Entered Apprentices informally, follows GLNZ visiting etiquette properly, and prepares meaningfully for advancement to the Third Degree.'
    }
  },
  mm: {
    context_ceremony: {
      unitNumber: 1,
      sections: [
        'Historical emergence of the Third Degree: its development in early 18th-century speculative Masonry and its role as the summit of Craft Freemasonry.',
        'The thematic shift of Raising: moving from moral foundation (Entered Apprentice) and active inquiry (Fellow Craft) to maturity, confronting human mortality, and enduring steadiness of character.',
        'The symbolic arc of the ceremony (treated strictly as moral allegory without referencing modes of recognition): facing trial, confronting loss, and rising to renewed ethical purpose.',
        'Craft completion and further horizons under the GLNZ Book of Constitution: understanding that the Third Degree completes Craft Masonry while the Holy Royal Arch is recognised in New Zealand as its traditional completion.'
      ],
      graduateOutcome:
        'Places the Third Degree accurately in Craft history and progression, explains its thematic focus on maturity and mortality without encroaching on restricted ritual secrets, and accurately distinguishes the completion of Craft Masonry from the recognised place of the Holy Royal Arch in New Zealand.'
    },
    tools_regalia: {
      unitNumber: 2,
      sections: [
        'The Master Mason Apron: signifying full membership, mutual accountability, and shared stewardship for the continuity of the Craft.',
        'The Skirret: drawing out the straight and undeviating line of conduct grounded in sound principles so daily choices do not drift into expedience.',
        'The Pencil: reminding the Master Mason that words and actions are observed, remembered, and leave lasting effects on brethren, family, and the wider community.',
        'The Compasses: setting deliberate boundaries around passions and desires, and exercising balanced, impartial moral judgement between right and wrong.'
      ],
      graduateOutcome:
        'Explains the responsibility signified by the Master Mason Apron, distinguishes the exact roles of the Skirret, Pencil, and Compasses, and applies all three to realistic questions of personal accountability and moral restraint.'
    },
    tracing_board_allegory: {
      unitNumber: 3,
      sections: [
        'The Hiramic Allegory as moral philosophy: steadfast fidelity to trust and duty under severe pressure, choosing integrity over convenient compromise.',
        'The three antagonists of the allegory read symbolically as internal vices (such as ignorance, fanaticism, and greed or ambition) that corrupt personal character and fracture fraternity.',
        'Loss, substitution, and the lifelong pursuit of truth: why the allegory concludes with a substituted state rather than final possession, cultivating intellectual humility and continual self-examination.',
        "The Third Degree Tracing Board, emblems of mortality, the Sprig of Acacia (enduring spiritual legacy and hope beyond physical life), and the ornaments of a Master's Lodge (Porch, Dormer, and Square Pavement)."
      ],
      graduateOutcome:
        "Interprets the Hiramic Allegory as a lesson in fidelity under trial and conquering internal vices, explains why the substituted state points to humility and lifelong inquiry, and connects the emblems of mortality, the Sprig of Acacia, and the Master's Lodge ornaments into a unified moral reading."
    },
    charges_ethics: {
      unitNumber: 4,
      sections: [
        'Purposeful contemplation of mortality: treating awareness of finite time not as morbidity, but as quiet urgency to keep promises, mend rifts, and live usefully.',
        "Fidelity, discretion, and moral courage: honouring fraternal confidences, defending a brother's character fairly in his absence, and offering candid, respectful counsel in private when a brother errs.",
        'Practical benevolence towards distressed brethren and their dependants: offering timely, discreet support that preserves dignity rather than seeking public credit.',
        'Stewardship of Lodge harmony: placing the long-term health and reputation of the Lodge ahead of personal ego, factionalism, or rigid territoriality.'
      ],
      graduateOutcome:
        'Articulates how contemplating mortality sharpens ethical urgency, applies fidelity, discretion, and candid private counsel to a realistic fraternal dilemma, and explains practical, dignified stewardship of benevolence and Lodge harmony.'
    },
    lodge_life_duties: {
      unitNumber: 5,
      sections: [
        'Full rights and responsibilities of a Master Mason under the GLNZ Book of Constitution: full voting rights, proposing and seconding candidates responsibly (including candid vetting), and eligibility for Lodge office.',
        'Mentoring newer brethren under Freemasons New Zealand practice: acting as an approachable guide for Entered Apprentices and Fellow Crafts through conversation, hospitality, and steady example.',
        'Lodge governance and administration: understanding the duties of the Master, Wardens, Secretary, Treasurer, Almoner, and Lodge Committee, alongside how a Lodge interacts with Grand Lodge and the Board of General Purposes.',
        'Travelling and continuing Masonic education: using a Grand Lodge Certificate when visiting regular Lodges domestically or overseas, and understanding pathways for further light (such as research lodges, Grand Lodge service, and recognised appendant orders).'
      ],
      graduateOutcome:
        "Accurately outlines a Master Mason's full constitutional rights and responsibilities under the GLNZ Book of Constitution (voting, responsible proposing and vetting, office eligibility, and Grand Lodge Certificate travel), explains how to mentor newer brethren effectively, and maps key Lodge administrative roles alongside pathways for continuing Masonic education."
    }
  }
};

export const THREE_DEGREES_CURRICULUM = {};
export const THREE_DEGREES_BY_CODE = {};
export const THREE_DEGREES_UNITS_BY_CODE = {};
export const THREE_DEGREES_SECTIONS_BY_CODE = {};

for (const [degreeKey, degreeUnits] of Object.entries(RAW_CURRICULUM)) {
  const degreeCode = THREE_DEGREES_CODES[degreeKey];
  THREE_DEGREES_BY_CODE[degreeCode] = degreeKey;
  THREE_DEGREES_CURRICULUM[degreeKey] = {};

  for (const unitKey of THREE_DEGREES_UNIT_ORDER) {
    const rawUnit = degreeUnits[unitKey];
    if (!rawUnit) continue;
    const unitCode = `${degreeCode}-U${rawUnit.unitNumber}`;
    const sections = rawUnit.sections.map((text, idx) => {
      const code = `${unitCode}-S${idx + 1}`;
      const sectionObj = {
        code,
        sectionNumber: idx + 1,
        degreeKey,
        degreeCode,
        unitKey,
        unitNumber: rawUnit.unitNumber,
        unitCode,
        text
      };
      THREE_DEGREES_SECTIONS_BY_CODE[code] = sectionObj;
      return sectionObj;
    });

    const unitObj = {
      unitCode,
      degreeKey,
      degreeCode,
      unitKey,
      unitNumber: rawUnit.unitNumber,
      sections,
      graduateOutcome: rawUnit.graduateOutcome
    };

    THREE_DEGREES_CURRICULUM[degreeKey][unitKey] = unitObj;
    THREE_DEGREES_UNITS_BY_CODE[unitCode] = unitObj;
  }
}

export function getThreeDegreesUnitCurriculum(degreeKey, unitKey) {
  return THREE_DEGREES_CURRICULUM[degreeKey]?.[unitKey] || null;
}

export const THREE_DEGREES_TOTAL_SECTIONS = Object.keys(THREE_DEGREES_SECTIONS_BY_CODE).length;
export const THREE_DEGREES_TOTAL_UNITS = Object.keys(THREE_DEGREES_UNITS_BY_CODE).length;
