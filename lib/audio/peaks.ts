"use client";

/**
 * Computes normalised waveform peaks for a preview file.
 *
 * The audio is decoded once per URL and cached for the session. Peaks drive a
 * purely visual waveform: playback itself stays on the shared audio element in
 * PlayerProvider, so the preview is never downloaded twice for playback.
 */
const cache = new Map<string, number[]>();
const inFlight = new Map<string, Promise<number[]>>();

export const PEAK_BUCKETS = 128;

function summarise(channel: Float32Array, buckets: number): number[] {
  const blockSize = Math.floor(channel.length / buckets) || 1;
  const peaks: number[] = [];

  for (let index = 0; index < buckets; index += 1) {
    const start = index * blockSize;
    let sum = 0;
    let counted = 0;
    for (let offset = 0; offset < blockSize; offset += 1) {
      const sample = channel[start + offset];
      if (sample === undefined) break;
      sum += sample * sample;
      counted += 1;
    }
    // RMS reads closer to perceived loudness than absolute peak.
    peaks.push(counted > 0 ? Math.sqrt(sum / counted) : 0);
  }

  const loudest = Math.max(...peaks, 0.0001);
  return peaks.map((value) => Math.min(1, value / loudest));
}

export async function getPeaks(url: string, buckets = PEAK_BUCKETS): Promise<number[]> {
  const cached = cache.get(url);
  if (cached) return cached;

  const pending = inFlight.get(url);
  if (pending) return pending;

  const task = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not read audio (${response.status})`);
    const buffer = await response.arrayBuffer();

    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) throw new Error("Web Audio is unavailable");

    const context = new AudioContextClass();
    try {
      const decoded = await context.decodeAudioData(buffer);
      const peaks = summarise(decoded.getChannelData(0), buckets);
      cache.set(url, peaks);
      return peaks;
    } finally {
      void context.close();
    }
  })();

  inFlight.set(url, task);
  try {
    return await task;
  } finally {
    inFlight.delete(url);
  }
}
