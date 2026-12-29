import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Box, CheckCircle2, Compass, Layers, MapPin } from "lucide-react";
import {
  RESIDENCES,
  formatINR,
  formatRupees,
  getResidenceById,
  pad2,
} from "@/data/residences";

export function generateStaticParams() {
  return RESIDENCES.map((u) => ({ id: String(u.id) }));
}

interface ResidencePageProps {
  params: Promise<{ id: string }>;
}

export default async function ResidenceDossierPage({ params }: ResidencePageProps) {
  const { id } = await params;
  const residence = getResidenceById(Number(id));
  if (!residence) notFound();

  const totalPrice = residence.priceLakhs * 100000;
  const principal = totalPrice * 0.8;
  const monthlyRate = 8.5 / 12 / 100;
  const months = 240;
  const factor = Math.pow(1 + monthlyRate, months);
  const emi = (principal * monthlyRate * factor) / (factor - 1);

  return (
    <div className="min-h-screen bg-[#f5f1e8] px-4 py-10 sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-md border border-[#24251e]/15 bg-[#fbf8f1] px-4 text-sm font-semibold text-[#24251e] shadow-xs hover:bg-[#eee5d6]"
          >
            <ArrowLeft className="h-4 w-4 text-[#805d3b]" aria-hidden="true" />
            <span>Back to 3D Spatial Twin</span>
          </Link>

          <Link
            href={`/?unit=${residence.id}`}
            className="btn-shiny inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#24251e] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#3f4638]"
          >
            <Box className="h-4 w-4 text-[#cfaa77]" aria-hidden="true" />
            <span>Open Flat {residence.id} in 3D</span>
          </Link>
        </div>

        <article className="overflow-hidden rounded-[28px] border border-[#24251e]/12 bg-[#fbf8f1] shadow-[0_24px_60px_rgba(11,18,34,0.08)]">
          <div className="border-b border-[#24251e]/10 bg-gradient-to-br from-white via-[#faf6ed] to-[#eee7d8] p-7 sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono-tech inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#805d3b]">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                Aranya Residences · Tower A · Palghar
              </span>
              <span
                className={`font-mono-tech rounded-md border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
                  (residence.status === "Reserved" || residence.status === "Sold")
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : residence.status === "Limited"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-[#805d3b]/25 bg-[#eee5d6] text-[#795335]"
                }`}
              >
                {residence.status}
              </span>
            </div>

            <h1 className="font-serif-display mt-3 text-4xl text-[#24251e] sm:text-6xl">
              Residence {residence.id}
            </h1>
            <p className="mt-2 text-base text-[#57594e]">
              Floor {pad2(residence.floor)} · {residence.aspect} Corner 2 BHK · {residence.view}
            </p>
          </div>

          <div className="grid gap-8 p-7 sm:p-10">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                { label: "Demo Price", value: formatINR(residence.priceLakhs) },
                { label: "Carpet Area", value: `${residence.carpetSqFt} sq.ft` },
                { label: "Super Built-Up", value: `${residence.superBuiltSqFt} sq.ft` },
                { label: "Slab Elevation", value: `+${residence.elevationM} m` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[#24251e]/10 bg-[#f5f1e8] p-4"
                >
                  <span className="block text-xs text-[#65675d]">{stat.label}</span>
                  <strong className="font-mono-tech mt-1 block text-lg font-bold text-[#24251e]">
                    {stat.value}
                  </strong>
                </div>
              ))}
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <div className="rounded-2xl border border-[#24251e]/10 bg-[#faf6ed] p-6">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#805d3b]">
                  <Compass className="h-4 w-4" aria-hidden="true" />
                  Orientation &amp; Spatial Highlights
                </h2>
                <p className="mb-4 text-sm leading-relaxed text-[#57594e]">
                  {residence.vastuNote}. Located in the {residence.tier} tier with independent corner glazing and zero shared living-room walls.
                </p>
                <ul className="grid gap-2 text-sm text-[#24251e]">
                  {[
                    `${residence.bedrooms} Bedrooms · ${residence.bathrooms} Bathrooms · ${residence.balconies} Sun Deck`,
                    "Cross-ventilated corner living & dining gallery",
                    "Dual high-speed elevator lobby access",
                  ].map((line) => (
                    <li key={line} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-[#805d3b]" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[#24251e]/10 bg-[#faf6ed] p-6">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#805d3b]">
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  Indicative Financial Snapshot
                </h2>
                <div className="grid gap-3 text-sm">
                  <div className="flex justify-between border-b border-[#24251e]/10 pb-2">
                    <span className="text-[#57594e]">Est. EMI (20% Down, 20 yrs @ 8.5%)</span>
                    <strong className="font-mono-tech text-[#805d3b]">{formatRupees(emi)}/mo</strong>
                  </div>
                  <div className="flex justify-between border-b border-[#24251e]/10 pb-2">
                    <span className="text-[#57594e]">Carpet Area (Metric)</span>
                    <strong className="font-mono-tech text-[#24251e]">{residence.carpetSqM} m²</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#57594e]">Wing Aspect</span>
                    <strong className="font-mono-tech text-[#0891b2]">{residence.aspect}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
