import { ShowcaseApp } from "@/components/ShowcaseApp";

interface HomePageProps {
  searchParams: Promise<{ unit?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const parsedUnit = params.unit ? Number(params.unit) : undefined;
  const initialUnitId =
    parsedUnit && Number.isFinite(parsedUnit) ? parsedUnit : undefined;

  return <ShowcaseApp initialUnitId={initialUnitId} />;
}
