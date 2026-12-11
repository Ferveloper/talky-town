import { AdultSessionsScreen } from "@/components/parent/adult-sessions";
export default function Page({ params }: { params: { profileId: string } }) {
  return <AdultSessionsScreen {...params} />;
}
