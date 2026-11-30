import { pairingRequestSchema } from "@tori/contracts";
import { requireActor } from "@/server/auth/actor";
import { ReadinessCheck } from "@/features/attempts/readiness";

export default async function ExtensionSetup({ searchParams }: {
  searchParams: Promise<{ classId?: string | string[]; activityId?: string | string[] }>;
}) {
  const { actor } = await requireActor("student");
  const query = await searchParams;
  const target = pairingRequestSchema.safeParse({ classId: query.classId, activityId: query.activityId });
  return <>
    <section className="welcome-banner"><h1>Extension setup</h1><p>Development readiness check. Student exam starts are not available yet.</p></section>
    <section className="card section-block">
      <h2>Install in laptop Chrome</h2>
      <ol>
        <li>Build the extension with <code>npm run build:extension</code> in the Tori project.</li>
        <li>Open <code>chrome://extensions</code>, enable Developer mode, then choose Load unpacked.</li>
        <li>Select the project&apos;s <code>apps/extension/dist</code> folder. Reload this Tori tab after installing or updating.</li>
      </ol>
      <p>This development build works only at <code>http://127.0.0.1:3000</code>. It requests storage and access to that Tori origin only. No browsing history, camera or microphone collection.</p>
      <p>An extension check alone does not authenticate an attempt. Activity-specific pairing still requires verified login, enrollment and a valid one-use server challenge.</p>
    </section>
    <ReadinessCheck studentId={actor.id} target={target.success ? target.data : undefined} />
  </>;
}
