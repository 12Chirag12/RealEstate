"use client";

import { useEffect, useState } from "react";
import { getResidenceById, type SolarPresetKey } from "@/data/residences";
import { AmenitiesGallery } from "@/components/AmenitiesGallery";
import { ArchitectureBlueprintSection } from "@/components/ArchitectureBlueprintSection";
import { BookingDialog } from "@/components/BookingDialog";
import { ClientBriefSection } from "@/components/ClientBriefSection";
import { SiteHeader } from "@/components/SiteHeader";
import { SpatialTwinExplorer, type InspectTarget } from "@/components/SpatialTwinExplorer";
import { TelemetryBento } from "@/components/TelemetryBento";

interface ShowcaseAppProps {
  initialUnitId?: number;
}

export function ShowcaseApp({ initialUnitId }: ShowcaseAppProps) {
  const [sunPreset, setSunPreset] = useState<SolarPresetKey>("noon");
  const [activeUnitId, setActiveUnitId] = useState<number>(801);
  const [inspectTarget, setInspectTarget] = useState<InspectTarget | null>(null);
  const [dialogUnitId, setDialogUnitId] = useState<number | null>(null);
  const [pitchTrigger, setPitchTrigger] = useState(0);

  useEffect(() => {
    if (!initialUnitId) return;
    const res = getResidenceById(initialUnitId);
    if (res) {
      setActiveUnitId(res.id);
      setInspectTarget({ floor: res.floor, unit: res.unit, nonce: Date.now() });
    }
  }, [initialUnitId]);

  return (
    <>
      <SiteHeader onLaunchPitch={() => setPitchTrigger((c) => c + 1)} />

      <main id="main-content" tabIndex={-1}>
        <SpatialTwinExplorer
          sunPreset={sunPreset}
          onSunPresetChange={setSunPreset}
          onActiveUnitChange={setActiveUnitId}
          onBookUnit={(id) => setDialogUnitId(id)}
          inspectTarget={inspectTarget}
          pitchTrigger={pitchTrigger}
        />

        <ArchitectureBlueprintSection />

        <TelemetryBento sunPreset={sunPreset} onSunPresetChange={setSunPreset} />

        <AmenitiesGallery />

        <ClientBriefSection onOpenModal={() => setDialogUnitId(activeUnitId)} />
      </main>

      <footer className="border-t border-[#0b1222]/10 bg-white px-4 py-10 text-xs text-[#475569] sm:px-8">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4">
          <div>
            <strong className="text-[#0b1222]">Aranya Residences // Spatial 3D</strong>
            {" · "}
            Concept architectural model · Palghar, Maharashtra
          </div>
          <div className="font-mono-tech flex flex-wrap items-center gap-3 text-[11px] text-[#64748b]">
            <span>Drag: Orbit</span>
            <span>·</span>
            <span>Point on Tower: Zoom</span>
            <span>·</span>
            <span>Esc: Step Back</span>
          </div>
        </div>
      </footer>

      <BookingDialog openUnitId={dialogUnitId} onClose={() => setDialogUnitId(null)} />
    </>
  );
}
