import * as fc from "fast-check";
import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

interface DoomAudioProcessor {
  port: { onmessage: ((event: { data: unknown }) => void) | null };
  process: (inputs: unknown, outputs: Float32Array[][]) => boolean;
}

type DoomAudioConstructor = new () => DoomAudioProcessor;

const DOOM_SOURCE = readFileSync(
  path.resolve(import.meta.dirname, "../../app/data-grid-doom/lib/doom.ts"),
  "utf8",
);

describe("DOOM audio worklet", () => {
  it("reports only the samples it took from the queue", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 300 }), { maxLength: 6 }),
        fc.array(fc.integer({ min: 1, max: 256 }), {
          minLength: 4,
          maxLength: 16,
        }),
        (chunkSizes, bufferSizes) => {
          const DoomAudio = loadDoomAudio();
          const processor = new DoomAudio();
          const reports: number[] = [];
          const link = {
            onmessage: null as ((message: { data: unknown }) => void) | null,
            postMessage: (played: number) => reports.push(played),
          };
          processor.port.onmessage?.({ data: link });

          for (const size of chunkSizes) {
            link.onmessage?.({
              data: [new Float32Array(size).fill(1)],
            });
          }

          let taken = 0;
          for (const [index, size] of bufferSizes.entries()) {
            const channel = new Float32Array(size);
            processor.process([], [[channel]]);
            taken += channel.filter((sample) => sample === 1).length;
            if ((index + 1) % 4 === 0) {
              expect(reports.at(-1)).toBe(taken);
            }
          }

          const queued = chunkSizes.reduce((sum, size) => sum + size, 0);
          expect(taken).toBeLessThanOrEqual(queued);
        },
      ),
      { numRuns: 200 },
    );
  });
});

function loadDoomAudio() {
  const source = DOOM_SOURCE.match(/const AUDIO_WORKLET = `([\s\S]*?)`;/)?.[1];
  if (!source) throw new Error("Couldn't find the audio worklet source");

  let registered: DoomAudioConstructor | null = null;
  class AudioWorkletProcessor {
    port = { onmessage: null };
  }
  runInNewContext(source, {
    AudioWorkletProcessor,
    registerProcessor: (_name: string, processor: DoomAudioConstructor) => {
      registered = processor;
    },
  });
  if (!registered) throw new Error("The worklet didn't register a processor");
  return registered as DoomAudioConstructor;
}
