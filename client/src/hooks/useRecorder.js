import { useCallback, useEffect, useRef, useState } from 'react';

const BARS = 28;

/** Encode mono Float32 samples as a 16-bit PCM WAV (what the speech API expects). */
function encodeWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (o, s) => { for (let i = 0; i < s.length; i += 1) view.setUint8(o + i, s.charCodeAt(i)); };
  write(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); write(8, 'WAVE');
  write(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, 'data'); view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/** Browser recording (webm/ogg) → 16 kHz mono WAV, entirely on the device. */
async function toWav16k(blob) {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  ctx.close();
  const length = Math.ceil(decoded.duration * 16000);
  const offline = new OfflineAudioContext(1, Math.max(length, 1), 16000);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  return { wav: encodeWav(rendered.getChannelData(0), 16000), duration: decoded.duration };
}

/**
 * Tap-to-record with a live level meter. Auto-stops after maxMs so a forgotten mic
 * never keeps listening.
 */
export function useRecorder({ maxMs = 15000 } = {}) {
  const [state, setState] = useState('idle'); // idle | recording
  const [levels, setLevels] = useState(() => new Array(BARS).fill(0.08));
  const [elapsed, setElapsed] = useState(0);
  const rec = useRef(null);

  const cleanup = useCallback(() => {
    const r = rec.current;
    if (!r) return;
    cancelAnimationFrame(r.raf);
    clearTimeout(r.timeout);
    r.stream.getTracks().forEach((tr) => tr.stop());
    r.audioCtx.close().catch(() => {});
    rec.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('Microphone not supported'), { code: 'NO_MIC' });
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4'].find((m) => window.MediaRecorder?.isTypeSupported?.(m));
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    audioCtx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const startedAt = performance.now();
    const r = { stream, recorder, chunks, audioCtx, raf: 0, timeout: 0, stopPromise: null };
    rec.current = r;

    let last = 0;
    const tick = (now) => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i += 1) peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
      if (now - last > 70) {
        last = now;
        setLevels((prev) => [...prev.slice(1), Math.min(1, 0.08 + peak * 1.8)]);
        setElapsed(Math.floor((now - startedAt) / 1000));
      }
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
    r.stopPromise = new Promise((resolve) => { recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType })); });
    r.timeout = setTimeout(() => recorder.state === 'recording' && recorder.stop(), maxMs);
    recorder.start(250);
    setElapsed(0);
    setState('recording');
  }, [maxMs]);

  /** Stop and return { wav, duration }. */
  const stop = useCallback(async () => {
    const r = rec.current;
    if (!r) return null;
    if (r.recorder.state === 'recording') r.recorder.stop();
    const blob = await r.stopPromise;
    cleanup();
    setState('idle');
    setLevels(new Array(BARS).fill(0.08));
    return toWav16k(blob);
  }, [cleanup]);

  const cancel = useCallback(() => {
    const r = rec.current;
    if (r?.recorder.state === 'recording') r.recorder.stop();
    cleanup();
    setState('idle');
  }, [cleanup]);

  /** Fires when the auto-stop timeout ends the recording. */
  const onAutoStop = useCallback((fn) => {
    const r = rec.current;
    if (r) r.stopPromise.then(() => { if (rec.current === r) fn(); });
  }, []);

  return { state, levels, elapsed, start, stop, cancel, onAutoStop };
}
