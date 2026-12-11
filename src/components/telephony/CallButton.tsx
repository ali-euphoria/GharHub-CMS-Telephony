"use client";

import { Loader2, Phone } from "lucide-react";
import { Button, Tooltip } from "@/components/ui";
import { canUseTelephony } from "@/lib/telephony/permissions";
import { useTelephony } from "@/lib/telephony/store";
import { cn } from "@/lib/format";

/**
 * The one way to call a customer (§3.1). Replaces every tel: link.
 * Only stored customer numbers are accepted — there is no free-typed dialer in Phase 0.
 */
export function CallButton({
  customerId,
  phone,
  source = "customer_page",
  size = "sm",
  showNumber = false,
  className,
}: {
  customerId: string;
  phone: string;
  source?: string;
  size?: "sm" | "md";
  showNumber?: boolean;
  className?: string;
}) {
  const t = useTelephony();
  if (!canUseTelephony(t.user.role)) {
    // Creators get the number as plain text and no telephony UI.
    return showNumber ? <span className="text-sm text-slate-700">{phone}</span> : null;
  }

  const isThisCall = t.activeCall && t.activeCall.customerId === customerId && t.activeCall.number === phone;
  const calling = t.connectingCustomerId === customerId || (isThisCall && t.activeCall?.status === "initiating");
  const reason = calling ? null : isThisCall ? "You're on this call" : t.callBlocked();
  const hint =
    !reason && (t.softphone === "disconnected" || t.softphone === "error") ? "Softphone offline — it will connect first, then dial" : null;

  return (
    <Tooltip text={reason ?? hint}>
      <Button
        variant="call"
        size={size}
        disabled={!!reason || !!calling}
        onClick={() => t.placeCall(customerId, phone, source)}
        aria-label={`Call ${phone}${reason ? ` (unavailable: ${reason})` : ""}`}
        className={cn(showNumber && "font-normal", className)}
      >
        {calling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Phone className="h-3.5 w-3.5" />}
        {calling ? "Calling…" : showNumber ? phone : "Call"}
      </Button>
    </Tooltip>
  );
}
