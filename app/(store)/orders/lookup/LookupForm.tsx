"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import { Spinner } from "@/components/ui/Spinner";
import { requestDownloadLinks, type LookupState } from "./actions";

const initialState: LookupState = { status: "idle", message: "" };

export function LookupForm() {
  const [state, action, pending] = useActionState(requestDownloadLinks, initialState);

  return (
    <form action={action} className="surface-card space-y-4 p-6">
      <Field label="Email address" htmlFor="email" hint="The address you used at checkout.">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
        />
      </Field>

      {state.status === "error" ? (
        <p className="font-mono text-xs text-danger">{state.message}</p>
      ) : null}

      {state.status === "sent" ? (
        <p className="animate-rise border border-accent/40 bg-accent/[0.07] p-3 text-sm text-fg">
          {state.message}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? <Spinner /> : null}
        {pending ? "Sending" : "Email my downloads"}
      </Button>
    </form>
  );
}
