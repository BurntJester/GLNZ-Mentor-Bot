// GLNZ Knowledge Library & Hybrid RAG Engine
// Syncs read-only PDFs, Google Docs, and text/markdown files from Google Drive
// into SQLite (FTS5 + 768-dim Gemini embeddings) with cumulative Masonic stage gating,
// rule-aware chunking for Constitution & Regulations, and a daily midnight Pacific/Auckland scheduler.

import fs from 'node:fs';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { extractText } from 'unpdf';
import {
  getMasonicStageRank,
  getAllKnowledgeDocuments,
  upsertKnowledgeDocumentWithChunks,
  updateKnowledgeDocumentMetadataOnly,
  deleteKnowledgeDocument,
  recordKnowledgeSyncStatus,
  getKnowledgeSyncStatus,
  searchKnowledgeChunksFTS,
  getKnowledgeVectorIndex,
  getKnowledgeChunksByIds,
  getAllCalendarSources,
  getDeduplicatedCalendarEvents
} from './database.js';
import {
  isCalendarFolderPath,
  syncDriveCalendarFiles
} from './calendar_sync.js';

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIM = 768;
const EMBED_BATCH_SIZE = 40;
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

const SUPPORTED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.google-apps.document',
  'text/plain',
  'text/markdown'
]);

const SIDE_ORDERS_INTENT_RE =
  /\b(side[- ]orders?|appendant|family tree|royal arch|mark master|excellent master|holy royal arch|chapter|cryptic|knights? templar|rose croix|scottish rite|ancient and accepted|sria|rosicrucian|shrine|shriners|secret monitor|red cross|allied masonic|order of|conclave|preceptory|ark mariner|royal select)\b/i;

const CONSTITUTION_INTENT_RE =
  /\b(rule\s*\d+|regulation\s*\d+|constitutions?|book of constitution|bylaws?|by-laws?|ballot|propos(?:e|ing|al)\s+(?:a\s+)?candidate|blackball|dispensation|grand lodge|board of general purposes|dues|arrear|clearance|resign|suspension|expulsion|election|installation|tenure|charter|warrant|quorum|voting|appeal|discipline|penalty|offence|landmark|jurisdiction|amalgamation)\b/i;

const ETIQUETTE_INTENT_RE =
  /\b(etiquette|protocol|dress code|regalia|apron|gauntlet|toast|south|festive board|refectory|visiting|salute|gavel|precedence|seating|manners|decorum)\b/i;

const HISTORY_INTENT_RE =
  /\b(history|historic|founded|origin|centenary|anniversary|heritage|timeline|1890|1717|past grand)\b/i;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'when',
  'where', 'which', 'about', 'into', 'your', 'just', 'like', 'more', 'some',
  'been', 'also', 'very', 'tell', 'know', 'could', 'would', 'should', 'can',
  'will', 'how', 'why', 'who', 'did', 'does', 'are', 'was', 'were', 'not', 'but',
  'they', 'their', 'there', 'then', 'than', 'only', 'such', 'other', 'does', 'much',
  'many', 'may', 'might', 'must', 'need', 'please', 'explain', 'mean', 'means'
]);

const STAGE_TAG_MAP = {
  public: 'public',
  general: 'public',
  ea: 'ea',
  fc: 'fc',
  mm: 'mm',
  mark: 'mark',
  excellent: 'excellent',
  royal_arch: 'royal_arch',
  hra: 'royal_arch'
};

let aiClient = null;
let cachedToken = { accessToken: '', expiresAtMs: 0 };
let activeSyncPromise = null;
let midnightTimer = null;

function getAiClient() {
  if (!aiClient) {
    aiClient = new GoogleGenAI({});
  }
  return aiClient;
}

// =========================================================================
// GOOGLE DRIVE SERVICE ACCOUNT AUTH & API
// =========================================================================

function loadServiceAccountCredentials() {
  const inlineJson = (process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON || '').trim();
  if (inlineJson) {
    const parsed = JSON.parse(inlineJson);
    if (parsed?.client_email && parsed?.private_key) return parsed;
    throw new Error('GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON is missing client_email or private_key.');
  }

  const keyFile = (process.env.GOOGLE_DRIVE_KEY_FILE || './secrets/google-drive-key.json').trim();
  if (!fs.existsSync(keyFile)) return null;
  const parsed = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
  if (!parsed?.client_email || !parsed?.private_key) {
    throw new Error(`Service account key file at ${keyFile} is missing client_email or private_key.`);
  }
  return parsed;
}

