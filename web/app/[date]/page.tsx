import DayApp from "@/components/DayApp";
import { listDates, loadDigest } from "@/lib/data";
import { buildModel } from "@/lib/model";

export const dynamicParams = false;

export function generateStaticParams() {
  return listDates().map((date) => ({ date }));
}

export default async function DayPage(props: PageProps<"/[date]">) {
  const { date } = await props.params;
  return <DayApp initial={buildModel(loadDigest(date))} dates={listDates()} />;
}
