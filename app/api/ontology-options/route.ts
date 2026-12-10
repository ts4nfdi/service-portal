import { getCachedOntologyOptions } from "@/app/libs/ontologyOptionsCache";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const options = await getCachedOntologyOptions();
  return Response.json(options, {
    status: options === null ? 502 : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