export function isDriveSyncConfigured() {
  const folderId = (process.env.GOOGLE_DRIVE_FOLDER_ID || '').trim();
  if (!folderId) return false;
  if ((process.env.GOOGLE_DRIVE_SERVICE_ACCOUNT_JSON || '').trim()) return true;
  const keyFile = (process.env.GOOGLE_DRIVE_KEY_FILE || './secrets/google-drive-key.json').trim();
  return fs.existsSync(keyFile);
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input)
    ? input
    : Buffer.from(typeof input === 'string' ? input : JSON.stringify(input));
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getDriveAccessToken() {
  const nowMs = Date.now();
  if (cachedToken.accessToken && cachedToken.expiresAtMs - 300_000 > nowMs) {
    return cachedToken.accessToken;
  }

  const creds = loadServiceAccountCredentials();
  if (!creds) {
    throw new Error('Google Drive Service Account credentials are not configured.');
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode({ alg: 'RS256', typ: 'JWT' });
  const claim = base64UrlEncode({
    iss: creds.client_email,
    scope: DRIVE_SCOPE,
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600
  });
  const unsigned = `${header}.${claim}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(unsigned), creds.private_key);
  const jwt = `${unsigned}.${base64UrlEncode(sig)}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    }),
    signal: AbortSignal.timeout(15_000)
  });

  const data = await res.json();
  if (!res.ok || !data?.access_token) {
    throw new Error(`Google OAuth token error (${res.status}): ${JSON.stringify(data)}`);
  }

  const expiresInSec = Number(data.expires_in) || 3600;
  cachedToken = {
    accessToken: data.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000
  };
  return cachedToken.accessToken;
}

async function driveFetch(url, { asJson = true, timeoutMs = 45_000 } = {}) {
  const token = await getDriveAccessToken();
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive API HTTP ${res.status}: ${errText.slice(0, 400)}`);
  }
  return asJson ? res.json() : new Uint8Array(await res.arrayBuffer());
}

export async function listDriveLibraryFiles(rootFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID) {
  const cleanRootId = String(rootFolderId || '').trim();
  if (!cleanRootId) throw new Error('GOOGLE_DRIVE_FOLDER_ID is not configured.');

  const collected = [];

  async function walk(folderId, prefix) {
    let pageToken = '';
    const entries = [];
    do {
      const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
      const url =
        `https://www.googleapis.com/drive/v3/files?q=${q}` +
        `&fields=nextPageToken,files(id,name,mimeType,size,modifiedTime,md5Checksum)` +
        `&pageSize=100&supportsAllDrives=true&includeItemsFromAllDrives=true` +
        (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
      const data = await driveFetch(url, { asJson: true });
      if (Array.isArray(data.files)) entries.push(...data.files);
      pageToken = data.nextPageToken || '';
    } while (pageToken);

    entries.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    for (const item of entries) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        const nextPrefix = prefix ? `${prefix}/${item.name}` : item.name;
        await walk(item.id, nextPrefix);
      } else if (SUPPORTED_MIME_TYPES.has(item.mimeType)) {
        collected.push({
          driveFileId: item.id,
          name: item.name,
          folderPath: prefix,
          mimeType: item.mimeType,
          size: item.size ? Number(item.size) : null,
          modifiedTime: item.modifiedTime || '',
          checksum: item.md5Checksum || ''
        });
      }
    }
  }

  await walk(cleanRootId, '');
  return collected;
}

async function downloadDriveFile(file) {
  if (file.mimeType === 'application/vnd.google-apps.document') {
    const url =
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.driveFileId)}` +
      `/export?mimeType=${encodeURIComponent('text/plain')}&supportsAllDrives=true`;
    return driveFetch(url, { asJson: false, timeoutMs: 60_000 });
  }
  const url =
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.driveFileId)}` +
    `?alt=media&supportsAllDrives=true`;
  return driveFetch(url, { asJson: false, timeoutMs: 90_000 });
}

// =========================================================================
// FOLDER & STAGE CLASSIFIER
// =========================================================================

