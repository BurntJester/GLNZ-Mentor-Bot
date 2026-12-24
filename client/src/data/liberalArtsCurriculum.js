// Seven Liberal Arts & Sciences Curriculum, Lesson Plans & Graduate Outcomes.
// Pure ES module shared by server (database.js, index.js) and client (AchievementsPanel.jsx).
//
// Canonical ID Code Scheme:
// - Art:     LA-XXX         (e.g. LA-GRM)
// - Unit:    LA-XXX-U#      (e.g. LA-GRM-U1)
// - Section: LA-XXX-U#-S#   (e.g. LA-GRM-U1-S1)

export const LIBERAL_ARTS_ART_CODES = {
  grammar: 'LA-GRM',
  rhetoric: 'LA-RHT',
  logic: 'LA-LOG',
  arithmetic: 'LA-ARI',
  geometry: 'LA-GEO',
  music: 'LA-MUS',
  astronomy: 'LA-AST'
};

const RAW_CURRICULUM = {
  grammar: {
    origins: {
      stageNumber: 1,
      sections: [
        'Orality versus literacy: why spoken traditions drift over generations and why standardised writing was necessary to preserve law, philosophy, and historical records accurately.',
        'The Alexandrian philologists (such as Aristarchus of Samothrace) and Dionysius Thrax (Techne Grammatike, c. 100 BCE), who systematised parts of speech to preserve classical Greek texts.',
        'Roman educational codification: Aelius Donatus (Ars Minor and Ars Major) and Priscian (Institutiones Grammaticae), which formed the medieval curriculum standard.',
        'The classical twofold definition of grammatica: the science of speaking and writing correctly (recte loquendi scientia) and the disciplined interpretation of texts (poetarum enarratio).',
        "Grammar's position as the first art of the Trivium: fixing exact terms and sentence boundaries so that Logic can test truth and Rhetoric can persuade honestly."
      ],
      graduateOutcome:
        'Explains in their own words why spoken language requires standardised grammatical rules to preserve meaning across generations, identifies the classical shift from Greek philology to Roman codification, and articulates why Grammar must precede Logic and Rhetoric.'
    },
    principles: {
      stageNumber: 2,
      sections: [
        'Morphology and word structure: free versus bound morphemes, roots and stems, affixes (prefixes and suffixes), inflection (modifying tense, number, case, or degree without changing word class) versus derivation (creating a new word or word class).',
        'Parts of speech and grammatical function: nouns, pronouns, verbs (transitive versus intransitive, tense, aspect, and active versus passive voice), adjectives, adverbs, prepositions, and conjunctions (coordinating versus subordinating).',
        'Syntax and clause architecture: subject-predicate structure, phrases versus clauses, independent versus dependent (subordinate) clauses, and how English relies primarily on word order (subject-verb-object) rather than heavy case inflections to assign grammatical roles.',
        'Semantic precision and ambiguity: denotation (literal referent) versus connotation (associative weight), lexical ambiguity (a single word carrying multiple meanings, such as "sanction" or "charge"), and structural or syntactic ambiguity (a single word sequence permitting two different grammatical parses).',
        'Structural punctuation: how commas, semicolons, colons, and restrictive versus non-restrictive relative clauses ("that" versus "which") govern logical and legal meaning rather than simply indicating pauses for breath.'
      ],
      graduateOutcome:
        'Accurately distinguishes inflection from derivation, identifies clause structure and word-order dependence in English, separates lexical from structural ambiguity, and demonstrates how punctuation or restrictive versus non-restrictive clauses change literal meaning.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Sentence reduction (parsing): stripping a dense, multi-clause, or archaic sentence down to its core subject, main verb, and object to verify what is actually being asserted.',
        'Diagnosing and repairing misplaced modifiers and dangling modifiers by identifying which noun a phrase grammatically attaches to versus what the author intended.',
        'Resolving unclear pronoun antecedents (eliminating vague uses of "it", "they", "which", or "this" across adjacent clauses).',
        'Evaluating voice: converting evasive passive constructions ("mistakes were made") into accountable active voice while recognising legitimate uses of passive voice when the recipient of an action matters more than the actor.',
        'Rewriting a lexically or structurally ambiguous rule, clause, or instruction so that only one literal interpretation remains possible.'
      ],
      graduateOutcome:
        'Reduces a complex or archaic sentence to its core subject-verb-object claim, repairs misplaced modifiers and vague pronoun antecedents, evaluates active versus passive voice accurately, and rewrites an ambiguous rule into a single unambiguous reading while explaining each edit.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'Precision of speech as moral accountability: rejecting equivocation, convenient vagueness, and mental reservation in personal promises.',
        'Shared grammatical standards as the mortar of institutional trust: why constitutions, bylaws, and obligations unite a Lodge only when words retain stable, agreed meanings.',
        'Disciplined reading (lectio) versus casual impression: approaching Masonic ritual, charges, and historical documents by examining exact syntax and historical word sense rather than projecting modern assumptions onto archaic phrasing.',
        'Language as operative craft: treating carefully joined clauses like dressed stone where loose phrasing undermines mutual understanding.'
      ],
      graduateOutcome:
        'Articulates how grammatical precision underpins honesty of speech, institutional trust in shared rules and obligations, and disciplined engagement with Masonic texts rather than superficial guesswork.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        'Auditing modern institutional prose (contracts, policy statements, public apologies, and terms of service) for strategic vagueness, nominalisation (hiding actions inside abstract nouns), euphemism, and passive deflection.',
        'Adjusting register and vocabulary for clarity without sacrificing technical accuracy.',
        'Cross-art bridge to Logic: showing how lexical equivocation or unclear clause scope invalidates an argument before formal inference even starts.',
        'Cross-art bridge to Rhetoric: showing how ethical persuasion depends on grammatical honesty rather than disguising weak claims behind ornate or slippery syntax.'
      ],
      graduateOutcome:
        'Audits a real-world institutional statement for euphemism, nominalisation, or passive evasion, and demonstrates clearly how grammatical precision anchors both valid logical inference and honest persuasion.'
    }
  },
  rhetoric: {
    origins: {
      stageNumber: 1,
      sections: [
        'The civic birthplace of Rhetoric in 5th-century BCE Syracuse (Corax and Tisias) and democratic Athens, where citizens argued their own cases in courts and public assemblies.',
        "The philosophical conflict between the Sophists (such as Gorgias and Protagoras, teaching persuasive skill for winning disputes) and Plato's critique (Gorgias, Phaedrus), which warned against flattery detached from truth.",
        "Aristotle's synthesis (Rhetoric): defining rhetoric as the faculty of observing the available means of persuasion in any given case and pairing it with Dialectic as a civic necessity.",
        'Roman civic ideals: Cicero (De Oratore) and Quintilian (Institutio Oratoria), defining the ideal orator as vir bonus dicendi peritus (a good person skilled in speaking).',
        'The Five Canons of Rhetoric as a complete composition framework: Invention (inventio), Arrangement (dispositio), Style (elocutio), Memory (memoria), and Delivery (pronuntiatio).'
      ],
      graduateOutcome:
        "Distinguishes classical civic rhetoric (Aristotle, Cicero, Quintilian) from Sophistic manipulation, explains Plato's core warning against truthless flattery, and outlines how the Five Canons structure persuasive preparation."
    },
    principles: {
      stageNumber: 2,
      sections: [
        "The three Aristotelian appeals: Ethos (credibility, character, and demonstrated goodwill), Pathos (legitimate appeal to the audience's values and emotions), and Logos (structured reasoning and evidence).",
        "Kairos (timeliness, context, and situational fit) and audience analysis (identifying the listener's starting assumptions, constraints, and stakes).",
        'The three branches of oratory: Forensic or Judicial (judging past actions), Deliberative (deciding future policy or course of action), and Epideictic or Ceremonial (affirming or critiquing shared values in the present).',
        'Classical Arrangement (dispositio): Exordium (opening and securing goodwill), Narratio (stating the facts), Partitio (outlining the structure), Confirmatio (presenting arguments), Refutatio (answering counter-arguments), and Peroratio (concluding with clarity).',
        'Stylistic discipline: matching register to audience, favouring concrete examples over hollow abstractions, and using structural figures (antithesis, parallelism, tricolon, and rhetorical questions) to clarify thought rather than merely decorate it.'
      ],
      graduateOutcome:
        'Accurately identifies Ethos, Pathos, Logos, Kairos, and the three branches of oratory in context, explains the purpose of classical Arrangement (especially Refutatio), and shows how imbalance among the appeals weakens a case.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Diagnosing persuasive failure: identifying why a factually accurate proposal fails due to weak Ethos, poor Kairos, or unaddressed audience priorities.',
        'Audience reframing: adapting a single factual proposal for two distinct audiences (for example, a cautious treasurer and an ambitious project committee) by shifting emphasis and framing without altering the underlying facts.',
        "Practising Refutatio via steel-manning: articulating the strongest fair version of an opposing view and answering it directly before restating one's own case.",
        'Editing inflated or overly emotional prose into concise, balanced deliberative speech by calibrating Logos, Ethos, and Pathos.'
      ],
      graduateOutcome:
        'Diagnoses why a factually sound argument fails with a specific audience, reframes one factual proposal fairly for two contrasting audiences without distorting truth, and steel-mans a substantive counter-argument before answering it.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'Persuasion governed by prudence and temperance: using speech to inform, reconcile, and build consensus rather than to dominate, humiliate, or manipulate.',
        'Epideictic speech in the Craft: how Masonic charges, toasts, eulogies, and addresses sustain shared virtues and institutional memory without drifting into empty flattery.',
        'Poise, preparation, and Delivery (pronuntiatio) as fraternal respect: why sloppy preparation diminishes sound content, while disciplined presence honours the listeners.',
        "Attentive listening as the necessary counterpart to Rhetoric: understanding a brother's position accurately before attempting to persuade him."
      ],
      graduateOutcome:
        'Explains how rhetorical discipline, preparation, poised delivery, and attentive listening serve fraternal harmony and ethical leadership rather than vanity or domination.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        'Deconstructing contemporary persuasive media (political speeches, corporate crisis responses, advocacy campaigns, and advertising) to distinguish legitimate framing from emotional manipulation, manufactured urgency (false Kairos), and borrowed Ethos.',
        'Navigating high-stakes disagreement where facts alone do not resolve competing values by uniting candour, fair treatment of counter-arguments, and timely delivery.',
        'Cross-art bridge to Grammar: demonstrating how exact wording and clean syntax prevent rhetorical phrases from collapsing into vague slogans.',
        'Cross-art bridge to Logic: explaining why Rhetoric divorced from Logic becomes sophistry, while Logic divorced from Rhetoric often fails to move people towards sound action.'
      ],
      graduateOutcome:
        'Deconstructs a contemporary persuasive campaign to separate legitimate framing from emotional manipulation or manufactured Kairos, and explains how Rhetoric remains dependent on Grammar for clarity and Logic for integrity.'
    }
  },
  logic: {
    origins: {
      stageNumber: 1,
      sections: [
        'The Socratic method (elenchus): systematic questioning designed to test definitions and expose hidden contradictions in unexamined assumptions.',
        "Aristotle's Organon (particularly Prior Analytics) as the foundation of formal logic, introducing symbolic variables to separate inferential structure from subject matter.",
        'The three classical Laws of Thought: Law of Identity (A is A), Law of Non-Contradiction (a statement cannot be both true and false in the same sense at the same time), and Law of Excluded Middle (a proposition is either true or false).',
        'The Stoic contribution (led by Chrysippus), developing propositional logic (connectives such as if-then, and, or, and not) alongside Aristotelian term and syllogistic logic.',
        "Logic's function within the Trivium: acting as the truth-testing discipline that evaluates whether statements formed by Grammar actually support the claims advanced by Rhetoric."
      ],
      graduateOutcome:
        "Explains how Socratic questioning, Aristotle's formal variables, the three Laws of Thought, and Stoic propositional connectives established objective rules of inference rather than leaving truth to intuition or authority."
    },
    principles: {
      stageNumber: 2,
      sections: [
        'Anatomy of an argument: propositions (truth-apt statements), premises (supporting reasons), conclusions (the claim inferred), and distinguishing genuine arguments from bare assertions, opinions, or causal explanations.',
        'Modes of inference: deduction (certainty-preserving inference from general rules), induction (probabilistic generalisation from observations), and abduction (inference to the best available explanation).',
        'Validity versus soundness in deduction (validity concerns whether the conclusion must follow if the premises are true; soundness requires validity plus factually true premises), alongside strength versus cogency in induction.',
        'Core conditional and categorical forms: Modus Ponens (valid), Modus Tollens (valid), Affirming the Consequent (invalid), Denying the Antecedent (invalid), and the structure of a categorical syllogism (major term, minor term, and middle term).',
        "Essential informal fallacies: Equivocation (shifting a term's meaning mid-argument), Straw Man, False Dichotomy (false dilemma), Ad Hominem, Begging the Question (circular reasoning), Post Hoc (mistaking sequence for causation), and Appeal to Ignorance."
      ],
      graduateOutcome:
        'Distinguishes arguments from assertions or explanations, separates deduction, induction, and abduction, explains accurately how a deductive argument can be valid yet unsound, distinguishes valid from invalid conditional forms (Modus Ponens and Tollens versus Affirming the Consequent and Denying the Antecedent), and correctly defines core informal fallacies.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Argument reconstruction: extracting explicit premises, conclusions, and unstated assumptions (enthymemes) from realistic editorial, workplace, or everyday statements.',
        'Constructing both a valid-but-unsound argument and an invalid argument built from true premises to demonstrate the separation between structure and truth.',
        'Identifying subtle formal errors (such as affirming the consequent) and informal fallacies (such as equivocation, false dichotomy, or post hoc) inside plausible everyday reasoning.',
        'Repairing a flawed argument by specifying the exact premise, qualification, or evidence required to make it sound or cogent.'
      ],
      graduateOutcome:
        'Reconstructs an everyday claim into explicit premises, unstated assumptions, and conclusions, creates a valid-but-unsound example on demand, identifies subtle formal or informal fallacies in realistic scenarios, and specifies what evidence or revised premise would repair the argument.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'Governing passion and bias with reason: recognising confirmation bias and motivated reasoning as internal distortions of fair judgement.',
        'Intellectual humility and the principle of charity: separating rigorous scrutiny of an argument from hostility towards the person presenting it.',
        'Impartial judgement in committees, governance, and disputes: weighing evidence and rules consistently rather than yielding to status, popularity, or hasty consensus.',
        "Truth-seeking over point-scoring: turning logical scrutiny onto one's own assumptions first rather than using fallacy labels as rhetorical weapons."
      ],
      graduateOutcome:
        'Connects formal logical discipline to countering personal confirmation bias, practising intellectual humility through the principle of charity, and exercising impartial judgement in Lodge governance and daily disputes.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        'Reasoning under uncertainty: weighing competing hypotheses (abduction and induction) in complex civic, organisational, or ethical dilemmas where deductive certainty is impossible.',
        'Isolating hidden value premises (the distinction between descriptive "is" claims and normative "ought" claims) in policy and moral disagreements.',
        'Cross-art bridge to Grammar and Rhetoric: stripping away rhetorical ornament and grammatical ambiguity to expose and evaluate bare inferential structure.',
        'Cross-art bridge to Geometry and Arithmetic: showing how formal deduction underpins mathematical proof and how quantitative data supplies reliable premises for inductive reasoning.'
      ],
      graduateOutcome:
        'Evaluates a complex, uncertain real-world disagreement by isolating decisive premises and hidden value ("ought") assumptions, and articulates how Logic bridges verbal precision (Grammar and Rhetoric) with mathematical proof (Geometry and Arithmetic).'
    }
  },
  arithmetic: {
    origins: {
      stageNumber: 1,
      sections: [
        'Practical calculation (logistica) in Mesopotamia, Egypt, and ancient trade (accounting, taxation, grain distribution, and calendars) contrasted with pure number theory (arithmetica) in the Greek tradition.',
        'Pythagorean and Nicomachean (Introduction to Arithmetic) study of number as abstract order: odd versus even, figurate numbers (triangular and square), and numerical ratios.',
        'Evolution of numeral systems: additive systems (such as Roman numerals) versus the Hindu-Arabic positional base-10 system and the breakthrough of zero as both placeholder and number.',
        'Arithmetic\'s foundational place in the Quadrivium: the study of discrete quantity ("number in itself") upon which Geometry, Music, and Astronomy build.'
      ],
      graduateOutcome:
        'Distinguishes everyday commercial calculation (logistica) from pure number theory (arithmetica), explains why positional notation and zero transformed computation, and articulates why discrete number forms the base of the Quadrivium.'
    },
    principles: {
      stageNumber: 2,
      sections: [
        'Number classification and structure: natural numbers, integers, rational versus irrational numbers, prime versus composite numbers, factors, multiples, and the Fundamental Theorem of Arithmetic (unique prime factorisation).',
        'Ratio, proportion, and percentages: expressing comparative quantities (a:b), solving proportional scaling, and distinguishing absolute differences (percentage points) from relative percentage changes.',
        'Growth trajectories: linear growth (constant additive change per interval) versus exponential or compounding growth (constant multiplicative rate per interval), including the practical Rule of 72 for estimating doubling times.',
        'Central tendency and skew: mean, median, and mode, and why heavily skewed distributions cause the arithmetic mean to distort the typical case compared with the median.',
        'Order-of-magnitude estimation (powers of 10 and Fermi estimation) and foundational probability: independent events, expected value, and base rates (why prior frequency governs the real meaning of a positive test or risk statistic).'
      ],
      graduateOutcome:
        'Explains prime factorisation, ratio and proportion, relative versus absolute percentage changes, linear versus compounding growth, mean-versus-median distortion in skewed distributions, and the role of base rates in probability.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Exposing percentage traps: distinguishing a relative risk change (such as a 50% increase) from an absolute change (such as moving from 2% to 3%), and demonstrating why a 20% decrease followed by a 20% increase does not return to the original value.',
        'Performing a rough order-of-magnitude check (Fermi estimation) on an everyday numerical claim to test plausibility without a calculator.',
        'Working through a base-rate scenario (such as screening for a rare condition or event) to recognise and avoid base-rate neglect.',
        'Contrasting linear versus compounding outcomes over extended horizons (such as debt, savings, or operational backlog) and diagnosing mean-versus-median distortion in skewed figures (such as incomes or donations).'
      ],
      graduateOutcome:
        'Catches percentage and compounding traps in realistic scenarios, uses an order-of-magnitude estimate to sanity-check a numerical claim, applies base-rate reasoning accurately to avoid base-rate neglect, and identifies when a mean misrepresents a skewed dataset.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'Honest measure and stewardship: transparent accounting, prudent management of shared treasuries, and equitable sharing of obligations as practical expressions of fraternal integrity.',
        'Unity and multiplicity: how discrete units (individual brethren) compose an ordered whole without erasing individual value or responsibility.',
        'Impartiality and constancy of number: arithmetic does not bend to status, flattery, or wishful thinking, offering a model of objective accountability.',
        'Proportion in conduct: allocating finite time, charity, and energy deliberately rather than reactively.'
      ],
      graduateOutcome:
        'Connects arithmetical exactness and proportion to honest stewardship, transparent accountability, equitable balance between individual unity and group multiplicity, and disciplined allocation of finite resources.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        'Auditing real-world quantitative claims (budgets, polling figures, public risk headlines, investment pitches, and institutional metrics) for base-rate neglect, missing denominators, skewed averages, and compounding blind spots.',
        'Decision-making under risk: pairing expected value with ruin analysis (recognising why a favourable average payoff is irrational if a single loss is catastrophic and unrecoverable).',
        'Cross-art bridge across the Quadrivium: explaining how discrete number (Arithmetic) becomes spatial magnitude (Geometry), temporal ratio (Music), and measurable orbital cycles (Astronomy).',
        'Cross-art bridge to Logic and Rhetoric: identifying how cherry-picked or decontextualised numbers are used to manufacture false Logos and unearned authority.'
      ],
      graduateOutcome:
        'Critiques a real-world quantitative claim for statistical or structural distortion, integrates expected value with catastrophic downside limits in a decision scenario, and explains how Arithmetic underpins Geometry, Music, Astronomy, and quantitative Logic.'
    }
  },
  geometry: {
    origins: {
      stageNumber: 1,
      sections: [
        'Practical land surveying (geo-metria, literally "earth-measurement") in ancient Egypt (re-establishing boundaries after Nile floods with knotted ropes) and Babylonian practical mensuration.',
        "The Greek shift from empirical rules of thumb to deductive demonstration: Thales of Miletus, the Pythagorean school, and Euclid's Elements (c. 300 BCE) establishing axiomatic proof.",
        'Operative masonry in medieval Europe: how master masons designed and laid out arches, cathedrals, and foundations using geometric proportion, compasses, straightedges, plumbs, levels, and squares rather than algebraic blueprints.',
        'Geometry\'s status in the Quadrivium ("number in space") and its central place in Freemasonry as the bridge between operative stoneworking and speculative moral architecture.'
      ],
      graduateOutcome:
        "Traces Geometry's development from empirical land measurement to Euclid's axiomatic-deductive science and medieval operative masonry, and explains why Geometry holds central symbolic status in Freemasonry."
    },
    principles: {
      stageNumber: 2,
      sections: [
        "Axiomatic-deductive structure: definitions, axioms (common notions), postulates (including Euclid's five postulates), and theorems proved deductively from minimal foundations.",
        'Core spatial entities and relations: points, lines, planes, angles (right, acute, obtuse, supplementary), parallelism, and perpendicularity.',
        'Congruence versus similarity: identical shape and size versus identical shape under proportional scaling (preserving angles while scaling side lengths).',
        "Triangles and structural stability: why the triangle is the sole inherently rigid polygon (unlike a four-sided frame, which shears without bracing), the Pythagorean theorem (a² + b² = c², Euclid's 47th Proposition), and integer right triangles such as 3-4-5.",
        'Circles and dimensional scaling: radius, diameter, circumference (π), chords, tangents, and the square-cube law (scaling linear dimensions by factor k multiplies surface area by k² and volume or mass by k³).'
      ],
      graduateOutcome:
        'Explains how axiomatic proofs build certainty from minimal postulates, distinguishes congruence from similarity, explains why triangles provide structural rigidity alongside the Pythagorean theorem, and accurately states the square-cube scaling law.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Laying out or checking a true right angle without a protractor using the 3-4-5 ratio, and proving why comparing the two diagonals verifies a true rectangle rather than a skewed parallelogram.',
        'Applying the square-cube law to structural or physical design (explaining why doubling the height of a stone column or vessel multiplies its weight by eight while multiplying its load-bearing base area by only four).',
        'Reasoning through angular error propagation: illustrating how a small angular error at a foundation compounds linearly into a major structural offset over distance.',
        'Working conceptually through a classic compass-and-straightedge construction (such as bisecting a segment or locating the centre of a circle via the perpendicular bisectors of two chords).'
      ],
      graduateOutcome:
        'Solves conceptual spatial problems without relying on memorised shortcuts, including verifying squareness via 3-4-5 and diagonals, applying the square-cube law to structural limits, and tracing how minor angular errors compound over distance.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'The operative working tools as exact geometric standards applied to character: the Plumb (vertical alignment to an external standard of uprightness), the Level (equality of standing on a shared plane), the Square (testing rightness of conduct at every junction), and the Compasses (setting deliberate boundaries around desires and passions).',
        'The point within a circle: anchoring agency at a clear moral centre while living within due bounds.',
        'Rough ashlar to perfect ashlar: refining character through repeated checking against objective standards rather than self-flattering guesswork.',
        'Structural soundness over ornament: why an out-of-plumb foundation eventually fails regardless of decorative finish.'
      ],
      graduateOutcome:
        'Links specific geometric properties of the Plumb, Level, Square, Compasses, and point-within-a-circle directly to uprightness, equality, moral testing, self-restraint, and structural integrity of character.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        'Applying geometric and scaling principles to non-physical systems: diagnosing organisational scaling limits (analogous to the square-cube law, where coordination overhead grows faster than productive capacity) and constraint-based design.',
        'Using axiomatic scrutiny outside mathematics: testing whether a constitution, institutional policy, or ethical framework rests on consistent first principles or conceals contradictory assumptions.',
        "Cross-art bridge to Logic: explaining how Euclid's deductive proofs shaped the historical benchmark for rigorous logical reasoning.",
        'Cross-art bridge to Arithmetic and Astronomy: showing how numerical ratios express spatial proportion in Geometry and expand into triangulation, orbits, and celestial coordinates in Astronomy.'
      ],
      graduateOutcome:
        'Applies geometric scaling or axiomatic-consistency reasoning to diagnose a non-physical organisational or institutional problem, and explains how Geometry bridges deductive Logic, Arithmetic ratios, and astronomical space.'
    }
  },
  music: {
    origins: {
      stageNumber: 1,
      sections: [
        'The Pythagorean monochord tradition: demonstrating that dividing a vibrating string into simple whole-number ratios generates consonant musical intervals.',
        'Plato (Republic, Timaeus) and Aristotle (Politics) on musical ethos: the classical view that ordered proportion in sound shapes human temperament, discipline, and civic character.',
        'Boethius (De Institutione Musica, 6th century CE) and the threefold hierarchy: musica mundana (cosmic proportion), musica humana (the ordered balance of body, intellect, and emotion within a person), and musica instrumentalis (audible vocal and instrumental sound).',
        'Music\'s role in the Quadrivium as "number in time": the study of ratio and ordered proportion unfolding across duration rather than mere entertainment.'
      ],
      graduateOutcome:
        "Explains the Pythagorean monochord link between string ratios and consonance, outlines Boethius's threefold division (musica mundana, musica humana, musica instrumentalis), and articulates why Music belongs to the mathematical Quadrivium as number in time."
    },
    principles: {
      stageNumber: 2,
      sections: [
        'Acoustic foundations: vibration, pitch as frequency (cycles per second), and the harmonic overtone series (a vibrating string naturally producing integer multiples of its fundamental frequency).',
        'Consonant integer ratios and tuning systems: unison (1:1), octave (2:1), perfect fifth (3:2), and perfect fourth (4:3), plus why the Pythagorean comma (12 stacked fifths slightly exceeding 7 octaves) forced tuning trade-offs between pure just intonation and equal temperament.',
        'Consonance, dissonance, tension, and resolution: how stability (tonic) and instability (dissonance or dominant pull) generate forward motion and cadence (points of partial or complete closure).',
        'Temporal organisation: pulse (beat), metre (recurring groupings of accented and unaccented beats such as duple versus triple time), tempo, and rhythm (varied durations structured over steady metre).',
        'Musical texture: melody (horizontal line through time), harmony (vertical coordination of simultaneous pitches), monophony, homophony, and polyphony or counterpoint (independent lines moving in mutual proportion).'
      ],
      graduateOutcome:
        'Explains pitch as frequency and overtone harmonics, states the foundational integer ratios (octave, fifth, fourth) and the tuning trade-off caused by the Pythagorean comma, and distinguishes consonance, dissonance, cadence, metre, rhythm, melody, harmony, and polyphony.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Analysing the function of controlled dissonance: demonstrating why total absence of tension produces flat monotony, while unresolving dissonance produces exhausting noise.',
        'Distinguishing steady metre from rhythm and phrasing in spoken or musical lines (examining how placement of stress, pace, and silence alters clarity and impact).',
        'Diagnosing polyphonic balance: comparing competing voices crowding the same register with complementary parts that respect spacing and rests.',
        'Explaining the tuning compromise conceptually: why pure whole-number intervals (just intonation) sound beatless in one key yet drift out of tune when modulating, while equal temperament distributes tiny uniform adjustments across all intervals to permit movement between keys.'
      ],
      graduateOutcome:
        'Analyses why musical coherence requires controlled tension and resolution rather than flat uniformity or unresolving noise, separates steady metre from rhythmic phrasing, diagnoses polyphonic balance and the function of rests, and explains conceptually why equal temperament trades pure ratios for key flexibility.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'Harmony versus uniformity: in polyphony and in a Lodge alike, concord emerges from distinct individuals sounding different parts in proportion, not from flat, unthinking unison.',
        'Musica humana (inner temperance): bringing intellect, appetite, and emotion into proportion so personal conduct avoids chronic internal discord.',
        'Timing, silence, and rests: exercising the restraint to know when to enter, when to support another voice, and when silence strengthens the whole.',
        'Temperament as fraternal tolerance: making small, deliberate compromises so a diverse fellowship can work across differing temperaments without fracturing.'
      ],
      graduateOutcome:
        'Articulates why Masonic harmony requires balanced diversity rather than passive uniformity, links musica humana to inner temperance, and connects timing, silence, and tuning compromise to fraternal restraint and tolerance.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        'Applying musical mechanics (tempo, cadence, silence, productive tension-and-resolution, and contrapuntal balance) to leading meetings, mediating conflict, or delivering spoken ritual effectively.',
        'Diagnosing group pathology through a musical lens: separating sterile conformity (no productive tension) from chaotic discord (no shared pulse or resolution).',
        'Cross-art bridge to Arithmetic and Geometry: showing how musical intervals embody pure numerical ratios (Arithmetic) and physical standing-wave proportions along a string (Geometry).',
        'Cross-art bridge to Rhetoric and Astronomy: linking rhythmic pacing and vocal cadence to persuasive speech (Rhetoric), and periodic resonance to ordered celestial cycles (Astronomy).'
      ],
      graduateOutcome:
        "Applies cadence, pacing, silence, and polyphonic balance to a real-world leadership, group-conflict, or ritual-delivery scenario, and clearly explains Music's structural ties to Arithmetic, Geometry, Rhetoric, and Astronomy."
    }
  },
  astronomy: {
    origins: {
      stageNumber: 1,
      sections: [
        'Practical necessities driving early sky observation across civilisations (Babylon, Egypt, China, Mesoamerica, and Polynesia): calendars, agricultural timing, seasonal prediction, and open-ocean celestial navigation.',
        "Early Greek mathematical astronomy: establishing Earth's sphericity, Eratosthenes calculating Earth's circumference from solar shadow angles, and Hipparchus compiling star catalogues and discovering axial precession.",
        "Major cosmological paradigm shifts: Ptolemy's geocentric epicycle model (Almagest), Copernicus's heliocentric model, Tycho Brahe's precision observations, Kepler's three laws of elliptical planetary motion, and Newton's universal gravitation uniting earthly and celestial mechanics.",
        'Astronomy\'s place crowning the Quadrivium as "number in space and time": uniting calculation, spatial geometry, and temporal cycles to reveal a lawful cosmos.'
      ],
      graduateOutcome:
        "Explains how calendars and navigation drove early sky observation, traces the progression from Greek spherical astronomy and Ptolemy's geocentric model through Copernicus, Kepler, and Newton, and articulates why Astronomy crowns the Quadrivium as number in space and time."
    },
    principles: {
      stageNumber: 2,
      sections: [
        "Reference frames and apparent versus actual motion: diurnal sky rotation caused by Earth's spin, annual solar path along the ecliptic, apparent retrograde motion of outer planets (caused by Earth overtaking them in orbit), and how visible stars and celestial orientation shift with observer latitude (including northern versus southern hemisphere views).",
        "Periodic cycles and seasonal mechanics: solar day versus sidereal day, lunar phases and eclipses, and Earth's axial tilt (approximately 23.4 degrees) driving seasons via changes in solar elevation angle and daylight length rather than orbital distance from the Sun.",
        'Celestial coordinate geometry and navigation: horizon, zenith, meridian, celestial poles, determining latitude from the altitude of the celestial pole or midday sun, and determining longitude by comparing local solar time against a reference clock (marine chronometer).',
        "Orbital mechanics and gravity: elliptical orbits, Kepler's law of equal areas in equal times (faster motion closer to the Sun, slower farther away), and inverse-square gravitational attraction.",
        'Cosmic scale and deep time: astronomical units, light-years, finite light-travel time (seeing distant objects as they were in the past), and the hierarchy from planetary systems to galaxies.'
      ],
      graduateOutcome:
        'Explains apparent versus real celestial motion (rotation, retrograde motion, and latitude-dependent sky orientation), proves why axial tilt drives the seasons, distinguishes latitude measurement from clock-dependent longitude measurement, and explains elliptical orbital speed and light-travel time.'
    },
    practice: {
      stageNumber: 3,
      sections: [
        'Refuting the orbital-distance myth of seasons: using simultaneous opposite seasons in the northern and southern hemispheres to prove axial tilt governs seasonal heating.',
        'Solving a conceptual navigation problem: explaining how moving north or south changes the elevation angle of fixed pole or circumpolar stars (latitude), and why a 1-hour gap between local solar noon and reference clock noon equals 15 degrees of longitude (360 degrees divided by 24 hours).',
        'Explaining apparent retrograde motion through a relative-motion analogy (overtaking a slower vehicle on a road) without invoking geocentric epicycles.',
        'Separating scientific astronomy from coincidence or astrology: articulating what makes a celestial model testable, predictive, and falsifiable through repeatable observation.'
      ],
      graduateOutcome:
        'Refutes the orbital-distance misconception using opposite-hemisphere seasons, solves a conceptual latitude and 15-degree-per-hour longitude navigation puzzle, explains retrograde motion via relative motion, and distinguishes testable astronomical models from astrology or coincidence.'
    },
    allegory: {
      stageNumber: 4,
      sections: [
        'Perspective and humility: situating personal ambition, grievances, and status against cosmic scale and deep time to maintain sober proportion.',
        'Fixed reference points versus local drift: steering ethical decisions by stable moral bearings rather than transient moods or crowd pressure.',
        'Constancy and lawful regularity: reflecting celestial predictability through reliability, punctuality, and steady fidelity to obligations.',
        'The starry canopy and universal order: recognising human life as embedded within an intelligible, lawful universe rather than a private, self-referential bubble.'
      ],
      graduateOutcome:
        'Connects astronomical scale, deep time, fixed celestial reference points, and orbital constancy to personal humility, steady ethical orientation, reliability, and awareness of living within a lawful cosmos.'
    },
    mastery: {
      stageNumber: 5,
      sections: [
        "Applying reference-frame thinking to modern leadership, civic, or personal problems: checking whether apparent external shifts or crises are partly artefacts of one's own moving vantage point.",
        'Practising long-horizon thinking: separating short-term daily fluctuations from deeper structural cycles when making institutional or personal decisions.',
        'Full Quadrivium synthesis: showing explicitly how Astronomy integrates Arithmetic (timekeeping, ratios, angular measurement), Geometry (spheres, ellipses, triangulation), and Music (harmonic periodicity and resonance).',
        'Full Trivium-to-Quadrivium bridge: showing why understanding cosmic law still depends on Grammar (exact scientific definitions), Logic (falsifiable inference from data), and Rhetoric (communicating complex realities honestly to others).'
      ],
      graduateOutcome:
        'Applies reference-frame analysis and long-horizon cycle thinking to a contemporary leadership or personal dilemma, and synthesises how Astronomy integrates the entire Quadrivium while relying on the Trivium for clear, testable communication.'
    }
  }
};

