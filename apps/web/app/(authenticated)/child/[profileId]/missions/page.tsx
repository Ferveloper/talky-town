import { ChildHomeScreen } from "@/components/profiles/screens";
export default async function Page({ params }: { params: Promise<{ profileId: string }> }) {
  return <ChildHomeScreen profileId={(await params).profileId} missionsOnly />;
}
