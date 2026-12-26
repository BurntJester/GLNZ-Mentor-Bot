// GLNZ Masonic Calendar (National Workings) Parser, Sync & Chat Lookup
// Deterministically parses the official TCPDF National Workings PDF exports from Google Drive
// into structured SQLite events with monthly deduplication and EA+ access gating.

import { getDocumentProxy } from 'unpdf';
import {
  getMasonicStageRank,
  getAllCalendarSources,
  upsertCalendarSourceWithEvents,
  updateCalendarSourceMetadataOnly,
  deleteCalendarSource,
  getDeduplicatedCalendarEvents
} from './database.js';

const MONTH_MAP = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12
};

const KNOWN_REGIONS = [
  '1 Northland',
  '2 Auckland',
  '3 Kaimai',
  '4 Central North Island',
  '5 Greater Wellington Taranaki',
  '6 Nelson-Marlborough-West Coast',
  '7 Canterbury',
  '8 Otago',
  '9 Southland'
];

// Static region-scoped lodge building abbreviations from https://www.freemasonsnz.org/forms/abbrev.html
const REGION_VENUE_ABBREVS = {
  1: {
    hi: 'Hikurangi',
    ho: 'Hokianga',
    kk: 'Kaikohe',
    ker: 'Kerikeri',
    ru: 'Russell',
    wa: 'Warkworth',
    we: 'Wellsford',
    wh: 'Whangarei'
  },
  2: {
    o: 'Auckland: Orewa',
    a: 'Auckland: Albany',
    n: 'Auckland: Northcote',
    e: 'Auckland: Ellerslie',
    g: 'Auckland: Grafton',
    hn: 'Auckland: Henderson',
    ma: 'Auckland: Mt Albert',
    on: 'Auckland: Onehunga',
    wi: 'Waiheke Island',
    hk: 'Auckland: Howick',
    pu: 'Auckland: Pukekohe',
    t: 'Thames',
    w: 'Whitianga',
    ws: 'Apia, Western Samoa'
  },
  3: {
    c: 'Cambridge',
    hb: 'Hamilton: Barton Street',
    hg: 'Hamilton: Grey Street',
    m: 'Morrinsville',
    tea: 'Te Awamutu',
    ki: 'Katikati',
    ka: 'Kawerau',
    r: 'Rotorua',
    to: 'Taupo',
    tp: 'Te Puke',
    wh: 'Whakatane'
  },
  4: {
    pn: 'Amesbury Street (Palmerston North)',
    ash: 'Ashhurst',
    fx: 'Foxton',
    i: 'Inglewood',
    le: 'Levin',
    ma: 'Manaia',
    mn: 'Marton',
    npl: 'New Plymouth - Lawrie',
    npf: 'New Plymouth: Fitzroy',
    o: 'Opunake',
    s: 'Stratford',
    wi: 'Wanganui',
    d: 'Dannevirke',
    g: 'Gisborne',
    h: 'Hastings',
    n: 'Napier',
    wu: 'Waipukurau'
  },
  5: {
    c: 'Carterton',
    e: 'Eketahuna',
    j: 'Johnsonville',
    le: 'Levin',
    lh: 'Lower Hutt',
    mh: 'Martinborough',
    pe: 'Petone',
    po: 'Porirua',
    we: 'Wellington Freemasons Centre',
    pn: 'Amesbury Street (Palmerston North)',
    ash: 'Ashhurst',
    fx: 'Foxton',
    i: 'Inglewood',
    ma: 'Manaia',
    npl: 'New Plymouth - Lawrie',
    npf: 'New Plymouth: Fitzroy',
    o: 'Opunake',
    s: 'Stratford',
    wi: 'Wanganui'
  },
  6: {
    n: 'Nelson: Nile Street',
    p: 'Picton',
    bb: 'Blenheim: Brayshaw Park',
    bc: 'Blenheim: Charles Street',
    wa: 'Waimangaroa',
    r: 'Reefton',
    g: 'Greymouth',
    we: 'Westport'
  },
  7: {
    ak: 'Akaroa',
    am: 'Amberley',
    ch: 'Christchurch: Heathcote',
    li: 'Christchurch: Lincoln',
    cr: 'Christchurch: Riccarton',
    fm: 'Ferrymead',
    cc: 'The Christchurch Club',
    o: 'Oxford',
    cs: 'Christchurch: Shirley',
    wo: 'Woolston',
    ab: 'Ashburton',
    f: 'Fairlie',
    m: 'Methven',
    t: 'Timaru',
    wa: 'Waimate',
    wi: 'Winchester'
  },
  8: {
    al: 'Alexandra',
    ar: 'Arrowtown',
    cr: 'Cromwell',
    ng: 'Ngapara',
    oa: 'Oamaru',
    om: 'Omakau',
    pa: 'Palmerston',
    qu: 'Queenstown',
    ra: 'Ranfurly',
    wa: 'Wanaka',
    mp: 'Dunedin: Manor Place',
    mo: 'Dunedin: Mosgiel',
    ta: 'Tapanui'
  },
  9: {
    b: 'Bluff',
    g: 'Gore',
    i: 'Invercargill',
    wa: 'Waikaia',
    wi: 'Winton'
  }
};

