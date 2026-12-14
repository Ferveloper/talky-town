import { AdultProfileScreen } from "@/components/parent/adult-screens";
export default async function Page({ params }: { params: Promise<{ profileId: string }> }) {
  return <AdultProfileScreen {...await params} />;
}
