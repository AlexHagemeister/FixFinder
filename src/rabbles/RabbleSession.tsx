import { createContext, useContext, useState, type ReactNode } from "react";
import type { SampleItem } from "./samples.ts";

interface StartedRabble extends SampleItem {
  kind: "Rabble";
  startingNote: { text: string; when: string };
}

const RabbleSessionContext = createContext<{
  startedRabbles: StartedRabble[];
  startRabble: (problem: SampleItem, text: string) => void;
} | null>(null);

export function RabbleSession({ children }: { children: ReactNode }) {
  const [startedRabbles, setStartedRabbles] = useState<StartedRabble[]>([]);

  function startRabble(problem: SampleItem, text: string) {
    const when = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const rabble: StartedRabble = {
      ...problem,
      kind: "Rabble",
      joined: 2,
      joinedByYou: true,
      startingNote: { text, when },
    };
    setStartedRabbles((current) => current.some((item) => item.id === problem.id) ? current : [rabble, ...current]);
  }

  return <RabbleSessionContext.Provider value={{ startedRabbles, startRabble }}>{children}</RabbleSessionContext.Provider>;
}

export function useRabbleSession() {
  const session = useContext(RabbleSessionContext);
  if (!session) throw new Error("useRabbleSession must be used within RabbleSession");
  return session;
}
