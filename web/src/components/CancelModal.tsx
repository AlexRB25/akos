"use client";

import { useState } from "react";
import { ActionButton, Modal } from "./ui";

/** Pide un motivo opcional antes de cancelar una cita. */
export function CancelModal({ onClose, onCancel }: { onClose: () => void; onCancel: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title="Cancelar cita" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <label className="label">
          Motivo (opcional, se le avisa a la otra persona)
          <input className="input" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
        </label>
        <ActionButton className="btn btn-primary" onAction={() => onCancel(reason.trim())}>
          Sí, cancelar
        </ActionButton>
      </div>
    </Modal>
  );
}
