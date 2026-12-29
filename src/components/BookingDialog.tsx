"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatINR, getResidenceById, pad2 } from "@/data/residences";

interface BookingDialogProps {
  openUnitId: number | null;
  onClose: () => void;
}

export function BookingDialog({ openUnitId, onClose }: BookingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [slot, setSlot] = useState("On-Site Palghar Sales Gallery Tour");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (openUnitId !== null) {
      setStatusMsg(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [openUnitId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };
    dialog.addEventListener("close", handleClose);

    let cleanFallback: (() => void) | undefined;
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onDown);
      dialog.addEventListener("pointerup", onUp);
      cleanFallback = () => {
        dialog.removeEventListener("pointerdown", onDown);
        dialog.removeEventListener("pointerup", onUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanFallback?.();
    };
  }, [onClose]);

  const residence = openUnitId ? getResidenceById(openUnitId) : undefined;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          slot,
          inquiryType: slot,
          unit: residence ? `Flat ${residence.id}` : "Tower A Overview",
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setStatusMsg(data.error ?? "Unable to submit request.");
      } else {
        setStatusMsg(data.message ?? "Demo request processed.");
        setName("");
        setEmail("");
      }
    } catch {
      setStatusMsg("Network error submitting request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="booking-dialog-title"
    >
      <div className="grid gap-4 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.12em] text-[#805d3b]">
              Aranya Residences
            </span>
            <h1 id="booking-dialog-title" className="font-serif-display mt-0.5 text-3xl text-[#24251e]">
              Request a visit
            </h1>
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close modal"
              className="grid h-10 w-10 place-items-center rounded-md border border-[#24251e]/15 bg-[#f5f1e8] text-[#24251e] hover:bg-[#eee5d6]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="font-mono-tech rounded-xl border border-[#805d3b]/20 bg-[#eee5d6] px-4 py-3 text-xs font-medium text-[#795335]">
          {residence
            ? `Selected: Flat ${residence.id} · Floor ${pad2(residence.floor)} · ${residence.aspect} (${residence.carpetSqFt} sq.ft) · ${formatINR(residence.priceLakhs)}`
            : "Selected: Aranya Residences Tower A · Studio Walkthrough"}
        </div>

        <p className="text-sm text-[#57594e]">Demo form. Submitting here generates a reference without scheduling an appointment.</p>
        <form onSubmit={handleSubmit} className="grid gap-3.5">
          <div className="flex flex-col gap-1">
            <label htmlFor="modal-name" className="text-xs font-semibold text-[#57594e]">
              Your Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="modal-name"
              type="text"
              autoComplete="name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#24251e]/16 bg-[#f5f1e8] px-3.5 text-base text-[#24251e]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="modal-email" className="text-xs font-semibold text-[#57594e]">
              Email Address <span aria-hidden="true">*</span>
            </label>
            <input
              id="modal-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#24251e]/16 bg-[#f5f1e8] px-3.5 text-base text-[#24251e]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="modal-slot" className="text-xs font-semibold text-[#57594e]">
              Preferred Session
            </label>
            <select
              id="modal-slot"
              value={slot}
              onChange={(e) => setSlot(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#24251e]/16 bg-[#f5f1e8] px-3.5 text-sm font-medium text-[#24251e]"
            >
              <option value="Live 3D Screen-Share Demo (20 min)">
                Live 3D Screen-Share Demo (20 min)
              </option>
              <option value="On-Site Palghar Sales Gallery Tour">
                On-Site Palghar Sales Gallery Tour
              </option>
              <option value="Studio Custom Proposal & Quote">
                Studio Custom Proposal &amp; Quote
              </option>
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-shiny mt-1 inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#24251e] px-5 text-sm font-semibold text-white hover:bg-[#3f4638] disabled:opacity-60"
          >
            {submitting ? "Confirming..." : "Confirm Session Request"}
          </button>

          {statusMsg && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[#805d3b]/20 bg-[#eee5d6] px-4 py-3 text-xs font-medium text-[#795335]"
            >
              {statusMsg}
            </div>
          )}
        </form>
      </div>
    </dialog>
  );
}
