// PROPOSED consumer contract, deliberately NOT connected to the live catalogue.
// Only after the producer approves the exact schema may the application adopt it.
// A current voucher-label observation is never proof of unrestricted quota.
export const OBSERVATION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export type DraftEvidence =
  | { status: "absent" | "invalid" | "future" | "stale" }
  | { status: "current-observation"; observedGb: number; observedAt: number; kind: "voucher_label_observation" };
const utcInstant = (v: unknown): number | null => {
  if (typeof v !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?Z$/.exec(v);
  if (!m) return null;
  const at = Date.parse(v);
  if (!Number.isFinite(at)) return null;
  // Reject normalized invalid dates such as February 30.
  return new Date(at).toISOString() === m[1] + "." + (m[2] ?? "").padEnd(3, "0") + "Z" ? at : null;
};
export function parseDraftEvidence(raw: unknown, now: number): DraftEvidence {
  if (raw === null || raw === undefined) return { status: "absent" };
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Number.isSafeInteger(now) || now < 0) return { status: "invalid" };
  const o = raw as Record<string, unknown>;
  const at = utcInstant(o.observed_at);
  if (o.evidence_kind !== "voucher_label_observation" || typeof o.observed_volume_gb !== "number" ||
      !Number.isFinite(o.observed_volume_gb) || o.observed_volume_gb <= 0 || at === null) return { status: "invalid" };
  if (at > now) return { status: "future" };
  if (now - at > OBSERVATION_MAX_AGE_MS) return { status: "stale" };
  return { status: "current-observation", observedGb: o.observed_volume_gb, observedAt: at, kind: "voucher_label_observation" };
}
