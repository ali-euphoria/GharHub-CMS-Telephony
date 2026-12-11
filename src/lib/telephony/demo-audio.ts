// Generates a short WAV in the browser so the recording player has something to play in the demo.
// In production the player points at an authenticated stream such as /api/calls/:id/recording,
// which checks canAccessRecordings() server-side and never exposes the PBX file path.

export function makeDemoRecordingUrl(durationSec: number): string {
  const seconds = Math.min(Math.max(durationSec, 5), 30);
  const rate = 8000;
  const n = seconds * rate;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    // Alternating "speakers": soft tones in bursts to resemble a conversation.
    const speaker = Math.floor(t / 2.5) % 2;
    const burst = Math.sin(Math.PI * ((t % 2.5) / 2.5)) ** 2;
    const f = speaker ? 220 : 330;
    const s = 0.18 * burst * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(2 * Math.PI * f * 1.5 * t));
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true);
  }
  // A data: URL needs no revoke/cleanup, so it survives React re-running effects.
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:audio/wav;base64,${btoa(bin)}`;
}

/** Simple two-tone ringtone using Web Audio. Returns a stop function. */
export function startRingtone(): () => void {
  if (typeof window === "undefined") return () => {};
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return () => {};
  let ctx: AudioContext;
  try {
    ctx = new Ctx();
  } catch {
    return () => {};
  }
  let stopped = false;
  const ring = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = k ? 480 : 440;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
      gain.gain.setValueAtTime(0.06, now + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.05);
    }
  };
  ring();
  const id = window.setInterval(ring, 3000);
  return () => {
    stopped = true;
    window.clearInterval(id);
    ctx.close().catch(() => {});
  };
}
