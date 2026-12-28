// SQLite database layer for GLNZ Freemason Mentor (uses built-in node:sqlite).
// Architecture highlights:
// - global_profiles: 10-category cross-thread User Profile + MBTI tendencies (shared across all threads)
// - user_settings: Central Mentor Style Sliders (shared across all threads)
// - user_milestone_state & user_awards: User-wide Brethren Awards / Milestones system
// - threads & messages (+ messages_fts FTS5): Multi-thread conversations with cross-thread memory search

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GLOBAL_PROFILE_CATEGORIES } from './schema.js';
import { normalizeMbtiProfile, applyMbtiUpdatesToState } from './mbti_profile.js';
import { DEFAULT_MENTOR_SLIDERS, normalizeMentorSliders } from './mentor_sliders.js';
import {
  GLNZ_LODGES,
  ROYAL_ARCH_CHAPTERS,
  resolveOfficialLodge,
  resolveOfficialChapter,
  findInvalidDirectoryEntries
} from './client/src/data/masonicDirectory.js';
import {
  PASSPORT_SECTIONS,
  PASSPORT_ITEMS_BY_KEY,
  PASSPORT_SECTIONS_BY_KEY,
  PASSPORT_TOTAL_ITEMS,
  computePassportSectionsSummary
} from './client/src/data/masonicPassport.js';
import {
  LIBERAL_ARTS_COURSE_KEY,
  LIBERAL_ARTS,
  LIBERAL_ARTS_BY_KEY,
  LIBERAL_ARTS_STAGES,
  LIBERAL_ARTS_STAGES_BY_KEY,
  LIBERAL_ARTS_ART_CODES,
  CURRICULUM_SECTIONS_BY_CODE,
  getUnitCurriculum,
  getLiberalArtsLessonKey,
  buildLiberalArtsThreadTitle,
  buildLiberalArtsOpeningMessage,
  computeLiberalArtsSummary
} from './client/src/data/liberalArtsCourse.js';
import {
  THREE_DEGREES_COURSE_KEY,
  THREE_DEGREES,
  THREE_DEGREES_BY_KEY,
  THREE_DEGREES_UNITS,
  THREE_DEGREES_UNITS_BY_KEY,
  THREE_DEGREES_CODES,
  THREE_DEGREES_SECTIONS_BY_CODE,
  getThreeDegreesUnitCurriculum,
  getThreeDegreesLessonKey,
  buildThreeDegreesThreadTitle,
  buildThreeDegreesOpeningMessage,
  computeThreeDegreesSummary
} from './client/src/data/threeDegreesCourse.js';

export {
  GLNZ_LODGES,
  ROYAL_ARCH_CHAPTERS,
  resolveOfficialLodge,
  resolveOfficialChapter,
  findInvalidDirectoryEntries
};

export const MASONIC_STAGES = [
  { key: 'public', label: 'Prospective / General', rank: 0 },
  { key: 'ea', label: 'Entered Apprentice', rank: 1 },
  { key: 'fc', label: 'Fellow Craft Mason', rank: 2 },
  { key: 'mm', label: 'Master Mason', rank: 3 },
  { key: 'mark', label: 'Mark Master Mason', rank: 4 },
  { key: 'excellent', label: 'Excellent Master', rank: 5 },
  { key: 'royal_arch', label: 'Royal Arch Mason', rank: 6 }
];

const MASONIC_STAGE_ALIASES = {
  public: 'public',
  general: 'public',
  prospective: 'public',
  ea: 'ea',
  entered_apprentice: 'ea',
  fc: 'fc',
  fellowcraft: 'fc',
  fellow_craft: 'fc',
  fellow_craft_mason: 'fc',
  fellowcraft_mason: 'fc',
  mm: 'mm',
  master_mason: 'mm',
  mark: 'mark',
  mark_master: 'mark',
  mark_master_mason: 'mark',
  excellent: 'excellent',
  excellent_master: 'excellent',
  royal_arch: 'royal_arch',
  royal_arch_mason: 'royal_arch',
  hra: 'royal_arch'
};

export function normalizeMasonicStage(raw) {
  const cleaned = String(raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  return MASONIC_STAGE_ALIASES[cleaned] || 'public';
}

export function getMasonicStageRank(stageKey) {
  const normalized = normalizeMasonicStage(stageKey);
  const found = MASONIC_STAGES.find(s => s.key === normalized);
  return found ? found.rank : 0;
}

export function validateStagePrerequisites(stageKey, affiliateLodges = [], royalArchChapters = []) {
  const rank = getMasonicStageRank(stageKey);
  const lodgeCount = Array.isArray(affiliateLodges) ? affiliateLodges.filter(Boolean).length : 0;
  const chapterCount = Array.isArray(royalArchChapters) ? royalArchChapters.filter(Boolean).length : 0;
  if (rank >= 1 && lodgeCount === 0) {
    throw new Error('Please select at least one official Affiliate Lodge before choosing Entered Apprentice or higher.');
  }
  if (rank >= 4 && chapterCount === 0) {
    throw new Error('Please select at least one official Royal Arch Chapter before choosing Mark Master Mason or higher.');
  }
}

// Grand Lodge Officers from Rule 122 of the GLNZ Book of Constitution (Oct 2025), plus Installed Master.
export const GRAND_LODGE_ROLES = [
  { key: 'installed_master', label: 'Installed Master', group: 'craft' },
  { key: 'grand_master', label: 'Grand Master', group: 'grand_lodge' },
  { key: 'pro_grand_master', label: 'Pro Grand Master', group: 'grand_lodge' },
  { key: 'deputy_grand_master', label: 'Deputy Grand Master', group: 'grand_lodge' },
  { key: 'divisional_grand_master', label: 'Divisional Grand Master', group: 'grand_lodge' },
  { key: 'senior_grand_warden', label: 'Senior Grand Warden', group: 'grand_lodge' },
  { key: 'junior_grand_warden', label: 'Junior Grand Warden', group: 'grand_lodge' },
  { key: 'grand_almoner', label: 'Grand Almoner', group: 'grand_lodge' },
  { key: 'grand_secretary', label: 'Grand Secretary', group: 'grand_lodge' },
  { key: 'grand_superintendent_of_region', label: 'Grand Superintendent of Region', group: 'grand_lodge' },
  { key: 'grand_chaplain', label: 'Grand Chaplain', group: 'grand_lodge' },
  { key: 'grand_registrar', label: 'Grand Registrar', group: 'grand_lodge' },
  { key: 'grand_treasurer', label: 'Grand Treasurer', group: 'grand_lodge' },
  { key: 'grand_superintendent_of_works', label: 'Grand Superintendent of Works', group: 'grand_lodge' },
  { key: 'grand_superintendent_of_ceremonies', label: 'Grand Superintendent of Ceremonies', group: 'grand_lodge' },
  { key: 'grand_superintendent_of_research_education', label: 'Grand Superintendent of Research & Education', group: 'grand_lodge' },
  { key: 'grand_director_of_ceremonies', label: 'Grand Director of Ceremonies', group: 'grand_lodge' },
  { key: 'divisional_grand_almoner', label: 'Divisional Grand Almoner', group: 'grand_lodge' },
  { key: 'senior_grand_deacon', label: 'Senior Grand Deacon', group: 'grand_lodge' },
  { key: 'junior_grand_deacon', label: 'Junior Grand Deacon', group: 'grand_lodge' },
  { key: 'grand_sword_bearer', label: 'Grand Sword Bearer', group: 'grand_lodge' },
  { key: 'grand_standard_bearer', label: 'Grand Standard Bearer', group: 'grand_lodge' },
  { key: 'grand_organist', label: 'Grand Organist', group: 'grand_lodge' },
  { key: 'grand_inner_guard', label: 'Grand Inner Guard', group: 'grand_lodge' },
  { key: 'grand_steward', label: 'Grand Steward', group: 'grand_lodge' },
  { key: 'grand_tyler', label: 'Grand Tyler', group: 'grand_lodge' }
];

const GRAND_LODGE_ROLE_KEYS = new Set(GRAND_LODGE_ROLES.map(r => r.key));

export function normalizeGrandLodgeRole(raw) {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (cleaned === 'other') return 'other';
  return GRAND_LODGE_ROLE_KEYS.has(cleaned) ? cleaned : '';
}

export function normalizeGrandLodgeRoleStatus(raw, roleKey) {
  if (!roleKey || roleKey === 'installed_master') return '';
  const cleaned = String(raw || '').trim().toLowerCase();
  if (cleaned === 'past') return 'past';
  if (cleaned === 'present') return 'present';
  return roleKey === 'other' ? 'past' : 'present';
}

export function normalizeGrandLodgeRoleOther(raw, roleKey) {
  if (roleKey !== 'other') return '';
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export function formatGrandLodgeRoleDisplay(settings) {
  const roleKey = normalizeGrandLodgeRole(settings?.grand_lodge_role);
  if (!roleKey) return '';
  if (roleKey === 'installed_master') return 'Installed Master';
  const status = normalizeGrandLodgeRoleStatus(settings?.grand_lodge_role_status, roleKey);
  const rawLabel = roleKey === 'other'
    ? normalizeGrandLodgeRoleOther(settings?.grand_lodge_role_other, roleKey)
    : (GRAND_LODGE_ROLES.find(r => r.key === roleKey)?.label || '');
  if (!rawLabel) return '';
  if (status === 'past') {
    return /^past\b/i.test(rawLabel) ? rawLabel : `Past ${rawLabel}`;
  }
  if (status === 'present') {
    return /^present\b/i.test(rawLabel) ? rawLabel : `Present ${rawLabel}`;
  }
  return rawLabel;
}

export const PREFERRED_LANGUAGES = [
  'Afrikaans',
  'Arabic',
  'Cantonese',
  'English',
  'French',
  'German',
  'Mandarin',
  'Russian',
  'Spanish',
  'Tagalog'
];
export const DEFAULT_PREFERRED_LANGUAGE = 'English';

const PREFERRED_LANGUAGE_BY_KEY = new Map(
  PREFERRED_LANGUAGES.map(lang => [lang.toLowerCase(), lang])
);

export function normalizePreferredLanguage(raw) {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  return PREFERRED_LANGUAGE_BY_KEY.get(cleaned) || DEFAULT_PREFERRED_LANGUAGE;
}

export function isValidPreferredLanguage(raw) {
  const cleaned = String(raw ?? '').trim().toLowerCase();
  return Boolean(cleaned && PREFERRED_LANGUAGE_BY_KEY.has(cleaned));
}

let dbInstance = null;
let knowledgeVectorCache = null;
let calendarDedupeCache = null;

export function invalidateKnowledgeVectorCache() {
  knowledgeVectorCache = null;
}

export function invalidateCalendarCache() {
  calendarDedupeCache = null;
}

export function closeDb() {
  invalidateKnowledgeVectorCache();
  invalidateCalendarCache();
  if (!dbInstance) return;
  try {
    dbInstance.close();
  } finally {
    dbInstance = null;
  }
}

const RAG_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const SHORT_MASONIC_TERMS = new Set(['ea', 'fc', 'mm', 'eaf', 'hra']);

const DEGREE_DATE_RAG_DEFS = [
  {
    field: 'initiated_date',
    title: 'Craft Lodge — Initiated Date',
    label: 'Initiated',
    synonyms: 'Initiated Initiation Entered Apprentice EA First Degree 1st Degree Craft Lodge Profile Degree Date Masonic Journey Milestone Anniversary'
  },
  {
    field: 'passed_date',
    title: 'Craft Lodge — Passed Date',
    label: 'Passed',
    synonyms: 'Passed Passing Fellow Craft Fellowcraft FC Second Degree 2nd Degree Craft Lodge Profile Degree Date Masonic Journey Milestone Anniversary'
  },
  {
    field: 'raised_date',
    title: 'Craft Lodge — Raised Date',
    label: 'Raised',
    synonyms: 'Raised Raising Master Mason MM Third Degree 3rd Degree Craft Lodge Profile Degree Date Masonic Journey Milestone Anniversary'
  },
  {
    field: 'advanced_date',
    title: 'Royal Arch — Advanced Date',
    label: 'Advanced',
    synonyms: 'Advanced Advancement Mark Master Mason Mark Degree Royal Arch Chapter Profile Degree Date Masonic Journey Milestone Anniversary'
  },
  {
    field: 'acknowledged_date',
    title: 'Royal Arch — Acknowledged Date',
    label: 'Acknowledged',
    synonyms: 'Acknowledged Acknowledgement Excellent Master Royal Arch Chapter Profile Degree Date Masonic Journey Milestone Anniversary'
  },
  {
    field: 'exalted_date',
    title: 'Royal Arch — Exalted Date',
    label: 'Exalted',
    synonyms: 'Exalted Exaltation Royal Arch Mason Chapter HRA Supreme Grand Royal Arch Chapter Profile Degree Date Masonic Journey Milestone Anniversary'
  }
];

function formatIsoDateForRag(isoDate) {
  const cleaned = String(isoDate || '').trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) return { longDate: '', searchTokens: '' };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return { longDate: '', searchTokens: '' };
  }
  const monthName = RAG_MONTH_NAMES[month - 1];
  const shortMonth = monthName.slice(0, 3);
  const longDate = `${day} ${monthName} ${year}`;
  const searchTokens = `${cleaned} ${day} ${monthName} ${year} ${shortMonth} ${year}`;
  return { longDate, searchTokens };
}

