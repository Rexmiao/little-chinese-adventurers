// One narration channel: replacement, mute and navigation actively settle waits.
// No microphone, remote synthesis, or client API keys are involved.
import { DEFAULT_VOICE, VOICE_OPTIONS, normalizeVoice, voiceAudioUrl } from './voices.js';

export class Narrator {
  constructor({ enabled = () => true, rate = () => .85, voice = () => DEFAULT_VOICE, onClip = () => {}, onUnavailable = () => {},
    audioFactory = url => new globalThis.Audio(url), speech = globalThis.speechSynthesis,
    utteranceFactory = text => new globalThis.SpeechSynthesisUtterance(text) } = {}) {
    Object.assign(this, { enabled, rate, voice, onClip, onUnavailable, audioFactory, speech, utteranceFactory });
    this.generation = 0;
    this.cancelPending = null;
  }

  cancel() {
    this.generation++;
    const cancel = this.cancelPending;
    this.cancelPending = null;
    cancel?.();
    try { this.speech?.cancel(); } catch { /* Some embedded browsers omit synthesis. */ }
    this.onClip(null);
  }

  async play(clips, { force = false, voice } = {}) {
    this.cancel();
    const token = this.generation;
    if (!force && !this.enabled()) return { cancelled: false, played: 0 };
    // One story/feedback sequence keeps one voice, even if its saved preference
    // changes before it ends. A preview override never writes that preference.
    const selectedVoice = normalizeVoice(voice ?? this.voice());
    let played = 0, notified = false;
    const notify = reason => { if (!notified && token === this.generation) { notified = true; this.onUnavailable(reason); } };
    for (const clip of clips) {
      if (token !== this.generation) return { cancelled: true, played };
      this.onClip(clip);
      const result = await this.playClip(clip, token, notify, selectedVoice);
      if (result === 'cancelled' || token !== this.generation) return { cancelled: true, played };
      if (result === 'ended') played++;
      if (result === 'blocked') break;
    }
    if (token === this.generation) this.onClip(null);
    return { cancelled: token !== this.generation, played };
  }

  playClip(clip, token, notify, selectedVoice) {
    return new Promise(resolve => {
      let done = false, fallbackUsed = false, audio, utterance, timeout;
      const finish = status => {
        if (done) return;
        done = true; clearTimeout(timeout);
        if (audio) {
          audio.removeEventListener('ended', onEnded);
          audio.removeEventListener('error', fallback);
          try { audio.pause(); } catch { /* Optional feedback must not block the task. */ }
        }
        if (utterance) { utterance.onend = null; utterance.onerror = null; }
        if (this.cancelPending === cancel) this.cancelPending = null;
        resolve(status);
      };
      const cancel = () => finish('cancelled');
      const onEnded = () => finish('ended');
      const fallback = () => {
        if (done || fallbackUsed || token !== this.generation) return;
        fallbackUsed = true; clearTimeout(timeout);
        audio?.removeEventListener('ended', onEnded);
        audio?.removeEventListener('error', fallback);
        try { audio?.pause(); } catch { /* Continue with local synthesis if available. */ }
        try {
          const voices = this.speech?.getVoices?.() || [];
          const selected = VOICE_OPTIONS.find(option => option.id === selectedVoice);
          const chinese = voices.filter(v => /^zh/i.test(v.lang));
          const matching = chinese.find(v => {
            const name = `${v.name || ''} ${v.voiceURI || ''}`.toLowerCase();
            return name.includes(selectedVoice) || name.includes(selected.voice.toLowerCase());
          });
          const voice = matching || chinese.find(v => /zh[-_]CN/i.test(v.lang)) || chinese[0];
          if (!voice) { notify('unavailable'); finish('unavailable'); return; }
          if (!matching) notify('voice-fallback');
          utterance = this.utteranceFactory(clip.text);
          utterance.lang = 'zh-CN'; utterance.voice = voice; utterance.rate = this.rate();
          utterance.onend = onEnded;
          utterance.onerror = () => { notify('unavailable'); finish('unavailable'); };
          timeout = setTimeout(() => { try { this.speech.cancel(); } catch {} notify('unavailable'); finish('unavailable'); }, Math.min(90000, Math.max(12000, String(clip.text).length * 650 + 6000)));
          this.speech.speak(utterance);
        } catch { notify('unavailable'); finish('unavailable'); }
      };
      this.cancelPending = cancel;
      try {
        audio = this.audioFactory(voiceAudioUrl(clip.id, selectedVoice));
        audio.playbackRate = this.rate() / .85;
        audio.preservesPitch = true;
        audio.addEventListener('ended', onEnded);
        audio.addEventListener('error', fallback);
        timeout = setTimeout(fallback, Math.min(90000, Math.max(14000, String(clip.text).length * 650 + 6000)));
        Promise.resolve(audio.play()).catch(error => {
          if (done || token !== this.generation) return;
          if (error.name === 'NotAllowedError') { notify('blocked'); finish('blocked'); }
          else fallback();
        });
      } catch { fallback(); }
    });
  }
}
