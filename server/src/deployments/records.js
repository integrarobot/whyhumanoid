// Deployments records (1 Dec 2026, ops/deployments/history-contract.md, section 3): the 47 headers of the Deployments
// tab in workbook order, and the canonical revision hash of one record. One function, shared by the Worker import, the
// scoped "deployment-updates" import, the static exporter and the tests, so a hash computed anywhere is the same.
//
// Canonical payload: the 47 values in header order, as a JSON array of trimmed strings, with null for an empty cell.
// Its SHA-256 (lowercase hex) identifies a revision of the record. Payloads and hashes are private: they live only in
// D1 (deployment_record_revisions), are never served by any route or tool and never enter Git.

import { sha256Hex } from '../crypto.js';

export const DEPLOYMENT_HEADERS = Object.freeze([
  'record_id', 'organization_id', 'organization_name', 'organization_role', 'organization_country',
  'deployment_id', 'manufacturer', 'robot_model', 'robot_version', 'site_name', 'city', 'region', 'country',
  'sector', 'environment', 'relationship_type', 'commercial_status', 'operational_status', 'observed_start',
  'observed_end', 'task_id', 'task_category', 'task_description', 'workflow_from', 'workflow_to',
  'integration_dependencies', 'metric_name', 'metric_operator', 'metric_value', 'metric_unit', 'metric_period',
  'claim_id', 'claim_text', 'claim_type', 'evidence_level', 'confidence', 'verification_status', 'source_id',
  'source_title', 'source_url', 'source_publisher', 'source_role', 'source_type', 'publication_date',
  'accessed_at', 'language', 'open_questions_notes',
]);

const clean = (v) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

// record: an object keyed by the headers (a normalised Deployments row, as stored in D1), or an array of the 47 cell
// values in header order (a raw sheet row). Returns the canonical JSON text.
export function canonicalPayload(record) {
  const values = Array.isArray(record)
    ? DEPLOYMENT_HEADERS.map((_, i) => clean(record[i]))
    : DEPLOYMENT_HEADERS.map((h) => clean(record?.[h]));
  return JSON.stringify(values);
}

// The revision hash: SHA-256 of the canonical payload, lowercase hex (64 characters).
export async function recordHash(record) {
  return sha256Hex(canonicalPayload(record));
}

export const SHA256 = /^[0-9a-f]{64}$/;