export function classifyDriveDocument(folderPath = '', fileName = '') {
  const fp = String(folderPath || '').toLowerCase();
  let category = 'general';
  let minStage = 'public';

  if (fp.includes('constitution') || fp.includes('regulation')) {
    category = 'constitution';
    minStage = 'public';
  } else if (fp.includes('etiquette') || fp.includes('protocol')) {
    category = 'etiquette';
    minStage = 'public';
  } else if (fp.includes('history')) {
    category = 'history';
    minStage = 'public';
  } else if (fp.includes('side order')) {
    category = 'side_orders';
    minStage = 'ea';
  } else if (fp.includes('entered apprentice')) {
    category = 'craft_education';
    minStage = 'ea';
  } else if (fp.includes('fellowcraft') || fp.includes('fellow craft')) {
    category = 'craft_education';
    minStage = 'fc';
  } else if (fp.includes('master mason')) {
    category = 'craft_education';
    minStage = 'mm';
  } else if (fp.includes('mark master')) {
    category = 'craft_education';
    minStage = 'mark';
  } else if (fp.includes('excellent master')) {
    category = 'craft_education';
    minStage = 'excellent';
  } else if (fp.includes('royal arch')) {
    category = 'craft_education';
    minStage = 'royal_arch';
  }

  // Optional bracket override in folder path or filename (e.g. [public], [ea], [fc], [mm], [mark], [excellent], [royal_arch], [hra])
  const tagHaystack = `${folderPath} ${fileName}`;
  const tagMatch = /\[(public|general|ea|fc|mm|mark|excellent|royal[_\s-]?arch|hra)\]/i.exec(tagHaystack);
  if (tagMatch) {
    const normalizedTag = tagMatch[1].toLowerCase().replace(/[\s-]+/g, '_');
    if (STAGE_TAG_MAP[normalizedTag]) {
      minStage = STAGE_TAG_MAP[normalizedTag];
    }
  }

  return {
    category,
    minStage,
    minStageRank: getMasonicStageRank(minStage)
  };
}

// =========================================================================
// TEXT EXTRACTION & CHUNKING
// =========================================================================

function normalizeExtractedPageText(raw) {
  return String(raw || '')
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractDocumentPages(file, bytes) {
  if (file.mimeType === 'application/pdf') {
    const result = await extractText(bytes, { mergePages: false });
    const rawPages = Array.isArray(result?.text) ? result.text : [String(result?.text || '')];
    const pages = rawPages.map(normalizeExtractedPageText);
    return {
      pageCount: Number(result?.totalPages) || pages.length,
      pages
    };
  }
  const text = normalizeExtractedPageText(new TextDecoder('utf-8').decode(bytes));
  return {
    pageCount: 1,
    pages: [text]
  };
}

const CONSTITUTION_HEADING_RE =
  /^(?:PART|CHAPTER|SECTION|SCHEDULE|REGULATION|RULE)\s+[A-Z0-9IVXLC]+(?:\b|[:.\-])/i;
const NUMBERED_RULE_RE = /^\d{1,3}[A-Z]?(?:\.\d+)?\s+[A-Z][^\n]{2,110}$/;

function isTocOrIndexNoise(text) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  if ((clean.match(/\.{5,}/g) || []).length >= 2) return true;
  if ((clean.match(/(?:\.\s){4,}/g) || []).length >= 2) return true;
  if (/^(?:table of\s+)?(?:contents|index)\b/i.test(clean)) {
    const pageEndLines = clean.split('\n').filter(l => /\s\d{1,4}\s*$/.test(l.trim())).length;
    if (pageEndLines >= 4) return true;
  }
  return false;
}

function isHeadingLine(line, isConstitution) {
  const clean = String(line || '').trim();
  if (!clean || clean.length < 3 || clean.length > 130) return false;
  if (isConstitution) {
    if (CONSTITUTION_HEADING_RE.test(clean)) return true;
    if (NUMBERED_RULE_RE.test(clean) && !/[.!?]$/.test(clean)) return true;
    if (/^\d{1,3}[A-Z]?(?:\.\d+)?\.\s+[A-Z]/.test(clean)) return true;
  }
  if (
    clean.length <= 90 &&
    /^[A-Z][A-Z0-9\s,&'’:/()–—-]{3,}$/.test(clean) &&
    /[A-Z]{2,}/.test(clean)
  ) {
    return true;
  }
  return false;
}

function splitLongBlock(text, maxChars, overlapChars) {
  const clean = String(text || '').trim();
  if (clean.length <= maxChars) return [clean];

  const out = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + maxChars);
    if (end < clean.length) {
      const slice = clean.slice(start, end);
      const lastPeriod = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('.\n'), slice.lastIndexOf('\n\n'));
      const lastSpace = slice.lastIndexOf(' ');
      if (lastPeriod > maxChars * 0.55) {
        end = start + lastPeriod + 1;
      } else if (lastSpace > maxChars * 0.55) {
        end = start + lastSpace;
      }
    }
    const piece = clean.slice(start, end).trim();
    if (piece) out.push(piece);
    if (end >= clean.length) break;
    start = Math.max(end - overlapChars, start + 1);
  }
  return out;
}