function syncUserMasonicRagRecordsSync(db, userId) {
  const uid = String(userId || '').trim();
  if (!uid) return;
  const nowIso = new Date().toISOString();

  const settingsRow = db.prepare(
    `SELECT initiated_date, passed_date, raised_date,
            advanced_date, acknowledged_date, exalted_date
     FROM user_settings WHERE user_id = ?`
  ).get(uid);

  const progressRows = db.prepare(
    `SELECT item_key, completed_date, updated_at
     FROM user_passport_progress
     WHERE user_id = ? AND completed = 1`
  ).all(uid);

  db.prepare(`DELETE FROM user_rag_records WHERE user_id = ?`).run(uid);

  const insertStmt = db.prepare(
    `INSERT INTO user_rag_records (user_id, record_key, record_type, title, display_text, search_text, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  if (settingsRow) {
    for (const def of DEGREE_DATE_RAG_DEFS) {
      const rawDate = String(settingsRow[def.field] || '').trim();
      if (!rawDate) continue;
      const { longDate, searchTokens } = formatIsoDateForRag(rawDate);
      const displayDate = longDate ? `${longDate} (${rawDate})` : rawDate;
      const displayText = `${def.label} on ${displayDate}.`;
      const searchText = `${def.title} ${def.label} ${displayDate} ${searchTokens} ${def.synonyms}`;
      insertStmt.run(
        uid,
        `degree_date:${def.field}`,
        'degree_date',
        def.title,
        displayText,
        searchText,
        nowIso
      );
    }
  }

  for (const row of progressRows) {
    const itemDef = PASSPORT_ITEMS_BY_KEY[row.item_key];
    if (!itemDef) continue;
    const section = PASSPORT_SECTIONS_BY_KEY[itemDef.sectionKey];
    const sectionTitle = section?.title || 'Masonic Passport';
    const sectionShort = section?.shortLabel || '';
    const rawDate = String(row.completed_date || '').trim();
    const { longDate, searchTokens } = formatIsoDateForRag(rawDate);
    const datePart = rawDate
      ? `Completed on ${longDate ? `${longDate} (${rawDate})` : rawDate}`
      : 'Completed (date not recorded)';
    const detailPart = itemDef.detail ? ` (${itemDef.detail})` : '';
    const title = `Masonic Passport — ${sectionTitle}`;
    const displayText = `${itemDef.label}${detailPart} — ${datePart}.`;
    const searchText = [
      title,
      sectionTitle,
      sectionShort,
      itemDef.label,
      itemDef.detail || '',
      datePart,
      searchTokens,
      'Masonic Passport Achievement Activity Checked Off Completed Done Progress Journey'
    ].filter(Boolean).join(' ');

    insertStmt.run(
      uid,
      `passport_item:${row.item_key}`,
      'passport_item',
      title,
      displayText,
      searchText,
      row.updated_at || nowIso
    );
  }

  // Completed Liberal Arts lessons & achievements
  const hasLiberalArtsTable = db.prepare(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'user_liberal_arts_progress'`
  ).get();
  if (hasLiberalArtsTable) {
    const laRows = db.prepare(
      `SELECT art_key, stage_key, completed_at, completion_note, updated_at
       FROM user_liberal_arts_progress
       WHERE user_id = ? AND completed = 1`
    ).all(uid);

    const completedStagesByArt = new Map();
    for (const row of laRows) {
      const art = LIBERAL_ARTS_BY_KEY[row.art_key];
      const stage = LIBERAL_ARTS_STAGES_BY_KEY[row.stage_key];
      if (!art || !stage) continue;

      if (!completedStagesByArt.has(art.key)) completedStagesByArt.set(art.key, new Set());
      completedStagesByArt.get(art.key).add(stage.key);

      const isoDay = row.completed_at ? String(row.completed_at).slice(0, 10) : '';
      const { longDate, searchTokens } = formatIsoDateForRag(isoDay);
      const datePart = isoDay
        ? `Completed on ${longDate ? `${longDate} (${isoDay})` : isoDay}`
        : 'Completed';
      const notePart = row.completion_note ? ` — ${row.completion_note}` : '';
      const title = `Seven Liberal Arts — ${art.title} (${stage.stageNumber}. ${stage.title})`;
      const displayText = `${title}: ${datePart}${notePart}.`;
      const searchText = [
        title,
        art.title,
        art.group,
        stage.title,
        `Stage ${stage.stageNumber}`,
        row.completion_note || '',
        datePart,
        searchTokens,
        'Seven Liberal Arts Course Lesson Unit Achievement Completed Mastery Trivium Quadrivium'
      ].filter(Boolean).join(' ');

      insertStmt.run(
        uid,
        `liberal_art_lesson:${art.key}:${stage.key}`,
        'liberal_art_lesson',
        title,
        displayText,
        searchText,
        row.updated_at || nowIso
      );
    }

    for (const [artKey, stageSet] of completedStagesByArt.entries()) {
      if (stageSet.size === LIBERAL_ARTS_STAGES.length) {
        const art = LIBERAL_ARTS_BY_KEY[artKey];
        if (!art) continue;
        const title = `Achievement Unlocked — ${art.achievementTitle}`;
        const displayText = art.achievementDescription;
        const searchText = `${title} ${art.title} ${art.group} ${displayText} Seven Liberal Arts Achievement Earned Complete`;
        insertStmt.run(
          uid,
          `liberal_art_achievement:${art.key}`,
          'liberal_art_achievement',
          title,
          displayText,
          searchText,
          nowIso
        );
      }
    }
  }

  // Completed Three Degrees lessons & achievements
  const hasThreeDegreesTable = db.prepare(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'user_three_degrees_progress'`
  ).get();
  if (hasThreeDegreesTable) {
    const tdRows = db.prepare(
      `SELECT degree_key, unit_key, completed_at, completion_note, updated_at
       FROM user_three_degrees_progress
       WHERE user_id = ? AND completed = 1`
    ).all(uid);

    const completedUnitsByDegree = new Map();
    for (const row of tdRows) {
      const degree = THREE_DEGREES_BY_KEY[row.degree_key];
      const unit = THREE_DEGREES_UNITS_BY_KEY[row.unit_key];
      if (!degree || !unit) continue;

      if (!completedUnitsByDegree.has(degree.key)) completedUnitsByDegree.set(degree.key, new Set());
      completedUnitsByDegree.get(degree.key).add(unit.key);

      const isoDay = row.completed_at ? String(row.completed_at).slice(0, 10) : '';
      const { longDate, searchTokens } = formatIsoDateForRag(isoDay);
      const datePart = isoDay
        ? `Completed on ${longDate ? `${longDate} (${isoDay})` : isoDay}`
        : 'Completed';
      const notePart = row.completion_note ? ` — ${row.completion_note}` : '';
      const title = `The Three Degrees — ${degree.title} (${unit.unitNumber}. ${unit.title})`;
      const displayText = `${title}: ${datePart}${notePart}.`;
      const searchText = [
        title,
        degree.title,
        degree.subtitle,
        unit.title,
        `Unit ${unit.unitNumber}`,
        row.completion_note || '',
        datePart,
        searchTokens,
        'The Three Degrees Craft Course Lesson Unit Achievement Completed Mastery'
      ].filter(Boolean).join(' ');

      insertStmt.run(
        uid,
        `three_degrees_lesson:${degree.key}:${unit.key}`,
        'three_degrees_lesson',
        title,
        displayText,
        searchText,
        row.updated_at || nowIso
      );
    }

    for (const [degreeKey, unitSet] of completedUnitsByDegree.entries()) {
      if (unitSet.size === THREE_DEGREES_UNITS.length) {
        const degree = THREE_DEGREES_BY_KEY[degreeKey];
        if (!degree) continue;
        const title = `Achievement Unlocked — ${degree.achievementTitle}`;
        const displayText = degree.achievementDescription;
        const searchText = `${title} ${degree.title} ${degree.subtitle} ${displayText} The Three Degrees Achievement Earned Complete`;
        insertStmt.run(
          uid,
          `three_degrees_achievement:${degree.key}`,
          'three_degrees_achievement',
          title,
          displayText,
          searchText,
          nowIso
        );
      }
    }
  }
}

export async function syncUserMasonicRagRecords(userId) {
  const db = getDb();
  return runInImmediateTransaction(db, () => {
    syncUserMasonicRagRecordsSync(db, userId);
  });
}

function runInImmediateTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

function parseSqliteTimestampMs(ts) {
  if (!ts) return null;
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  const raw = String(ts).trim();
  if (!raw) return null;
  const normalized = raw.includes('T')
    ? (raw.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(raw) ? raw : `${raw}Z`)
    : `${raw.replace(' ', 'T')}Z`;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? null : parsed;
}

export function getDb() {
  if (dbInstance) return dbInstance;

  const dbPath = process.env.DATABASE_PATH || './mentor.db';
  const dbDir = path.dirname(dbPath);
  if (dbDir && dbDir !== '.' && !fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  dbInstance = new DatabaseSync(dbPath);
  dbInstance.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
  `);

  dbInstance.exec(`
    CREATE TABLE IF NOT EXISTS global_profiles (
      user_id TEXT PRIMARY KEY,
      profile_text TEXT,
      mbti_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS graduate_profiles (
      user_id TEXT PRIMARY KEY,
      profile_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_settings (
      user_id TEXT PRIMARY KEY,
      slider_length INTEGER DEFAULT 0,
      slider_prose INTEGER DEFAULT 0,
      slider_depth INTEGER DEFAULT 0,
      slider_tone INTEGER DEFAULT 0,
      masonic_stage TEXT DEFAULT 'public',
      display_name TEXT DEFAULT '',
      preferred_language TEXT DEFAULT 'English',
      affiliate_lodges_json TEXT DEFAULT '[]',
      royal_arch_chapters_json TEXT DEFAULT '[]',
      side_orders_json TEXT DEFAULT '[]',
      grand_lodge_role TEXT DEFAULT '',
      grand_lodge_role_status TEXT DEFAULT '',
      grand_lodge_role_other TEXT DEFAULT '',
      initiated_date TEXT DEFAULT '',
      passed_date TEXT DEFAULT '',
      raised_date TEXT DEFAULT '',
      advanced_date TEXT DEFAULT '',
      acknowledged_date TEXT DEFAULT '',
      exalted_date TEXT DEFAULT '',
      profile_updated_at TEXT DEFAULT NULL,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_milestone_state (
      user_id TEXT PRIMARY KEY,
      total_turns INTEGER DEFAULT 0,
      pending_milestone TEXT DEFAULT NULL,
      last_minor_milestone_turn INTEGER DEFAULT 0,
      last_major_milestone_turn INTEGER DEFAULT 0,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_awards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      thread_id INTEGER DEFAULT NULL,
      tier TEXT NOT NULL,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      rationale TEXT DEFAULT '',
      awarded_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      title TEXT DEFAULT 'New Conversation',
      notes TEXT DEFAULT '',
      turn_count INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      lesson_course TEXT DEFAULT '',
      lesson_art TEXT DEFAULT '',
      lesson_stage TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
      thread_id UNINDEXED,
      user_id UNINDEXED,
      role UNINDEXED,
      content,
      content='messages',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
      INSERT INTO messages_fts (rowid, thread_id, user_id, role, content)
      VALUES (new.id, new.thread_id, new.user_id, new.role, new.content);
    END;

    CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
      INSERT INTO messages_fts (messages_fts, rowid, thread_id, user_id, role, content)
      VALUES ('delete', old.id, old.thread_id, old.user_id, old.role, old.content);
    END;

    CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE ON messages BEGIN
      INSERT INTO messages_fts (messages_fts, rowid, thread_id, user_id, role, content)
      VALUES ('delete', old.id, old.thread_id, old.user_id, old.role, old.content);
      INSERT INTO messages_fts (rowid, thread_id, user_id, role, content)
      VALUES (new.id, new.thread_id, new.user_id, new.role, new.content);
    END;

    CREATE TABLE IF NOT EXISTS turn_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      created_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS user_agreements (
      user_id TEXT PRIMARY KEY,
      tos_version TEXT NOT NULL,
      accepted_at TEXT NOT NULL,
      user_agent TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS moderation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      user_email TEXT DEFAULT '',
      thread_id INTEGER,
      action_taken TEXT,
      triggered_category TEXT,
      scores_json TEXT DEFAULT '{}',
      scene_context TEXT DEFAULT '',
      offending_prompt TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_bans (
      user_id TEXT PRIMARY KEY,
      user_email TEXT DEFAULT '',
      status TEXT NOT NULL,
      reason TEXT DEFAULT '',
      incident_id INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      user_id TEXT PRIMARY KEY,
      polar_customer_id TEXT DEFAULT '',
      polar_subscription_id TEXT DEFAULT '',
      polar_product_id TEXT DEFAULT '',
      tier TEXT NOT NULL DEFAULT 'free',
      billing_interval TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'none',
      current_period_end TEXT DEFAULT NULL,
      cancel_at_period_end INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS action_rate_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      action TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_documents (
      drive_file_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      folder_path TEXT DEFAULT '',
      category TEXT DEFAULT 'general',
      min_stage TEXT DEFAULT 'public',
      min_stage_rank INTEGER DEFAULT 0,
      mime_type TEXT DEFAULT '',
      modified_time TEXT DEFAULT '',
      checksum TEXT DEFAULT '',
      page_count INTEGER DEFAULT 0,
      chunk_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'synced',
      error_message TEXT DEFAULT '',
      synced_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS knowledge_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      drive_file_id TEXT NOT NULL REFERENCES knowledge_documents(drive_file_id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      page_start INTEGER DEFAULT 1,
      page_end INTEGER DEFAULT 1,
      section_heading TEXT DEFAULT '',
      content TEXT NOT NULL,
      embedding BLOB NOT NULL
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS knowledge_chunks_fts USING fts5(
      drive_file_id UNINDEXED,
      section_heading,
      content,
      content='knowledge_chunks',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_ai AFTER INSERT ON knowledge_chunks BEGIN
      INSERT INTO knowledge_chunks_fts (rowid, drive_file_id, section_heading, content)
      VALUES (new.id, new.drive_file_id, new.section_heading, new.content);
    END;

    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_ad AFTER DELETE ON knowledge_chunks BEGIN
      INSERT INTO knowledge_chunks_fts (knowledge_chunks_fts, rowid, drive_file_id, section_heading, content)
      VALUES ('delete', old.id, old.drive_file_id, old.section_heading, old.content);
    END;

    CREATE TRIGGER IF NOT EXISTS knowledge_chunks_au AFTER UPDATE ON knowledge_chunks BEGIN
      INSERT INTO knowledge_chunks_fts (knowledge_chunks_fts, rowid, drive_file_id, section_heading, content)
      VALUES ('delete', old.id, old.drive_file_id, old.section_heading, old.content);
      INSERT INTO knowledge_chunks_fts (rowid, drive_file_id, section_heading, content)
      VALUES (new.id, new.drive_file_id, new.section_heading, new.content);
    END;

    CREATE TABLE IF NOT EXISTS knowledge_sync_status (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      last_sync_at TEXT DEFAULT NULL,
      status TEXT DEFAULT 'never',
      summary_json TEXT DEFAULT '{}',
      error_message TEXT DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_threads_user_deleted ON threads(user_id, is_deleted);
    CREATE INDEX IF NOT EXISTS idx_messages_thread_id ON messages(thread_id, id);
    CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id, id);
    CREATE INDEX IF NOT EXISTS idx_messages_role_ts ON messages(role, timestamp);
    CREATE INDEX IF NOT EXISTS idx_user_awards_user ON user_awards(user_id, id);
    CREATE INDEX IF NOT EXISTS idx_turn_logs_user_created ON turn_logs(user_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_action_rate_logs_lookup ON action_rate_logs(user_id, action, created_at);
    CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_doc ON knowledge_chunks(drive_file_id, chunk_index);
    CREATE INDEX IF NOT EXISTS idx_knowledge_docs_stage ON knowledge_documents(min_stage_rank, category);

    CREATE TABLE IF NOT EXISTS calendar_sources (
      drive_file_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      folder_path TEXT DEFAULT '',
      modified_time TEXT DEFAULT '',
      checksum TEXT DEFAULT '',
      report_start TEXT DEFAULT '',
      report_end TEXT DEFAULT '',
      report_produced TEXT DEFAULT '',
      event_count INTEGER DEFAULT 0,
      status TEXT DEFAULT 'synced',
      error_message TEXT DEFAULT '',
      synced_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_drive_file_id TEXT NOT NULL REFERENCES calendar_sources(drive_file_id) ON DELETE CASCADE,
      event_date TEXT NOT NULL,
      day_label TEXT DEFAULT '',
      lodge_name TEXT NOT NULL,
      region TEXT DEFAULT '',
      venue_code TEXT DEFAULT '',
      visitors_time TEXT DEFAULT '',
      dress_code TEXT DEFAULT '',
      cost TEXT DEFAULT '',
      working TEXT DEFAULT '',
      order_type TEXT DEFAULT 'Craft Lodge',
      dedupe_key TEXT NOT NULL,
      report_produced TEXT DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_calendar_events_date ON calendar_events(event_date, visitors_time);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_source ON calendar_events(source_drive_file_id);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_lodge ON calendar_events(lodge_name);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_region ON calendar_events(region);
    CREATE INDEX IF NOT EXISTS idx_calendar_events_dedupe ON calendar_events(dedupe_key);

    CREATE TABLE IF NOT EXISTS user_passport_meta (
      user_id TEXT PRIMARY KEY,
      mentor_name TEXT DEFAULT '',
      initiated_date TEXT DEFAULT '',
      passed_date TEXT DEFAULT '',
      raised_date TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_passport_progress (
      user_id TEXT NOT NULL,
      item_key TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_date TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, item_key)
    );

    CREATE TABLE IF NOT EXISTS user_achievements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      achievement_key TEXT NOT NULL,
      section_key TEXT DEFAULT '',
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      earned_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, achievement_key)
    );

    CREATE INDEX IF NOT EXISTS idx_passport_progress_user ON user_passport_progress(user_id);
    CREATE INDEX IF NOT EXISTS idx_user_achievements_user ON user_achievements(user_id);

    CREATE TABLE IF NOT EXISTS user_liberal_arts_progress (
      user_id TEXT NOT NULL,
      art_key TEXT NOT NULL,
      stage_key TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT DEFAULT NULL,
      thread_id INTEGER DEFAULT NULL,
      completion_note TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, art_key, stage_key)
    );

    CREATE INDEX IF NOT EXISTS idx_liberal_arts_progress_user ON user_liberal_arts_progress(user_id);

    CREATE TABLE IF NOT EXISTS user_three_degrees_progress (
      user_id TEXT NOT NULL,
      degree_key TEXT NOT NULL,
      unit_key TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT DEFAULT NULL,
      thread_id INTEGER DEFAULT NULL,
      completion_note TEXT DEFAULT '',
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, degree_key, unit_key)
    );

    CREATE INDEX IF NOT EXISTS idx_three_degrees_progress_user ON user_three_degrees_progress(user_id);

    CREATE TABLE IF NOT EXISTS user_rag_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL,
      record_key TEXT NOT NULL,
      record_type TEXT NOT NULL,
      title TEXT NOT NULL,
      display_text TEXT NOT NULL,
      search_text TEXT NOT NULL,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, record_key)
    );

    CREATE INDEX IF NOT EXISTS idx_user_rag_records_user ON user_rag_records(user_id);

    CREATE VIRTUAL TABLE IF NOT EXISTS user_rag_records_fts USING fts5(
      user_id UNINDEXED,
      record_type UNINDEXED,
      title,
      search_text,
      content='user_rag_records',
      content_rowid='id'
    );

    CREATE TRIGGER IF NOT EXISTS user_rag_records_ai AFTER INSERT ON user_rag_records BEGIN
      INSERT INTO user_rag_records_fts (rowid, user_id, record_type, title, search_text)
      VALUES (new.id, new.user_id, new.record_type, new.title, new.search_text);
    END;

    CREATE TRIGGER IF NOT EXISTS user_rag_records_ad AFTER DELETE ON user_rag_records BEGIN
      INSERT INTO user_rag_records_fts (user_rag_records_fts, rowid, user_id, record_type, title, search_text)
      VALUES ('delete', old.id, old.user_id, old.record_type, old.title, old.search_text);
    END;

    CREATE TRIGGER IF NOT EXISTS user_rag_records_au AFTER UPDATE ON user_rag_records BEGIN
      INSERT INTO user_rag_records_fts (user_rag_records_fts, rowid, user_id, record_type, title, search_text)
      VALUES ('delete', old.id, old.user_id, old.record_type, old.title, old.search_text);
      INSERT INTO user_rag_records_fts (rowid, user_id, record_type, title, search_text)
      VALUES (new.id, new.user_id, new.record_type, new.title, new.search_text);
    END;
  `);

  const globalProfileCols = dbInstance.prepare(`PRAGMA table_info(global_profiles)`).all();
  if (!globalProfileCols.some(col => col.name === 'mbti_json')) {
    dbInstance.exec(`ALTER TABLE global_profiles ADD COLUMN mbti_json TEXT NOT NULL DEFAULT '{}'`);
  }

  const settingsCols = dbInstance.prepare(`PRAGMA table_info(user_settings)`).all();
  const hasSettingsCol = (name) => settingsCols.some(col => col.name === name);
  if (!hasSettingsCol('masonic_stage')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN masonic_stage TEXT DEFAULT 'public'`);
  }
  if (!hasSettingsCol('display_name')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN display_name TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('preferred_language')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN preferred_language TEXT DEFAULT 'English'`);
  }
  if (!hasSettingsCol('affiliate_lodges_json')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN affiliate_lodges_json TEXT DEFAULT '[]'`);
  }
  if (!hasSettingsCol('royal_arch_chapters_json')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN royal_arch_chapters_json TEXT DEFAULT '[]'`);
  }
  if (!hasSettingsCol('side_orders_json')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN side_orders_json TEXT DEFAULT '[]'`);
  }
  if (!hasSettingsCol('grand_lodge_role')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN grand_lodge_role TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('grand_lodge_role_status')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN grand_lodge_role_status TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('grand_lodge_role_other')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN grand_lodge_role_other TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('profile_updated_at')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN profile_updated_at TEXT DEFAULT NULL`);
  }
  if (!hasSettingsCol('initiated_date')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN initiated_date TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('passed_date')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN passed_date TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('raised_date')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN raised_date TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('advanced_date')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN advanced_date TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('acknowledged_date')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN acknowledged_date TEXT DEFAULT ''`);
  }
  if (!hasSettingsCol('exalted_date')) {
    dbInstance.exec(`ALTER TABLE user_settings ADD COLUMN exalted_date TEXT DEFAULT ''`);
  }

  const threadCols = dbInstance.prepare(`PRAGMA table_info(threads)`).all();
  const hasThreadCol = (name) => threadCols.some(col => col.name === name);
  if (!hasThreadCol('lesson_course')) {
    dbInstance.exec(`ALTER TABLE threads ADD COLUMN lesson_course TEXT DEFAULT ''`);
  }
  if (!hasThreadCol('lesson_art')) {
    dbInstance.exec(`ALTER TABLE threads ADD COLUMN lesson_art TEXT DEFAULT ''`);
  }
  if (!hasThreadCol('lesson_stage')) {
    dbInstance.exec(`ALTER TABLE threads ADD COLUMN lesson_stage TEXT DEFAULT ''`);
  }
  dbInstance.exec(
    `CREATE INDEX IF NOT EXISTS idx_threads_user_lesson ON threads(user_id, lesson_course, lesson_art, lesson_stage, is_deleted)`
  );

  const msgCols = dbInstance.prepare(`PRAGMA table_info(messages)`).all();
  const hasMsgCol = (name) => msgCols.some(col => col.name === name);
  if (!hasMsgCol('word_count')) {
    dbInstance.exec(`ALTER TABLE messages ADD COLUMN word_count INTEGER DEFAULT NULL`);
  }

  const currentUserVersion = Number(dbInstance.prepare(`PRAGMA user_version`).get()?.user_version || 0);

  if (currentUserVersion < 1) {
    // One-time migration v1: backfill graduate_profiles and searchable RAG index
    runInImmediateTransaction(dbInstance, (db) => {
      const laUsers = db.prepare(
        `SELECT DISTINCT user_id FROM user_liberal_arts_progress
         WHERE user_id IS NOT NULL AND user_id != '' AND completed = 1`
      ).all();
      for (const row of laUsers) {
        const uid = String(row.user_id);
        const completedRows = db.prepare(
          `SELECT art_key, stage_key, completed_at, thread_id, completion_note
           FROM user_liberal_arts_progress
           WHERE user_id = ? AND completed = 1`
        ).all(uid);
        if (completedRows.length === 0) continue;

        const grad = getGraduateProfileSync(db, uid);
        let changed = false;
        const stagesByArt = new Map();

        for (const r of completedRows) {
          const unitCurr = getUnitCurriculum(r.art_key, r.stage_key);
          if (!unitCurr) continue;
          if (!stagesByArt.has(r.art_key)) stagesByArt.set(r.art_key, new Set());
          stagesByArt.get(r.art_key).add(r.stage_key);

          if (!grad.completed_units[unitCurr.unitCode]) {
            grad.completed_units[unitCurr.unitCode] = {
              code: unitCurr.unitCode,
              art_key: r.art_key,
              stage_key: r.stage_key,
              completed_at: r.completed_at || new Date().toISOString(),
              thread_id: r.thread_id || null,
              note: r.completion_note || ''
            };
            changed = true;
          }
        }

        for (const [artKey, stageSet] of stagesByArt.entries()) {
          if (stageSet.size === LIBERAL_ARTS_STAGES.length) {
            const artCode = LIBERAL_ARTS_ART_CODES[artKey];
            if (artCode && !grad.completed_arts[artCode]) {
              grad.completed_arts[artCode] = {
                code: artCode,
                art_key: artKey,
                completed_at: new Date().toISOString()
              };
              changed = true;
            }
          }
        }

        if (changed) {
          saveGraduateProfileSync(db, uid, grad);
        }
      }

      const tdUsers = db.prepare(
        `SELECT DISTINCT user_id FROM user_three_degrees_progress
         WHERE user_id IS NOT NULL AND user_id != '' AND completed = 1`
      ).all();
      for (const row of tdUsers) {
        const uid = String(row.user_id);
        const completedRows = db.prepare(
          `SELECT degree_key, unit_key, completed_at, thread_id, completion_note
           FROM user_three_degrees_progress
           WHERE user_id = ? AND completed = 1`
        ).all(uid);
        if (completedRows.length === 0) continue;

        const grad = getGraduateProfileSync(db, uid);
        let changed = false;
        const unitsByDegree = new Map();

        for (const r of completedRows) {
          const unitCurr = getThreeDegreesUnitCurriculum(r.degree_key, r.unit_key);
          if (!unitCurr) continue;
          if (!unitsByDegree.has(r.degree_key)) unitsByDegree.set(r.degree_key, new Set());
          unitsByDegree.get(r.degree_key).add(r.unit_key);

          if (!grad.completed_units[unitCurr.unitCode]) {
            grad.completed_units[unitCurr.unitCode] = {
              code: unitCurr.unitCode,
              course: THREE_DEGREES_COURSE_KEY,
              degree_key: r.degree_key,
              unit_key: r.unit_key,
              completed_at: r.completed_at || new Date().toISOString(),
              thread_id: r.thread_id || null,
              note: r.completion_note || ''
            };
            changed = true;
          }
        }

        for (const [degreeKey, unitSet] of unitsByDegree.entries()) {
          if (unitSet.size === THREE_DEGREES_UNITS.length) {
            const degreeCode = THREE_DEGREES_CODES[degreeKey];
            if (degreeCode && !grad.completed_degrees[degreeCode]) {
              grad.completed_degrees[degreeCode] = {
                code: degreeCode,
                degree_key: degreeKey,
                completed_at: new Date().toISOString()
              };
              changed = true;
            }
          }
        }

        if (changed) {
          saveGraduateProfileSync(db, uid, grad);
        }
      }
    });

    runInImmediateTransaction(dbInstance, (db) => {
      const userRows = db.prepare(
        `SELECT DISTINCT user_id FROM user_settings WHERE user_id IS NOT NULL AND user_id != ''
         UNION
         SELECT DISTINCT user_id FROM user_passport_progress WHERE user_id IS NOT NULL AND user_id != ''
         UNION
         SELECT DISTINCT user_id FROM user_liberal_arts_progress WHERE user_id IS NOT NULL AND user_id != ''
         UNION
         SELECT DISTINCT user_id FROM user_three_degrees_progress WHERE user_id IS NOT NULL AND user_id != ''`
      ).all();
      for (const row of userRows) {
        syncUserMasonicRagRecordsSync(db, row.user_id);
      }
    });

    dbInstance.exec(`PRAGMA user_version = 1`);
  }

  if (currentUserVersion < 2) {
    // One-time migration v2: backfill messages.word_count for existing rows
    runInImmediateTransaction(dbInstance, (db) => {
      const rows = db.prepare(
        `SELECT id, role, content FROM messages WHERE word_count IS NULL`
      ).all();
      if (rows.length > 0) {
        const updateStmt = db.prepare(`UPDATE messages SET word_count = ? WHERE id = ?`);
        for (const row of rows) {
          updateStmt.run(computeMessageWordCount(row.role, row.content), row.id);
        }
      }
    });
    dbInstance.exec(`PRAGMA user_version = 2`);
  }

  console.log('[DATABASE] GLNZ Freemason Mentor SQLite database connected. FTS5 indexes verified.');
  return dbInstance;
}

// =========================================================================
// TERMS & CONDITIONS
// =========================================================================

export const CURRENT_TOS_VERSION = '1.0';

export async function getTermsAcceptance(userId) {
  if (!userId) {
    return {
      accepted: false,
      version: CURRENT_TOS_VERSION,
      acceptedAt: null,
      previouslyAcceptedVersion: null,
      needsReacceptance: false
    };
  }
  const db = getDb();
  const row = db.prepare(`SELECT tos_version, accepted_at FROM user_agreements WHERE user_id = ?`).get(userId);
  const accepted = Boolean(row && row.tos_version === CURRENT_TOS_VERSION);
  const previouslyAcceptedVersion = row?.tos_version || null;
  const needsReacceptance = Boolean(row && row.tos_version !== CURRENT_TOS_VERSION);
  return {
    accepted,
    version: CURRENT_TOS_VERSION,
    acceptedAt: row ? row.accepted_at : null,
    previouslyAcceptedVersion,
    needsReacceptance
  };
}

export async function recordTermsAcceptance(userId, userAgent = '') {
  if (!userId) throw new Error('userId is required to record Terms acceptance.');
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_agreements (user_id, tos_version, accepted_at, user_agent)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       tos_version = excluded.tos_version,
       accepted_at = excluded.accepted_at,
       user_agent = excluded.user_agent`
  ).run(userId, CURRENT_TOS_VERSION, nowIso, String(userAgent || '').slice(0, 500));
  return {
    accepted: true,
    version: CURRENT_TOS_VERSION,
    acceptedAt: nowIso,
    previouslyAcceptedVersion: null,
    needsReacceptance: false
  };
}

