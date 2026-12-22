import { LoginScreen } from "@/components/safety/public-screens";
import { demoAuthMode } from "@/lib/server/auth";
// The login mode is a server setting: never cached at build time, never decided by the browser.
export const dynamic = "force-dynamic";
export default async function Page() {
  return <LoginScreen mode={await demoAuthMode()} />;
}
