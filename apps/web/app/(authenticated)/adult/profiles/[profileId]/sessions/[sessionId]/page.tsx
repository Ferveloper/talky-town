import { AdultSessionScreen } from "@/components/parent/adult-session";
export default async function Page({
  params,
}: {
  params: Promise<{ profileId: string; sessionId: string }>;
}) {
  return <AdultSessionScreen {...await params} />;
}
