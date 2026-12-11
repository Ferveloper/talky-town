import { RewardsScreen } from "@/components/gamification/rewards-screen";
export default async function Page({ params }: { params: Promise<{ profileId: string }> }) {
  return <RewardsScreen {...await params} />;
}