// =========================================================================
// USER BANS & MODERATION LOGS
// =========================================================================

export async function getUserBanStatus(userId) {
  if (!userId) return null;
  const db = getDb();
  const row = db.prepare(`SELECT * FROM user_bans WHERE user_id = ?`).get(userId);
  if (!row || (row.status !== 'temp_banned' && row.status !== 'perm_banned')) {
    return null;
  }
  return row;
}

export async function setUserBanStatus(userId, userEmail = '', status = 'temp_banned', reason = '', incidentId = null) {
  if (!userId) throw new Error('userId is required to update ban status.');
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_bans (user_id, user_email, status, reason, incident_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       user_email = CASE WHEN excluded.user_email != '' THEN excluded.user_email ELSE user_bans.user_email END,
       status = excluded.status,
       reason = excluded.reason,
       incident_id = COALESCE(excluded.incident_id, user_bans.incident_id),
       updated_at = excluded.updated_at`
  ).run(userId, String(userEmail || ''), status, String(reason || ''), incidentId, nowIso, nowIso);
  return getUserBanStatus(userId);
}

export async function getAllUserBans() {
  const db = getDb();
  return db.prepare(`SELECT * FROM user_bans ORDER BY updated_at DESC`).all();
}

export async function createModerationLog({
  userId,
  userEmail = '',
  threadId = null,
  actionTaken,
  triggeredCategory,
  scores = {},
  sceneContext = '',
  offendingPrompt = ''
}) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  const res = db.prepare(
    `INSERT INTO moderation_logs (
      user_id, user_email, thread_id, action_taken, triggered_category, scores_json, scene_context, offending_prompt, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    String(userId || ''),
    String(userEmail || ''),
    threadId ? Number(threadId) : null,
    String(actionTaken || ''),
    String(triggeredCategory || ''),
    JSON.stringify(scores || {}),
    String(sceneContext || ''),
    String(offendingPrompt || ''),
    nowIso
  );
  return {
    id: Number(res.lastInsertRowid),
    createdAt: nowIso
  };
}

export async function getModerationLogs(limit = 50) {
  const db = getDb();
  const rows = db.prepare(`SELECT * FROM moderation_logs ORDER BY id DESC LIMIT ?`).all(Number(limit) || 50);
  return rows.map(r => {
    let parsedScores = {};
    try { parsedScores = JSON.parse(r.scores_json || '{}'); } catch {}
    return { ...r, scores: parsedScores };
  });
}

export async function getModerationLogById(incidentId) {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM moderation_logs WHERE id = ?`).get(Number(incidentId));
  if (!row) return null;
  let parsedScores = {};
  try { parsedScores = JSON.parse(row.scores_json || '{}'); } catch {}
  return { ...row, scores: parsedScores };
}

// =========================================================================
// SUBSCRIPTIONS (POLAR.SH)
// =========================================================================

export async function getUserSubscription(userId) {
  if (!userId) return null;
  const db = getDb();
  return db.prepare(`SELECT * FROM user_subscriptions WHERE user_id = ?`).get(String(userId)) || null;
}

export async function getUserSubscriptionByPolarId({ polarCustomerId = '', polarSubscriptionId = '' } = {}) {
  const db = getDb();
  if (polarSubscriptionId) {
    const bySub = db.prepare(`SELECT * FROM user_subscriptions WHERE polar_subscription_id = ?`).get(String(polarSubscriptionId));
    if (bySub) return bySub;
  }
  if (polarCustomerId) {
    const byCust = db.prepare(`SELECT * FROM user_subscriptions WHERE polar_customer_id = ?`).get(String(polarCustomerId));
    if (byCust) return byCust;
  }
  return null;
}

export async function upsertUserSubscription({
  userId,
  polarCustomerId = '',
  polarSubscriptionId = '',
  polarProductId = '',
  tier = 'free',
  billingInterval = '',
  status = 'none',
  currentPeriodEnd = null,
  cancelAtPeriodEnd = false
}) {
  if (!userId) throw new Error('userId is required to upsert user subscription.');
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_subscriptions (
      user_id, polar_customer_id, polar_subscription_id, polar_product_id,
      tier, billing_interval, status, current_period_end, cancel_at_period_end, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      polar_customer_id = CASE WHEN excluded.polar_customer_id != '' THEN excluded.polar_customer_id ELSE user_subscriptions.polar_customer_id END,
      polar_subscription_id = CASE WHEN excluded.polar_subscription_id != '' THEN excluded.polar_subscription_id ELSE user_subscriptions.polar_subscription_id END,
      polar_product_id = CASE WHEN excluded.polar_product_id != '' THEN excluded.polar_product_id ELSE user_subscriptions.polar_product_id END,
      tier = excluded.tier,
      billing_interval = excluded.billing_interval,
      status = excluded.status,
      current_period_end = excluded.current_period_end,
      cancel_at_period_end = excluded.cancel_at_period_end,
      updated_at = excluded.updated_at`
  ).run(
    String(userId),
    String(polarCustomerId || ''),
    String(polarSubscriptionId || ''),
    String(polarProductId || ''),
    String(tier || 'free'),
    String(billingInterval || ''),
    String(status || 'none'),
    currentPeriodEnd ? String(currentPeriodEnd) : null,
    cancelAtPeriodEnd ? 1 : 0,
    nowIso
  );
  return getUserSubscription(userId);
}

export async function getAllUserSubscriptions() {
  const db = getDb();
  return db.prepare(`SELECT * FROM user_subscriptions ORDER BY updated_at DESC`).all();
}

// =========================================================================
// GLOBAL USER PROFILE (10-CATEGORY CROSS-THREAD MENTORING PROFILE)
// =========================================================================

function normalizeGlobalProfile(rawText) {
  let parsed = null;
  if (rawText && typeof rawText === 'string' && rawText.trim() !== '') {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  } else if (Array.isArray(rawText)) {
    parsed = rawText;
  }

  const byId = new Map();
  if (Array.isArray(parsed)) {
    for (const entry of parsed) {
      if (entry && typeof entry === 'object' && entry.id) {
        byId.set(entry.id, entry);
      }
    }
  }

  return GLOBAL_PROFILE_CATEGORIES.map(preset => {
    const existing = byId.get(preset.id);
    const rawBullets = Array.isArray(existing?.bullets) ? existing.bullets : [];
    const cleanBullets = rawBullets
      .map(b => String(b || '').replace(/^[-*•]\s*/, '').trim())
      .filter(Boolean)
      .slice(0, 10);
    const cleanSummary = String(existing?.summary || '')
      .replace(/^[-*•]\s*/, '')
      .trim();

    return {
      id: preset.id,
      category: preset.category,
      description: preset.description,
      summary: cleanSummary,
      bullets: cleanBullets
    };
  });
}

export async function getFullGlobalProfile(userId) {
  const db = getDb();
  const row = db.prepare(`SELECT profile_text FROM global_profiles WHERE user_id = ?`).get(userId);
  return normalizeGlobalProfile(row ? row.profile_text : '');
}

export function formatGlobalProfileSummary(fullProfile) {
  if (!Array.isArray(fullProfile) || fullProfile.length === 0) {
    return 'No observations recorded yet.';
  }
  const hasAnySummary = fullProfile.some(cat => cat?.summary && cat.summary.trim() !== '');
  if (!hasAnySummary) {
    return 'No observations recorded yet.';
  }

  return fullProfile
    .map((cat, idx) => {
      const summaryText = cat?.summary && cat.summary.trim() !== ''
        ? cat.summary.trim()
        : 'No observations recorded yet.';
      return `- ${idx + 1}. ${cat.category}: ${summaryText}`;
    })
    .join('\n');
}

export async function getGlobalProfile(userId) {
  const fullProfile = await getFullGlobalProfile(userId);
  return formatGlobalProfileSummary(fullProfile);
}

export async function updateGlobalProfileCategories(userId, categoryUpdates) {
  if (!userId || !Array.isArray(categoryUpdates) || categoryUpdates.length === 0) return;

  const db = getDb();
  const updatesById = new Map();

  for (const upd of categoryUpdates) {
    if (upd && upd.id) {
      updatesById.set(upd.id, upd);
    }
  }
  if (updatesById.size === 0) return;

  runInImmediateTransaction(db, () => {
    const row = db.prepare(`SELECT profile_text FROM global_profiles WHERE user_id = ?`).get(userId);
    const currentProfile = normalizeGlobalProfile(row ? row.profile_text : '');

    let didChange = false;
    const mergedProfile = currentProfile.map(cat => {
      const upd = updatesById.get(cat.id);
      if (!upd) return cat;

      const updatedBullets = Array.isArray(upd.bullets)
        ? upd.bullets
            .map(b => String(b || '').replace(/^[-*•]\s*/, '').trim())
            .filter(Boolean)
            .slice(0, 10)
        : cat.bullets;

      const updatedSummary = typeof upd.summary === 'string' && upd.summary.trim() !== ''
        ? upd.summary.replace(/^[-*•]\s*/, '').trim()
        : cat.summary;

      didChange = true;
      return {
        ...cat,
        summary: updatedSummary,
        bullets: updatedBullets
      };
    });

    if (!didChange) return;

    const serialized = JSON.stringify(mergedProfile, null, 2);
    db.prepare(
      `INSERT INTO global_profiles (user_id, profile_text) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET profile_text = excluded.profile_text`
    ).run(userId, serialized);
  });
}

export async function getMbtiProfile(userId) {
  const db = getDb();
  const row = db.prepare(`SELECT mbti_json FROM global_profiles WHERE user_id = ?`).get(userId);
  return normalizeMbtiProfile(row ? row.mbti_json : '{}');
}

