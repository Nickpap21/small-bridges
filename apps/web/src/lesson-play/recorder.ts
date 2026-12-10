/**
 * Recording the child and a grown-up reading together. This is the only
 * thing in the app that listens. It listens only between a press of «Γράψε
 * τις φωνές σας» and the press that stops it, and what it hears stays on
 * this device.
 */
export interface Recording {
  sound: Blob;
  /** The kind of sound file the device made, e.g. `audio/webm`. */
  type: string;
}

export type RecorderStart = 'recording' | 'refused' | 'unavailable';

export interface Recorder {
  /** Asks for the microphone and starts. `refused`: the person said no. `unavailable`: this device cannot record. */
  start(onCutOff?: (recording: Recording | null) => void): Promise<RecorderStart>;
  /** Stops and hands over what was recorded; null when nothing was. The microphone is released either way. */
  stop(): Promise<Recording | null>;
}

/** The parts of the browser the recorder uses; passed in so it can be tested. */
export interface RecordingDevice {
  listen(): Promise<MediaStream>;
  record(stream: MediaStream): Pick<MediaRecorder, 'start' | 'stop' | 'mimeType' | 'state'> & {
    ondataavailable: ((event: BlobEvent) => void) | null;
    onstop: ((event: Event) => void) | null;
  };
}

/**
 * A recording is never longer than this. It is a guard against a tablet left
 * recording on a table, not a time limit the child is shown or told about.
 */
export const LONGEST_RECORDING = 3 * 60 * 1000;

function browserDevice(): RecordingDevice | null {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return null;
  return {
    listen: () => navigator.mediaDevices.getUserMedia({ audio: true }),
    record: (stream) => new MediaRecorder(stream),
  };
}

export function deviceRecorder(device: RecordingDevice | null = browserDevice()): Recorder {
  let current: { stream: MediaStream; recorder: ReturnType<RecordingDevice['record']>; parts: Blob[]; guard: ReturnType<typeof setTimeout> } | null = null;

  const stop = (): Promise<Recording | null> => {
    const now = current;
    current = null;
    if (!now) return Promise.resolve(null);
    clearTimeout(now.guard);
    return new Promise((resolve) => {
      const finish = () => {
        // The microphone is let go at once; the browser's "recording" sign goes out.
        for (const track of now.stream.getTracks()) track.stop();
        const type = now.recorder.mimeType || now.parts[0]?.type || 'audio/webm';
        const sound = new Blob(now.parts, { type });
        resolve(sound.size > 0 ? { sound, type } : null);
      };
      if (now.recorder.state === 'inactive') {
        finish();
        return;
      }
      now.recorder.onstop = finish;
      now.recorder.stop();
    });
  };

  return {
    async start(onCutOff) {
      if (!device) return 'unavailable';
      if (current) return 'recording';
      let stream: MediaStream;
      try {
        stream = await device.listen();
      } catch (error) {
        const name = error instanceof Error ? error.name : '';
        return name === 'NotAllowedError' || name === 'SecurityError' ? 'refused' : 'unavailable';
      }
      try {
        const recorder = device.record(stream);
        const parts: Blob[] = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) parts.push(event.data);
        };
        const guard = setTimeout(() => void stop().then((recording) => onCutOff?.(recording)), LONGEST_RECORDING);
        current = { stream, recorder, parts, guard };
        recorder.start();
        return 'recording';
      } catch {
        for (const track of stream.getTracks()) track.stop();
        current = null;
        return 'unavailable';
      }
    },
    stop,
  };
}
