"use client";

import { useEffect, useState } from "react";
import { COMMERCIAL_PROPERTY } from "@/data/propertyConfig";
import { getResidenceById, type SolarPresetKey } from "@/data/residences";
import { AmenitiesGallery } from "@/components/AmenitiesGallery";
import { ArchitectureBlueprintSection } from "@/components/ArchitectureBlueprintSection";
import { BookingDialog } from "@/components/BookingDialog";
import { ClientBriefSection } from "@/components/ClientBriefSection";
import { LocationSection } from "@/components/LocationSection";
import { SiteHeader } from "@/components/SiteHeader";
import { SpatialTwinExplorer, type InspectTarget } from "@/components/SpatialTwinExplorer";

interface ShowcaseAppProps {
  initialUnitId?: number;
}

export function ShowcaseApp({ initialUnitId }: ShowcaseAppProps) {
  const [sunPreset, setSunPreset] = useState<SolarPresetKey>(COMMERCIAL_PROPERTY.defaultSolarPreset);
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
      <SiteHeader onLaunchPitch={() => setPitchTrigger((c) => c + 1)} onBook={() => setDialogUnitId(activeUnitId)} />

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

        <LocationSection />

        <AmenitiesGallery />

        <ClientBriefSection onOpenModal={() => setDialogUnitId(activeUnitId)} />
      </main>

      <footer className="border-t border-[#24251e]/10 bg-[#fbf8f1] px-4 py-10 text-xs text-[#57594e] sm:px-8">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4">
          <div>
            <strong className="text-[#24251e]">Aranya Residences // Spatial 3D</strong>
            {" · "}
            Concept architectural model · Palghar, Maharashtra
          </div>
          <div className="font-mono-tech flex flex-wrap items-center gap-3 text-[11px] text-[#65675d]">
            <span>Drag: Orbit / Look</span>
            <span>·</span>
            <span>WASD / Arrows: Walk Apartment</span>
            <span>·</span>
            <span>Esc: Step Back</span>
          </div>
        </div>
      </footer>

      <BookingDialog openUnitId={dialogUnitId} onClose={() => setDialogUnitId(null)} />
    </>
  );
}
