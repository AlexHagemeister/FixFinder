import { useState } from "react";
import { Button, Notice } from "../ui/index.ts";
import { usePageRestored, useSignIn } from "./SignIn.tsx";

/**
 * Sign in with Google, with no action waiting (not the sign-in prompt): My activity and Home's Your latest reports offer
 * it in their empty state. After Google the user lands back on `from`.
 */
export function SignInButton({ from }: { from: string }) {
  const { signInFrom } = useSignIn();
  const [opening, setOpening] = useState(false);
  const [couldNotOpen, setCouldNotOpen] = useState(false);
  usePageRestored(() => setOpening(false));

  async function signIn() {
    setOpening(true);
    setCouldNotOpen(false);
    if (await signInFrom(from)) return; // On its way to Google.
    setOpening(false);
    setCouldNotOpen(true);
  }

  return (
    <>
      {couldNotOpen && <Notice>FixFinder couldn’t open Google sign-in. Try again in a moment.</Notice>}
      <Button variant="outline" icon="user" onClick={() => void signIn()} disabled={opening}>
        {opening ? "Opening Google…" : "Sign in with Google"}
      </Button>
    </>
  );
}
