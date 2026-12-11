import { SupabaseView } from "@/components/supabase/SupabaseView";
import { getSupabase } from "@/lib/data";

export const metadata = { title: "Supabase" };

/** Every Supabase project the keep-alive watches, from each server's newest report. */
export default async function SupabasePage() {
  const data = await getSupabase();
  return <SupabaseView data={data} />;
}