export const LIBERAL_ARTS_CURRICULUM = {};
export const CURRICULUM_ARTS_BY_CODE = {};
export const CURRICULUM_UNITS_BY_CODE = {};
export const CURRICULUM_SECTIONS_BY_CODE = {};

for (const [artKey, artStages] of Object.entries(RAW_CURRICULUM)) {
  const artCode = LIBERAL_ARTS_ART_CODES[artKey];
  CURRICULUM_ARTS_BY_CODE[artCode] = artKey;
  LIBERAL_ARTS_CURRICULUM[artKey] = {};

  for (const [stageKey, rawUnit] of Object.entries(artStages)) {
    const unitCode = `${artCode}-U${rawUnit.stageNumber}`;
    const sections = rawUnit.sections.map((text, idx) => {
      const code = `${unitCode}-S${idx + 1}`;
      const sectionObj = {
        code,
        sectionNumber: idx + 1,
        artKey,
        artCode,
        stageKey,
        stageNumber: rawUnit.stageNumber,
        unitCode,
        text
      };
      CURRICULUM_SECTIONS_BY_CODE[code] = sectionObj;
      return sectionObj;
    });

    const unitObj = {
      unitCode,
      artKey,
      artCode,
      stageKey,
      stageNumber: rawUnit.stageNumber,
      sections,
      graduateOutcome: rawUnit.graduateOutcome
    };

    LIBERAL_ARTS_CURRICULUM[artKey][stageKey] = unitObj;
    CURRICULUM_UNITS_BY_CODE[unitCode] = unitObj;
  }
}

export function getUnitCurriculum(artKey, stageKey) {
  return LIBERAL_ARTS_CURRICULUM[artKey]?.[stageKey] || null;
}

export const CURRICULUM_TOTAL_SECTIONS = Object.keys(CURRICULUM_SECTIONS_BY_CODE).length;
export const CURRICULUM_TOTAL_UNITS = Object.keys(CURRICULUM_UNITS_BY_CODE).length;
