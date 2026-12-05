import { useId, useState, type FormEvent } from "react";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { type SampleItem } from "../rabbles/samples.ts";
import { formatDate } from "../rabbles/updates.ts";
import { commentAction } from "../signin/actions.ts";
import { useSignIn } from "../signin/SignIn.tsx";
import { Button, Chip, Row, Rows, SectionHead, Sheet, Small, TextArea } from "../ui/index.ts";

export function CampaignComments({ item }: { item: SampleItem }) {
  const { campaignComments } = useRabbleSession();
  const comments = [...(campaignComments[item.id] ?? []), ...item.posts].sort((a, b) => b.when.localeCompare(a.when));

  return (
    <section aria-label="Comments">
      <SectionHead title="Comments" end={comments.length} />
      {!item.joinedByYou && <Small>Join the campaign to comment.</Small>}
      <Rows>
        {comments.map((comment) => (
          <Row key={comment.id ?? `${comment.when}-${comment.text}`} title={comment.yours ? "You" : comment.name ?? "A member"}
            meta={formatDate(comment.when)}
            action={comment.sample && <Chip tone="sample">Sample</Chip>}
          >
            <p className="post-text">{comment.text}</p>
          </Row>
        ))}
        {comments.length === 0 && <Row title="No comments yet." />}
      </Rows>
    </section>
  );
}

export function CampaignCommentEditor({ item, onClose }: { item: SampleItem; onClose: () => void }) {
  const { addCampaignComment } = useRabbleSession();
  const { guard } = useSignIn();
  const [draft, setDraft] = useState("");
  const formId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim()) return;
    // Commenting needs a member, so a signed-out user rarely gets here; a session that ran out does, and is asked.
    guard({ action: commentAction(item.id, draft.trim()), after: `/campaign/${item.id}` }, () => addCampaignComment(item, draft));
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title="Add comment" actions={(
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
