"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import type { ManualCheckout } from "./types";

// Tell the API how much has arrived for a checkout, in all. The API decides
// what that makes it: the full total places the order, less leaves it
// underpaid. `received` goes as text ("341.75") so no cent is lost.
export async function recordPayment(
  number: string,
  received: string,
): Promise<{ ok: true; status: ManualCheckout["status"] } | { ok: false; error: string }> {
  const cookie = (await headers()).get("cookie") ?? "";
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/staff/checkouts/${encodeURIComponent(number)}/payment`,
    {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ received: received.trim() }),
      cache: "no-store",
    },
  );
  const body = (await res.json().catch(() => null)) as
    | (Partial<ManualCheckout> & { error?: string })
    | null;
  if (!res.ok || !body?.status) {
    return { ok: false, error: body?.error ?? `Could not record the payment (${res.status})` };
  }
  revalidatePath("/finance/payments");
  return { ok: true, status: body.status };
}

// Close a checkout nobody is going to pay. No order exists yet, so nothing
// else is undone; the shopper's pay page says the order was cancelled.
export async function cancelPayment(
  number: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cookie = (await headers()).get("cookie") ?? "";
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_URL}/staff/checkouts/${encodeURIComponent(number)}/cancel`,
    { method: "POST", headers: { cookie }, cache: "no-store" },
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return { ok: false, error: body?.error ?? `Could not cancel the payment (${res.status})` };
  }
  revalidatePath("/finance/payments");
  return { ok: true };
}
