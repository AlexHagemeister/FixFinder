import type { ReactNode } from "react";
import { Chip } from "./Feedback.tsx";
import { Icon, type IconName } from "./Icon.tsx";
import type { ReportStatusName } from "./Report.tsx";

export type FeedKind = "Rabble" | "Campaign" | "Problem";

/**
 * A problem, rabble, or campaign in a feed (Near you, My reports). The top opens its page, so it carries the chevron;
 * the bottom row holds how many people are in it and one action or status. `thumb` is a photo's URL, a short word
 * for a photo placeholder, or "pin" for a campaign with no photo.
 */
export function FeedCard({
  kind,
  yours,
  reportedFixed,
  title,
  place,
  thumb,
  photos,
  count,
  countIcon = "user",
  end,
  onOpen,
}: {
  kind: FeedKind;
  /** The user's own report is part of it. */
  yours?: boolean;
  /** The latest community update marks the problem as fixed. */
  reportedFixed?: boolean;
  title: ReactNode;
  place: ReactNode;
  thumb?: string;
  /** How many photos its reports hold, shown on the thumbnail when more than one. */
  photos?: number;
  count: ReactNode;
  countIcon?: IconName;
  end?: ReactNode;
  onOpen?: () => void;
}) {
  return (
    <div className="ui-feed-card" role="listitem">
      <button type="button" onClick={onOpen} className="ui-feed-open">
        <FeedThumb thumb={thumb} photos={photos} />
        <span className="ui-grow">
          <span className="ui-feed-tags">
            <Chip tone="kind">{kind}</Chip>
            {reportedFixed && (
              <Chip tone="ok">
                <span className="ui-fixed-check"><Icon name="check" size={10} strokeWidth={2} /></span>
                Fixed
              </Chip>
            )}
            {yours && <Chip tone="yours">Your report</Chip>}
          </span>
          <span className="ui-row-title">{title}</span>
          <span className="ui-place">
            <Icon name="pin" size={13} />
            {place}
          </span>
        </span>
        <span className="ui-chevron"><Icon name="chevron" /></span>
      </button>
      <div className="ui-feed-foot">
        <span className="ui-feed-count">
          <Icon name={countIcon} size={15} />
          {count}
        </span>
        {end}
      </div>
    </div>
  );
}

function FeedThumb({ thumb, photos }: { thumb?: string; photos?: number }) {
  const badge = photos && photos > 1 ? (
    <span className="ui-feed-badge" aria-label={`${photos} photos`}>
      <Icon name="image" size={11} strokeWidth={2.2} />
      {photos}
    </span>
  ) : null;
  if (thumb === "pin") {
    return (
      <span className="ui-feed-thumb is-map" role="img" aria-label="Map pin">
        <Icon name="pin" size={24} />
      </span>
    );
  }
  if (thumb && /^(\/|data:|blob:|https?:)/.test(thumb)) {
    return (
      <span className="ui-feed-thumb">
        <img src={thumb} alt="Photo of the problem" />
        {badge}
      </span>
    );
  }
  return (
    <span className="ui-feed-thumb" role="img" aria-label={thumb ? `Photo: ${thumb}` : "No photo"}>
      <Icon name="camera" size={18} />
      {thumb && <span className="ui-feed-thumb-word">{thumb}</span>}
      {badge}
    </span>
  );
}

const STATUS_ICON: Record<ReportStatusName, IconName> = { Submitted: "send", Received: "inbox", Resolved: "check" };

/** The user's own report's status in a feed card's bottom row. Green only once the problem is fixed. */
export function FeedStatus({ status }: { status: ReportStatusName }) {
  return (
    <span className={status === "Resolved" ? "ui-feed-status is-ok" : "ui-feed-status"}>
      <Icon name={STATUS_ICON[status]} size={13} strokeWidth={2} />
      {status}
    </span>
  );
}

/** Problems, rabbles, and campaigns stacked in a feed. */
export function Feed({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="ui-feed" role="list" aria-label={label}>{children}</div>;
}
