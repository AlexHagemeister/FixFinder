import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { SampleItem } from "./samples.ts";

type SessionItem = SampleItem & { startedCampaign?: boolean };

const RabbleSessionContext = createContext<{
  activity: SessionItem[];
  startRabble: (problem: SampleItem) => void;
  join: (item: SampleItem) => void;
  startCampaign: (goal: string, location: string, photo: File | null) => void;
} | null>(null);

export function RabbleSession({ children }: { children: ReactNode }) {
  const [activity, setActivity] = useState<SessionItem[]>([]);
  const photoUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = photoUrls.current;
    return () => urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function add(item: SessionItem) {
    setActivity((current) => current.some((entry) => entry.id === item.id) ? current : [item, ...current]);
  }

  function startRabble(problem: SampleItem) {
    add({
      ...problem,
      kind: "Rabble",
      joined: 2,
      joinedByYou: true,
    });
  }

  function join(item: SampleItem) {
    if (item.joined === undefined || item.joinedByYou) return;
    add({ ...item, joined: item.joined + 1, joinedByYou: true });
  }

  function startCampaign(goal: string, location: string, photo: File | null) {
    const thumb = photo ? URL.createObjectURL(photo) : "pin";
    if (photo) photoUrls.current.push(thumb);
    add({
      id: crypto.randomUUID(), kind: "Campaign", title: goal, place: location, thumb,
      joined: 1, joinedByYou: true, statusDetails: [], posts: [], startedCampaign: true,
    });
  }

  return <RabbleSessionContext.Provider value={{ activity, startRabble, join, startCampaign }}>{children}</RabbleSessionContext.Provider>;
}

export function useRabbleSession() {
  const session = useContext(RabbleSessionContext);
  if (!session) throw new Error("useRabbleSession must be used within RabbleSession");
  return session;
}
