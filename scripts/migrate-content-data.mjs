import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'client/src/content');
fs.mkdirSync(outDir, { recursive: true });

// --- CME ---
const cmeSrc = fs.readFileSync('c:/Users/Gokul/Downloads/cmes-data.js', 'utf8');
const cmeCtx = {};
// eslint-disable-next-line no-eval
eval(`${cmeSrc}\ncmeCtx.CME_TOPICS = CME_TOPICS;\ncmeCtx.CME_VIDEOS = CME_VIDEOS;\ncmeCtx.CME_CHANNELS = CME_CHANNELS;`);

const cmeTs = `/**
 * Curated Ayurveda CME videos (YouTube embeds).
 * Migrated from v1 cmes-data.js — update entries when marketing adds or retires sessions.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Baby,
  Bone,
  Droplet,
  Filter,
  Flame,
  Footprints,
  Frown,
  Grid3x3,
  Hand,
  HeartPulse,
  LayoutGrid,
  Scan,
  Scissors,
  Sparkles,
  Stethoscope,
  Syringe,
  UserRound,
  Users,
  Wind,
} from 'lucide-react';

export type CmeTopicId = string;

export type CmeTopic = {
  id: CmeTopicId;
  label: string;
  icon: LucideIcon;
};

export type CmeVideo = {
  id: string;
  topic: string;
  title: string;
  channel: string;
  duration: string;
  description: string;
};

export type CmeChannel = {
  name: string;
  url: string;
  handle: string;
};

const FA_TO_LUCIDE: Record<string, LucideIcon> = {
  'fa-table-cells-large': LayoutGrid,
  'fa-bone': Bone,
  'fa-user-injured': UserRound,
  'fa-x-ray': Scan,
  'fa-person-walking': Users,
  'fa-wind': Wind,
  'fa-fire-flame-curved': Flame,
  'fa-droplet': Droplet,
  'fa-hand-dots': Hand,
  'fa-head-side-virus': Frown,
  'fa-shoe-prints': Footprints,
  'fa-syringe': Syringe,
  'fa-heart-pulse': HeartPulse,
  'fa-baby': Baby,
  'fa-lungs': Wind,
  'fa-virus': Sparkles,
  'fa-filter': Filter,
  'fa-stethoscope': Stethoscope,
  'fa-hand': Hand,
  'fa-hand-sparkles': Sparkles,
  'fa-scissors': Scissors,
  'fa-tint': Droplet,
  'fa-face-frown': Frown,
};

const RAW_TOPICS = ${JSON.stringify(cmeCtx.CME_TOPICS, null, 2)} as const;

export const CME_TOPICS: CmeTopic[] = RAW_TOPICS.map((raw) => ({
  id: raw.id,
  label: raw.label,
  icon: FA_TO_LUCIDE[raw.icon] ?? Grid3x3,
}));

export const CME_VIDEOS: CmeVideo[] = ${JSON.stringify(cmeCtx.CME_VIDEOS, null, 2)};

export const CME_CHANNELS: CmeChannel[] = ${JSON.stringify(cmeCtx.CME_CHANNELS, null, 2)};

export function getUniqueVideos(videos: CmeVideo[]): CmeVideo[] {
  const seen = new Set<string>();
  return videos.filter((v) => {
    if (seen.has(v.id)) return false;
    seen.add(v.id);
    return true;
  });
}

export function getVideoMeta(youtubeId: string, preferredTopic?: string): CmeVideo | undefined {
  if (preferredTopic && preferredTopic !== 'all') {
    const match = CME_VIDEOS.find((v) => v.id === youtubeId && v.topic === preferredTopic);
    if (match) return match;
  }
  return CME_VIDEOS.find((v) => v.id === youtubeId);
}

export function getVideosForTopic(topicId: string): CmeVideo[] {
  const unique = getUniqueVideos(CME_VIDEOS);
  if (topicId === 'all') return unique;
  const ids = new Set(CME_VIDEOS.filter((v) => v.topic === topicId).map((v) => v.id));
  return unique.filter((v) => ids.has(v.id)).map((v) => getVideoMeta(v.id, topicId) ?? v);
}

export function countByTopic(topicId: string): number {
  if (topicId === 'all') return getUniqueVideos(CME_VIDEOS).length;
  return new Set(CME_VIDEOS.filter((v) => v.topic === topicId).map((v) => v.id)).size;
}

export function youtubeEmbedUrl(id: string): string {
  return \`https://www.youtube-nocookie.com/embed/\${id}?rel=0\`;
}

export function youtubeThumbUrl(id: string): string {
  return \`https://i.ytimg.com/vi/\${id}/hqdefault.jpg\`;
}
`;

fs.writeFileSync(path.join(outDir, 'cmes.ts'), cmeTs);

