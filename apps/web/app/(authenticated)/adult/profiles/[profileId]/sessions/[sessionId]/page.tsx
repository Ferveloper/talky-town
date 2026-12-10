import { AdultSessionScreen } from "@/components/parent/adult-session";
export default function Page({ params }: { params: { profileId: string; sessionId: string } }) {
  return <AdultSessionScreen {...params} />;
}
