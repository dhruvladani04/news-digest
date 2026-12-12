import DayApp from "@/components/DayApp";
import { listDates, loadDigest } from "@/lib/data";
import { buildModel } from "@/lib/model";
import { dayMetadata } from "@/lib/meta";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function generateMetadata() {
  const meta = dayMetadata(buildModel(loadDigest(listDates()[0])));
  return { ...meta, openGraph: { ...meta.openGraph, url: `${BASE_PATH}/` } };
}

export default function Home() {
  const dates = listDates();
  return <DayApp initial={buildModel(loadDigest(dates[0]))} dates={dates} />;
}
