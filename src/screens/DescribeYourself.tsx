import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router";
import { MAX_DESCRIPTION_CHARS, normalizeDescription, useReportFlow } from "../flow/flow-context.ts";
import { BackButton, Button, Screen, TextInput, Thumb, Title, TopBar } from "../ui/index.ts";

// Describe it yourself: when FixFinder couldn't read the photo, the user types the description, and the report carries
// on to Result with the same photo. Back returns to Result, where the other next step still waits.
export function DescribeYourself() {
  const { photo, describeItYourself } = useReportFlow();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const description = normalizeDescription(text);

  // A reload or a direct visit has no photo in memory.
  if (!photo) return <Navigate to="/" replace />;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (description) describeItYourself(description);
  }

  return (
    <Screen
      label="Describe it yourself"
      actions={
        // Continue stays off until there is something to send, so an empty description cannot reach Result.
        <Button type="submit" form="describe-form" disabled={!description}>
          Continue
        </Button>
      }
    >
      <TopBar>
        <BackButton onClick={() => navigate("/result", { replace: true })} />
      </TopBar>
      <div className="ui-photo-head">
        <Thumb src={photo.url} alt="Your photo" />
        <Title>Describe the problem</Title>
      </div>
      <form id="describe-form" onSubmit={onSubmit}>
        <TextInput
          id="own-description"
          label="What is wrong?"
          hint="A few words is enough. FixFinder uses it to find who is responsible."
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_DESCRIPTION_CHARS}
          placeholder="Like: Overflowing trash can"
          enterKeyHint="go"
          autoFocus
        />
      </form>
    </Screen>
  );
}
