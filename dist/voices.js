// Bundled voices share the same authored clips; selection never calls a service.
export const DEFAULT_VOICE = 'xiaoxiao';
export const VOICE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'xiaoxiao', name: '晓晓', label: '晓晓 · 女声', description: '女声', voice: 'zh-CN-XiaoxiaoNeural', audioDirectory: 'audio' }),
  Object.freeze({ id: 'xiaoyi', name: '晓伊', label: '晓伊 · 女声', description: '女声', voice: 'zh-CN-XiaoyiNeural', audioDirectory: 'audio/voices/xiaoyi' }),
  Object.freeze({ id: 'yunxi', name: '云希', label: '云希 · 男声', description: '男声', voice: 'zh-CN-YunxiNeural', audioDirectory: 'audio/voices/yunxi' }),
]);

export function normalizeVoice(value) {
  return VOICE_OPTIONS.some(option => option.id === value) ? value : DEFAULT_VOICE;
}

export function voiceAudioUrl(clipId, voiceId = DEFAULT_VOICE) {
  if (typeof clipId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clipId)) throw new TypeError('Invalid audio clip identifier');
  const option = VOICE_OPTIONS.find(item => item.id === normalizeVoice(voiceId));
  return new URL(`./${option.audioDirectory}/${encodeURIComponent(clipId)}.mp3`, import.meta.url).href;
}