export async function applyMbtiProfileUpdates(userId, mbtiUpdates) {
  if (!userId || !Array.isArray(mbtiUpdates) || mbtiUpdates.length === 0) return [];

  const db = getDb();
  let applied = [];

  runInImmediateTransaction(db, () => {
    const row = db.prepare(`SELECT mbti_json FROM global_profiles WHERE user_id = ?`).get(userId);
    const result = applyMbtiUpdatesToState(row ? row.mbti_json : '{}', mbtiUpdates, new Date().toISOString());
    if (!result.changed) return;

    applied = result.applied;
    const serialized = JSON.stringify(result.serializedObject);
    db.prepare(
      `INSERT INTO global_profiles (user_id, profile_text, mbti_json) VALUES (?, '', ?)
       ON CONFLICT(user_id) DO UPDATE SET mbti_json = excluded.mbti_json`
    ).run(userId, serialized);
  });

  return applied;
}

export async function searchGlobalProfileRAG(userId, queryOrKeywords, limit = 5) {
  const fullProfile = await getFullGlobalProfile(userId);
  const rawWords = Array.isArray(queryOrKeywords)
    ? queryOrKeywords
    : String(queryOrKeywords || '').split(/\s+/);
  const cleanKeywords = rawWords
    .map(w => String(w).replace(/[^\w]/g, '').toLowerCase())
    .filter(w => w.length > 2);

  if (cleanKeywords.length === 0) return [];

  const matches = [];
  for (const cat of fullProfile) {
    for (const bullet of cat.bullets) {
      const hay = `${cat.category} ${cat.description} ${bullet}`.toLowerCase();
      let score = 0;
      for (const kw of cleanKeywords) {
        if (hay.includes(kw)) score += 2;
      }
      if (score > 0) {
        matches.push({
          categoryId: cat.id,
          category: cat.category,
          summary: cat.summary,
          bullet,
          score
        });
      }
    }
  }

  matches.sort((a, b) => b.score - a.score);
  return matches.slice(0, limit);
}

// =========================================================================
// CENTRAL MENTOR STYLE SETTINGS & MEMBER PROFILE (PER USER, APPLIES ACROSS ALL THREADS)
// =========================================================================

function normalizeDisplayName(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function normalizeProfileStringList(raw, { maxItems = 25, maxLen = 120 } = {}) {
  let arr = [];
  if (Array.isArray(raw)) {
    arr = raw;
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  }

  const seen = new Set();
  const result = [];
  for (const item of arr) {
    const cleaned = String(item ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }
  return result;
}

function parseStoredStringList(rawJson, opts) {
  if (!rawJson) return [];
  return normalizeProfileStringList(rawJson, opts);
}

function normalizeAllowedDirectoryList(raw, resolver, { maxItems = 20 } = {}) {
  const cleaned = normalizeProfileStringList(raw, { maxItems: maxItems * 2, maxLen: 160 });
  const seen = new Set();
  const result = [];
  for (const item of cleaned) {
    const canonical = resolver(item);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    result.push(canonical);
    if (result.length >= maxItems) break;
  }
  return result;
}

export async function getUserSettings(userId) {
  const defaultObj = {
    ...DEFAULT_MENTOR_SLIDERS,
    masonic_stage: 'public',
    display_name: '',
    preferred_language: DEFAULT_PREFERRED_LANGUAGE,
    affiliate_lodges: [],
    royal_arch_chapters: [],
    side_orders: [],
    grand_lodge_role: '',
    grand_lodge_role_status: '',
    grand_lodge_role_other: '',
    initiated_date: '',
    passed_date: '',
    raised_date: '',
    advanced_date: '',
    acknowledged_date: '',
    exalted_date: '',
    profile_updated_at: null,
    updated_at: null
  };
  if (!userId) return defaultObj;
  const db = getDb();
  const row = db.prepare(
    `SELECT slider_length, slider_prose, slider_depth, slider_tone, masonic_stage,
            display_name, preferred_language, affiliate_lodges_json, royal_arch_chapters_json, side_orders_json,
            grand_lodge_role, grand_lodge_role_status, grand_lodge_role_other,
            initiated_date, passed_date, raised_date,
            advanced_date, acknowledged_date, exalted_date,
            profile_updated_at, updated_at
     FROM user_settings WHERE user_id = ?`
  ).get(String(userId));
  if (!row) return defaultObj;
  const roleKey = normalizeGrandLodgeRole(row.grand_lodge_role);
  return {
    ...normalizeMentorSliders(row),
    masonic_stage: normalizeMasonicStage(row.masonic_stage),
    display_name: normalizeDisplayName(row.display_name),
    preferred_language: normalizePreferredLanguage(row.preferred_language),
    affiliate_lodges: normalizeAllowedDirectoryList(row.affiliate_lodges_json, resolveOfficialLodge),
    royal_arch_chapters: normalizeAllowedDirectoryList(row.royal_arch_chapters_json, resolveOfficialChapter),
    side_orders: parseStoredStringList(row.side_orders_json),
    grand_lodge_role: roleKey,
    grand_lodge_role_status: normalizeGrandLodgeRoleStatus(row.grand_lodge_role_status, roleKey),
    grand_lodge_role_other: normalizeGrandLodgeRoleOther(row.grand_lodge_role_other, roleKey),
    initiated_date: row.initiated_date || '',
    passed_date: row.passed_date || '',
    raised_date: row.raised_date || '',
    advanced_date: row.advanced_date || '',
    acknowledged_date: row.acknowledged_date || '',
    exalted_date: row.exalted_date || '',
    profile_updated_at: row.profile_updated_at || null,
    updated_at: row.updated_at || null
  };
}

export async function updateUserSettings(userId, rawSettings) {
  if (!userId) throw new Error('userId is required to update settings.');
  const db = getDb();
  const normalized = normalizeMentorSliders(rawSettings);
  const existing = db.prepare(
    `SELECT masonic_stage, display_name, preferred_language, affiliate_lodges_json, royal_arch_chapters_json, side_orders_json,
            grand_lodge_role, grand_lodge_role_status, grand_lodge_role_other,
            initiated_date, passed_date, raised_date,
            advanced_date, acknowledged_date, exalted_date,
            profile_updated_at
     FROM user_settings WHERE user_id = ?`
  ).get(String(userId));
  const nextStage =
    rawSettings && Object.prototype.hasOwnProperty.call(rawSettings, 'masonic_stage') && rawSettings.masonic_stage !== undefined
      ? normalizeMasonicStage(rawSettings.masonic_stage)
      : normalizeMasonicStage(existing?.masonic_stage);
  const nextDisplayName = normalizeDisplayName(existing?.display_name);
  const nextPreferredLanguage = normalizePreferredLanguage(existing?.preferred_language);
  const nextAffiliateLodges = normalizeAllowedDirectoryList(existing?.affiliate_lodges_json, resolveOfficialLodge);
  const nextRoyalArchChapters = normalizeAllowedDirectoryList(existing?.royal_arch_chapters_json, resolveOfficialChapter);
  if (rawSettings && Object.prototype.hasOwnProperty.call(rawSettings, 'masonic_stage') && rawSettings.masonic_stage !== undefined) {
    validateStagePrerequisites(nextStage, nextAffiliateLodges, nextRoyalArchChapters);
  }
  const nextSideOrders = parseStoredStringList(existing?.side_orders_json);
  const nextRole = normalizeGrandLodgeRole(existing?.grand_lodge_role);
  const nextRoleStatus = normalizeGrandLodgeRoleStatus(existing?.grand_lodge_role_status, nextRole);
  const nextRoleOther = normalizeGrandLodgeRoleOther(existing?.grand_lodge_role_other, nextRole);
  const nextInitiatedDate = existing?.initiated_date || '';
  const nextPassedDate = existing?.passed_date || '';
  const nextRaisedDate = existing?.raised_date || '';
  const nextAdvancedDate = existing?.advanced_date || '';
  const nextAcknowledgedDate = existing?.acknowledged_date || '';
  const nextExaltedDate = existing?.exalted_date || '';
  const nextProfileUpdatedAt = existing?.profile_updated_at || null;
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO user_settings (
       user_id, slider_length, slider_prose, slider_depth, slider_tone, masonic_stage,
       display_name, preferred_language, affiliate_lodges_json, royal_arch_chapters_json, side_orders_json,
       grand_lodge_role, grand_lodge_role_status, grand_lodge_role_other,
       initiated_date, passed_date, raised_date,
       advanced_date, acknowledged_date, exalted_date,
       profile_updated_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       slider_length = excluded.slider_length,
       slider_prose = excluded.slider_prose,
       slider_depth = excluded.slider_depth,
       slider_tone = excluded.slider_tone,
       masonic_stage = excluded.masonic_stage,
       display_name = excluded.display_name,
       preferred_language = excluded.preferred_language,
       affiliate_lodges_json = excluded.affiliate_lodges_json,
       royal_arch_chapters_json = excluded.royal_arch_chapters_json,
       side_orders_json = excluded.side_orders_json,
       grand_lodge_role = excluded.grand_lodge_role,
       grand_lodge_role_status = excluded.grand_lodge_role_status,
       grand_lodge_role_other = excluded.grand_lodge_role_other,
       initiated_date = excluded.initiated_date,
       passed_date = excluded.passed_date,
       raised_date = excluded.raised_date,
       advanced_date = excluded.advanced_date,
       acknowledged_date = excluded.acknowledged_date,
       exalted_date = excluded.exalted_date,
       profile_updated_at = excluded.profile_updated_at,
       updated_at = excluded.updated_at`
  ).run(
    String(userId),
    normalized.slider_length,
    normalized.slider_prose,
    normalized.slider_depth,
    normalized.slider_tone,
    nextStage,
    nextDisplayName,
    nextPreferredLanguage,
    JSON.stringify(nextAffiliateLodges),
    JSON.stringify(nextRoyalArchChapters),
    JSON.stringify(nextSideOrders),
    nextRole,
    nextRoleStatus,
    nextRoleOther,
    nextInitiatedDate,
    nextPassedDate,
    nextRaisedDate,
    nextAdvancedDate,
    nextAcknowledgedDate,
    nextExaltedDate,
    nextProfileUpdatedAt,
    nowIso
  );
  return {
    ...normalized,
    masonic_stage: nextStage,
    display_name: nextDisplayName,
    preferred_language: nextPreferredLanguage,
    affiliate_lodges: nextAffiliateLodges,
    royal_arch_chapters: nextRoyalArchChapters,
    side_orders: nextSideOrders,
    grand_lodge_role: nextRole,
    grand_lodge_role_status: nextRoleStatus,
    grand_lodge_role_other: nextRoleOther,
    initiated_date: nextInitiatedDate,
    passed_date: nextPassedDate,
    raised_date: nextRaisedDate,
    advanced_date: nextAdvancedDate,
    acknowledged_date: nextAcknowledgedDate,
    exalted_date: nextExaltedDate,
    profile_updated_at: nextProfileUpdatedAt,
    updated_at: nowIso
  };
}

export async function updateUserProfile(userId, rawProfile = {}) {
  if (!userId) throw new Error('userId is required to update profile.');
  const db = getDb();
  const hasOwn = (key) => rawProfile && Object.prototype.hasOwnProperty.call(rawProfile, key) && rawProfile[key] !== undefined;
  const existing = db.prepare(
    `SELECT slider_length, slider_prose, slider_depth, slider_tone, masonic_stage,
            display_name, preferred_language, affiliate_lodges_json, royal_arch_chapters_json, side_orders_json,
            grand_lodge_role, grand_lodge_role_status, grand_lodge_role_other,
            initiated_date, passed_date, raised_date,
            advanced_date, acknowledged_date, exalted_date
     FROM user_settings WHERE user_id = ?`
  ).get(String(userId));
  const sliders = existing ? normalizeMentorSliders(existing) : { ...DEFAULT_MENTOR_SLIDERS };
  const nextDisplayName = hasOwn('display_name')
    ? normalizeDisplayName(rawProfile.display_name)
    : normalizeDisplayName(existing?.display_name);
  const nextPreferredLanguage = hasOwn('preferred_language')
    ? normalizePreferredLanguage(rawProfile.preferred_language)
    : normalizePreferredLanguage(existing?.preferred_language);
  const nextStage = hasOwn('masonic_stage')
    ? normalizeMasonicStage(rawProfile.masonic_stage)
    : normalizeMasonicStage(existing?.masonic_stage);
  const nextAffiliateLodges = hasOwn('affiliate_lodges')
    ? normalizeAllowedDirectoryList(rawProfile.affiliate_lodges, resolveOfficialLodge)
    : normalizeAllowedDirectoryList(existing?.affiliate_lodges_json, resolveOfficialLodge);
  const nextRoyalArchChapters = hasOwn('royal_arch_chapters')
    ? normalizeAllowedDirectoryList(rawProfile.royal_arch_chapters, resolveOfficialChapter)
    : normalizeAllowedDirectoryList(existing?.royal_arch_chapters_json, resolveOfficialChapter);
  validateStagePrerequisites(nextStage, nextAffiliateLodges, nextRoyalArchChapters);
  const nextSideOrders = hasOwn('side_orders')
    ? normalizeProfileStringList(rawProfile.side_orders)
    : parseStoredStringList(existing?.side_orders_json);
  const nextRole = hasOwn('grand_lodge_role')
    ? normalizeGrandLodgeRole(rawProfile.grand_lodge_role)
    : normalizeGrandLodgeRole(existing?.grand_lodge_role);
  const nextRoleStatus = hasOwn('grand_lodge_role_status')
    ? normalizeGrandLodgeRoleStatus(rawProfile.grand_lodge_role_status, nextRole)
    : normalizeGrandLodgeRoleStatus(existing?.grand_lodge_role_status, nextRole);
  const nextRoleOther = hasOwn('grand_lodge_role_other')
    ? normalizeGrandLodgeRoleOther(rawProfile.grand_lodge_role_other, nextRole)
    : normalizeGrandLodgeRoleOther(existing?.grand_lodge_role_other, nextRole);
  const nextInitiatedDate = hasOwn('initiated_date')
    ? normalizeIsoDate(rawProfile.initiated_date)
    : (existing?.initiated_date || '');
  const nextPassedDate = hasOwn('passed_date')
    ? normalizeIsoDate(rawProfile.passed_date)
    : (existing?.passed_date || '');
  const nextRaisedDate = hasOwn('raised_date')
    ? normalizeIsoDate(rawProfile.raised_date)
    : (existing?.raised_date || '');
  const nextAdvancedDate = hasOwn('advanced_date')
    ? normalizeIsoDate(rawProfile.advanced_date)
    : (existing?.advanced_date || '');
  const nextAcknowledgedDate = hasOwn('acknowledged_date')
    ? normalizeIsoDate(rawProfile.acknowledged_date)
    : (existing?.acknowledged_date || '');
  const nextExaltedDate = hasOwn('exalted_date')
    ? normalizeIsoDate(rawProfile.exalted_date)
    : (existing?.exalted_date || '');
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO user_settings (
       user_id, slider_length, slider_prose, slider_depth, slider_tone, masonic_stage,
       display_name, preferred_language, affiliate_lodges_json, royal_arch_chapters_json, side_orders_json,
       grand_lodge_role, grand_lodge_role_status, grand_lodge_role_other,
       initiated_date, passed_date, raised_date,
       advanced_date, acknowledged_date, exalted_date,
       profile_updated_at, updated_at
     )
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       masonic_stage = excluded.masonic_stage,
       display_name = excluded.display_name,
       preferred_language = excluded.preferred_language,
       affiliate_lodges_json = excluded.affiliate_lodges_json,
       royal_arch_chapters_json = excluded.royal_arch_chapters_json,
       side_orders_json = excluded.side_orders_json,
       grand_lodge_role = excluded.grand_lodge_role,
       grand_lodge_role_status = excluded.grand_lodge_role_status,
       grand_lodge_role_other = excluded.grand_lodge_role_other,
       initiated_date = excluded.initiated_date,
       passed_date = excluded.passed_date,
       raised_date = excluded.raised_date,
       advanced_date = excluded.advanced_date,
       acknowledged_date = excluded.acknowledged_date,
       exalted_date = excluded.exalted_date,
       profile_updated_at = excluded.profile_updated_at,
       updated_at = excluded.updated_at`
  ).run(
    String(userId),
    sliders.slider_length,
    sliders.slider_prose,
    sliders.slider_depth,
    sliders.slider_tone,
    nextStage,
    nextDisplayName,
    nextPreferredLanguage,
    JSON.stringify(nextAffiliateLodges),
    JSON.stringify(nextRoyalArchChapters),
    JSON.stringify(nextSideOrders),
    nextRole,
    nextRoleStatus,
    nextRoleOther,
    nextInitiatedDate,
    nextPassedDate,
    nextRaisedDate,
    nextAdvancedDate,
    nextAcknowledgedDate,
    nextExaltedDate,
    nowIso,
    nowIso
  );

  syncUserMasonicRagRecordsSync(db, String(userId));

  return getUserSettings(userId);
}

// =========================================================================
// THREADS (CONVERSATIONS)
// =========================================================================

export async function createThreadWithLimit(userId, title = 'New Conversation', maxThreads = null) {
  const db = getDb();
  const cleanTitle = String(title || 'New Conversation').trim().slice(0, 120) || 'New Conversation';

  return runInImmediateTransaction(db, () => {
    if (typeof maxThreads === 'number') {
      const row = db.prepare(
        `SELECT COUNT(*) AS cnt FROM threads
         WHERE user_id = ? AND COALESCE(is_deleted, 0) = 0 AND COALESCE(lesson_course, '') = ''`
      ).get(String(userId));
      const count = Number(row?.cnt || 0);
      if (count >= maxThreads) {
        return {
          ok: false,
          code: 'THREAD_LIMIT',
          count,
          maxThreads
        };
      }
    }

    const res = db.prepare(
      `INSERT INTO threads (user_id, title) VALUES (?, ?)`
    ).run(String(userId), cleanTitle);
    const id = Number(res.lastInsertRowid);
    const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(id);
    return { ok: true, thread };
  });
}

export async function getThread(threadId) {
  const db = getDb();
  return db.prepare(`SELECT * FROM threads WHERE id = ?`).get(Number(threadId)) || null;
}

export async function getUserThreads(userId) {
  const db = getDb();
  return db.prepare(
    `SELECT * FROM threads
     WHERE user_id = ? AND COALESCE(is_deleted, 0) = 0
     ORDER BY updated_at DESC, id DESC`
  ).all(String(userId));
}

export async function updateThreadTitle(threadId, title) {
  const db = getDb();
  const clean = String(title || '').trim().slice(0, 120);
  if (!clean) return;
  db.prepare(`UPDATE threads SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(clean, Number(threadId));
}

export async function updateThreadNotes(threadId, notesText) {
  const db = getDb();
  db.prepare(`UPDATE threads SET notes = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(String(notesText ?? ''), Number(threadId));
}

export async function deleteThread(threadId) {
  const db = getDb();
  db.prepare(`UPDATE threads SET is_deleted = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(Number(threadId));
}

export async function incrementThreadAndUserTurns(threadId, userId) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  return runInImmediateTransaction(db, () => {
    db.prepare(`UPDATE threads SET turn_count = turn_count + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(Number(threadId));
    db.prepare(
      `INSERT INTO user_milestone_state (user_id, total_turns, updated_at)
       VALUES (?, 1, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         total_turns = user_milestone_state.total_turns + 1,
         updated_at = excluded.updated_at`
    ).run(String(userId), nowIso);
    const state = db.prepare(`SELECT total_turns FROM user_milestone_state WHERE user_id = ?`).get(String(userId));
    return Number(state?.total_turns || 0);
  });
}

// =========================================================================
// MESSAGES & CROSS-THREAD MEMORY (FTS5)
// =========================================================================

export async function saveMessage(threadId, userId, role, contentObj) {
  const db = getDb();
  const serialized = JSON.stringify(contentObj);
  const wordCount = computeMessageWordCount(role, serialized);
  db.prepare(`INSERT INTO messages (thread_id, user_id, role, content, word_count) VALUES (?, ?, ?, ?, ?)`).run(
    Number(threadId),
    String(userId),
    String(role),
    serialized,
    wordCount
  );
  db.prepare(`UPDATE threads SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(Number(threadId));
}

export async function getMessages(threadId) {
  const db = getDb();
  const rows = db.prepare(
    `SELECT id, role, content, timestamp FROM messages WHERE thread_id = ? ORDER BY id ASC`
  ).all(Number(threadId));
  return rows.map(row => {
    let parts = [];
    try { parts = JSON.parse(row.content); } catch { parts = [{ text: String(row.content || '') }]; }
    return {
      id: row.id,
      role: row.role,
      parts,
      timestamp: row.timestamp
    };
  });
}

export const MAX_SEARCH_LIMIT = 20;
export const MAX_FTS_KEYWORDS = 10;
export const MAX_KEYWORD_CHARS = 40;

function extractMessageDisplayText(role, rawContent) {
  try {
    const parts = JSON.parse(rawContent);
    const rawText = parts?.[0]?.text || '';
    if (role === 'model') {
      try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed.reply === 'string') return parsed.reply;
      } catch {}
    }
    return rawText;
  } catch {
    return String(rawContent || '');
  }
}

function computeMessageWordCount(role, rawContent) {
  if (role !== 'user' && role !== 'model') return 0;
  const txt = extractMessageDisplayText(role, rawContent).trim();
  return txt ? txt.split(/\s+/).length : 0;
}

/**
 * FTS5 search across non-deleted threads belonging to a user, plus personal
 * Masonic records (Profile degree dates & checked-off Passport activities)
 * for non-current-thread scopes.
 * Supports explicit scope separation:
 * - 'current': only earlier messages in `currentThreadId` (older than `beforeMessageId` or latest `excludeRecentInCurrentThread` user/model messages)
 * - 'other': messages in threads other than `currentThreadId` + matching Masonic records
 * - 'all': all non-deleted threads (excluding recent window in `currentThreadId`) + matching Masonic records
 */
export async function searchUserMessagesFTS(
  userId,
  queryOrKeywords,
  {
    limit = 6,
    scope = 'all',
    currentThreadId = null,
    excludeRecentInCurrentThread = 16,
    beforeMessageId = null,
    includeMasonicRecords = true,
    recordLimit = null,
    excludeRecordTypes = []
  } = {}
) {
  const db = getDb();
  const rawTerms = Array.isArray(queryOrKeywords)
    ? queryOrKeywords
    : String(queryOrKeywords || '').split(/\s+OR\s+|\s+/i);

  const terms = Array.from(new Set(
    rawTerms
      .map(w => String(w || '').replace(/[^\w]/g, '').toLowerCase().slice(0, MAX_KEYWORD_CHARS))
      .filter(w => w.length > 2 || SHORT_MASONIC_TERMS.has(w))
  )).slice(0, MAX_FTS_KEYWORDS);

  if (terms.length === 0) return [];

  const normalizedScope = scope === 'current' || scope === 'other' ? scope : 'all';
  const parsedBeforeId =
    Number.isInteger(Number(beforeMessageId)) && Number(beforeMessageId) > 0
      ? Number(beforeMessageId)
      : null;

  if (normalizedScope === 'current' && !currentThreadId) return [];

  const safeLimit = Math.max(1, Math.min(MAX_SEARCH_LIMIT, parseInt(limit, 10) || 6));
  const safeRecordLimit = Math.max(1, Math.min(41, parseInt(recordLimit, 10) || Math.max(safeLimit, 12)));
  const safeExclude = Math.max(0, Math.min(200, parseInt(excludeRecentInCurrentThread, 10) || 0));
  const ftsMatchQuery = terms
    .map(t => (t.length <= 2 || /^\d+$/.test(t) ? `"${t}"` : `"${t}"*`))
    .join(' OR ');

  let minExcludedId = null;
  if (normalizedScope !== 'other' && currentThreadId) {
    if (parsedBeforeId !== null) {
      minExcludedId = parsedBeforeId;
    } else if (safeExclude > 0) {
      const minRow = db.prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(MIN(sub.id), 0) AS min_id
         FROM (
           SELECT id FROM messages
           WHERE thread_id = ? AND role IN ('user', 'model')
           ORDER BY id DESC LIMIT ?
         ) sub`
      ).get(Number(currentThreadId), safeExclude);
      if (Number(minRow?.cnt || 0) < safeExclude && normalizedScope === 'current') {
        return [];
      }
      minExcludedId = Number(minRow?.min_id || 0);
    }
  }

  try {
    let rows;
    if (normalizedScope === 'current') {
      rows = minExcludedId !== null
        ? db.prepare(
            `SELECT m.id, m.thread_id, t.title AS thread_title, m.role, m.content, m.timestamp
             FROM messages_fts fts
             JOIN messages m ON fts.rowid = m.id
             JOIN threads t ON m.thread_id = t.id
             WHERE fts.user_id = ?
               AND COALESCE(t.is_deleted, 0) = 0
               AND m.role IN ('user', 'model')
               AND m.thread_id = ?
               AND m.id < ?
               AND messages_fts MATCH ?
             ORDER BY m.id DESC
             LIMIT ?`
          ).all(String(userId), Number(currentThreadId), minExcludedId, ftsMatchQuery, safeLimit)
        : db.prepare(
            `SELECT m.id, m.thread_id, t.title AS thread_title, m.role, m.content, m.timestamp
             FROM messages_fts fts
             JOIN messages m ON fts.rowid = m.id
             JOIN threads t ON m.thread_id = t.id
             WHERE fts.user_id = ?
               AND COALESCE(t.is_deleted, 0) = 0
               AND m.role IN ('user', 'model')
               AND m.thread_id = ?
               AND messages_fts MATCH ?
             ORDER BY m.id DESC
             LIMIT ?`
          ).all(String(userId), Number(currentThreadId), ftsMatchQuery, safeLimit);
    } else if (normalizedScope === 'other') {
      rows = currentThreadId
        ? db.prepare(
            `SELECT m.id, m.thread_id, t.title AS thread_title, m.role, m.content, m.timestamp
             FROM messages_fts fts
             JOIN messages m ON fts.rowid = m.id
             JOIN threads t ON m.thread_id = t.id
             WHERE fts.user_id = ?
               AND COALESCE(t.is_deleted, 0) = 0
               AND m.role IN ('user', 'model')
               AND m.thread_id != ?
               AND messages_fts MATCH ?
             ORDER BY m.id DESC
             LIMIT ?`
          ).all(String(userId), Number(currentThreadId), ftsMatchQuery, safeLimit)
        : db.prepare(
            `SELECT m.id, m.thread_id, t.title AS thread_title, m.role, m.content, m.timestamp
             FROM messages_fts fts
             JOIN messages m ON fts.rowid = m.id
             JOIN threads t ON m.thread_id = t.id
             WHERE fts.user_id = ?
               AND COALESCE(t.is_deleted, 0) = 0
               AND m.role IN ('user', 'model')
               AND messages_fts MATCH ?
             ORDER BY m.id DESC
             LIMIT ?`
          ).all(String(userId), ftsMatchQuery, safeLimit);
    } else {
      rows = currentThreadId && minExcludedId !== null
        ? db.prepare(
            `SELECT m.id, m.thread_id, t.title AS thread_title, m.role, m.content, m.timestamp
             FROM messages_fts fts
             JOIN messages m ON fts.rowid = m.id
             JOIN threads t ON m.thread_id = t.id
             WHERE fts.user_id = ?
               AND COALESCE(t.is_deleted, 0) = 0
               AND m.role IN ('user', 'model')
               AND (m.thread_id != ? OR m.id < ?)
               AND messages_fts MATCH ?
             ORDER BY m.id DESC
             LIMIT ?`
          ).all(String(userId), Number(currentThreadId), minExcludedId, ftsMatchQuery, safeLimit)
        : db.prepare(
            `SELECT m.id, m.thread_id, t.title AS thread_title, m.role, m.content, m.timestamp
             FROM messages_fts fts
             JOIN messages m ON fts.rowid = m.id
             JOIN threads t ON m.thread_id = t.id
             WHERE fts.user_id = ?
               AND COALESCE(t.is_deleted, 0) = 0
               AND m.role IN ('user', 'model')
               AND messages_fts MATCH ?
             ORDER BY m.id DESC
             LIMIT ?`
          ).all(String(userId), ftsMatchQuery, safeLimit);
    }

    const messageMatches = rows.map(row => ({
      id: row.id,
      source: 'thread_message',
      threadId: row.thread_id,
      threadTitle: row.thread_title || 'Conversation',
      role: row.role,
      text: extractMessageDisplayText(row.role, row.content).slice(0, 700),
      timestamp: row.timestamp
    }));

    if (normalizedScope !== 'current' && includeMasonicRecords) {
      const excludedTypes = Array.isArray(excludeRecordTypes)
        ? excludeRecordTypes.map(t => String(t || '').trim()).filter(Boolean)
        : [];
      const excludeSql = excludedTypes.length > 0
        ? ` AND r.record_type NOT IN (${excludedTypes.map(() => '?').join(', ')})`
        : '';
      const recordRows = db.prepare(
        `SELECT r.id, r.record_key, r.record_type, r.title, r.display_text, r.updated_at
         FROM user_rag_records_fts fts
         JOIN user_rag_records r ON fts.rowid = r.id
         WHERE fts.user_id = ?${excludeSql}
           AND user_rag_records_fts MATCH ?
         ORDER BY bm25(user_rag_records_fts) ASC, r.id ASC
         LIMIT ?`
      ).all(String(userId), ...excludedTypes, ftsMatchQuery, safeRecordLimit);

      const recordMatches = recordRows.map(r => ({
        id: r.id,
        source: 'masonic_record',
        recordType: r.record_type,
        recordKey: r.record_key,
        threadId: null,
        threadTitle: r.title,
        role: 'record',
        text: r.display_text,
        timestamp: r.updated_at
      }));

      return [...recordMatches, ...messageMatches];
    }

    return messageMatches;
  } catch (e) {
    console.error('[CROSS-THREAD FTS ERROR]:', e);
    return [];
  }
}

