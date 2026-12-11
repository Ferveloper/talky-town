import { SessionSummaryScreen } from "@/components/conversation/conversation-screen";
export default async function Page({
  params,
}: {
  params: Promise<{ profileId: string; sessionId: string }>;
}) {
  return <SessionSummaryScreen {...await params} />;
}
