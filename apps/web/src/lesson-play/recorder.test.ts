import { afterEach, describe, expect, it, vi } from 'vitest';
import { LONGEST_RECORDING, deviceRecorder, type RecordingDevice } from './recorder';

function device(options: { refuse?: string; silent?: boolean } = {}) {
  const log: string[] = [];
  const track = { stop: () => log.push('microphone released') };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const fake: RecordingDevice = {
    listen: () => {
      log.push('asked for the microphone');
      if (options.refuse) return Promise.reject(Object.assign(new Error('no'), { name: options.refuse }));
      return Promise.resolve(stream);
    },
    record: () => {
      const recorder: ReturnType<RecordingDevice['record']> = {
        mimeType: 'audio/webm',
        state: 'inactive',
        ondataavailable: null,
        onstop: null,
        start() {
          log.push('recording');
          Object.assign(recorder, { state: 'recording' });
        },
        stop() {
          log.push('stopped');
          Object.assign(recorder, { state: 'inactive' });
          if (!options.silent) recorder.ondataavailable?.({ data: new Blob(['voices'], { type: 'audio/webm' }) } as BlobEvent);
          recorder.onstop?.(new Event('stop'));
        },
      };
      return recorder;
    },
  };
  return { fake, log };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the recorder', () => {
  it('listens only between start and stop, and lets go of the microphone when it stops', async () => {
    const { fake, log } = device();
    const recorder = deviceRecorder(fake);
    expect(log).toEqual([]);
    expect(await recorder.start()).toBe('recording');
    const recording = await recorder.stop();
    expect(recording?.type).toBe('audio/webm');
    expect(recording?.sound.size).toBeGreaterThan(0);
    expect(log).toEqual(['asked for the microphone', 'recording', 'stopped', 'microphone released']);
  });

  it('says so when the person refuses the microphone, and when the device cannot record', async () => {
    expect(await deviceRecorder(device({ refuse: 'NotAllowedError' }).fake).start()).toBe('refused');
    expect(await deviceRecorder(device({ refuse: 'NotFoundError' }).fake).start()).toBe('unavailable');
    expect(await deviceRecorder(null).start()).toBe('unavailable');
  });

  it('hands over nothing when nothing was recorded, or when it was not recording', async () => {
    const recorder = deviceRecorder(device({ silent: true }).fake);
    expect(await recorder.stop()).toBeNull();
    await recorder.start();
    expect(await recorder.stop()).toBeNull();
  });

  it('does not start a second recording over the first', async () => {
    const { fake, log } = device();
    const recorder = deviceRecorder(fake);
    await recorder.start();
    expect(await recorder.start()).toBe('recording');
    expect(log.filter((line) => line === 'asked for the microphone')).toHaveLength(1);
  });

  it('stops by itself if it is left running, and hands over what it has', async () => {
    vi.useFakeTimers();
    const { fake, log } = device();
    const cutOff = vi.fn();
    await deviceRecorder(fake).start(cutOff);
    await vi.advanceTimersByTimeAsync(LONGEST_RECORDING);
    expect(log.at(-1)).toBe('microphone released');
    expect(cutOff).toHaveBeenCalledTimes(1);
    expect(cutOff.mock.calls[0]?.[0]).toMatchObject({ type: 'audio/webm' });
  });
});
