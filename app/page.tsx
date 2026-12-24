import Notebook from "./notebook";
import { requireChatGPTUser } from "./chatgpt-auth";
import { getInitials } from "../lib/notebook-utils";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await requireChatGPTUser("/");
  return (
    <Notebook
      userDisplayName={user.displayName}
      userInitials={getInitials(user.displayName)}
    />
  );
}