function extractRegionNumber(region = '') {
  const raw = String(region || '').trim();
  const numMatch = /^([1-9])\b/.exec(raw);
  if (numMatch) return Number(numMatch[1]);
  const lower = raw.toLowerCase();
  if (lower.includes('northland')) return 1;
  if (lower.includes('auckland')) return 2;
  if (lower.includes('kaimai') || lower.includes('waikato') || lower.includes('bay of plenty')) return 3;
  if (lower.includes('central north island') || lower.includes('ruapehu') || lower.includes('eastland')) return 4;
  if (lower.includes('wellington') || lower.includes('taranaki') || lower.includes('kapiti') || lower.includes('hutt') || lower.includes('wairarapa')) return 5;
  if (lower.includes('nelson') || lower.includes('marlborough') || lower.includes('west coast') || lower.includes('westland')) return 6;
  if (lower.includes('canterbury') || lower.includes('midland')) return 7;
  if (lower.includes('otago')) return 8;
  if (lower.includes('southland')) return 9;
  return null;
}

export function resolveVenueLocation(region = '', venueCode = '', lodgeName = '', working = '') {
  const code = String(venueCode || '').replace(/["']/g, '').replace(/\s+/g, ' ').trim();
  if (!code) return '';
  if (/^\*{2,}$/.test(code)) return 'Special Venue (see details)';

  const regionNum = extractRegionNumber(region);
  const key = code.toLowerCase();
  const hint = `${lodgeName} ${working}`.toLowerCase();

  // Disambiguate dual-meaning codes within combined GLNZ regions
  if (regionNum === 3 && key === 'ta') {
    if (/\b(?:taumarunui|king country|waikato)\b/.test(hint)) return 'Taumarunui';
    if (/\b(?:tauranga|bay of plenty|mount|papamoa)\b/.test(hint)) return 'Tauranga';
    return 'Tauranga / Taumarunui';
  }
  if (regionNum === 4 && key === 't') {
    if (/\b(?:taihape|ruapehu|rangitikei|taranaki)\b/.test(hint)) return 'Taihape';
    if (/\b(?:taradale|napier|hawkes?\s+bay|eastland|hastings)\b/.test(hint)) return 'Taradale';
    return 'Taradale / Taihape';
  }
  if (regionNum === 4 && key === 'wa') {
    if (/\b(?:waitara|taranaki|new plymouth)\b/.test(hint)) return 'Waitara';
    if (/\b(?:wairoa|eastland|gisborne|hawkes?\s+bay)\b/.test(hint)) return 'Wairoa';
    return 'Wairoa / Waitara';
  }
  if (regionNum === 5 && key === 't') {
    if (/\b(?:taihape|rangitikei)\b/.test(hint)) return 'Taihape';
    return 'Trentham';
  }
  if (regionNum === 5 && key === 'mn') {
    if (/\b(?:marton|rangitikei|wanganui)\b/.test(hint)) return 'Marton';
    return 'Masterton';
  }
  if (regionNum === 5 && key === 'wa') {
    if (/\b(?:waitara|taranaki|new plymouth)\b/.test(hint)) return 'Waitara';
    return 'Waikanae';
  }
  if (regionNum === 8 && key === 'cl') {
    if (/\b(?:clinton|south otago|clutha)\b/.test(hint)) return 'Clinton';
    if (/\b(?:clyde|central otago|alexandra|cromwell)\b/.test(hint)) return 'Clyde';
    return 'Clyde / Clinton';
  }

  const regionTable = regionNum ? REGION_VENUE_ABBREVS[regionNum] : null;
  if (regionTable && regionTable[key]) {
    return regionTable[key];
  }

  return code;
}

export function enrichCalendarEvent(ev) {
  if (!ev || typeof ev !== 'object') return ev;
  return {
    ...ev,
    venue_name: resolveVenueLocation(ev.region, ev.venue_code, ev.lodge_name, ev.working)
  };
}

const ROW_DATE_START_RE = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{1,2})\s+([A-Za-z]{3})\b/i;
const FOOTER_TEXT_RE = /^(?:Thank you for using National Workings|Powered by TCPDF|Click here to view a web page|\d+\s*\/\s*\d+)/i;

const MERGED_LODGE_REGION_RE =
  /^(.+?)\s+([1-9]\s+(?:Northland|Auckland|Kaimai|Central North Island|Greater Wellington(?:\s+Taranaki)?|Nelson[-\s]+Marlborough[-\s]+West Coast|Canterbury|Otago|Southland))$/i;

const CALENDAR_CHAT_INTENT_RE =
  /\b(calendar|meeting|meetings|working|workings|when is|when's|when are|upcoming|next month|this month|schedule|agenda|visiting|visit a lodge|installation|enthronement|initiation|passing|raising|priory|rose croix|royal arch|ballot|summons|refectory|rsvp|january|february|march|april|june|july|august|september|october|november|december|auckland|wellington|taranaki|otago|kaimai|canterbury|southland|northland|nelson|marlborough|west coast|central north island)\b/i;

const REGION_KEYWORDS = [
  { term: 'northland', match: 'northland' },
  { term: 'auckland', match: 'auckland' },
  { term: 'kaimai', match: 'kaimai' },
  { term: 'central north island', match: 'central north island' },
  { term: 'wellington', match: 'wellington' },
  { term: 'taranaki', match: 'taranaki' },
  { term: 'nelson', match: 'nelson' },
  { term: 'marlborough', match: 'marlborough' },
  { term: 'west coast', match: 'west coast' },
  { term: 'canterbury', match: 'canterbury' },
  { term: 'otago', match: 'otago' },
  { term: 'southland', match: 'southland' }
];

const CHAT_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
  'where', 'which', 'about', 'into', 'your', 'just', 'like', 'more', 'some',
  'been', 'also', 'very', 'tell', 'know', 'could', 'would', 'should', 'can',
  'will', 'how', 'why', 'who', 'did', 'does', 'are', 'was', 'were', 'not', 'but',
  'there', 'their', 'they', 'next', 'any', 'all', 'upcoming', 'coming', 'soon',
  'calendar', 'meeting', 'meetings', 'working', 'workings', 'schedule', 'date',
  'dates', 'month', 'week', 'year', 'please', 'check', 'show', 'list', 'find',
  'lodge', 'lodges', 'chapter', 'chapters', 'masonic', 'freemason', 'nz'
]);

