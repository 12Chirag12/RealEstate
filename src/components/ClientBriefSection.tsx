"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Tilt3DCard } from "@/components/Tilt3DCard";

interface ClientBriefSectionProps {
  onOpenModal: () => void;
}

export function ClientBriefSection({ onOpenModal }: ClientBriefSectionProps) {
  const [inquiryType, setInquiryType] = useState("Private Site Walkthrough");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredFloor, setPreferredFloor] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const validateField = (field: "name" | "email", value: string) => {
    if (field === "name" && !value.trim()) return "Please enter your name.";
    if (field === "email") {
      if (!value.trim()) return "Please enter your email address.";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
        return "Please enter a valid email address.";
      }
    }
    return undefined;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nameErr = validateField("name", name);
    const emailErr = validateField("email", email);

    if (nameErr || emailErr) {
      setErrors({ name: nameErr, email: emailErr });
      document.getElementById(nameErr ? "lead-name" : "lead-email")?.focus();
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          phone,
          organization: preferredFloor,
          inquiryType,
          notes,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setStatusMsg(data.error ?? "Unable to submit right now.");
      } else {
        setStatusMsg(data.message ?? "Viewing request confirmed.");
        setName("");
        setEmail("");
        setPhone("");
        setPreferredFloor("");
        setNotes("");
        setErrors({});
      }
    } catch {
      setStatusMsg("Network error submitting inquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="book-demo" className="px-4 py-20 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-[1380px]">
        <div className="mb-12 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div>
            <div className="font-mono-tech mb-3 flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#805d3b]">
              <span>04</span>
              <span className="h-px w-6 bg-[#805d3b]/40" aria-hidden="true" />
              <span>Private Concierge</span>
            </div>
            <h2 className="max-w-xl text-3xl font-bold tracking-tight text-[#24251e] sm:text-4xl lg:text-[46px] lg:leading-[1.06]">
              Experience Aranya Residences{" "}
              <span className="font-serif-display bg-gradient-to-r from-[#805d3b] to-[#9a784f] bg-clip-text font-normal italic text-transparent">
                in person
              </span>
            </h2>
          </div>
          <p className="max-w-md text-[15px] leading-relaxed text-[#57594e]">
            Reserve a private guided tour of Tower A in Palghar or request a tailored floor-rise &amp; payment schedule for your preferred residence.
          </p>
        </div>

        <div className="grid items-start gap-7 lg:grid-cols-[0.9fr_1.1fr]">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            <Tilt3DCard className="spatial-card-dark group grid gap-5 rounded-[30px] border border-white/10 p-7 text-white sm:p-9">
              <h3 className="text-2xl font-semibold text-white">
                Private Sales Lounge &amp; Tour
              </h3>
              <p className="text-sm leading-relaxed text-slate-300">
                Enjoy an unhurried, appointment-only presentation with our senior residential advisor—covering Tower A elevations, show-suite finishes, and bespoke payment plans.
              </p>

              <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-white/10 bg-[#fbf8f1]/[0.04] p-3.5 text-center">
                {[
                  { step: "Step 01", title: "Suite Selection" },
                  { step: "Step 02", title: "Site Visit" },
                  { step: "Step 03", title: "Tailored Plan" },
                ].map((item) => (
                  <div key={item.step} className="rounded-xl bg-[#fbf8f1]/[0.06] px-2 py-2.5">
                    <span className="font-mono-tech block text-[10px] font-semibold uppercase tracking-wider text-[#cfaa77]">
                      {item.step}
                    </span>
                    <strong className="mt-0.5 block text-xs font-semibold text-white">
                      {item.title}
                    </strong>
                  </div>
                ))}
              </div>

              <ul className="grid gap-3 text-sm text-slate-300">
                {[
                  "Private walkthrough of the 2 BHK corner show residence",
                  "Live sun-orientation & balcony view verification by floor",
                  "Complete travertine, Burma teak & fixture finish samples",
                  "Transparent floor-rise pricing & instant EMI consultation",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 flex-none text-[#cfaa77]" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={onOpenModal}
                className="btn-shiny mt-2 inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#805d3b] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#795335]"
              >
                Book Instant Appointment
              </button>
            </Tilt3DCard>
          </motion.div>

          <motion.form
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            noValidate
            aria-labelledby="lead-form-title"
            className="spatial-card grid gap-4 rounded-[30px] border border-[#24251e]/10 p-7 sm:p-9"
          >
            <h3 id="lead-form-title" className="text-2xl font-semibold text-[#24251e]">
              Request Private Viewing or Brochure
            </h3>

            <fieldset className="flex flex-wrap gap-4 rounded-2xl border border-[#24251e]/12 bg-[#fbf8f1] px-4 py-3">
              <legend className="font-mono-tech px-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#805d3b]">
                Preference
              </legend>
              {["Private Site Walkthrough", "Virtual Guided Tour & Brochure"].map((option) => (
                <label
                  key={option}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-2 text-sm font-medium text-[#24251e]"
                >
                  <input
                    type="radio"
                    name="inquiry_type"
                    value={option}
                    checked={inquiryType === option}
                    onChange={() => setInquiryType(option)}
                    className="h-4 w-4 accent-[#805d3b]"
                  />
                  <span>{option}</span>
                </label>
              ))}
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="lead-name" className="text-xs font-semibold text-[#57594e]">
                  Full Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="lead-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={name}
                  aria-invalid={errors.name ? "true" : undefined}
                  aria-describedby={errors.name ? "lead-name-err" : undefined}
                  onChange={(e) => {
                    const v = e.target.value;
                    setName(v);
                    if (errors.name) setErrors((prev) => ({ ...prev, name: validateField("name", v) }));
                  }}
                  onBlur={(e) =>
                    setErrors((prev) => ({ ...prev, name: validateField("name", e.target.value) }))
                  }
                  className="min-h-[48px] w-full rounded-xl border border-[#24251e]/14 bg-[#fbf8f1] px-3.5 text-base text-[#24251e]"
                />
                <span id="lead-name-err" className="min-h-[16px] text-xs text-rose-600" aria-live="polite">
                  {errors.name ?? ""}
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="lead-email" className="text-xs font-semibold text-[#57594e]">
                  Email Address <span aria-hidden="true">*</span>
                </label>
                <input
                  id="lead-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  value={email}
                  aria-invalid={errors.email ? "true" : undefined}
                  aria-describedby={errors.email ? "lead-email-err" : undefined}
                  onChange={(e) => {
                    const v = e.target.value;
                    setEmail(v);
                    if (errors.email) setErrors((prev) => ({ ...prev, email: validateField("email", v) }));
                  }}
                  onBlur={(e) =>
                    setErrors((prev) => ({ ...prev, email: validateField("email", e.target.value) }))
                  }
                  className="min-h-[48px] w-full rounded-xl border border-[#24251e]/14 bg-[#fbf8f1] px-3.5 text-base text-[#24251e]"
                />
                <span id="lead-email-err" className="min-h-[16px] text-xs text-rose-600" aria-live="polite">
                  {errors.email ?? ""}
                </span>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="lead-phone" className="text-xs font-semibold text-[#57594e]">
                  Phone / WhatsApp
                </label>
                <input
                  id="lead-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#24251e]/14 bg-[#fbf8f1] px-3.5 text-base text-[#24251e]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="lead-floor" className="text-xs font-semibold text-[#57594e]">
                  Preferred Floor or Corner
                </label>
                <input
                  id="lead-floor"
                  name="preferred_floor"
                  type="text"
                  placeholder="e.g. Floor 08–12 · Southwest"
                  value={preferredFloor}
                  onChange={(e) => setPreferredFloor(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-[#24251e]/14 bg-[#fbf8f1] px-3.5 text-base text-[#24251e]"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="lead-notes" className="text-xs font-semibold text-[#57594e]">
                Questions or Visit Timing
              </label>
              <textarea
                id="lead-notes"
                name="notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Would like to visit this Saturday at 4 PM and view Flat 802."
                className="w-full rounded-xl border border-[#24251e]/14 bg-[#fbf8f1] p-3.5 text-base text-[#24251e]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-shiny inline-flex min-h-[50px] items-center justify-center rounded-full bg-[#24251e] px-6 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#3f4638] active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? "Sending Request..." : "Request Private Viewing"}
            </button>

            {statusMsg && (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-[#805d3b]/25 bg-[#eee5d6] px-4 py-3 text-sm font-medium text-[#795335]"
              >
                {statusMsg}
              </div>
            )}
          </motion.form>
        </div>
      </div>
    </section>
  );
}
