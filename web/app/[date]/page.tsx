import DayPlaceholder from "@/components/DayPlaceholder";
import { listDates, loadDigest } from "@/lib/data";

export const dynamicParams = false;

export function generateStaticParams() {
  return listDates().map((date) => ({ date }));
}

export default async function DayPage(props: PageProps<"/[date]">) {
  const { date } = await props.params;
  return <DayPlaceholder digest={loadDigest(date)} />;
}
