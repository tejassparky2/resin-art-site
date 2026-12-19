import { redirect } from "next/navigation";

/** Maintenance shares a tab with Filament (owner, 17 Dec 2026). This was its own tab for an evening. */
export default function MaintenancePage() {
  redirect("/admin/filament#maintenance");
}
