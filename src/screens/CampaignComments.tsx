import { useId, useRef, useState, type FormEvent } from "react";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { postKey, type MemberPost, type SessionItem } from "../rabbles/items.ts";
import { formatDate } from "../rabbles/updates.ts";
import { commentAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";
import { Button, Row, Rows, SectionHead, Sheet, Small, TextArea, useAppear, useArrival } from "../ui/index.ts";

export function CampaignComments({ item }: { item: SessionItem }) {
  const { campaignComments } = useRabbleSession();
  const posted = campaignComments[item.id] ?? [];
  // A comment the user posts shows at once, then as the Worker's copy (a new id) once it is saved. Its row keeps the key
  // it was posted under, and the Worker's copy waits while the posted one still shows, so the row is one row throughout
  // and its arrival plays once instead of starting again.
  const postedKeys = useRef(new Map<string, string>());
  for (const comment of posted) postedKeys.current.set(comment.text, postKey(comment));
  const postedTexts = new Set(posted.map((comment) => comment.text));
  const rowKey = (comment: MemberPost) => (comment.yours && postedKeys.current.get(comment.text)) || postKey(comment);
  const comments = [...posted, ...item.posts.filter((post) => !(post.yours && postedTexts.has(post.text)))]
    .sort((a, b) => b.when.localeCompare(a.when));
  const loaded = item.loaded !== false;
  const appear = useAppear(loaded);
  // One the user posts while the page shows rises into the list once the Add comment sheet has gone (rule 9). Comments
  // that load late fade in where they land (appear) instead.
  const mine = new Set(postedKeys.current.values());
  const arrived = useArrival();
  const rowClass = (key: string) => (arrived(key, true) && mine.has(key) ? "ui-rise is-after-sheet" : appear(key));

  return (
    <section aria-label="Comments">
      {/* No count and no "No comments yet" until the comments arrive, rather than a 0 that changes (Nielsen 8). */}
      <SectionHead title="Comments" end={loaded ? comments.length : undefined} />
      {!item.joinedByYou && <Small>Join the campaign to comment.</Small>}
      <Rows>
        {comments.map((comment) => (
          <Row key={rowKey(comment)} className={rowClass(rowKey(comment))} title={comment.yours ? "You" : comment.name ?? "A member"}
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