// --- E-Library ---
const elibSrc = fs.readFileSync('c:/Users/Gokul/Downloads/elibrary-data.js', 'utf8');
const elibCtx = {};
// eslint-disable-next-line no-eval
eval(`${elibSrc}\nelibCtx.ELIB_CATEGORIES = ELIB_CATEGORIES;\nelibCtx.ELIB_SOURCES = ELIB_SOURCES;\nelibCtx.ELIB_DOCUMENTS = ELIB_DOCUMENTS;\nelibCtx.ELIB_NIIMH_REFERENCES = ELIB_NIIMH_REFERENCES;`);

const elibTs = `/**
 * DHEERGAYUSH E-Library — curated Ayurveda texts with Archive.org access.
 * Migrated from v1 elibrary-data.js.
 */
import type { LucideIcon } from 'lucide-react';
import {
  Book,
  BookOpen,
  BookOpenText,
  FlaskConical,
  Grid3x3,
  HeartPulse,
  Languages,
  Leaf,
  Layers,
  Pill,
  Scroll,
  Sprout,
  Stethoscope,
  UserRound,
} from 'lucide-react';

export type ElibCategoryId = string;

export type ElibCategory = {
  id: ElibCategoryId;
  label: string;
  icon: LucideIcon;
  subtitle?: string;
};

export type ElibDocument = {
  id: string;
  category: string;
  standard?: string;
  title: string;
  author: string;
  publisher: string;
  year: string;
  language: string;
  pages: string;
  sourceLabel: string;
  description: string;
  archiveId?: string;
  readUrl: string;
  downloadUrl?: string;
  thumbStyle?: string;
  icon?: string;
  hasPdf: boolean;
};

export type ElibSource = {
  name: string;
  url: string;
};

export type ElibNiimhReference = {
  id: string;
  title: string;
  url: string;
  note: string;
  mirrorDocId?: string;
  icon?: string;
  category: string;
};

const FA_TO_LUCIDE: Record<string, LucideIcon> = {
  'fa-book': Book,
  'fa-scroll': Scroll,
  'fa-user-doctor': UserRound,
  'fa-heart-pulse': HeartPulse,
  'fa-book-open-reader': BookOpenText,
  'fa-stethoscope': Stethoscope,
  'fa-mortar-pestle': Pill,
  'fa-pills': Pill,
  'fa-leaf': Leaf,
  'fa-seedling': Sprout,
  'fa-flask': FlaskConical,
  'fa-language': Languages,
  'fa-om': BookOpen,
  'fa-book-open': BookOpen,
  'fa-book-medical': BookOpenText,
  'fa-feather': Scroll,
  'fa-layer-group': Layers,
};

const RAW_CATEGORIES = ${JSON.stringify(elibCtx.ELIB_CATEGORIES, null, 2)} as const;

export const ELIB_CATEGORIES: ElibCategory[] = RAW_CATEGORIES.map((raw) => ({
  id: raw.id,
  label: raw.label,
  subtitle: 'subtitle' in raw ? raw.subtitle : undefined,
  icon: FA_TO_LUCIDE[raw.icon] ?? Grid3x3,
}));

export const ELIB_SOURCES: ElibSource[] = ${JSON.stringify(elibCtx.ELIB_SOURCES, null, 2)};

export const ELIB_DOCUMENTS: ElibDocument[] = ${JSON.stringify(elibCtx.ELIB_DOCUMENTS, null, 2)};

export const ELIB_NIIMH_REFERENCES: ElibNiimhReference[] = ${JSON.stringify(elibCtx.ELIB_NIIMH_REFERENCES, null, 2)};

export function iaPdf(archiveId: string, filename?: string): string {
  const file = filename ?? \`\${archiveId}.pdf\`;
  return \`https://archive.org/download/\${archiveId}/\${encodeURIComponent(file)}\`;
}

export function elibThumbUrl(doc: ElibDocument): string | null {
  if (doc.archiveId) {
    return \`https://archive.org/services/img/\${doc.archiveId}\`;
  }
  return null;
}

export function elibEmbedUrl(doc: ElibDocument): string | null {
  if (doc.archiveId && doc.hasPdf) {
    return \`https://archive.org/embed/\${doc.archiveId}?autoplay=0\`;
  }
  return null;
}

export function getElibDocById(id: string): ElibDocument | undefined {
  return ELIB_DOCUMENTS.find((d) => d.id === id);
}

export function countByCategory(categoryId: string): number {
  if (categoryId === 'all') return ELIB_DOCUMENTS.length;
  return ELIB_DOCUMENTS.filter((d) => d.category === categoryId).length;
}

export function getCategoryById(id: string): ElibCategory | undefined {
  return ELIB_CATEGORIES.find((c) => c.id === id);
}
`;

fs.writeFileSync(path.join(outDir, 'elibrary.ts'), elibTs);
console.log('Wrote', path.join(outDir, 'cmes.ts'), 'and elibrary.ts');
