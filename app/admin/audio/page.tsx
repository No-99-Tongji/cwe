import { redirect } from "next/navigation";
import { getChatGPTUser } from "../../chatgpt-auth";
import AudioManager from "./AudioManager";

function isAudioAdmin(email: string) {
  return (process.env.AUDIO_MANAGER_ADMIN_EMAILS ?? "").split(",").map((value) => value.trim().toLowerCase()).includes(email.toLowerCase());
}

export default async function AudioManagerPage() {
  const user = await getChatGPTUser();
  if (!user) redirect("/signin-with-chatgpt?return_to=%2Fadmin%2Faudio");
  if (!isAudioAdmin(user.email)) redirect("/");
  return <AudioManager adminEmail={user.email} />;
}
