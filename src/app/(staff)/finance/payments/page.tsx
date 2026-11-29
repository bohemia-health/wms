import { headers } from "next/headers";
import { PaymentsScreen } from "./PaymentsScreen";
import type { ManualCheckout } from "./types";

export const instant = false;

export default async function Page() {
  const cookie = (await headers()).get("cookie") ?? "";
  const api = process.env.NEXT_PUBLIC_API_URL;
  const get = (path: string) =>
    fetch(`${api}${path}`, { headers: { cookie }, cache: "no-store" });
  const [waitingRes, expiredRes, cancelledRes, paidRes] = await Promise.all([
    get("/staff/checkouts"),
    get("/staff/checkouts?status=expired"),
    get("/staff/checkouts?status=cancelled"),
    get("/staff/checkouts?status=paid"),
  ]);
  if (waitingRes.status === 403) {
    return (
      <main className="p-6 text-muted-foreground">
        Confirming payments needs the finance, ops lead or admin role.
      </main>
    );
  }
  if (!waitingRes.ok) throw new Error(`staff/checkouts answered ${waitingRes.status}`);
  const list = async (res: Response): Promise<ManualCheckout[]> =>
    res.ok ? await res.json() : [];
  const [waiting, expired, cancelled, confirmed] = await Promise.all([
    list(waitingRes),
    list(expiredRes),
    list(cancelledRes),
    list(paidRes),
  ]);
  // Closed without an order, for either reason, latest first.
  const closed = [...expired, ...cancelled].sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  return <PaymentsScreen waiting={waiting} closed={closed} confirmed={confirmed} />;
}
