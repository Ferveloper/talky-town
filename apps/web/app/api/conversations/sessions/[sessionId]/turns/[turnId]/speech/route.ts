import { handler, segment } from "@/lib/server/bff";
export const dynamic = "force-dynamic";
export const POST = handler({
  method: "POST",
  path: ({ params }) =>
    `/conversations/sessions/${segment(params.sessionId)}/turns/${segment(params.turnId)}/speech`,
  long: true,
  audio: true,
});
