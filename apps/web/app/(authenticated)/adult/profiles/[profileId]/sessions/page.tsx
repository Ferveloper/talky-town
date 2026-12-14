import { AdultSessionsScreen } from "@/components/parent/adult-sessions";
export default async function Page({ params }: { params: Promise<{ profileId: string }> }) {
  return <AdultSessionsScreen {...await params} />;
}