export function isCalendarFolderPath(folderPath = '') {
  const segments = String(folderPath || '')
    .toLowerCase()
    .split('/')
    .map(s => s.trim())
    .filter(Boolean);
  return segments.some(seg => seg === 'masonic calendar' || seg === 'calendar' || seg.includes('masonic calendar'));
}

export function classifyOrderType(lodgeName = '', working = '') {
  const name = String(lodgeName || '');
  const work = String(working || '');
  if (/\b(?:rose\s*croix|rose\s*c\b|chapter\s+rc\b|\brc\s+\d+)\b/i.test(name) || /\ba&arnz\b/i.test(work)) {
    return 'Rose Croix';
  }
  if (/\b(?:priory|ktz|knights?\s+templar|preceptory)\b/i.test(name)) {
    return 'Knights Templar / Priory';
  }
  if (/\b(?:rac\b|royal\s+arch|\bra\s+district|mark\s+master|excellent\s+master|chapter\b)\b/i.test(name)) {
    return 'Royal Arch';
  }
  if (/\b(?:lodge|pacific\s+no\s+\d+|masters\s+lodge|research\s+lodge)\b/i.test(name)) {
    return 'Craft Lodge';
  }
  return 'Other';
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseFullDateToIso(dateStr) {
  const m = /(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/.exec(String(dateStr || '').trim());
  if (!m) return '';
  const day = Number(m[1]);
  const month = MONTH_MAP[m[2].toLowerCase()];
  const year = Number(m[3]);
  if (!month || !day || !year) return '';
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function resolveEventIsoDate(dayNum, monAbbr, reportStartIso, reportEndIso) {
  const month = MONTH_MAP[String(monAbbr || '').toLowerCase()];
  if (!month || !dayNum) return '';

  const startYear = reportStartIso ? Number(reportStartIso.slice(0, 4)) : new Date().getFullYear();
  const endYear = reportEndIso ? Number(reportEndIso.slice(0, 4)) : startYear;

  const candidates = [];
  for (let y = startYear; y <= endYear; y++) {
    candidates.push(`${y}-${pad2(month)}-${pad2(dayNum)}`);
  }
  if (reportStartIso && reportEndIso) {
    const match = candidates.find(iso => iso >= reportStartIso && iso <= reportEndIso);
    if (match) return match;
  }
  return candidates[0] || `${startYear}-${pad2(month)}-${pad2(dayNum)}`;
}

function splitRegionAndVenue(rawRegion, rawVenue) {
  let region = String(rawRegion || '').replace(/\s+/g, ' ').replace(/-\s+/g, '-').trim();
  let venueCode = String(rawVenue || '').replace(/\s+/g, ' ').trim();

  if (!venueCode && region) {
    // Try matching known region prefix first (e.g. "4 Central North Island Wi")
    for (const known of KNOWN_REGIONS) {
      if (region.toLowerCase().startsWith(known.toLowerCase() + ' ')) {
        const tail = region.slice(known.length).trim();
        if (tail) {
          region = known;
          venueCode = tail;
          break;
        }
      }
    }
  }

  // Fallback for unexpected numbered region ending in a short venue code (e.g. "Wi", "D", "P", "***")
  if (!venueCode && /^\d+\s+/.test(region)) {
    const m = /^(\d+\s+.+?)\s+(\*{2,4}|[A-Z][a-z]?|[A-Z]{2,3})$/.exec(region);
    if (m && m[1].length >= 6) {
      // Ensure we didn't strip the word "Island", "Coast", "Taranaki", etc.
      if (!/(?:island|coast|taranaki|auckland|wellington|northland|kaimai|canterbury|otago|southland)$/i.test(m[2])) {
        region = m[1].trim();
        venueCode = m[2].trim();
      }
    }
  }

  return { region, venueCode };
}

function cleanJoinedText(parts) {
  return parts
    .map(p => String(p || '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function finalizeRow(rawRow, reportStart, reportEnd, reportProduced) {
  const dateRaw = cleanJoinedText(rawRow.dateParts);
  const dateMatch = ROW_DATE_START_RE.exec(dateRaw);
  if (!dateMatch) return null;

  const dayName = dateMatch[1];
  const dayNum = Number(dateMatch[2]);
  const monAbbr = dateMatch[3];
  const eventDate = resolveEventIsoDate(dayNum, monAbbr, reportStart, reportEnd);
  const dayLabel = `${dayName} ${pad2(dayNum)} ${monAbbr}`;

  let lodgeName = cleanJoinedText(rawRow.lodgeParts);
  if (!lodgeName) return null;

  let rawRegionJoined = cleanJoinedText(rawRow.regionParts);
  const mergedMatch = MERGED_LODGE_REGION_RE.exec(lodgeName);
  if (mergedMatch) {
    lodgeName = mergedMatch[1].trim();
    rawRegionJoined = `${mergedMatch[2].trim()} ${rawRegionJoined}`.trim();
  }

  const { region, venueCode } = splitRegionAndVenue(
    rawRegionJoined,
    cleanJoinedText(rawRow.venueParts)
  );

  const visitorsTime = cleanJoinedText(rawRow.timeParts);
  const dressCode = cleanJoinedText(rawRow.dressParts).replace(/["']/g, '').replace(/\s+/g, ' ').trim();
  const cost = cleanJoinedText(rawRow.costParts);
  const working = cleanJoinedText(rawRow.workingParts);
  const orderType = classifyOrderType(lodgeName, working);

  const normLodge = lodgeName.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normTime = visitorsTime.toLowerCase().replace(/\s+/g, ' ').trim();
  const dedupeKey = `${eventDate}|${normLodge}|${normTime}`;

  return {
    eventDate,
    dayLabel,
    lodgeName,
    region,
    venueCode,
    visitorsTime,
    dressCode,
    cost,
    working,
    orderType,
    dedupeKey,
    reportProduced
  };
}

function createEmptyRawRow() {
  return {
    dateParts: [],
    lodgeParts: [],
    regionParts: [],
    venueParts: [],
    timeParts: [],
    dressParts: [],
    costParts: [],
    workingParts: []
  };
}

export async function parseNationalWorkingsPdf(uint8Array) {
  const pdf = await getDocumentProxy(uint8Array.slice());
  let reportStart = '';
  let reportEnd = '';
  let reportProduced = '';

  const events = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    const items = content.items
      .map(it => ({
        str: String(it.str || '').trim(),
        x: Number(it.transform?.[4] || 0),
        y: Number(it.transform?.[5] || 0)
      }))
      .filter(it => it.str.length > 0);

    // Parse header metadata from Page 1
    if (p === 1) {
      const headerText = items
        .filter(it => it.y >= 780)
        .sort((a, b) => b.y - a.y || a.x - b.x)
        .map(it => it.str)
        .join(' ');
      const rangeMatch = /National Workings Report for\s+(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})\s+to\s+(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})/i.exec(headerText);
      if (rangeMatch) {
        reportStart = parseFullDateToIso(rangeMatch[1]);
        reportEnd = parseFullDateToIso(rangeMatch[2]);
      }
      const prodMatch = /Report produced\s+(\d{1,2}\s+[A-Za-z]{3}\s+\d{4})\s+(\d{2}:\d{2}:\d{2})/i.exec(headerText);
      if (prodMatch) {
        const prodDate = parseFullDateToIso(prodMatch[1]);
        if (prodDate) reportProduced = `${prodDate}T${prodMatch[2]}`;
      }
    }

    // Filter out table headers and TCPDF footers
    const bodyItems = items.filter(it => {
      if (it.y >= 752) return false;
      if (it.y < 38) return false;
      if (FOOTER_TEXT_RE.test(it.str)) return false;
      return true;
    });

    // Sort top-to-bottom (within 3pt line tolerance), then left-to-right
    bodyItems.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
      return a.x - b.x;
    });

    let currentRow = null;
    for (const it of bodyItems) {
      if (it.x < 95 && ROW_DATE_START_RE.test(it.str)) {
        if (currentRow) {
          const parsed = finalizeRow(currentRow, reportStart, reportEnd, reportProduced);
          if (parsed) events.push(parsed);
        }
        currentRow = createEmptyRawRow();
      }
      if (!currentRow) continue;

      if (it.x < 95) {
        currentRow.dateParts.push(it.str);
      } else if (it.x < 180) {
        currentRow.lodgeParts.push(it.str);
      } else if (it.x < 260) {
        currentRow.regionParts.push(it.str);
      } else if (it.x < 280) {
        currentRow.venueParts.push(it.str);
      } else if (it.x < 312) {
        currentRow.timeParts.push(it.str);
      } else if (it.x < 338) {
        currentRow.dressParts.push(it.str);
      } else if (it.x < 370) {
        currentRow.costParts.push(it.str);
      } else {
        currentRow.workingParts.push(it.str);
      }
    }

    if (currentRow) {
      const parsed = finalizeRow(currentRow, reportStart, reportEnd, reportProduced);
      if (parsed) events.push(parsed);
    }
  }

  return { reportStart, reportEnd, reportProduced, events };
}

// =========================================================================
// DRIVE SYNC FOR MASONIC CALENDAR FOLDER
// =========================================================================

export async function syncDriveCalendarFiles(calendarDriveFiles = [], downloadFileFn, { force = false } = {}) {
  const stats = {
    added: 0,
    updated: 0,
    moved: 0,
    skipped: 0,
    deleted: 0,
    totalFiles: calendarDriveFiles.length,
    totalEvents: 0,
    errors: []
  };

  const remoteIds = new Set(calendarDriveFiles.map(f => f.driveFileId));
  const existingSources = getAllCalendarSources();
  const existingById = new Map(existingSources.map(s => [s.drive_file_id, s]));

  // Remove calendar sources deleted/trashed in Google Drive
  for (const existing of existingSources) {
    if (!remoteIds.has(existing.drive_file_id)) {
      deleteCalendarSource(existing.drive_file_id);
      stats.deleted += 1;
      console.log(`[CALENDAR SYNC] Removed deleted calendar file: ${existing.name}`);
    }
  }

  for (const file of calendarDriveFiles) {
    const existing = existingById.get(file.driveFileId);
    const checksumMatches = file.checksum
      ? Boolean(existing && existing.checksum === file.checksum)
      : Boolean(existing && existing.modified_time === file.modifiedTime);

    if (existing && existing.status === 'synced' && checksumMatches && !force) {
      const metaChanged = existing.name !== file.name || existing.folder_path !== file.folderPath;
      if (metaChanged) {
        updateCalendarSourceMetadataOnly(file.driveFileId, {
          name: file.name,
          folderPath: file.folderPath,
          modifiedTime: file.modifiedTime
        });
        stats.moved += 1;
      } else {
        stats.skipped += 1;
      }
      continue;
    }

    try {
      if (file.mimeType !== 'application/pdf') {
        throw new Error(`Unsupported calendar file type (${file.mimeType}); expected National Workings PDF.`);
      }
      console.log(`[CALENDAR SYNC] Parsing: ${file.folderPath ? file.folderPath + '/' : ''}${file.name}`);
      const bytes = await downloadFileFn(file);
      const parsed = await parseNationalWorkingsPdf(bytes);

      upsertCalendarSourceWithEvents(
        {
          driveFileId: file.driveFileId,
          name: file.name,
          folderPath: file.folderPath,
          modifiedTime: file.modifiedTime,
          checksum: file.checksum,
          reportStart: parsed.reportStart,
          reportEnd: parsed.reportEnd,
          reportProduced: parsed.reportProduced,
          status: 'synced',
          errorMessage: ''
        },
        parsed.events
      );

      stats.totalEvents += parsed.events.length;
      if (existing) stats.updated += 1;
      else stats.added += 1;
      console.log(`[CALENDAR SYNC] Indexed "${file.name}": ${parsed.events.length} events (${parsed.reportStart || '?'} to ${parsed.reportEnd || '?'})`);
    } catch (err) {
      const errMsg = err?.message || String(err);
      console.error(`[CALENDAR SYNC ERROR] "${file.name}":`, errMsg);
      stats.errors.push(`Calendar ${file.name}: ${errMsg}`);
      upsertCalendarSourceWithEvents(
        {
          driveFileId: file.driveFileId,
          name: file.name,
          folderPath: file.folderPath,
          modifiedTime: file.modifiedTime,
          checksum: file.checksum,
          reportStart: '',
          reportEnd: '',
          reportProduced: '',
          status: 'error',
          errorMessage: errMsg.slice(0, 500)
        },
        []
      );
    }
  }

  return stats;
}

// =========================================================================
// STRUCTURED CALENDAR LOOKUP FOR MENTOR CHAT (EA+ GATED)
// =========================================================================

function getTodayIsoInNZ() {
  const parts = {};
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Pacific/Auckland',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  for (const p of fmt.formatToParts(new Date())) {
    if (p.type !== 'literal') parts[p.type] = p.value;
  }
  return `${parts.year}-${parts.month}-${parts.day}`;
}

let cachedRawEventsRef = null;
let cachedEnrichedEvents = [];

export function searchCalendarEventsForChat(queryText, { userStage = 'public', limit = 10 } = {}) {
  // Strictly gated to Entered Apprentice (rank >= 1) and above
  if (getMasonicStageRank(userStage) < 1) return [];

  const raw = String(queryText || '').trim();
  if (!raw) return [];
  const lower = raw.toLowerCase();

  const { events: rawEvents } = getDeduplicatedCalendarEvents();
  if (rawEvents.length === 0) return [];
  if (rawEvents !== cachedRawEventsRef) {
    cachedRawEventsRef = rawEvents;
    cachedEnrichedEvents = rawEvents.map(enrichCalendarEvent);
  }
  const allEvents = cachedEnrichedEvents;

  const hasCalendarIntent = CALENDAR_CHAT_INTENT_RE.test(lower);

  // Also detect direct Lodge/Chapter name overlap even if user omits "when is" / "meeting"
  const queryWords = lower
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !CHAT_STOP_WORDS.has(w));

  let matchesAnyLodge = false;
  if (!hasCalendarIntent && queryWords.length > 0) {
    matchesAnyLodge = allEvents.some(ev => {
      const l = ev.lodge_name.toLowerCase();
      return queryWords.some(w => w.length >= 4 && l.includes(w));
    });
  }
  if (!hasCalendarIntent && !matchesAnyLodge) return [];

  // Extract requested month(s)
  const targetMonths = new Set();
  for (const [mName, mNum] of Object.entries(MONTH_MAP)) {
    if (new RegExp(`\\b${mName}\\b`, 'i').test(lower)) {
      targetMonths.add(pad2(mNum));
    }
  }

  // Extract requested region(s)
  const targetRegions = REGION_KEYWORDS
    .filter(rk => lower.includes(rk.term))
    .map(rk => rk.match);

  // Extract requested order type(s)
  const targetOrders = new Set();
  if (/\brose\s*croix\b/i.test(lower)) targetOrders.add('Rose Croix');
  if (/\b(?:royal\s+arch|rac\b|mark\s+master|excellent\s+master)\b/i.test(lower)) targetOrders.add('Royal Arch');
  if (/\b(?:priory|ktz|knights?\s+templar|preceptory)\b/i.test(lower)) targetOrders.add('Knights Templar / Priory');
  if (/\b(?:craft|blue\s+lodge|research\s+lodge)\b/i.test(lower)) targetOrders.add('Craft Lodge');

  // Filter out month & region words from general keyword matching
  const regionWordSet = new Set(targetRegions.join(' ').split(/\s+/).filter(Boolean));
  const keywords = queryWords.filter(w => !MONTH_MAP[w] && !regionWordSet.has(w));

  // Prefer upcoming events (>= today NZ), unless all calendar rows are already in the past
  const todayNz = getTodayIsoInNZ();
  const upcoming = allEvents.filter(ev => ev.event_date >= todayNz);
  const pool = upcoming.length > 0 ? upcoming : allEvents;

  const hasSpecificFilter =
    targetMonths.size > 0 || targetRegions.length > 0 || targetOrders.size > 0 || keywords.length > 0;

  const scored = [];
  for (const ev of pool) {
    const evMonth = ev.event_date.slice(5, 7);
    const evRegion = String(ev.region || '').toLowerCase();
    const evVenue = String(ev.venue_name || '').toLowerCase();
    const evLodge = String(ev.lodge_name || '').toLowerCase();
    const evWorking = String(ev.working || '').toLowerCase();
    const evOrder = String(ev.order_type || '');

    let score = 0;

    if (targetMonths.size > 0) {
      if (targetMonths.has(evMonth)) score += 6;
      else continue;
    }

    if (targetRegions.length > 0) {
      if (targetRegions.some(r => evRegion.includes(r))) score += 6;
      else continue;
    }

    if (targetOrders.size > 0) {
      if (targetOrders.has(evOrder)) score += 5;
      else continue;
    }

    for (const kw of keywords) {
      if (evLodge.includes(kw)) score += 8;
      else if (evVenue.includes(kw)) score += 6;
      else if (evWorking.includes(kw)) score += 4;
      else if (evRegion.includes(kw)) score += 2;
    }

    if (hasSpecificFilter && score === 0) continue;
    scored.push({ ev, score });
  }

  // Sort by relevance score descending, then chronological date ascending
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.ev.event_date.localeCompare(b.ev.event_date);
  });

  const safeLimit = Math.max(1, Math.min(20, Number(limit) || 10));
  return scored.slice(0, safeLimit).map(s => s.ev);
}
