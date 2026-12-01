import { Schrijfruimte } from "../gedeeld/afdruk";
import type { AfdrukProps } from "../soorten";

/** Op papier is het een gewone schrijfopdracht: de opdracht, de afspraken en lijnen. */
export default function Afdruk({ oefening }: AfdrukProps<"schrijven">) {
  const { opdracht, richtlijnen, minWoorden } = oefening.content.schrijfopdracht;
  return (
    <section className="afdruk-blad">
      <h2 className="text-base font-bold mb-2">Schrijfopdracht</h2>
      <p className="whitespace-pre-wrap">{opdracht}</p>
      {richtlijnen && <p className="text-sm whitespace-pre-wrap mt-2">{richtlijnen}</p>}
      {minWoorden > 0 && <p className="text-sm mt-2">Richtgetal: {minWoorden} woorden</p>}
      <Schrijfruimte regels={24} />
    </section>
  );
}
