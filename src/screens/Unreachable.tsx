import { useState } from "react";
import { useRabbleSession } from "../rabbles/RabbleSession.tsx";
import { BackButton, Button, EmptyState, Screen, TopBar } from "../ui/index.ts";

/**
 * What a screen shows in place of its data when FixFinder can't reach the Worker: it says so, never sample content
 * (Nielsen 1 and 9), with Try again, which asks the Worker again for the open screen.
 */
export function Unreachable() {
  const { retry } = useRabbleSession();
  const [trying, setTrying] = useState(false);

  async function tryAgain() {
    setTrying(true);
    await retry();
    setTrying(false);
  }

  return (
    <section aria-label="Can’t reach FixFinder" className="ui-title-head">
      <EmptyState icon="alert" title="FixFinder can’t reach its data right now">
        Check your connection, then try again.
      </EmptyState>
      <Button variant="outline" icon="retry" onClick={() => void tryAgain()} disabled={trying}>
        {trying ? "Trying again…" : "Try again"}
      </Button>
    </section>
  );
}

/** A page of its own (a report, problem, rabble, or campaign) that couldn't load, with its Back button. */
export function UnreachableScreen({ back }: { back: { label: string; go: () => void } }) {
  return (
    <Screen label="Can’t reach FixFinder">
      <TopBar>
        <BackButton onClick={back.go}>{back.label}</BackButton>
      </TopBar>
      <Unreachable />
    </Screen>
  );
}
