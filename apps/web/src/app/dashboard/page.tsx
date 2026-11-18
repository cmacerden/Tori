import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/actor";
export default async function Dashboard() { const { actor } = await requireActor(); redirect("/" + actor.role); }
export const dynamic = "force-dynamic";
