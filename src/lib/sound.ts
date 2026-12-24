import { TONES, type ToneId } from '../../shared/tones';

let context: AudioContext | null = null;

// Browsers keep sound off until the visitor touches the page, so it is prepared on each gesture.
function unlock() {
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
  } catch {
    // No audio device: the chat stays silent.
  }
}
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('keydown', unlock);

export function ring(id: ToneId | null) {
  if (!id || context?.state !== 'running') return;
  const { notes, gap, wave } = TONES[id];
  // A square wave sounds far louder than a sine of the same height.
  const peak = wave === 'square' ? 0.05 : 0.16;
  const start = context.currentTime;
  notes.forEach((frequency, index) => {
    const at = start + index * gap;
    const tone = context!.createOscillator();
    const volume = context!.createGain();
    tone.type = wave;
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(peak, at + 0.015);
    volume.gain.exponentialRampToValueAtTime(0.001, at + 0.32);
    tone.connect(volume).connect(context!.destination);
    tone.start(at);
    tone.stop(at + 0.34);
  });
}
