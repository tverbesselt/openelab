import { ltiInstellingen, publiekeSleutels } from "@/lib/server/lti";

/*
 * De publieke sleutel van Open E-lab (Keyset URL in de registratie in Moodle). Moodle
 * controleert er het antwoord bij Deep Linking mee.
 */

export const dynamic = "force-dynamic";

export async function GET() {
  const inst = ltiInstellingen();
  if (!inst) return Response.json({ keys: [] }, { status: 503 });
  return Response.json(await publiekeSleutels(inst), {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