/**
 * Retrieves brief recent excerpts from the user's other active threads so the Mentor
 * maintains continuity across threads even without keyword overlap.
 */
export async function getRecentCrossThreadContext(userId, excludeThreadId = null, limit = 4) {
  const db = getDb();
  const safeLimit = Math.max(1, Math.min(10, Number(limit) || 4));
  const otherThreads = excludeThreadId
    ? db.prepare(
        `SELECT id, title, updated_at FROM threads
         WHERE user_id = ? AND id != ? AND COALESCE(is_deleted, 0) = 0 AND turn_count > 0
         ORDER BY updated_at DESC LIMIT ?`
      ).all(String(userId), Number(excludeThreadId), safeLimit)
    : db.prepare(
        `SELECT id, title, updated_at FROM threads
         WHERE user_id = ? AND COALESCE(is_deleted, 0) = 0 AND turn_count > 0
         ORDER BY updated_at DESC LIMIT ?`
      ).all(String(userId), safeLimit);

  const snippets = [];
  for (const th of otherThreads) {
    const msgs = db.prepare(
      `SELECT role, content FROM messages
       WHERE thread_id = ? AND role IN ('user', 'model')
       ORDER BY id DESC LIMIT 2`
    ).all(th.id).reverse();
    if (msgs.length === 0) continue;
    const formatted = msgs
      .map(m => `${m.role === 'user' ? 'Brother' : 'Mentor'}: ${extractMessageDisplayText(m.role, m.content).replace(/\s+/g, ' ').trim().slice(0, 260)}`)
      .join(' | ');
    snippets.push({
      threadId: th.id,
      threadTitle: th.title || 'Conversation',
      updatedAt: th.updated_at,
      excerpt: formatted
    });
  }
  return snippets;
}

// =========================================================================
// RATE LIMITS & ATOMIC QUOTA COMMIT
// =========================================================================

export function getUtcHourWindow(now = Date.now()) {
  const startMs = Math.floor(now / 3_600_000) * 3_600_000;
  return { startMs, resetAt: startMs + 3_600_000 };
}

export function getUtcWeekWindow(now = Date.now()) {
  const d = new Date(now);
  const daysSinceMonday = (d.getUTCDay() + 6) % 7;
  const startMs = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysSinceMonday, 0, 0, 0, 0);
  return { startMs, resetAt: startMs + 7 * 86_400_000 };
}

function normalizeRateLimitsInput(limitsOrMaxHour) {
  if (typeof limitsOrMaxHour === 'number') {
    return { maxPerHour: limitsOrMaxHour, maxPerWeek: null };
  }
  if (!limitsOrMaxHour || typeof limitsOrMaxHour !== 'object') {
    return { maxPerHour: null, maxPerWeek: null };
  }
  return {
    maxPerHour: typeof limitsOrMaxHour.maxPerHour === 'number' ? limitsOrMaxHour.maxPerHour : null,
    maxPerWeek: typeof limitsOrMaxHour.maxPerWeek === 'number' ? limitsOrMaxHour.maxPerWeek : null
  };
}

function queryTurnRateLimitStatus(db, userId, limitsOrMaxHour = 15, now = Date.now()) {
  const { maxPerHour, maxPerWeek } = normalizeRateLimitsInput(limitsOrMaxHour);
  const hourWin = getUtcHourWindow(now);
  const weekWin = getUtcWeekWindow(now);

  let hourly = null;
  if (typeof maxPerHour === 'number') {
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM turn_logs WHERE user_id = ? AND created_at >= ?`).get(String(userId), hourWin.startMs);
    const used = Number(row?.cnt || 0);
    hourly = {
      used,
      max: maxPerHour,
      remaining: Math.max(0, maxPerHour - used),
      resetAt: hourWin.resetAt
    };
  }

  let weekly = null;
  if (typeof maxPerWeek === 'number') {
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM turn_logs WHERE user_id = ? AND created_at >= ?`).get(String(userId), weekWin.startMs);
    const used = Number(row?.cnt || 0);
    weekly = {
      used,
      max: maxPerWeek,
      remaining: Math.max(0, maxPerWeek - used),
      resetAt: weekWin.resetAt
    };
  }

  return {
    serverNow: now,
    max: hourly ? hourly.max : (weekly ? weekly.max : 0),
    used: hourly ? hourly.used : (weekly ? weekly.used : 0),
    remaining: Math.min(
      hourly ? hourly.remaining : Infinity,
      weekly ? weekly.remaining : Infinity
    ),
    resetAt: hourly ? hourly.resetAt : (weekly ? weekly.resetAt : hourWin.resetAt),
    hourly,
    weekly
  };
}

export function getTurnRateLimitStatus(userId, limitsOrMaxHour = 15, now = Date.now()) {
  const db = getDb();
  return queryTurnRateLimitStatus(db, userId, limitsOrMaxHour, now);
}

export function checkAndRecordActionRateLimit(userId, action, { maxRequests = 20, windowMs = 15 * 60_000, now = Date.now() } = {}) {
  const db = getDb();
  return runInImmediateTransaction(db, () => {
    const cutoff = now - windowMs;
    db.prepare(`DELETE FROM action_rate_logs WHERE created_at < ?`).run(now - 24 * 3_600_000);
    const row = db.prepare(
      `SELECT COUNT(*) AS cnt, MIN(created_at) AS oldest FROM action_rate_logs WHERE user_id = ? AND action = ? AND created_at >= ?`
    ).get(String(userId), String(action), cutoff);
    const cnt = Number(row?.cnt || 0);
    if (cnt >= maxRequests) {
      const oldest = Number(row?.oldest || now);
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return { allowed: false, retryAfterSeconds };
    }
    db.prepare(`INSERT INTO action_rate_logs (user_id, action, created_at) VALUES (?, ?, ?)`).run(String(userId), String(action), now);
    return { allowed: true, retryAfterSeconds: 0 };
  });
}

