import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  chatGPTSignInPath,
  chatGPTSignOutPath,
  parseChatGPTUserFromHeaders,
  type ChatGPTUser,
} from "../lib/auth-utils";

export type { ChatGPTUser };
export { chatGPTSignInPath, chatGPTSignOutPath };

export async function getChatGPTUser(): Promise<ChatGPTUser | null> {
  const requestHeaders = await headers();
  return parseChatGPTUserFromHeaders(requestHeaders);
}

export async function requireChatGPTUser(
  returnTo: string,
): Promise<ChatGPTUser> {
  const user = await getChatGPTUser();
  if (user) return user;

  redirect(chatGPTSignInPath(returnTo));
}
