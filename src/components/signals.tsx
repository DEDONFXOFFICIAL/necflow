export type Confidence = 'low' | 'medium' | 'high';
export type EvidenceStatus = 'Observed' | 'Inferred';

export function DemoBadge({ detail }: { detail?: string }) {
  return (
    <span className="signal-pill" data-signal="simulated">
      Simulated data{detail && ` · ${detail}`}
    </span>
  );
}

export function ConfidenceLabel({ level }: { level: Confidence }) {
  return (
    <span className="signal-pill" data-signal={level}>
      {level[0].toUpperCase() + level.slice(1)} confidence
    </span>
  );
}

export function EvidenceTag({ status }: { status: EvidenceStatus }) {
  return (
    <span className="signal-pill" data-signal={status.toLowerCase()}>
      {status}
    </span>
  );
}

export function EvidenceChips({ sources }: { sources: readonly string[] }) {
  if (!sources.length) return null;
  return (
    <ul className="signal-chips" aria-label="Evidence sources">
      {[...new Set(sources)].map((source) => (
        <li className="signal-pill" key={source}>
          {source}
        </li>
      ))}
    </ul>
  );
}

export function InsightCard({
  title,
  body,
  confidence,
  evidence,
  trigger,
  observation,
  whatWouldChange,
  demo,
  link,
}: {
  title: string;
  body: string;
  confidence: Confidence;
  evidence: EvidenceStatus;
  trigger?: string;
  observation?: string;
  whatWouldChange?: string;
  demo?: boolean;
  link?: { href: string; label: string };
}) {
  return (
    <article className="signal-insight">
      <h3>{title}</h3>
      <div className="signal-labels">
        <ConfidenceLabel level={confidence} />
        <EvidenceTag status={evidence} />
        {demo && <DemoBadge />}
      </div>
      {observation && (
        <p>
          <strong>Observation</strong> {observation}
        </p>
      )}
      <p>
        {observation && (
          <>
            <strong>Possible implication</strong>{' '}
          </>
        )}
        {body}
      </p>
      {trigger && (
        <p className="signal-trigger">
          <strong>Trigger</strong> {trigger}
        </p>
      )}
      {whatWouldChange && (
        <p className="signal-trigger">
          <strong>What would change this view</strong> {whatWouldChange}
        </p>
      )}
      {link && (
        <a className="signal-link" href={link.href}>
          {link.label}
        </a>
      )}
    </article>
  );
}
