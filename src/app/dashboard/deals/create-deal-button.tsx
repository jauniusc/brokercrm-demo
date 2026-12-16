"use client";

import { useState } from "react";
import { DealModal, type DealListingOption, type DealType } from "./deal-modal";
import type { LinkOption } from "../tasks/task-constants";

export function CreateDealButton({
  defaultListingId,
  defaultDealType,
  listings,
  clients,
  label = "+ Naujas sandoris",
  className = "btn-primary",
}: {
  defaultListingId?: string;
  defaultDealType?: DealType;
  listings: DealListingOption[];
  clients: LinkOption[];
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>

      {open && (
        <DealModal
          defaultListingId={defaultListingId}
          defaultDealType={defaultDealType}
          listings={listings}
          clients={clients}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
