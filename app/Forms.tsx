"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { connect, login, removeAutomation, toggleAutomation, type FormState } from "./actions";
import { Icon } from "./icons";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(login, {});
  return (
    <form action={action} className="login">
      <label>
        Password
        <input type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      <button disabled={pending}>{pending ? "Checking…" : "Log in"}</button>
      {state.error && <p role="alert" className="err">{state.error}</p>}
    </form>
  );
}

export function ConnectButton({ label, subtle }: { label: string; subtle?: boolean }) {
  const [state, action, pending] = useActionState<FormState>(connect, {});
  return (
    <form action={action} className="row">
      <button className={subtle ? "button ghost small" : undefined} disabled={pending}>
        {pending ? "Connecting…" : label}
      </button>
      <span role="status" className={state.error ? "err" : "ok"}>
        {state.error ?? (state.ok ? "Connected ✓" : "")}
      </span>
    </form>
  );
}

export function DeleteButton({ mediaId }: { mediaId: string }) {
  return (
    <form
      action={removeAutomation.bind(null, mediaId)}
      onSubmit={(e) => {
        if (!confirm("Delete this automation and its analytics? People who comment will no longer get DMs.")) e.preventDefault();
      }}
    >
      <SubmitButton className="button danger small" aria-label="Delete automation" pendingText="Deleting…">
        <Icon name="trash" size={15} />
        Delete
      </SubmitButton>
    </form>
  );
}

export function PauseButton({ mediaId, enabled }: { mediaId: string; enabled: boolean }) {
  return (
    <form action={toggleAutomation.bind(null, mediaId)}>
      <SubmitButton className="button ghost small" pendingText={enabled ? "Pausing…" : "Resuming…"}>
        <Icon name={enabled ? "pause" : "play"} size={15} />
        {enabled ? "Pause" : "Resume"}
      </SubmitButton>
    </form>
  );
}

/** Submit button that disables itself and shows pendingText while its form's action runs, so a slow save can't be clicked twice. */
export function SubmitButton({ pendingText, children, ...props }: React.ComponentProps<"button"> & { pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <button {...props} disabled={pending} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