export function commitChatTurnQuotaAndMessage({ userId, threadId, userLimits, userContentObj, now = Date.now() }) {
  const db = getDb();
  return runInImmediateTransaction(db, () => {
    const hasCap = typeof userLimits?.maxTurnsPerHour === 'number' || typeof userLimits?.maxTurnsPerWeek === 'number';
    let turnLogId = null;
    if (hasCap) {
      const status = queryTurnRateLimitStatus(db, userId, {
        maxPerHour: userLimits.maxTurnsPerHour,
        maxPerWeek: userLimits.maxTurnsPerWeek
      }, now);
      if (status.hourly && status.hourly.max === 0) {
        return { ok: false, reason: 'HOURLY_LIMIT', rateLimit: status };
      }
      if (status.hourly && status.hourly.remaining <= 0) {
        return { ok: false, reason: 'HOURLY_LIMIT', rateLimit: status };
      }
      if (status.weekly && status.weekly.remaining <= 0) {
        return { ok: false, reason: 'WEEKLY_LIMIT', rateLimit: status };
      }
      const turnRes = db.prepare(`INSERT INTO turn_logs (user_id, created_at) VALUES (?, ?)`).run(String(userId), now);
      turnLogId = Number(turnRes.lastInsertRowid) || null;
    }

    const serialized = JSON.stringify(userContentObj);
    const wordCount = computeMessageWordCount('user', serialized);
    const msgRes = db.prepare(`INSERT INTO messages (thread_id, user_id, role, content, word_count) VALUES (?, ?, 'user', ?, ?)`).run(
      Number(threadId),
      String(userId),
      serialized,
      wordCount
    );
    const userMessageId = Number(msgRes.lastInsertRowid) || null;
    db.prepare(`UPDATE threads SET updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(Number(threadId));

    const updatedRateLimit = hasCap
      ? queryTurnRateLimitStatus(db, userId, {
          maxPerHour: userLimits.maxTurnsPerHour,
          maxPerWeek: userLimits.maxTurnsPerWeek
        }, now)
      : null;

    return { ok: true, rateLimit: updatedRateLimit, turnLogId, userMessageId };
  });
}

export function rollbackFailedChatTurn({ turnLogId = null, userMessageId = null } = {}) {
  if (!turnLogId && !userMessageId) return;
  const db = getDb();
  runInImmediateTransaction(db, () => {
    if (turnLogId) {
      db.prepare(`DELETE FROM turn_logs WHERE id = ?`).run(Number(turnLogId));
    }
    if (userMessageId) {
      db.prepare(`DELETE FROM messages WHERE id = ?`).run(Number(userMessageId));
    }
  });
}

// =========================================================================
// ADMIN USAGE STATS
// =========================================================================

export async function getAdminUsageStats() {
  const db = getDb();
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const userMap = new Map();
  const ensureUser = (userId, fallbackEmail = '') => {
    if (!userId) return null;
    if (!userMap.has(userId)) {
      userMap.set(userId, {
        userId,
        fallbackEmail: fallbackEmail || '',
        totalThreads: 0,
        activeThreads: 0,
        totalTurns: 0,
        totalWords: 0,
        turnsLast7Days: 0,
        wordsLast7Days: 0,
        lastActiveMs: null
      });
    } else if (fallbackEmail && !userMap.get(userId).fallbackEmail) {
      userMap.get(userId).fallbackEmail = fallbackEmail;
    }
    return userMap.get(userId);
  };

  for (const table of ['user_agreements', 'global_profiles', 'threads']) {
    const rows = db.prepare(`SELECT DISTINCT user_id FROM ${table} WHERE user_id IS NOT NULL AND user_id != ''`).all();
    for (const r of rows) ensureUser(r.user_id);
  }
  for (const table of ['user_bans', 'moderation_logs']) {
    const rows = db.prepare(`SELECT user_id, user_email FROM ${table} WHERE user_id IS NOT NULL AND user_id != ''`).all();
    for (const r of rows) ensureUser(r.user_id, r.user_email || '');
  }

  const threadRows = db.prepare(
    `SELECT id, user_id, turn_count, COALESCE(is_deleted, 0) AS is_deleted, created_at, updated_at FROM threads`
  ).all();

  const threadById = new Map();
  for (const t of threadRows) {
    if (!t.user_id) continue;
    const u = ensureUser(t.user_id);
    u.totalThreads += 1;
    if (!t.is_deleted) u.activeThreads += 1;

    const updatedMs = parseSqliteTimestampMs(t.updated_at) ?? parseSqliteTimestampMs(t.created_at);
    if (updatedMs !== null && (u.lastActiveMs === null || updatedMs > u.lastActiveMs)) {
      u.lastActiveMs = updatedMs;
    }

    threadById.set(t.id, {
      userId: t.user_id,
      fallbackTurns: Number(t.turn_count) || 0,
      modelMsgCount: 0,
      words: 0
    });
  }

  const threadMsgRows = db.prepare(
    `SELECT thread_id, user_id,
            SUM(CASE WHEN role = 'model' THEN 1 ELSE 0 END) AS model_msg_count,
            SUM(COALESCE(word_count, 0)) AS words,
            MAX(timestamp) AS max_ts
     FROM messages
     WHERE role IN ('user', 'model')
     GROUP BY thread_id, user_id`
  ).all();

  for (const row of threadMsgRows) {
    const thStats = threadById.get(row.thread_id);
    const u = ensureUser(row.user_id);
    if (!thStats || !u) continue;

    thStats.words += Number(row.words) || 0;
    thStats.modelMsgCount += Number(row.model_msg_count) || 0;

    const tsMs = parseSqliteTimestampMs(row.max_ts);
    if (tsMs !== null && (u.lastActiveMs === null || tsMs > u.lastActiveMs)) {
      u.lastActiveMs = tsMs;
    }
  }

  const recentMsgRows = db.prepare(
    `SELECT user_id,
            SUM(CASE WHEN role = 'model' THEN 1 ELSE 0 END) AS turns_7d,
            SUM(COALESCE(word_count, 0)) AS words_7d
     FROM messages
     WHERE role IN ('user', 'model') AND datetime(timestamp) >= datetime(?)
     GROUP BY user_id`
  ).all(sevenDaysAgoIso);

  for (const row of recentMsgRows) {
    const u = ensureUser(row.user_id);
    if (!u) continue;
    u.turnsLast7Days += Number(row.turns_7d) || 0;
    u.wordsLast7Days += Number(row.words_7d) || 0;
  }

  for (const thStats of threadById.values()) {
    const u = userMap.get(thStats.userId);
    if (!u) continue;
    u.totalTurns += thStats.modelMsgCount > 0 ? thStats.modelMsgCount : thStats.fallbackTurns;
    u.totalWords += thStats.words;
  }

  const byUserId = new Map();
  for (const [userId, u] of userMap.entries()) {
    byUserId.set(userId, {
      userId,
      fallbackEmail: u.fallbackEmail,
      totalThreads: u.totalThreads,
      activeThreads: u.activeThreads,
      totalTurns: u.totalTurns,
      totalWords: u.totalWords,
      avgTurnsPerThread: u.totalThreads > 0 ? Number((u.totalTurns / u.totalThreads).toFixed(1)) : 0,
      avgWordsPerThread: u.totalThreads > 0 ? Math.round(u.totalWords / u.totalThreads) : 0,
      turnsLast7Days: u.turnsLast7Days,
      wordsLast7Days: u.wordsLast7Days,
      rolling7dTurnsPerDay: Number((u.turnsLast7Days / 7).toFixed(1)),
      rolling7dWordsPerDay: Math.round(u.wordsLast7Days / 7),
      lastActiveAt: u.lastActiveMs ? new Date(u.lastActiveMs).toISOString() : null
    });
  }

  return byUserId;
}

// =========================================================================
// GLNZ KNOWLEDGE LIBRARY (GOOGLE DRIVE SYNC + HYBRID FTS5/VECTOR RAG)
// =========================================================================

export function getAllKnowledgeDocuments() {
  const db = getDb();
  return db.prepare(`SELECT * FROM knowledge_documents ORDER BY folder_path ASC, name ASC`).all();
}

export function upsertKnowledgeDocumentWithChunks(docMeta, chunks = []) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  return runInImmediateTransaction(db, () => {
    db.prepare(
      `INSERT INTO knowledge_documents (
        drive_file_id, name, folder_path, category, min_stage, min_stage_rank,
        mime_type, modified_time, checksum, page_count, chunk_count, status, error_message, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(drive_file_id) DO UPDATE SET
        name = excluded.name,
        folder_path = excluded.folder_path,
        category = excluded.category,
        min_stage = excluded.min_stage,
        min_stage_rank = excluded.min_stage_rank,
        mime_type = excluded.mime_type,
        modified_time = excluded.modified_time,
        checksum = excluded.checksum,
        page_count = excluded.page_count,
        chunk_count = excluded.chunk_count,
        status = excluded.status,
        error_message = excluded.error_message,
        synced_at = excluded.synced_at`
    ).run(
      String(docMeta.driveFileId),
      String(docMeta.name || ''),
      String(docMeta.folderPath || ''),
      String(docMeta.category || 'general'),
      normalizeMasonicStage(docMeta.minStage),
      Number.isFinite(Number(docMeta.minStageRank)) ? Number(docMeta.minStageRank) : getMasonicStageRank(docMeta.minStage),
      String(docMeta.mimeType || ''),
      String(docMeta.modifiedTime || ''),
      String(docMeta.checksum || ''),
      Number(docMeta.pageCount) || 0,
      chunks.length,
      String(docMeta.status || 'synced'),
      String(docMeta.errorMessage || ''),
      nowIso
    );

    db.prepare(`DELETE FROM knowledge_chunks WHERE drive_file_id = ?`).run(String(docMeta.driveFileId));

    const insertChunk = db.prepare(
      `INSERT INTO knowledge_chunks (
        drive_file_id, chunk_index, page_start, page_end, section_heading, content, embedding
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (let i = 0; i < chunks.length; i++) {
      const ch = chunks[i];
      insertChunk.run(
        String(docMeta.driveFileId),
        i,
        Number(ch.pageStart) || 1,
        Number(ch.pageEnd) || Number(ch.pageStart) || 1,
        String(ch.sectionHeading || ''),
        String(ch.content || ''),
        ch.embedding
      );
    }

    invalidateKnowledgeVectorCache();
    return { driveFileId: String(docMeta.driveFileId), chunkCount: chunks.length };
  });
}

export function updateKnowledgeDocumentMetadataOnly(driveFileId, meta) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE knowledge_documents
     SET name = ?, folder_path = ?, category = ?, min_stage = ?, min_stage_rank = ?, modified_time = ?, synced_at = ?
     WHERE drive_file_id = ?`
  ).run(
    String(meta.name || ''),
    String(meta.folderPath || ''),
    String(meta.category || 'general'),
    normalizeMasonicStage(meta.minStage),
    Number.isFinite(Number(meta.minStageRank)) ? Number(meta.minStageRank) : getMasonicStageRank(meta.minStage),
    String(meta.modifiedTime || ''),
    nowIso,
    String(driveFileId)
  );
  invalidateKnowledgeVectorCache();
}

export function deleteKnowledgeDocument(driveFileId) {
  const db = getDb();
  const res = db.prepare(`DELETE FROM knowledge_documents WHERE drive_file_id = ?`).run(String(driveFileId));
  invalidateKnowledgeVectorCache();
  return res;
}

export function recordKnowledgeSyncStatus({ status = 'ok', summary = {}, errorMessage = '' } = {}) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO knowledge_sync_status (id, last_sync_at, status, summary_json, error_message)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       last_sync_at = excluded.last_sync_at,
       status = excluded.status,
       summary_json = excluded.summary_json,
       error_message = excluded.error_message`
  ).run(nowIso, String(status), JSON.stringify(summary || {}), String(errorMessage || ''));
  return getKnowledgeSyncStatus();
}

export function getKnowledgeSyncStatus() {
  const db = getDb();
  const row = db.prepare(`SELECT * FROM knowledge_sync_status WHERE id = 1`).get();
  if (!row) {
    return { lastSyncAt: null, status: 'never', summary: {}, errorMessage: '' };
  }
  let summary = {};
  try { summary = JSON.parse(row.summary_json || '{}'); } catch {}
  return {
    lastSyncAt: row.last_sync_at || null,
    status: row.status || 'never',
    summary,
    errorMessage: row.error_message || ''
  };
}

export function searchKnowledgeChunksFTS(terms, { maxStageRank = 0, excludeCategories = [], limit = 20 } = {}) {
  const db = getDb();
  const cleanTerms = Array.from(new Set(
    (Array.isArray(terms) ? terms : [])
      .map(t => String(t || '').replace(/[^\w]/g, '').slice(0, 40))
      .filter(Boolean)
  )).slice(0, 12);
  if (cleanTerms.length === 0) return [];

  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const ftsQuery = cleanTerms.map(t => (/^\d+$/.test(t) ? `"${t}"` : `"${t}"*`)).join(' OR ');
  const excluded = Array.isArray(excludeCategories) ? excludeCategories.filter(Boolean) : [];
  const params = [Number(maxStageRank) || 0];
  let excludeSql = '';
  if (excluded.length > 0) {
    excludeSql = ` AND d.category NOT IN (${excluded.map(() => '?').join(', ')})`;
    params.push(...excluded);
  }
  params.push(ftsQuery, safeLimit);

  try {
    return db.prepare(
      `SELECT
         c.id,
         c.drive_file_id,
         c.chunk_index,
         c.page_start,
         c.page_end,
         c.section_heading,
         c.content,
         d.name AS doc_name,
         d.folder_path,
         d.category,
         d.min_stage,
         bm25(knowledge_chunks_fts) AS bm25_score
       FROM knowledge_chunks_fts fts
       JOIN knowledge_chunks c ON fts.rowid = c.id
       JOIN knowledge_documents d ON c.drive_file_id = d.drive_file_id
       WHERE d.status = 'synced'
         AND d.min_stage_rank <= ?
         ${excludeSql}
         AND knowledge_chunks_fts MATCH ?
       ORDER BY bm25_score ASC
       LIMIT ?`
    ).all(...params);
  } catch (err) {
    console.error('[KNOWLEDGE FTS ERROR]:', err);
    return [];
  }
}

export function getKnowledgeVectorIndex() {
  if (knowledgeVectorCache !== null) {
    return knowledgeVectorCache;
  }
  const db = getDb();
  const rows = db.prepare(
    `SELECT c.id, c.embedding, d.min_stage_rank, d.category
     FROM knowledge_chunks c
     JOIN knowledge_documents d ON c.drive_file_id = d.drive_file_id
     WHERE d.status = 'synced'`
  ).all();

  const index = [];
  for (const row of rows) {
    const blob = row.embedding;
    if (!blob || !blob.byteLength || blob.byteLength % 4 !== 0) continue;
    const copied = blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength);
    index.push({
      id: row.id,
      minStageRank: Number(row.min_stage_rank) || 0,
      category: row.category || 'general',
      vector: new Float32Array(copied)
    });
  }
  knowledgeVectorCache = index;
  return knowledgeVectorCache;
}

export function getKnowledgeChunksByIds(ids = []) {
  const cleanIds = Array.from(new Set(
    (Array.isArray(ids) ? ids : [])
      .map(id => Number(id))
      .filter(id => Number.isInteger(id) && id > 0)
  ));
  if (cleanIds.length === 0) return [];
  const db = getDb();
  const placeholders = cleanIds.map(() => '?').join(', ');
  return db.prepare(
    `SELECT
       c.id,
       c.drive_file_id,
       c.chunk_index,
       c.page_start,
       c.page_end,
       c.section_heading,
       c.content,
       d.name AS doc_name,
       d.folder_path,
       d.category,
       d.min_stage
     FROM knowledge_chunks c
     JOIN knowledge_documents d ON c.drive_file_id = d.drive_file_id
     WHERE d.status = 'synced'
       AND c.id IN (${placeholders})`
  ).all(...cleanIds);
}

export function getKnowledgeChunksForVectorSearch({ maxStageRank = 0, excludeCategories = [] } = {}) {
  const db = getDb();
  const excluded = Array.isArray(excludeCategories) ? excludeCategories.filter(Boolean) : [];
  const params = [Number(maxStageRank) || 0];
  let excludeSql = '';
  if (excluded.length > 0) {
    excludeSql = ` AND d.category NOT IN (${excluded.map(() => '?').join(', ')})`;
    params.push(...excluded);
  }

  return db.prepare(
    `SELECT
       c.id,
       c.drive_file_id,
       c.chunk_index,
       c.page_start,
       c.page_end,
       c.section_heading,
       c.content,
       c.embedding,
       d.name AS doc_name,
       d.folder_path,
       d.category,
       d.min_stage
     FROM knowledge_chunks c
     JOIN knowledge_documents d ON c.drive_file_id = d.drive_file_id
     WHERE d.status = 'synced'
       AND d.min_stage_rank <= ?
       ${excludeSql}`
  ).all(...params);
}

// =========================================================================
// MASONIC CALENDAR (NATIONAL WORKINGS STRUCTURED EVENTS)
// =========================================================================

export function getAllCalendarSources() {
  const db = getDb();
  return db.prepare(`SELECT * FROM calendar_sources ORDER BY report_produced DESC, name ASC`).all();
}

