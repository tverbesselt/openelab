"use client";

import type { ProjectieProps } from "@/components/live/Projectiescherm";
import { Projectiekader } from "@/components/live/Projectiekader";
import { Stembalken } from "@/components/live/Stembalken";
import { useLiveSessie } from "@/components/live/useLiveSessie";

/** Een live poll: de vraag met haar antwoorden, en per antwoord een balk. */
export default function PollProjectie({ sessie: begin, onStop }: ProjectieProps) {
  const lopend = useLiveSessie(begin, onStop);
  const { sessie, antwoorden, stemmen } = lopend;

  return (
    <Projectiekader lopend={lopend}>
      <Stembalken opties={sessie.opties} stemmen={stemmen} totaal={antwoorden.length} />
    </Projectiekader>
  );
}