function splitPagesIntoUnits(pages, isConstitution) {
  const units = [];
  for (let pIdx = 0; pIdx < pages.length; pIdx++) {
    const pageNum = pIdx + 1;
    const pageText = pages[pIdx];
    if (!pageText) continue;

    // Split on blank lines first; for very dense single-newline PDFs, keep heading lines as breaks.
    const rawLines = pageText.split('\n');
    let paraLines = [];
    const flushPara = () => {
      const joined = paraLines.join('\n').trim();
      paraLines = [];
      if (joined) units.push({ pageNum, text: joined, isHeading: false });
    };

    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) {
        flushPara();
        continue;
      }
      // Drop standalone bare page numbers
      if (/^\d{1,4}$/.test(line) || /^page\s+\d+(?:\s+of\s+\d+)?$/i.test(line)) {
        continue;
      }
      if (isHeadingLine(line, isConstitution)) {
        flushPara();
        units.push({ pageNum, text: line, isHeading: true });
      } else {
        paraLines.push(line);
        // Split very long dense line-runs into manageable paragraphs
        if (isConstitution && /^\d{1,3}[A-Z]?(?:\.\d+)?\s+[A-Z]/.test(line) && paraLines.length === 1) {
          flushPara();
        }
      }
    }
    flushPara();
  }
  return units;
}

function chunkDocumentPages(pages, category = 'general') {
  const isConstitution = category === 'constitution';
  const maxChars = isConstitution ? 2000 : 1800;
  const minChars = 120;
  const overlapChars = 220;

  const units = splitPagesIntoUnits(pages, isConstitution);
  if (units.length === 0) return [];

  const chunks = [];
  let currentHeading = '';
  let bufText = '';
  let bufPageStart = units[0].pageNum;
  let bufPageEnd = units[0].pageNum;

  const pushChunk = (text, pageStart, pageEnd, heading) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    if (isTocOrIndexNoise(clean)) return;
    if (clean.length < 40 && chunks.length > 0) {
      // Merge tiny trailing fragments into previous chunk
      const prev = chunks[chunks.length - 1];
      prev.content = `${prev.content}\n\n${clean}`.trim();
      prev.pageEnd = Math.max(prev.pageEnd, pageEnd);
      return;
    }
    chunks.push({
      pageStart,
      pageEnd,
      sectionHeading: String(heading || '').slice(0, 140),
      content: clean
    });
  };

  const flushBuffer = ({ keepOverlap = false } = {}) => {
    const clean = bufText.trim();
    if (!clean) return;
    if (clean.length > maxChars) {
      const pieces = splitLongBlock(clean, maxChars, overlapChars);
      for (const piece of pieces) {
        pushChunk(piece, bufPageStart, bufPageEnd, currentHeading);
      }
      bufText = '';
      return;
    }
    pushChunk(clean, bufPageStart, bufPageEnd, currentHeading);
    if (keepOverlap && clean.length > overlapChars) {
      const tail = clean.slice(-overlapChars);
      const spaceIdx = tail.indexOf(' ');
      bufText = spaceIdx > 0 ? tail.slice(spaceIdx + 1) : tail;
      bufPageStart = bufPageEnd;
    } else {
      bufText = '';
    }
  };

  for (const unit of units) {
    if (unit.isHeading) {
      // Flush previous rule/section cleanly when a new heading arrives
      if (bufText.trim().length >= minChars) {
        flushBuffer({ keepOverlap: false });
      }
      currentHeading = unit.text;
      if (!bufText.trim()) {
        bufPageStart = unit.pageNum;
      }
      bufPageEnd = unit.pageNum;
      bufText = bufText ? `${bufText}\n\n${unit.text}` : unit.text;
      continue;
    }

    const candidate = bufText ? `${bufText}\n\n${unit.text}` : unit.text;
    if (bufText && candidate.length > maxChars) {
      flushBuffer({ keepOverlap: !isConstitution });
      if (!bufText.trim()) {
        bufPageStart = unit.pageNum;
      }
      bufText = bufText ? `${bufText}\n\n${unit.text}` : unit.text;
      bufPageEnd = unit.pageNum;
    } else {
      if (!bufText.trim()) bufPageStart = unit.pageNum;
      bufText = candidate;
      bufPageEnd = unit.pageNum;
    }
  }

  flushBuffer({ keepOverlap: false });
  return chunks;
}

