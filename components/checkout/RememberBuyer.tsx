"use client";

import { useEffect, useRef } from "react";
import { rememberBuyer } from "@/app/(store)/success/actions";

/**
 * Stores the buyer's details once their order is confirmed.
 *
 * Runs here rather than at checkout hand-off on purpose: an abandoned payment
 * should not train the form on details the person never actually used.
 */
export function RememberBuyer({ email, name }: { email: string; name?: string | null }) {
  const saved = useRef<string | null>(null);

  useEffect(() => {
    const key = `${email}\u0000${name ?? ""}`;
    if (!email || saved.current === key) return;
    saved.current = key;
    void rememberBuyer(email, name ?? "");
  }, [email, name]);

  return null;
}
