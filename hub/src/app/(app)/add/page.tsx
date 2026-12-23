import { AddServerView } from "@/components/add/AddServerView";
import { getFleet } from "@/lib/data";
import type { InstallConfig } from "@/lib/install";

export const metadata = { title: "Add server" };

/** Only https URLs are put into the command; anything else is left for the installer to ask. */
const httpsUrl = (v: string | undefined) => (v && /^https:\/\/[^\s'"]+$/.test(v) ? v.replace(/\/$/, "") : null);

/** Sample mode: `?step=success` previews the connected state (nothing can really connect without a database). */
export default async function AddServerPage({ searchParams }: { searchParams: Promise<{ step?: string; name?: string }> }) {
  const [fleet, sp] = await Promise.all([getFleet(), searchParams]);
  const clients = Array.from(new Set(fleet.servers.map((s) => s.client))).sort();
  const hostnames = fleet.servers.map((s) => s.hostname);
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  const install: InstallConfig = {
    ref: sha && /^[0-9a-f]{40}$/.test(sha) ? sha : "main",
    webhook: httpsUrl(process.env.HUB_COLLECTOR_WEBHOOK_URL),
    liveUrl: fleet.sample ? null : httpsUrl(process.env.SUPABASE_URL),
  };
  const preview = fleet.sample && sp.step === "success";
  return <AddServerView key={preview ? "preview" : "form"} clients={clients} hostnames={hostnames} install={install} sample={fleet.sample} preview={preview} previewName={sp.name} now={fleet.generatedAt} />;
}