// =========================================================================
// GEMINI EMBEDDINGS (L2-NORMALIZED FLOAT32 BLOBS)
// =========================================================================

function normalizeAndPackVector(values) {
  const arr = new Float32Array(values.length);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Number(values[i]) || 0;
    arr[i] = v;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm > 0) {
    for (let i = 0; i < arr.length; i++) arr[i] /= norm;
  }
  return Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
}

function dotFloat32(queryArr, vec) {
  if (!vec || vec.length !== queryArr.length) return 0;
  let sum = 0;
  for (let i = 0; i < queryArr.length; i++) {
    sum += queryArr[i] * vec[i];
  }
  return sum;
}

function normalizeQueryVector(values) {
  const arr = new Float32Array(values.length);
  let sumSq = 0;
  for (let i = 0; i < values.length; i++) {
    const v = Number(values[i]) || 0;
    arr[i] = v;
    sumSq += v * v;
  }
  const norm = Math.sqrt(sumSq);
  if (norm > 0) {
    for (let i = 0; i < arr.length; i++) arr[i] /= norm;
  }
  return arr;
}

async function embedTexts(texts, taskType = 'RETRIEVAL_DOCUMENT') {
  const ai = getAiClient();
  const vectors = [];

  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
    let resp = null;
    let lastErr = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        resp = await ai.models.embedContent({
          model: EMBEDDING_MODEL,
          contents: batch,
          config: {
            taskType,
            outputDimensionality: EMBEDDING_DIM
          }
        });
        break;
      } catch (err) {
        lastErr = err;
        const waitMs = 1000 * Math.pow(2, attempt);
        console.warn(`[KNOWLEDGE EMBED] Batch ${i}-${i + batch.length} attempt ${attempt + 1} failed: ${err.message}. Retrying in ${waitMs}ms...`);
        await new Promise(r => setTimeout(r, waitMs));
      }
    }

    if (!resp || !Array.isArray(resp.embeddings) || resp.embeddings.length !== batch.length) {
      throw lastErr || new Error('Gemini embedContent returned unexpected payload.');
    }

    for (const emb of resp.embeddings) {
      vectors.push(emb.values);
    }
  }

  return vectors;
}

// =========================================================================
// SYNC ENGINE (GOOGLE DRIVE -> SQLITE FTS5 + VECTOR STORE)
// =========================================================================

