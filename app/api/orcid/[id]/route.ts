import { getOrcidIdentity } from "@/app/api/auth/orcid";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return Response.json(await getOrcidIdentity((await params).id));
}
