import ReceivablesApp from "@/components/receivables-app";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const workspace = await getWorkspace();
  return <ReceivablesApp initialData={workspace} />;
}
