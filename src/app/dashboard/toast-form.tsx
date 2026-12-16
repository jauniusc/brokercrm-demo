"use client";

import { unstable_rethrow } from "next/navigation";
import { useRouter } from "next/navigation";
import { showToast } from "./toast";
import { useGuardedAction } from "./use-guarded-action";
import type { ActionResult } from "@/lib/action-result";

// Drop-in replacement for a plain <form action={serverAction}>. When the
// action refuses (no permission, validation error, last owner…) its own
// message is shown in a toast; on success the page is refreshed and, if
// given, a success toast shown — otherwise clicking "Išsaugoti" gives no
// visible sign anything happened besides the button's own pressed state.
// Also guards against a second click firing the action again before the
// first one resolves.
export function ToastForm({
  action,
  successMessage,
  className,
  children,
}: {
  action: (formData: FormData) => ActionResult | void | Promise<ActionResult | void>;
  successMessage?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();

  const { guardedAction } = useGuardedAction(async (formData: FormData) => {
    let result: ActionResult | void;

    try {
      result = await action(formData);
    } catch (err) {
      unstable_rethrow(err);
      // Unexpected failure — production builds hide the real message.
      showToast("Nepavyko atlikti veiksmo. Bandyk dar kartą.", "error");
      return;
    }

    if (result?.error) {
      showToast(result.error, "error");
      return;
    }

    // revalidatePath (called server-side by most actions) only marks the
    // route stale for the *next* navigation — it doesn't push the update
    // into the already-rendered page. Without this, e.g. saving your name
    // in Settings wouldn't show up anywhere else (like the sidebar) until
    // a full reload.
    router.refresh();
    if (successMessage) showToast(successMessage);
  });

  return (
    <form action={guardedAction} className={className}>
      {children}
    </form>
  );
}
