import { Knipblad } from "../gedeeld/afdruk";
import type { AfdrukProps } from "../soorten";

export default function Afdruk({ oefening }: AfdrukProps<"race">) {
  return <Knipblad kaarten={oefening.content.race.woorden.map((w) => ({ id: w.id, voor: w.a, achter: w.b }))} />;
}