export function upsertCalendarSourceWithEvents(sourceMeta, events = []) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  return runInImmediateTransaction(db, () => {
    db.prepare(
      `INSERT INTO calendar_sources (
        drive_file_id, name, folder_path, modified_time, checksum,
        report_start, report_end, report_produced, event_count, status, error_message, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(drive_file_id) DO UPDATE SET
        name = excluded.name,
        folder_path = excluded.folder_path,
        modified_time = excluded.modified_time,
        checksum = excluded.checksum,
        report_start = excluded.report_start,
        report_end = excluded.report_end,
        report_produced = excluded.report_produced,
        event_count = excluded.event_count,
        status = excluded.status,
        error_message = excluded.error_message,
        synced_at = excluded.synced_at`
    ).run(
      String(sourceMeta.driveFileId),
      String(sourceMeta.name || ''),
      String(sourceMeta.folderPath || ''),
      String(sourceMeta.modifiedTime || ''),
      String(sourceMeta.checksum || ''),
      String(sourceMeta.reportStart || ''),
      String(sourceMeta.reportEnd || ''),
      String(sourceMeta.reportProduced || ''),
      events.length,
      String(sourceMeta.status || 'synced'),
      String(sourceMeta.errorMessage || ''),
      nowIso
    );

    db.prepare(`DELETE FROM calendar_events WHERE source_drive_file_id = ?`).run(String(sourceMeta.driveFileId));

    const insertEvent = db.prepare(
      `INSERT INTO calendar_events (
        source_drive_file_id, event_date, day_label, lodge_name, region, venue_code,
        visitors_time, dress_code, cost, working, order_type, dedupe_key, report_produced
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const ev of events) {
      insertEvent.run(
        String(sourceMeta.driveFileId),
        String(ev.eventDate || ''),
        String(ev.dayLabel || ''),
        String(ev.lodgeName || ''),
        String(ev.region || ''),
        String(ev.venueCode || ''),
        String(ev.visitorsTime || ''),
        String(ev.dressCode || ''),
        String(ev.cost || ''),
        String(ev.working || ''),
        String(ev.orderType || 'Craft Lodge'),
        String(ev.dedupeKey || ''),
        String(ev.reportProduced || sourceMeta.reportProduced || '')
      );
    }

    invalidateCalendarCache();
    return { driveFileId: String(sourceMeta.driveFileId), eventCount: events.length };
  });
}

export function updateCalendarSourceMetadataOnly(driveFileId, { name, folderPath, modifiedTime }) {
  const db = getDb();
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE calendar_sources
     SET name = ?, folder_path = ?, modified_time = ?, synced_at = ?
     WHERE drive_file_id = ?`
  ).run(
    String(name || ''),
    String(folderPath || ''),
    String(modifiedTime || ''),
    nowIso,
    String(driveFileId)
  );
  invalidateCalendarCache();
}

export function deleteCalendarSource(driveFileId) {
  const db = getDb();
  const res = db.prepare(`DELETE FROM calendar_sources WHERE drive_file_id = ?`).run(String(driveFileId));
  invalidateCalendarCache();
  return res;
}

function parseEventSortMinutes(timeStr) {
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(String(timeStr || ''));
  if (!m) return 24 * 60;
  let hh = Number(m[1]) % 12;
  const mm = Number(m[2]);
  if (m[3].toUpperCase() === 'PM') hh += 12;
  return hh * 60 + mm;
}

function getCachedCalendarData() {
  if (calendarDedupeCache !== null) {
    return calendarDedupeCache;
  }
  const db = getDb();
  const sources = getAllCalendarSources();
  const rows = db.prepare(
    `SELECT e.*, s.name AS source_name
     FROM calendar_events e
     JOIN calendar_sources s ON e.source_drive_file_id = s.drive_file_id
     WHERE s.status = 'synced'`
  ).all();

  // Deduplicate keeping the newest report_produced (then highest id)
  const byKey = new Map();
  for (const row of rows) {
    const key = row.dedupe_key || `${row.event_date}|${row.lodge_name}|${row.visitors_time}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, row);
      continue;
    }
    const existingProd = String(existing.report_produced || '');
    const rowProd = String(row.report_produced || '');
    if (rowProd > existingProd || (rowProd === existingProd && Number(row.id) > Number(existing.id))) {
      byKey.set(key, row);
    }
  }

  const deduped = Array.from(byKey.values()).sort((a, b) => {
    const dateCmp = String(a.event_date || '').localeCompare(String(b.event_date || ''));
    if (dateCmp !== 0) return dateCmp;
    const tCmp = parseEventSortMinutes(a.visitors_time) - parseEventSortMinutes(b.visitors_time);
    if (tCmp !== 0) return tCmp;
    return String(a.lodge_name || '').localeCompare(String(b.lodge_name || ''));
  });

  // Compute filter facets from the full deduplicated set before filtering
  const lodgeSet = new Set();
  const regionSet = new Set();
  const orderSet = new Set();
  let minDate = null;
  let maxDate = null;
  for (const ev of deduped) {
    if (ev.lodge_name) lodgeSet.add(ev.lodge_name);
    if (ev.region) regionSet.add(ev.region);
    if (ev.order_type) orderSet.add(ev.order_type);
    if (ev.event_date) {
      if (!minDate || ev.event_date < minDate) minDate = ev.event_date;
      if (!maxDate || ev.event_date > maxDate) maxDate = ev.event_date;
    }
  }

  const facets = {
    lodges: Array.from(lodgeSet).sort((a, b) => a.localeCompare(b)),
    regions: Array.from(regionSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    orderTypes: Array.from(orderSet).sort((a, b) => a.localeCompare(b)),
    dateRange: { minDate, maxDate }
  };

  calendarDedupeCache = { deduped, facets, sources };
  return calendarDedupeCache;
}

export function getDeduplicatedCalendarEvents({
  fromDate = '',
  toDate = '',
  regions = [],
  lodges = [],
  orderTypes = [],
  search = '',
  limit = null
} = {}) {
  const { deduped, facets, sources } = getCachedCalendarData();

  const regionFilter = new Set((Array.isArray(regions) ? regions : []).map(r => String(r || '').trim().toLowerCase()).filter(Boolean));
  const lodgeFilter = new Set((Array.isArray(lodges) ? lodges : []).map(l => String(l || '').trim().toLowerCase()).filter(Boolean));
  const orderFilter = new Set((Array.isArray(orderTypes) ? orderTypes : []).map(o => String(o || '').trim().toLowerCase()).filter(Boolean));
  const cleanSearch = String(search || '').trim().toLowerCase();
  const cleanFrom = String(fromDate || '').trim();
  const cleanTo = String(toDate || '').trim();
  const maxLimit = Number(limit);
  const hasLimit = Number.isFinite(maxLimit) && maxLimit > 0;

  const hasFilters = Boolean(
    cleanFrom || cleanTo || regionFilter.size > 0 || lodgeFilter.size > 0 || orderFilter.size > 0 || cleanSearch
  );

  if (!hasFilters && !hasLimit) {
    return { events: deduped, totalCount: deduped.length, facets, sources };
  }

  const filtered = hasFilters
    ? deduped.filter(ev => {
        if (cleanFrom && ev.event_date < cleanFrom) return false;
        if (cleanTo && ev.event_date > cleanTo) return false;
        if (regionFilter.size > 0 && !regionFilter.has(String(ev.region || '').toLowerCase())) return false;
        if (lodgeFilter.size > 0 && !lodgeFilter.has(String(ev.lodge_name || '').toLowerCase())) return false;
        if (orderFilter.size > 0 && !orderFilter.has(String(ev.order_type || '').toLowerCase())) return false;
        if (cleanSearch) {
          const hay = `${ev.lodge_name} ${ev.region} ${ev.working} ${ev.venue_code} ${ev.order_type} ${ev.event_date} ${ev.day_label}`.toLowerCase();
          if (!hay.includes(cleanSearch)) return false;
        }
        return true;
      })
    : deduped;

  const totalCount = filtered.length;
  const events = hasLimit ? filtered.slice(0, maxLimit) : filtered;

  return { events, totalCount, facets, sources };
}

// =========================================================================
// ACHIEVEMENTS & GLNZ MASONIC PASSPORT
// =========================================================================

export function normalizeIsoDate(raw) {
  if (raw === null || raw === undefined) return '';
  const cleaned = String(raw).trim();
  if (!cleaned) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) {
    throw new Error('Invalid date format. Expected YYYY-MM-DD.');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error('Invalid calendar date. Expected a valid YYYY-MM-DD date.');
  }
  return cleaned;
}

function buildUserPassportStateSync(db, userId) {
  const uid = String(userId || '');
  const meta = {
    mentor_name: '',
    initiated_date: '',
    passed_date: '',
    raised_date: '',
    updated_at: null
  };

  const progressRows = uid
    ? db.prepare(
        `SELECT item_key, completed, completed_date, notes, updated_at
         FROM user_passport_progress WHERE user_id = ?`
      ).all(uid)
    : [];

  const progress = {};
  for (const row of progressRows) {
    if (!Object.prototype.hasOwnProperty.call(PASSPORT_ITEMS_BY_KEY, row.item_key)) continue;
    progress[row.item_key] = {
      item_key: row.item_key,
      completed: Boolean(row.completed),
      completed_date: row.completed_date || '',
      notes: row.notes || '',
      updated_at: row.updated_at || null
    };
  }

  const achievements = uid
    ? db.prepare(
        `SELECT id, achievement_key, section_key, title, description, earned_at
         FROM user_achievements WHERE user_id = ? ORDER BY earned_at ASC, id ASC`
      ).all(uid)
    : [];

  const { sections, summary } = computePassportSectionsSummary(progress);

  return {
    meta,
    progress,
    sections,
    summary,
    achievements
  };
}

export async function getUserPassportState(userId) {
  const db = getDb();
  return buildUserPassportStateSync(db, userId);
}

export async function upsertUserPassportItem(userId, payload = {}) {
  if (!userId) throw new Error('userId is required to update a Masonic Passport activity.');
  const uid = String(userId);
  const itemKey = String(payload?.itemKey || '').trim();
  const itemDef = PASSPORT_ITEMS_BY_KEY[itemKey];
  if (!itemDef) {
    throw new Error('Unknown Masonic Passport activity key.');
  }

  const hasCompleted = Object.prototype.hasOwnProperty.call(payload, 'completed') && payload.completed !== undefined;
  const hasDate = Object.prototype.hasOwnProperty.call(payload, 'completedDate') && payload.completedDate !== undefined;
  const hasNotes = Object.prototype.hasOwnProperty.call(payload, 'notes') && payload.notes !== undefined;

  const validatedDate = hasDate ? normalizeIsoDate(payload.completedDate) : undefined;
  const nowIso = new Date().toISOString();
  const db = getDb();

  return runInImmediateTransaction(db, () => {
    const existing = db.prepare(
      `SELECT completed, completed_date, notes
       FROM user_passport_progress WHERE user_id = ? AND item_key = ?`
    ).get(uid, itemKey);

    const prevCompleted = Boolean(existing?.completed);
    const prevDate = existing?.completed_date || '';
    const prevNotes = existing?.notes || '';

    const nextDate = hasDate ? validatedDate : prevDate;
    let nextCompleted = hasCompleted ? Boolean(payload.completed) : prevCompleted;
    if (hasDate && validatedDate && !hasCompleted) {
      nextCompleted = true;
    }
    const nextNotes = hasNotes ? String(payload.notes ?? '').trim().slice(0, 1000) : prevNotes;

    db.prepare(
      `INSERT INTO user_passport_progress (user_id, item_key, completed, completed_date, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, item_key) DO UPDATE SET
         completed = excluded.completed,
         completed_date = excluded.completed_date,
         notes = excluded.notes,
         updated_at = excluded.updated_at`
    ).run(uid, itemKey, nextCompleted ? 1 : 0, nextDate, nextNotes, nowIso);

    const section = PASSPORT_SECTIONS_BY_KEY[itemDef.sectionKey];
    let newlyUnlockedAchievement = null;

    if (section) {
      const sectionKeys = section.items.map(i => i.key);
      const placeholders = sectionKeys.map(() => '?').join(', ');
      const countRow = db.prepare(
        `SELECT COUNT(*) AS cnt FROM user_passport_progress
         WHERE user_id = ? AND completed = 1 AND item_key IN (${placeholders})`
      ).get(uid, ...sectionKeys);
      const completedInSection = Number(countRow?.cnt || 0);

      if (completedInSection === sectionKeys.length) {
        const existingAch = db.prepare(
          `SELECT id, achievement_key, section_key, title, description, earned_at
           FROM user_achievements WHERE user_id = ? AND achievement_key = ?`
        ).get(uid, section.achievementKey);
        if (!existingAch) {
          const ins = db.prepare(
            `INSERT INTO user_achievements (user_id, achievement_key, section_key, title, description, earned_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(
            uid,
            section.achievementKey,
            section.key,
            section.achievementTitle,
            section.achievementDescription,
            nowIso
          );
          newlyUnlockedAchievement = {
            id: Number(ins.lastInsertRowid),
            achievement_key: section.achievementKey,
            section_key: section.key,
            title: section.achievementTitle,
            description: section.achievementDescription,
            earned_at: nowIso
          };
        }
      } else {
        db.prepare(
          `DELETE FROM user_achievements WHERE user_id = ? AND achievement_key = ?`
        ).run(uid, section.achievementKey);
      }
    }

    syncUserMasonicRagRecordsSync(db, uid);

    const state = buildUserPassportStateSync(db, uid);
    return {
      item: {
        item_key: itemKey,
        completed: nextCompleted,
        completed_date: nextDate,
        notes: nextNotes,
        updated_at: nowIso
      },
      newlyUnlockedAchievement,
      state
    };
  });
}

// =========================================================================
// GRADUATE PROFILE & SEVEN LIBERAL ARTS MASTERY COURSE
// =========================================================================

function normalizeGraduateProfile(rawJson) {
  let parsed = null;
  if (rawJson && typeof rawJson === 'string' && rawJson.trim() !== '') {
    try { parsed = JSON.parse(rawJson); } catch { parsed = null; }
  } else if (rawJson && typeof rawJson === 'object') {
    parsed = rawJson;
  }
  const safeMap = (obj) => (obj && typeof obj === 'object' && !Array.isArray(obj) ? { ...obj } : {});
  return {
    completed_sections: safeMap(parsed?.completed_sections),
    completed_units: safeMap(parsed?.completed_units),
    completed_arts: safeMap(parsed?.completed_arts),
    completed_degrees: safeMap(parsed?.completed_degrees)
  };
}

function getGraduateProfileSync(db, userId) {
  const uid = String(userId || '');
  if (!uid) return normalizeGraduateProfile(null);
  const row = db.prepare(`SELECT profile_json FROM graduate_profiles WHERE user_id = ?`).get(uid);
  return normalizeGraduateProfile(row?.profile_json || '{}');
}

function saveGraduateProfileSync(db, userId, profileObj) {
  const uid = String(userId || '');
  const nowIso = new Date().toISOString();
  const normalized = normalizeGraduateProfile(profileObj);
  db.prepare(
    `INSERT INTO graduate_profiles (user_id, profile_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       profile_json = excluded.profile_json,
       updated_at = excluded.updated_at`
  ).run(uid, JSON.stringify(normalized), nowIso);
  return normalized;
}

export async function getGraduateProfile(userId) {
  const db = getDb();
  return getGraduateProfileSync(db, userId);
}

function buildUserLiberalArtsStateSync(db, userId) {
  const uid = String(userId || '');
  const progressRows = uid
    ? db.prepare(
        `SELECT art_key, stage_key, completed, completed_at, thread_id, completion_note, updated_at
         FROM user_liberal_arts_progress WHERE user_id = ?`
      ).all(uid)
    : [];

  const progress = {};
  for (const row of progressRows) {
    if (!LIBERAL_ARTS_BY_KEY[row.art_key] || !LIBERAL_ARTS_STAGES_BY_KEY[row.stage_key]) continue;
    const key = getLiberalArtsLessonKey(row.art_key, row.stage_key);
    progress[key] = {
      art_key: row.art_key,
      stage_key: row.stage_key,
      completed: Boolean(row.completed),
      completed_at: row.completed_at || null,
      thread_id: row.thread_id || null,
      completion_note: row.completion_note || '',
      updated_at: row.updated_at || null
    };
  }

  const openThreadRows = uid
    ? db.prepare(
        `SELECT id, lesson_art, lesson_stage
         FROM threads
         WHERE user_id = ?
           AND COALESCE(is_deleted, 0) = 0
           AND lesson_course = ?
         ORDER BY id DESC`
      ).all(uid, LIBERAL_ARTS_COURSE_KEY)
    : [];

  const openThreadsByLessonKey = {};
  for (const row of openThreadRows) {
    if (!LIBERAL_ARTS_BY_KEY[row.lesson_art] || !LIBERAL_ARTS_STAGES_BY_KEY[row.lesson_stage]) continue;
    const key = getLiberalArtsLessonKey(row.lesson_art, row.lesson_stage);
    if (!Object.prototype.hasOwnProperty.call(openThreadsByLessonKey, key)) {
      openThreadsByLessonKey[key] = row.id;
    }
  }

  const achievements = uid
    ? db.prepare(
        `SELECT id, achievement_key, section_key, title, description, earned_at
         FROM user_achievements
         WHERE user_id = ? AND achievement_key LIKE 'liberal_art_%'
         ORDER BY earned_at ASC, id ASC`
      ).all(uid)
    : [];

  const graduateProfile = getGraduateProfileSync(db, uid);
  const { arts, summary } = computeLiberalArtsSummary(progress, graduateProfile);

  return {
    arts,
    progress,
    openThreadsByLessonKey,
    summary,
    achievements,
    graduateProfile
  };
}

export async function getUserLiberalArtsState(userId) {
  const db = getDb();
  return buildUserLiberalArtsStateSync(db, userId);
}

