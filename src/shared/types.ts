export const INCIDENT_TYPES = [
  'ransomware', 'data-breach', 'exploited-flaw', 'supply-chain', 'outage',
  'scam', 'malware', 'espionage', 'advisory',
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const CONFIDENCES = ['claimed', 'reported', 'official'] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export interface SourceRef { name: string; url: string; title: string; at: string; official: boolean }
export interface RippleLink { entity: string; url: string }

export interface Incident {
  id: string;
  title: string;
  summary: string;
  type: IncidentType;
  severity: Severity;
  /** Plain-language reasons for the score, shown to users. */
  why: string[];
  confidence: Confidence;
  firstSeen: string;
  updated: string;
  countries: string[];
  sectors: string[];
  tags: string[];
  entities: string[];
  sources: SourceRef[];
  actions: string[];
  status?: 'corrected' | 'withdrawn';
  note?: string;
  ripple?: { supplier: string; affected: RippleLink[] };
}

export interface SourceStatus { id: string; name: string; ok: boolean; checked: string; lastOk: string | null; items: number; error?: string }

export const FEED_PURPOSE = 'am-i-hit/feed';
export const HEAD_PURPOSE = 'am-i-hit/head';
export const SCHEMA_VERSION = 1;

interface Signed { purpose: string; v: number; seq: number; created: string; expires: string }
export interface Feed extends Signed { purpose: typeof FEED_PURPOSE; sources: SourceStatus[]; incidents: Incident[] }
export interface Head extends Signed { purpose: typeof HEAD_PURPOSE; feedSha256: string }

export interface Entity { id: string; name: string; kind: string; country?: string; aliases?: string[]; needs?: string[]; ticker?: string }
export interface Country { id: string; name: string; terms: string[] }
export interface Sector { id: string; name: string; terms: string[] }