export async function syncDriveLibrary({ force = false } = {}) {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    const startedAt = Date.now();
    const summary = {
      added: 0,
      updated: 0,
      moved: 0,
      skipped: 0,
      deleted: 0,
      errors: [],
      totalFiles: 0,
      totalChunksIndexed: 0,
      durationMs: 0
    };

    if (!isDriveSyncConfigured()) {
      const msg = 'Google Drive library sync is not configured (missing GOOGLE_DRIVE_FOLDER_ID or key file).';
      summary.errors.push(msg);
      recordKnowledgeSyncStatus({ status: 'error', summary, errorMessage: msg });
      return { ok: false, summary, error: msg };
    }

    try {
      const remoteFiles = await listDriveLibraryFiles();
      const calendarFiles = remoteFiles.filter(f => isCalendarFolderPath(f.folderPath));
      const ragFiles = remoteFiles.filter(f => !isCalendarFolderPath(f.folderPath));
      summary.totalFiles = ragFiles.length;
      const remoteIds = new Set(ragFiles.map(f => f.driveFileId));

      const existingDocs = getAllKnowledgeDocuments();
      const existingById = new Map(existingDocs.map(d => [d.drive_file_id, d]));

      // 1. Delete RAG files removed, trashed, or moved into Masonic Calendar folder (ON DELETE CASCADE cleans chunks + FTS5)
      for (const existing of existingDocs) {
        if (!remoteIds.has(existing.drive_file_id)) {
          deleteKnowledgeDocument(existing.drive_file_id);
          summary.deleted += 1;
          console.log(`[KNOWLEDGE SYNC] Removed deleted Drive file: ${existing.folder_path ? existing.folder_path + '/' : ''}${existing.name}`);
        }
      }

      // 2. Process added, updated, moved, or unchanged RAG files
      for (const file of ragFiles) {
        const meta = classifyDriveDocument(file.folderPath, file.name);
        const existing = existingById.get(file.driveFileId);
        const checksumMatches = file.checksum
          ? Boolean(existing && existing.checksum === file.checksum)
          : Boolean(existing && existing.modified_time === file.modifiedTime);

        if (existing && existing.status === 'synced' && checksumMatches && !force) {
          const metaChanged =
            existing.name !== file.name ||
            existing.folder_path !== file.folderPath ||
            existing.category !== meta.category ||
            existing.min_stage !== meta.minStage ||
            Number(existing.min_stage_rank) !== meta.minStageRank;

          if (metaChanged) {
            updateKnowledgeDocumentMetadataOnly(file.driveFileId, {
              name: file.name,
              folderPath: file.folderPath,
              category: meta.category,
              minStage: meta.minStage,
              minStageRank: meta.minStageRank,
              modifiedTime: file.modifiedTime
            });
            summary.moved += 1;
            console.log(`[KNOWLEDGE SYNC] Updated metadata (moved/renamed): ${file.folderPath ? file.folderPath + '/' : ''}${file.name}`);
          } else {
            summary.skipped += 1;
          }
          continue;
        }

        try {
          console.log(`[KNOWLEDGE SYNC] Ingesting: ${file.folderPath ? file.folderPath + '/' : ''}${file.name} (${meta.category}, minStage=${meta.minStage})`);
          const bytes = await downloadDriveFile(file);
          const { pageCount, pages } = await extractDocumentPages(file, bytes);
          const rawChunks = chunkDocumentPages(pages, meta.category);

          if (rawChunks.length === 0) {
            throw new Error('No extractable text found in document (it may be scanned/image-only).');
          }

          const textsToEmbed = rawChunks.map(ch =>
            `Document: ${file.name}\nCategory: ${meta.category}${ch.sectionHeading ? `\nSection: ${ch.sectionHeading}` : ''}\n\n${ch.content}`
          );
          const vectors = await embedTexts(textsToEmbed, 'RETRIEVAL_DOCUMENT');

          const packedChunks = rawChunks.map((ch, idx) => ({
            pageStart: ch.pageStart,
            pageEnd: ch.pageEnd,
            sectionHeading: ch.sectionHeading,
            content: ch.content,
            embedding: normalizeAndPackVector(vectors[idx])
          }));

          upsertKnowledgeDocumentWithChunks(
            {
              driveFileId: file.driveFileId,
              name: file.name,
              folderPath: file.folderPath,
              category: meta.category,
              minStage: meta.minStage,
              minStageRank: meta.minStageRank,
              mimeType: file.mimeType,
              modifiedTime: file.modifiedTime,
              checksum: file.checksum,
              pageCount,
              status: 'synced',
              errorMessage: ''
            },
            packedChunks
          );

          summary.totalChunksIndexed += packedChunks.length;
          if (existing) summary.updated += 1;
          else summary.added += 1;
          console.log(`[KNOWLEDGE SYNC] Indexed "${file.name}": ${pageCount} pages -> ${packedChunks.length} chunks`);
        } catch (fileErr) {
          const errMsg = fileErr?.message || String(fileErr);
          console.error(`[KNOWLEDGE SYNC ERROR] "${file.name}":`, errMsg);
          summary.errors.push(`${file.name}: ${errMsg}`);
          upsertKnowledgeDocumentWithChunks(
            {
              driveFileId: file.driveFileId,
              name: file.name,
              folderPath: file.folderPath,
              category: meta.category,
              minStage: meta.minStage,
              minStageRank: meta.minStageRank,
              mimeType: file.mimeType,
              modifiedTime: file.modifiedTime,
              checksum: file.checksum,
              pageCount: 0,
              status: 'error',
              errorMessage: errMsg.slice(0, 500)
            },
            []
          );
        }
      }

      // 3. Sync Masonic Calendar PDFs into structured SQLite calendar tables (excluded from RAG chunks)
      const calStats = await syncDriveCalendarFiles(calendarFiles, downloadDriveFile, { force });
      summary.calendar = calStats;
      if (Array.isArray(calStats.errors) && calStats.errors.length > 0) {
        summary.errors.push(...calStats.errors);
      }

      summary.durationMs = Date.now() - startedAt;
      const finalStatus = summary.errors.length > 0 ? 'partial' : 'ok';
      const syncRecord = recordKnowledgeSyncStatus({
        status: finalStatus,
        summary,
        errorMessage: summary.errors.join(' | ').slice(0, 1000)
      });
      return { ok: true, summary, syncStatus: syncRecord };
    } catch (err) {
      summary.durationMs = Date.now() - startedAt;
      const errMsg = err?.message || String(err);
      summary.errors.push(errMsg);
      const syncRecord = recordKnowledgeSyncStatus({
        status: 'error',
        summary,
        errorMessage: errMsg.slice(0, 1000)
      });
      return { ok: false, summary, error: errMsg, syncStatus: syncRecord };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

export function getLibraryOverview() {
  const documents = getAllKnowledgeDocuments();
  const syncStatus = getKnowledgeSyncStatus();
  const totalChunks = documents.reduce((acc, d) => acc + (Number(d.chunk_count) || 0), 0);
  const calendarSources = getAllCalendarSources();
  const calendarEventCount = getDeduplicatedCalendarEvents().totalCount;
  return {
    configured: isDriveSyncConfigured(),
    syncing: Boolean(activeSyncPromise),
    totalDocuments: documents.length,
    totalChunks,
    calendarSources,
    calendarEventCount,
    syncStatus,
    documents
  };
}

// =========================================================================
// HYBRID RETRIEVAL (FTS5 + GEMINI EMBEDDINGS + RRF + STAGE GATING)
// =========================================================================

function extractKnowledgeSearchTerms(queryText) {
  const raw = String(queryText || '');
  const terms = new Set();

  // Preserve explicit rule/regulation/section numbers (e.g. "Rule 123", "Reg 45A")
  const ruleMatches = raw.matchAll(/\b(?:rule|reg(?:ulation)?|section|part)\s*(\d{1,3}[a-z]?)\b/gi);
  for (const m of ruleMatches) {
    if (m[1]) terms.add(m[1].toLowerCase());
  }

  const words = raw.toLowerCase().split(/[^a-z0-9]+/);
  for (const w of words) {
    if (!w) continue;
    if (/^\d{2,4}[a-z]?$/.test(w)) {
      terms.add(w);
    } else if (w.length > 2 && !STOP_WORDS.has(w)) {
      terms.add(w);
    }
  }

  return Array.from(terms).slice(0, 12);
}

export async function retrieveKnowledgeContext(queryText, { userStage = 'public', limit = 5 } = {}) {
  const cleanQuery = String(queryText || '').trim();
  if (!cleanQuery) return [];

  const maxStageRank = getMasonicStageRank(userStage);
  const wantsSideOrders = SIDE_ORDERS_INTENT_RE.test(cleanQuery);
  const excludeCategories = wantsSideOrders ? [] : ['side_orders'];

  const boostedCategories = new Set();
  if (CONSTITUTION_INTENT_RE.test(cleanQuery)) boostedCategories.add('constitution');
  if (ETIQUETTE_INTENT_RE.test(cleanQuery)) boostedCategories.add('etiquette');
  if (HISTORY_INTENT_RE.test(cleanQuery)) boostedCategories.add('history');
  if (wantsSideOrders) boostedCategories.add('side_orders');

  const excludedSet = new Set(excludeCategories);
  const allVectors = getKnowledgeVectorIndex();
  const eligibleVectors = allVectors.filter(
    v => v.minStageRank <= maxStageRank && !excludedSet.has(v.category)
  );
  if (eligibleVectors.length === 0) return [];

  const terms = extractKnowledgeSearchTerms(cleanQuery);
  const ftsRows = terms.length > 0
    ? searchKnowledgeChunksFTS(terms, { maxStageRank, excludeCategories, limit: 20 })
    : [];

  let vectorRows = [];
  try {
    const [rawQueryVec] = await embedTexts([cleanQuery], 'RETRIEVAL_QUERY');
    const queryArr = normalizeQueryVector(rawQueryVec);
    const scored = eligibleVectors
      .map(v => ({
        id: v.id,
        cosine: dotFloat32(queryArr, v.vector)
      }))
      .sort((a, b) => b.cosine - a.cosine)
      .slice(0, 20);
    const cosineById = new Map(scored.map(s => [s.id, s.cosine]));
    const chunkRows = getKnowledgeChunksByIds(scored.map(s => s.id));
    vectorRows = chunkRows
      .map(row => ({
        ...row,
        cosine: cosineById.get(row.id) ?? 0
      }))
      .sort((a, b) => b.cosine - a.cosine);
  } catch (err) {
    console.warn('[KNOWLEDGE RAG] Query embedding failed, falling back to FTS5 only:', err.message);
  }

  const fused = new Map();
  const ensureEntry = (row) => {
    if (!fused.has(row.id)) {
      fused.set(row.id, {
        id: row.id,
        driveFileId: row.drive_file_id,
        chunkIndex: row.chunk_index,
        docName: row.doc_name,
        folderPath: row.folder_path,
        category: row.category,
        minStage: row.min_stage,
        pageStart: row.page_start,
        pageEnd: row.page_end,
        sectionHeading: row.section_heading,
        content: row.content,
        rrfScore: 0,
        cosine: 0,
        ftsHit: false,
        vecHit: false
      });
    }
    return fused.get(row.id);
  };

  ftsRows.forEach((row, idx) => {
    const entry = ensureEntry(row);
    entry.ftsHit = true;
    entry.rrfScore += 1 / (60 + idx + 1);
  });

  vectorRows.forEach((row, idx) => {
    const entry = ensureEntry(row);
    entry.vecHit = true;
    entry.cosine = row.cosine;
    entry.rrfScore += 1.4 / (60 + idx + 1);
  });

  const ranked = Array.from(fused.values())
    .filter(item => (item.ftsHit || item.cosine >= 0.52) && !isTocOrIndexNoise(item.content))
    .map(item => {
      const boost = boostedCategories.has(item.category) ? 1.25 : 1.0;
      return {
        ...item,
        score: Number((item.rrfScore * boost).toFixed(5)),
        cosine: Number(item.cosine.toFixed(4)),
        matchedBy: item.ftsHit && item.vecHit ? 'hybrid' : item.ftsHit ? 'fts' : 'vector'
      };
    })
    .sort((a, b) => b.score - a.score);

  return ranked.slice(0, Math.max(1, Math.min(10, Number(limit) || 5)));
}

// =========================================================================
// DAILY MIDNIGHT SCHEDULER (DEFAULT: Pacific/Auckland)
// =========================================================================

function getTimePartsInZone(date, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const parts = {};
  for (const p of formatter.formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return parts;
}

export function getMsUntilNextMidnight(timeZone = 'Pacific/Auckland', nowDate = new Date()) {
  const nowParts = getTimePartsInZone(nowDate, timeZone);
  const startDay = nowParts.day;
  const startMonth = nowParts.month;
  const startYear = nowParts.year;

  // Step forward hour-by-hour (max 30h) to find the DST-safe date rollover into local midnight
  let probeMs = nowDate.getTime();
  for (let h = 1; h <= 30; h++) {
    const candidateMs = probeMs + h * 3_600_000;
    const p = getTimePartsInZone(new Date(candidateMs), timeZone);
    if (p.year !== startYear || p.month !== startMonth || p.day !== startDay) {
      // Binary-search exact minute/second boundary within [candidateMs - 1h, candidateMs]
      let lo = candidateMs - 3_600_000;
      let hi = candidateMs;
      while (hi - lo > 1000) {
        const mid = Math.floor((lo + hi) / 2);
        const mp = getTimePartsInZone(new Date(mid), timeZone);
        if (mp.year !== startYear || mp.month !== startMonth || mp.day !== startDay) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      return Math.max(5_000, hi - nowDate.getTime() + 5_000);
    }
  }
  return 24 * 3_600_000;
}

export function startMidnightLibrarySyncScheduler({
  timeZone = process.env.SYNC_TIMEZONE || 'Pacific/Auckland',
  onSyncComplete = null
} = {}) {
  if (midnightTimer) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }

  const scheduleNext = () => {
    const waitMs = getMsUntilNextMidnight(timeZone);
    const nextRun = new Date(Date.now() + waitMs);
    console.log(`[KNOWLEDGE SYNC] Next daily Drive sync scheduled for ${nextRun.toISOString()} (midnight ${timeZone})`);

    midnightTimer = setTimeout(async () => {
      try {
        console.log(`[KNOWLEDGE SYNC] Running scheduled midnight sync (${timeZone})...`);
        const res = await syncDriveLibrary();
        if (onSyncComplete) onSyncComplete(res);
        console.log('[KNOWLEDGE SYNC] Scheduled sync complete:', JSON.stringify(res.summary));
      } catch (err) {
        console.error('[KNOWLEDGE SYNC] Scheduled sync failed:', err);
      } finally {
        scheduleNext();
      }
    }, waitMs);

    if (typeof midnightTimer.unref === 'function') {
      midnightTimer.unref();
    }
  };

  scheduleNext();
  return () => {
    if (midnightTimer) {
      clearTimeout(midnightTimer);
      midnightTimer = null;
    }
  };
}
