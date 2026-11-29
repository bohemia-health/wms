"use client";

import { useState, useTransition } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/status-badge";
import { humanize, money, shortDateTime } from "@/lib/format";
import { cancelPayment, recordPayment } from "./actions";
import type { ManualCheckout } from "./types";

// The three piles a manual payment can be in. `when` heads the date that
// matters in each: a waiting one closes, a settled one was settled.
const TABS = [
  { value: "waiting", label: "Waiting", when: "Closes", empty: "No payments waiting." },
  { value: "closed", label: "Closed", when: "Closed", empty: "Nothing closed without an order." },
  { value: "confirmed", label: "Confirmed", when: "Confirmed", empty: "No payments confirmed yet." },
] as const;
type Tab = (typeof TABS)[number]["value"];

const isTab = (v: unknown): v is Tab => TABS.some((t) => t.value === v);

// Payments nobody reports to us: the shopper sends money with Zelle, Wise
// or Venmo, with the reference in the memo, and someone here matches it to
// a row and records what arrived. Recording the full amount is what places
// the order. A closed window can still be paid; that places the order late.
// A payment nobody is going to make is cancelled, which places nothing.
export function PaymentsScreen({
  waiting,
  closed,
  confirmed,
}: {
  waiting: ManualCheckout[];
  closed: ManualCheckout[]; // expired or cancelled: no order was placed
  confirmed: ManualCheckout[]; // paid: each is an order now
}) {
  const [tab, setTab] = useState<Tab>("waiting");
  // What the last action did. The row it was about has usually left the
  // table by the time this shows, so the table alone would not say.
  const [notice, setNotice] = useState<string | null>(null);
  const rows = { waiting, closed, confirmed }[tab];
  const current = TABS.find((t) => t.value === tab) ?? TABS[0];
  const owed = waiting.reduce((sum, c) => sum + Number(c.amount), 0);
  const partial = waiting.filter((c) => c.status === "underpaid").length;

  return (
    <main className="flex flex-1 flex-col gap-6 px-4 pb-10 lg:px-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Incoming payments</h1>
        <p className="text-sm text-muted-foreground">
          Zelle, Wise and Venmo payments to match against the account. The memo carries the
          reference.
        </p>
      </header>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs dark:*:data-[slot=card]:bg-card">
        <Card>
          <CardHeader>
            <CardDescription>Waiting</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">{waiting.length}</CardTitle>
            <p className="text-sm text-muted-foreground">{partial} partly paid</p>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Expected</CardDescription>
            <CardTitle className="text-2xl font-semibold tabular-nums">{money(owed)}</CardTitle>
            <p className="text-sm text-muted-foreground">across waiting payments</p>
          </CardHeader>
        </Card>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Tabs value={tab} onValueChange={(v) => isTab(v) && setTab(v)}>
            <TabsList>
              {TABS.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        </div>

        <div className="overflow-hidden rounded-lg border bg-card">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-4">Reference</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Opened</TableHead>
                <TableHead>{current.when}</TableHead>
                {tab !== "confirmed" && <TableHead className="pr-4">Received</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={tab === "confirmed" ? 7 : 8}
                    className="h-24 text-center text-muted-foreground"
                  >
                    {current.empty}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => (
                <TableRow key={c.orderNumber}>
                  <TableCell className="pl-4 font-mono">{c.orderNumber}</TableCell>
                  <TableCell>
                    <div>{c.name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{c.email}</div>
                  </TableCell>
                  <TableCell>{humanize(c.method)}</TableCell>
                  <TableCell>
                    <StatusBadge status={c.status.toUpperCase()} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <div>{money(c.amount)}</div>
                    {/* So nobody has to remember what was recorded last time. */}
                    {c.status === "underpaid" && c.received && (
                      <div className="text-xs text-muted-foreground">
                        {money(c.received)} received
                      </div>
                    )}
                  </TableCell>
                  <TableCell>{shortDateTime(c.createdAt)}</TableCell>
                  <TableCell>
                    <div>{shortDateTime(tab === "waiting" ? c.expiresAt : c.updatedAt)}</div>
                    {/* Who settled it. A window that closed by the clock has nobody. */}
                    {tab !== "waiting" && c.handledBy && (
                      <div className="text-xs text-muted-foreground">by {c.handledBy}</div>
                    )}
                  </TableCell>
                  {tab !== "confirmed" && (
                    <TableCell className="pr-4">
                      {c.status === "cancelled" ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <RecordPayment checkout={c} onDone={setNotice} />
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </main>
  );
}

// Two steps on purpose: recording the full amount places an order, and
// there is no undoing that from here. Cancelling asks first for the same
// reason: a cancelled payment cannot be reopened.
function RecordPayment({
  checkout,
  onDone,
}: {
  checkout: ManualCheckout;
  onDone: (notice: string) => void;
}) {
  const [received, setReceived] = useState(checkout.amount);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const valid = /^\d{1,9}(\.\d{1,2})?$/.test(received.trim()) && Number(received) > 0;

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await recordPayment(checkout.orderNumber, received);
      if (!result.ok) setError(result.error);
      else
        onDone(
          result.status === "paid"
            ? `${checkout.orderNumber} confirmed. The order is placed.`
            : `${checkout.orderNumber} recorded as partly paid. It stays in Waiting until the rest arrives.`,
        );
      setConfirming(false);
    });
  }

  function cancel() {
    setError(null);
    startTransition(async () => {
      const result = await cancelPayment(checkout.orderNumber);
      if (!result.ok) setError(result.error);
      else onDone(`${checkout.orderNumber} cancelled. No order was placed.`);
    });
  }

  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Amount received for ${checkout.orderNumber}`}
          inputMode="decimal"
          className="h-7 w-24 bg-background tabular-nums"
          value={received}
          onChange={(e) => setReceived(e.target.value)}
          disabled={confirming}
        />
        {confirming ? (
          <>
            <Button type="button" size="sm" onClick={submit} disabled={pending}>
              {pending ? "Saving…" : `Confirm ${money(received)}`}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setConfirming(false)}
              disabled={pending}
            >
              Back
            </Button>
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            onClick={() => setConfirming(true)}
            disabled={!valid || pending}
          >
            Record
          </Button>
        )}
      </div>
      {/* On its own line, under the amount: the row is already two lines
          tall, so this costs the table no width. An expired window is
          already closed; only a waiting payment has anything to cancel. */}
      {!confirming && checkout.status !== "expired" && (
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                type="button"
                size="xs"
                variant="ghost"
                disabled={pending}
                className="-ml-2 justify-self-start text-destructive hover:bg-destructive/10 hover:text-destructive"
              />
            }
          >
            Cancel payment
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Cancel this payment?</AlertDialogTitle>
              <AlertDialogDescription>
                {checkout.orderNumber}
                {checkout.name && ` for ${checkout.name}`} closes and no order is placed. Their
                pay page will say the order was cancelled.
                {checkout.status === "underpaid" &&
                  " Part of this payment has arrived: send it back first."}{" "}
                A cancelled payment cannot be reopened.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep waiting</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={cancel}>
                Cancel payment
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
