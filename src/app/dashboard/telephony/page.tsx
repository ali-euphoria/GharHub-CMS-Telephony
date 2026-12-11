import { TelephonyAdminView } from "@/views/TelephonyAdminView";

// Data comes from browser storage in this UI build, so the page can't be prerendered.
export const instant = false;

export default function Page() {
  return <TelephonyAdminView />;
}
