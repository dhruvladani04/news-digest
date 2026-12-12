import DayPlaceholder from "@/components/DayPlaceholder";
import { listDates, loadDigest } from "@/lib/data";

export default function Home() {
  return <DayPlaceholder digest={loadDigest(listDates()[0])} />;
}
