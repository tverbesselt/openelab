"use client";

import { useAuth } from "@/lib/auth/AuthProvider";
import { RacePlayer } from "./RacePlayer";
import type { SpelerProps } from "../soorten";

export default function Speler({ oefening, onBeoordeeld }: SpelerProps<"race">) {
  const { status, gebruiker } = useAuth();
  return (
    <RacePlayer
      oefeningId={oefening.id}
      race={oefening.content.race}
      didacticConfig={oefening.didacticConfig}
      gebruikerId={gebruiker?.id}
      wacht={status === "laden"}
      // Een woord dat de hele ladder had, komt morgen terug in de herhaalplanning.
      onGekend={(woordId) => onBeoordeeld(woordId, "wist")}
    />
  );
}
