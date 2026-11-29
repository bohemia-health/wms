// A checkout paid by a method no gateway reports (Zelle, Wise, Venmo), as
// GET /staff/checkouts answers it. `amount` is what the shopper owes;
// `address` is where they were told to send it; `orderNumber` is the
// reference they were told to put in the memo.
export type ManualCheckout = {
  orderNumber: string;
  method: string;
  status: "open" | "underpaid" | "paid" | "expired" | "cancelled";
  amount: string;
  // What has been recorded as arrived so far, in all (null until someone
  // records anything), and what that leaves to pay.
  received: string | null;
  due: string;
  address: string;
  payee: string | null;
  expiresAt: string;
  placed: boolean;
  email: string;
  name: string;
  createdAt: string;
  // When it last changed: for a settled checkout, when it was settled.
  updatedAt: string;
  // The staff member who last recorded money for it or cancelled it, and
  // when. Both null until someone has; a window that closed by the clock
  // was handled by nobody.
  handledBy: string | null;
  handledAt: string | null;
};
