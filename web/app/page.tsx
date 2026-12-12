import DayApp from "@/components/DayApp";
import { listDates, loadDigest } from "@/lib/data";
import { buildModel } from "@/lib/model";

export default function Home() {
  const dates = listDates();
  return <DayApp initial={buildModel(loadDigest(dates[0]))} dates={dates} />;
}
