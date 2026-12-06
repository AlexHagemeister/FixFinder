import { useId, useState, type FormEvent } from "react";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { postKey, type SessionItem } from "../rabbles/items.ts";
import { formatDate } from "../rabbles/updates.ts";
import { commentAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";
import { Button, Row, Rows, SectionHead, Sheet, Small, TextArea, useAppear } from "../ui/index.ts";

export function CampaignComments({ item }: { item: SessionItem }) {
  const { campaignComments } = useRabbleSession();
  const comments = [...(campaignComments[item.id] ?? []), ...item.posts].sort((a, b) => b.when.localeCompare(a.when));
  const loaded = item.loaded !== false;
  const appear = useAppear(loaded);

  return (
    <section aria-label="Comments">
      {/* No count and no "No comments yet" until the comments arrive, rather than a 0 that changes (Nielsen 8). */}
      <SectionHead title="Comments" end={loaded ? comments.length : undefined} />
      {!item.joinedByYou && <Small>Join the campaign to comment.</Small>}
      <Rows>
        {comments.map((comment) => (
          <Row key={postKey(comment)} className={appear(postKey(comment))} title={comment.yours ? "You" : comment.name ?? "A member"}
            meta={formatDate(comment.when)}
          >
            <p className="post-text">{comment.text}</p>
          </Row>
        ))}
        {loaded && comments.length === 0 && <Row className={appear("no-comments")} title="No comments yet." />}
      </Rows>
    </section>
  );
}

/** The Add comment sheet. It stays mounted so it can slide away; each time it opens, it starts empty. */
export function CampaignCommentEditor({ open, item, onClose }: { open: boolean; item: SessionItem; onClose: () => void }) {
  const { addCampaignComment } = useRabbleSession();
  const { guard } = useSignIn();
  const [draft, setDraft] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft("");
  }
  const formId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return;
    // Commenting needs a member, so a signed-out user rarely gets here; a session that ran out does, and is asked.
    guard({ action: commentAction(item.id, draft.trim()), after: `/campaign/${item.id}` }, () => addCampaignComment(item, draft));
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add comment" actions={(
      <>
        <Button type="submit" form={formId} disabled={!draft.trim()}>Post comment</Button>
        <Button variant="text" onClick={onClose}>Cancel</Button>
      </>
    )}>
      <form id={formId} onSubmit={submit}>
        <label htmlFor={`${formId}-comment`} className="ui-field-label">Your comment</label>
        <TextArea id={`${formId}-comment`} value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} required />
      </form>
    </Sheet>
  );
}
