import { pairingRequestSchema } from "@tori/contracts";
import { requireActor } from "@/server/auth/actor";
import { ReadinessCheck } from "@/features/attempts/readiness";
import "./extension.css";

export default async function ExtensionSetup({ searchParams }: {
  searchParams: Promise<{ classId?: string | string[]; activityId?: string | string[] }>;
}) {
  const { actor } = await requireActor("student");
  const query = await searchParams;
  const target = pairingRequestSchema.safeParse({ classId: query.classId, activityId: query.activityId });
  return <div className="extension-setup">
    <header className="extension-hero">
      <div><p className="teacher-kicker">CHROME READINESS</p><h1>Extension setup</h1><p>Connect the Tori extension before starting a monitored quiz.</p></div>
      <span className="extension-shield" aria-hidden="true">✓</span>
    </header>
    <div className="extension-grid">
      <section className="extension-card" aria-labelledby="install-heading">
        <span className="extension-step">1</span><h2 id="install-heading">Install in laptop Chrome</h2>
        <ol>
          <li>Ask your teacher for the approved Tori extension folder.</li>
          <li>Open <code>chrome://extensions</code>, turn on Developer mode, then select <strong>Load unpacked</strong>.</li>
          <li>Choose the extension folder and reload this Tori tab.</li>
        </ol>
        <div className="extension-privacy"><strong>Privacy first</strong><p>Tori observes only an active exam. It does not collect browsing history or use your camera or microphone.</p></div>
      </section>
      <div className="extension-check"><span className="extension-step">2</span><ReadinessCheck studentId={actor.id} target={target.success ? target.data : undefined} /></div>
    </div>
  </div>;
}
