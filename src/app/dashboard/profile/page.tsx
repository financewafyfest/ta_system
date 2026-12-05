import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "@/components/profile-form";
import type { UserProfileView } from "@/types/database";

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("cic_no, code, name, place, email, phone_no, upi_id, is_approved")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return null;
  }

  return <ProfileForm profile={profile as UserProfileView} />;
}
