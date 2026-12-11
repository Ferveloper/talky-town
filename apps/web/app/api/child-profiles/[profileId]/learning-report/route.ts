import { handler, segment } from "@/lib/server/bff";
import { NextRequest } from "next/server";
export const dynamic = "force-dynamic";
const base = handler({
  method: "GET",
  path: ({ params }) =>
    `/child-profiles/${segment(params.profileId)}/learning-report${params.query || ""}`,
});
export const GET = (request: NextRequest, context: { params: Record<string, string> }) => {
  const query = new URLSearchParams();
  const weekStart = request.nextUrl.searchParams.get("weekStart");
  if (weekStart) query.set("weekStart", weekStart);
  return base(request, { params: { ...context.params, query: query.size ? `?${query}` : "" } });
};