export async function openOrCreateLiberalArtsLessonThread(userId, artKey, stageKey) {
  if (!userId) throw new Error('userId is required to open a Liberal Arts lesson.');
  const uid = String(userId);
  const cleanArt = String(artKey || '').trim().toLowerCase();
  const cleanStage = String(stageKey || '').trim().toLowerCase();
  const art = LIBERAL_ARTS_BY_KEY[cleanArt];
  const stage = LIBERAL_ARTS_STAGES_BY_KEY[cleanStage];
  if (!art) throw new Error('Unknown Liberal Art.');
  if (!stage) throw new Error('Unknown Liberal Arts lesson stage.');

  const db = getDb();
  return runInImmediateTransaction(db, () => {
    const existing = db.prepare(
      `SELECT * FROM threads
       WHERE user_id = ?
         AND COALESCE(is_deleted, 0) = 0
         AND lesson_course = ?
         AND lesson_art = ?
         AND lesson_stage = ?
       ORDER BY id DESC
       LIMIT 1`
    ).get(uid, LIBERAL_ARTS_COURSE_KEY, art.key, stage.key);

    if (existing) {
      return { created: false, thread: existing };
    }

    const title = buildLiberalArtsThreadTitle(art, stage);
    const ins = db.prepare(
      `INSERT INTO threads (user_id, title, lesson_course, lesson_art, lesson_stage)
       VALUES (?, ?, ?, ?, ?)`
    ).run(uid, title, LIBERAL_ARTS_COURSE_KEY, art.key, stage.key);

    const threadId = Number(ins.lastInsertRowid);
    const opening = buildLiberalArtsOpeningMessage(art, stage);
    const openingSerialized = JSON.stringify([{ text: JSON.stringify(opening) }]);
    db.prepare(
      `INSERT INTO messages (thread_id, user_id, role, content, word_count)
       VALUES (?, ?, 'model', ?, ?)`
    ).run(threadId, uid, openingSerialized, computeMessageWordCount('model', openingSerialized));

    const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(threadId);
    return { created: true, thread };
  });
}

export async function recordLiberalArtsTurnProgress(
  userId,
  artKey,
  stageKey,
  {
    newlyCompletedSectionCodes = [],
    unitComplete = false,
    threadId = null,
    completionNote = ''
  } = {}
) {
  if (!userId) throw new Error('userId is required to record Liberal Arts progress.');
  const uid = String(userId);
  const cleanArt = String(artKey || '').trim().toLowerCase();
  const cleanStage = String(stageKey || '').trim().toLowerCase();
  const art = LIBERAL_ARTS_BY_KEY[cleanArt];
  const stage = LIBERAL_ARTS_STAGES_BY_KEY[cleanStage];
  if (!art) throw new Error('Unknown Liberal Art.');
  if (!stage) throw new Error('Unknown Liberal Arts lesson stage.');

  const unitCurr = getUnitCurriculum(art.key, stage.key);
  const validSectionCodes = new Set((unitCurr?.sections || []).map(s => s.code));
  const cleanNote = String(completionNote || '').trim().slice(0, 500);
  const nowIso = new Date().toISOString();
  const db = getDb();

  return runInImmediateTransaction(db, () => {
    const grad = getGraduateProfileSync(db, uid);
    let gradChanged = false;
    const newlyRecordedSectionCodes = [];

    // Record newly mastered section IDs belonging strictly to THIS unit
    if (Array.isArray(newlyCompletedSectionCodes)) {
      for (const rawCode of newlyCompletedSectionCodes) {
        const code = String(rawCode || '').trim().toUpperCase();
        if (!validSectionCodes.has(code)) continue;
        if (grad.completed_sections[code]) continue;
        const secDef = CURRICULUM_SECTIONS_BY_CODE[code];
        grad.completed_sections[code] = {
          code,
          unit_code: unitCurr.unitCode,
          art_key: art.key,
          stage_key: stage.key,
          completed_at: nowIso,
          thread_id: threadId ? Number(threadId) : null,
          summary: secDef ? secDef.text.slice(0, 140) : ''
        };
        newlyRecordedSectionCodes.push(code);
        gradChanged = true;
      }
    }

    const existingUnit = db.prepare(
      `SELECT completed FROM user_liberal_arts_progress
       WHERE user_id = ? AND art_key = ? AND stage_key = ?`
    ).get(uid, art.key, stage.key);
    const wasAlreadyComplete = Boolean(existingUnit && existingUnit.completed);

    let unitCompletedThisTurn = false;
    let newlyUnlockedAchievement = null;

    if (unitComplete && !wasAlreadyComplete) {
      db.prepare(
        `INSERT INTO user_liberal_arts_progress (
           user_id, art_key, stage_key, completed, completed_at, thread_id, completion_note, updated_at
         )
         VALUES (?, ?, ?, 1, ?, ?, ?, ?)
         ON CONFLICT(user_id, art_key, stage_key) DO UPDATE SET
           completed = 1,
           completed_at = COALESCE(user_liberal_arts_progress.completed_at, excluded.completed_at),
           thread_id = COALESCE(excluded.thread_id, user_liberal_arts_progress.thread_id),
           completion_note = CASE WHEN excluded.completion_note != '' THEN excluded.completion_note ELSE user_liberal_arts_progress.completion_note END,
           updated_at = excluded.updated_at`
      ).run(uid, art.key, stage.key, nowIso, threadId ? Number(threadId) : null, cleanNote, nowIso);

      if (unitCurr && !grad.completed_units[unitCurr.unitCode]) {
        grad.completed_units[unitCurr.unitCode] = {
          code: unitCurr.unitCode,
          art_key: art.key,
          stage_key: stage.key,
          completed_at: nowIso,
          thread_id: threadId ? Number(threadId) : null,
          note: cleanNote
        };
        gradChanged = true;
      }

      const countRow = db.prepare(
        `SELECT COUNT(*) AS cnt FROM user_liberal_arts_progress
         WHERE user_id = ? AND art_key = ? AND completed = 1`
      ).get(uid, art.key);
      const completedCount = Number(countRow?.cnt || 0);

      if (completedCount === LIBERAL_ARTS_STAGES.length) {
        if (!grad.completed_arts[art.code]) {
          grad.completed_arts[art.code] = {
            code: art.code,
            art_key: art.key,
            completed_at: nowIso
          };
          gradChanged = true;
        }

        const existingAch = db.prepare(
          `SELECT id FROM user_achievements WHERE user_id = ? AND achievement_key = ?`
        ).get(uid, art.achievementKey);
        if (!existingAch) {
          const ins = db.prepare(
            `INSERT INTO user_achievements (user_id, achievement_key, section_key, title, description, earned_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(uid, art.achievementKey, art.key, art.achievementTitle, art.achievementDescription, nowIso);
          newlyUnlockedAchievement = {
            id: Number(ins.lastInsertRowid),
            achievement_key: art.achievementKey,
            section_key: art.key,
            title: art.achievementTitle,
            description: art.achievementDescription,
            earned_at: nowIso
          };
        }
      }

      unitCompletedThisTurn = true;
    }

    if (gradChanged) {
      saveGraduateProfileSync(db, uid, grad);
    }

    if (unitCompletedThisTurn) {
      syncUserMasonicRagRecordsSync(db, uid);
    }

    const liberalArtsState = buildUserLiberalArtsStateSync(db, uid);
    return {
      newlyRecordedSectionCodes,
      unitCompletedThisTurn,
      alreadyCompleted: wasAlreadyComplete && unitComplete,
      newlyUnlockedAchievement,
      graduateProfile: liberalArtsState.graduateProfile,
      liberalArtsState
    };
  });
}

export async function markLiberalArtsLessonComplete(userId, artKey, stageKey, { threadId = null, completionNote = '' } = {}) {
  const result = await recordLiberalArtsTurnProgress(userId, artKey, stageKey, {
    newlyCompletedSectionCodes: [],
    unitComplete: true,
    threadId,
    completionNote
  });
  return {
    alreadyCompleted: result.alreadyCompleted,
    newlyUnlockedAchievement: result.newlyUnlockedAchievement,
    liberalArtsState: result.liberalArtsState
  };
}

// =========================================================================
// THE THREE DEGREES MASTERY COURSE
// =========================================================================

function buildUserThreeDegreesStateSync(db, userId) {
  const uid = String(userId || '');
  const progressRows = uid
    ? db.prepare(
        `SELECT degree_key, unit_key, completed, completed_at, thread_id, completion_note, updated_at
         FROM user_three_degrees_progress WHERE user_id = ?`
      ).all(uid)
    : [];

  const progress = {};
  for (const row of progressRows) {
    if (!THREE_DEGREES_BY_KEY[row.degree_key] || !THREE_DEGREES_UNITS_BY_KEY[row.unit_key]) continue;
    const key = getThreeDegreesLessonKey(row.degree_key, row.unit_key);
    progress[key] = {
      degree_key: row.degree_key,
      unit_key: row.unit_key,
      completed: Boolean(row.completed),
      completed_at: row.completed_at || null,
      thread_id: row.thread_id || null,
      completion_note: row.completion_note || '',
      updated_at: row.updated_at || null
    };
  }

  const openThreadRows = uid
    ? db.prepare(
        `SELECT id, lesson_art, lesson_stage
         FROM threads
         WHERE user_id = ?
           AND COALESCE(is_deleted, 0) = 0
           AND lesson_course = ?
         ORDER BY id DESC`
      ).all(uid, THREE_DEGREES_COURSE_KEY)
    : [];

  const openThreadsByLessonKey = {};
  for (const row of openThreadRows) {
    if (!THREE_DEGREES_BY_KEY[row.lesson_art] || !THREE_DEGREES_UNITS_BY_KEY[row.lesson_stage]) continue;
    const key = getThreeDegreesLessonKey(row.lesson_art, row.lesson_stage);
    if (!Object.prototype.hasOwnProperty.call(openThreadsByLessonKey, key)) {
      openThreadsByLessonKey[key] = row.id;
    }
  }

  const achievements = uid
    ? db.prepare(
        `SELECT id, achievement_key, section_key, title, description, earned_at
         FROM user_achievements
         WHERE user_id = ? AND achievement_key LIKE 'three_degrees_%'
         ORDER BY earned_at ASC, id ASC`
      ).all(uid)
    : [];

  const graduateProfile = getGraduateProfileSync(db, uid);
  const { degrees, summary } = computeThreeDegreesSummary(progress, graduateProfile);

  return {
    degrees,
    progress,
    openThreadsByLessonKey,
    summary,
    achievements,
    graduateProfile
  };
}

export async function getUserThreeDegreesState(userId) {
  const db = getDb();
  return buildUserThreeDegreesStateSync(db, userId);
}

export async function openOrCreateThreeDegreesLessonThread(userId, degreeKey, unitKey) {
  if (!userId) throw new Error('userId is required to open a Three Degrees lesson.');
  const uid = String(userId);
  const cleanDegree = String(degreeKey || '').trim().toLowerCase();
  const cleanUnit = String(unitKey || '').trim().toLowerCase();
  const degree = THREE_DEGREES_BY_KEY[cleanDegree];
  const unit = THREE_DEGREES_UNITS_BY_KEY[cleanUnit];
  if (!degree) throw new Error('Unknown Three Degrees degree.');
  if (!unit) throw new Error('Unknown Three Degrees unit.');

  const db = getDb();
  return runInImmediateTransaction(db, () => {
    const settingsRow = db.prepare(
      `SELECT masonic_stage FROM user_settings WHERE user_id = ?`
    ).get(uid);
    const userStage = normalizeMasonicStage(settingsRow?.masonic_stage);
    if (getMasonicStageRank(userStage) < degree.minStageRank) {
      const err = new Error(
        `Your Masonic Stage must be set to at least ${degree.minStageLabel} in My Profile to unlock the ${degree.title} (${degree.subtitle}) course.`
      );
      err.code = 'STAGE_REQUIRED';
      err.status = 403;
      err.requiredStage = degree.minStage;
      throw err;
    }

    const existing = db.prepare(
      `SELECT * FROM threads
       WHERE user_id = ?
         AND COALESCE(is_deleted, 0) = 0
         AND lesson_course = ?
         AND lesson_art = ?
         AND lesson_stage = ?
       ORDER BY id DESC
       LIMIT 1`
    ).get(uid, THREE_DEGREES_COURSE_KEY, degree.key, unit.key);

    if (existing) {
      return { created: false, thread: existing };
    }

    const title = buildThreeDegreesThreadTitle(degree, unit);
    const ins = db.prepare(
      `INSERT INTO threads (user_id, title, lesson_course, lesson_art, lesson_stage)
       VALUES (?, ?, ?, ?, ?)`
    ).run(uid, title, THREE_DEGREES_COURSE_KEY, degree.key, unit.key);

    const threadId = Number(ins.lastInsertRowid);
    const opening = buildThreeDegreesOpeningMessage(degree, unit);
    const openingSerialized = JSON.stringify([{ text: JSON.stringify(opening) }]);
    db.prepare(
      `INSERT INTO messages (thread_id, user_id, role, content, word_count)
       VALUES (?, ?, 'model', ?, ?)`
    ).run(threadId, uid, openingSerialized, computeMessageWordCount('model', openingSerialized));

    const thread = db.prepare(`SELECT * FROM threads WHERE id = ?`).get(threadId);
    return { created: true, thread };
  });
}

export async function recordThreeDegreesTurnProgress(
  userId,
  degreeKey,
  unitKey,
  {
    newlyCompletedSectionCodes = [],
    unitComplete = false,
    threadId = null,
    completionNote = ''
  } = {}
) {
  if (!userId) throw new Error('userId is required to record Three Degrees progress.');
  const uid = String(userId);
  const cleanDegree = String(degreeKey || '').trim().toLowerCase();
  const cleanUnit = String(unitKey || '').trim().toLowerCase();
  const degree = THREE_DEGREES_BY_KEY[cleanDegree];
  const unit = THREE_DEGREES_UNITS_BY_KEY[cleanUnit];
  if (!degree) throw new Error('Unknown Three Degrees degree.');
  if (!unit) throw new Error('Unknown Three Degrees unit.');

  const unitCurr = getThreeDegreesUnitCurriculum(degree.key, unit.key);
  const validSectionCodes = new Set((unitCurr?.sections || []).map(s => s.code));
  const cleanNote = String(completionNote || '').trim().slice(0, 500);
  const nowIso = new Date().toISOString();
  const db = getDb();

  return runInImmediateTransaction(db, () => {
    const grad = getGraduateProfileSync(db, uid);
    let gradChanged = false;
    const newlyRecordedSectionCodes = [];

    // Record newly mastered section IDs belonging strictly to THIS unit
    if (Array.isArray(newlyCompletedSectionCodes)) {
      for (const rawCode of newlyCompletedSectionCodes) {
        const code = String(rawCode || '').trim().toUpperCase();
        if (!validSectionCodes.has(code)) continue;
        if (grad.completed_sections[code]) continue;
        const secDef = THREE_DEGREES_SECTIONS_BY_CODE[code];
        grad.completed_sections[code] = {
          code,
          course: THREE_DEGREES_COURSE_KEY,
          unit_code: unitCurr.unitCode,
          degree_key: degree.key,
          unit_key: unit.key,
          completed_at: nowIso,
          thread_id: threadId ? Number(threadId) : null,
          summary: secDef ? secDef.text.slice(0, 140) : ''
        };
        newlyRecordedSectionCodes.push(code);
        gradChanged = true;
      }
    }

    const existingUnit = db.prepare(
      `SELECT completed FROM user_three_degrees_progress
       WHERE user_id = ? AND degree_key = ? AND unit_key = ?`
    ).get(uid, degree.key, unit.key);
    const wasAlreadyComplete = Boolean(existingUnit && existingUnit.completed);

    let unitCompletedThisTurn = false;
    let newlyUnlockedAchievement = null;

    if (unitComplete && !wasAlreadyComplete) {
      db.prepare(
        `INSERT INTO user_three_degrees_progress (
           user_id, degree_key, unit_key, completed, completed_at, thread_id, completion_note, updated_at
         )
         VALUES (?, ?, ?, 1, ?, ?, ?, ?)
         ON CONFLICT(user_id, degree_key, unit_key) DO UPDATE SET
           completed = 1,
           completed_at = COALESCE(user_three_degrees_progress.completed_at, excluded.completed_at),
           thread_id = COALESCE(excluded.thread_id, user_three_degrees_progress.thread_id),
           completion_note = CASE WHEN excluded.completion_note != '' THEN excluded.completion_note ELSE user_three_degrees_progress.completion_note END,
           updated_at = excluded.updated_at`
      ).run(uid, degree.key, unit.key, nowIso, threadId ? Number(threadId) : null, cleanNote, nowIso);

      if (unitCurr && !grad.completed_units[unitCurr.unitCode]) {
        grad.completed_units[unitCurr.unitCode] = {
          code: unitCurr.unitCode,
          course: THREE_DEGREES_COURSE_KEY,
          degree_key: degree.key,
          unit_key: unit.key,
          completed_at: nowIso,
          thread_id: threadId ? Number(threadId) : null,
          note: cleanNote
        };
        gradChanged = true;
      }

      const countRow = db.prepare(
        `SELECT COUNT(*) AS cnt FROM user_three_degrees_progress
         WHERE user_id = ? AND degree_key = ? AND completed = 1`
      ).get(uid, degree.key);
      const completedCount = Number(countRow?.cnt || 0);

      if (completedCount === THREE_DEGREES_UNITS.length) {
        if (!grad.completed_degrees[degree.code]) {
          grad.completed_degrees[degree.code] = {
            code: degree.code,
            degree_key: degree.key,
            completed_at: nowIso
          };
          gradChanged = true;
        }

        const existingAch = db.prepare(
          `SELECT id FROM user_achievements WHERE user_id = ? AND achievement_key = ?`
        ).get(uid, degree.achievementKey);
        if (!existingAch) {
          const ins = db.prepare(
            `INSERT INTO user_achievements (user_id, achievement_key, section_key, title, description, earned_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          ).run(uid, degree.achievementKey, degree.key, degree.achievementTitle, degree.achievementDescription, nowIso);
          newlyUnlockedAchievement = {
            id: Number(ins.lastInsertRowid),
            achievement_key: degree.achievementKey,
            section_key: degree.key,
            title: degree.achievementTitle,
            description: degree.achievementDescription,
            earned_at: nowIso
          };
        }
      }

      unitCompletedThisTurn = true;
    }

    if (gradChanged) {
      saveGraduateProfileSync(db, uid, grad);
    }

    if (unitCompletedThisTurn) {
      syncUserMasonicRagRecordsSync(db, uid);
    }

    const threeDegreesState = buildUserThreeDegreesStateSync(db, uid);
    return {
      newlyRecordedSectionCodes,
      unitCompletedThisTurn,
      alreadyCompleted: wasAlreadyComplete && unitComplete,
      newlyUnlockedAchievement,
      graduateProfile: threeDegreesState.graduateProfile,
      threeDegreesState
    };
  });
}
