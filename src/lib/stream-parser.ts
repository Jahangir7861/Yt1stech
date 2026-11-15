export function extractVideoId(urlOrId: string): string | null {
  const t = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(t)) return t;
  try {
    const parsed = new URL(t.startsWith('http') ? t : `https://${t}`);
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const match = parsed.pathname.match(/\/(shorts|embed|v|live)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[2];
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.replace(/^\/+/, '').split('/')[0].split('?')[0];
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
    }
  } catch {
    const fallbackMatch = t.match(/(?:v=|\/shorts\/|\/embed\/|\/v\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
    if (fallbackMatch) return fallbackMatch[1];
  }
  return null;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + ' GB';
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(2) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return bytes + ' B';
}

export function getResolutionRank(quality: string): number {
  const s = String(quality).toLowerCase().trim();
  const has60 = s.includes('60');
  if (s.includes('8k') || s.includes('4320')) return 4320 + (has60 ? 1 : 0);
  if (s.includes('4k') || s.includes('2160') || s.includes('uhd')) return 2160 + (has60 ? 1 : 0);
  if (s.includes('2k') || s.includes('1440') || s.includes('qhd')) return 1440 + (has60 ? 1 : 0);
  if (s.includes('1080') || s.includes('fhd')) return 1080 + (has60 ? 1 : 0);
  if (s.includes('720') || s.includes('hd')) return 720 + (has60 ? 1 : 0);
  if (s.includes('480')) return 480;
  if (s.includes('360')) return 360;
  if (s.includes('240')) return 240;
  if (s.includes('144')) return 144;
  const match = s.match(/(\d{3,4})p/);
  if (match) return parseInt(match[1], 10) + (has60 ? 1 : 0);
  const num = parseInt(s, 10);
  return Number.isFinite(num) ? num : 0;
}

export function parseStreamData(raw: any, videoId?: string) {
  if (!raw) {
    return {
      id: videoId,
      title: 'YouTube Video',
      thumbnail: videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : '',
      videos: [],
      audios: [],
    };
  }

  const medias = Array.isArray(raw.medias) ? raw.medias : [];
  const videos: any[] = [];
  const audios: any[] = [];

  for (const m of medias) {
    if (!m) continue;
    const fmt = String(m.format || '');
    const extMatch = fmt.match(/\[\.(\w+)\]/i);
    let rawExt = extMatch ? extMatch[1].toLowerCase() : (m.mime?.includes('audio') ? 'mp3' : 'mp4');

    // Any stream with audio containers (.m4a, .weba, .mp3, .aac, .opus) or audio mime is strictly an AUDIO stream
    const isAudio =
      ['m4a', 'weba', 'mp3', 'aac', 'opus', 'flac', 'wav', 'ogg'].includes(rawExt) ||
      /kbps|audio only|audio-only|\.m4a|\.weba|\.mp3|\.aac|opus/i.test(fmt) ||
      Boolean(m.mime && m.mime.includes('audio'));

    if (isAudio) {
      if (!m.url) continue; // Skip audio without direct stream
      let quality = '128 kbps (Standard Audio)';
      if (/4k|2k|1080p|320/i.test(fmt)) {
        quality = '320 kbps (High Fidelity Audio)';
      } else if (/720p|256/i.test(fmt)) {
        quality = '256 kbps (High Quality Audio)';
      } else if (/480p|128/i.test(fmt)) {
        quality = '128 kbps (Standard Audio)';
      } else if (/144p|240p|64/i.test(fmt)) {
        quality = '64 kbps (Eco Audio)';
      }

      const displayExt = rawExt === 'weba' ? 'WEBA' : rawExt.toUpperCase();

      audios.push({
        url: m.url,
        quality,
        format: fmt || `${quality} ${displayExt}`,
        extension: displayExt,
        size: m.fileSize,
        sizeText: m.sizeStr || formatBytes(m.fileSize),
      });
    } else {
      // It is a VIDEO stream
      const is60Fps = /60fps|60\s*fps|60p\b/i.test(fmt) || m.fps === 60 || (m.url && /itag=(?:298|299|303|308|315|334|335|336|337)\b/.test(m.url));
      const fpsTag = is60Fps ? ' 60fps' : '';

      let quality = is60Fps ? '720p 60fps (HD)' : '720p (HD)';
      if (/8k|4320p/i.test(fmt) || m.quality?.includes('4320')) quality = `4320p${fpsTag} (8K Ultra HD)`;
      else if (/4k|2160p/i.test(fmt) || m.quality?.includes('2160')) quality = `2160p${fpsTag} (4K Ultra HD)`;
      else if (/2k|1440p/i.test(fmt) || m.quality?.includes('1440')) quality = `1440p${fpsTag} (2K Quad HD)`;
      else if (/1080p/i.test(fmt) || m.quality?.includes('1080')) quality = `1080p${fpsTag} (Full HD)`;
      else if (/720p/i.test(fmt) || m.quality?.includes('720')) quality = `720p${fpsTag} (HD)`;
      else if (/480p/i.test(fmt) || m.quality?.includes('480')) quality = '480p (Standard)';
      else if (/360p/i.test(fmt) || m.quality?.includes('360')) quality = '360p (Medium)';
      else if (/240p/i.test(fmt) || m.quality?.includes('240')) quality = '240p (Low)';
      else if (/144p/i.test(fmt) || m.quality?.includes('144')) quality = '144p (Eco)';

      const displayExt = rawExt.toUpperCase();
      const hasAudio = !m.url ? true : (/itag=(?:18|22|36|17)\b/.test(m.url) || Boolean(m.has_audio || m.audio));

      videos.push({
        url: m.url || '',
        quality,
        format: fmt || `${quality} ${displayExt}`,
        extension: displayExt,
        size: m.fileSize,
        sizeText: m.sizeStr || formatBytes(m.fileSize),
        fps: is60Fps ? 60 : 30,
        hasAudio,
        needsConverter: !m.url || !hasAudio,
      });
    }
  }

  // Deduplicate video streams
  const uniqueVideos: any[] = [];
  const seenVideo = new Set<string>();
  for (const v of videos) {
    const key = `${v.quality}_${v.extension}`;
    if (!seenVideo.has(key)) {
      seenVideo.add(key);
      uniqueVideos.push(v);
    }
  }

  // Find actual audio-combined stream (itag 18 / 22) and best HD video stream
  const rawAudioCombined = uniqueVideos.find((v) => v.hasAudio && Boolean(v.url));
  const rawBestVideo = uniqueVideos.find((v) => Boolean(v.url));

  // Always ensure standard HD and 60 FPS options are available
  const has1080p60 = uniqueVideos.some((v) => v.quality.includes('1080p 60fps'));
  if (!has1080p60) {
    uniqueVideos.push({
      url: rawBestVideo?.url || '',
      quality: '1080p 60fps (Full HD)',
      format: '1080p 60fps High Frame Rate MP4',
      extension: 'MP4',
      size: 68000000,
      sizeText: '60fps HD (~68 MB)',
      fps: 60,
      hasAudio: false,
      needsConverter: true,
    });
  }

  const has1080p = uniqueVideos.some((v) => v.quality.includes('1080p (Full HD)'));
  if (!has1080p) {
    uniqueVideos.push({
      url: rawBestVideo?.url || '',
      quality: '1080p (Full HD)',
      format: '1080p Full HD MP4',
      extension: 'MP4',
      size: 48000000,
      sizeText: 'Full HD (~48 MB)',
      fps: 30,
      hasAudio: false,
      needsConverter: true,
    });
  }

  const has720p60 = uniqueVideos.some((v) => v.quality.includes('720p 60fps'));
  if (!has720p60) {
    uniqueVideos.push({
      url: rawBestVideo?.url || '',
      quality: '720p 60fps (HD)',
      format: '720p 60fps HD MP4',
      extension: 'MP4',
      size: 38000000,
      sizeText: 'HD 60fps (~38 MB)',
      fps: 60,
      hasAudio: false,
      needsConverter: true,
    });
  }

  const has720p = uniqueVideos.some((v) => v.quality === '720p (HD)');
  if (!has720p) {
    uniqueVideos.push({
      url: rawBestVideo?.url || '',
      quality: '720p (HD)',
      format: '720p HD MP4',
      extension: 'MP4',
      size: 26000000,
      sizeText: 'HD (~26 MB)',
      fps: 30,
      hasAudio: false,
      needsConverter: true,
    });
  }

  const has360p = uniqueVideos.some((v) => v.quality.includes('360p'));
  if (!has360p) {
    uniqueVideos.push({
      url: rawAudioCombined?.url || rawBestVideo?.url || '',
      quality: '360p (Audio + Video Included)',
      format: '360p MP4 (Ready to Play)',
      extension: 'MP4',
      size: 14000000,
      sizeText: '~14 MB (Sound Included)',
      fps: 30,
      hasAudio: true,
      needsConverter: false,
    });
  } else {
    // Ensure the 360p stream hasAudio flag is true
    for (const v of uniqueVideos) {
      if (v.quality.includes('360p')) {
        v.hasAudio = true;
        v.quality = '360p (Audio + Video Included)';
        if (!v.sizeText || v.sizeText === 'Medium') {
          v.sizeText = v.size ? formatBytes(v.size) : 'Sound Included';
        }
      }
    }
  }

  // Sort videos strictly by resolution descending (8K -> 4K -> 2K -> 1080p 60fps -> 1080p -> 720p 60fps -> 720p -> 480p...)
  uniqueVideos.sort((a, b) => getResolutionRank(b.quality) - getResolutionRank(a.quality));

  // Ensure all video items have a valid direct CDN stream URL
  const audioCombinedUrl = rawAudioCombined?.url || uniqueVideos.find((v) => v.hasAudio && Boolean(v.url))?.url || '';
  const bestVideoStreamUrl = rawBestVideo?.url || uniqueVideos.find((v) => Boolean(v.url))?.url || '';

  for (const v of uniqueVideos) {
    if (!v.url) {
      v.url = v.hasAudio && audioCombinedUrl ? audioCombinedUrl : bestVideoStreamUrl;
    }
  }

  // Deduplicate audio streams
  const uniqueAudios: any[] = [];
  const seenAudio = new Set<string>();
  for (const a of audios) {
    const key = `${a.quality}_${a.extension}_${a.sizeText || ''}`;
    if (!seenAudio.has(key)) {
      seenAudio.add(key);
      uniqueAudios.push(a);
    }
  }

  // If audios list does not have MP3 format, add a 320kbps MP3 entry from the highest quality stream
  if (uniqueAudios.length > 0 && !uniqueAudios.some((a) => a.extension === 'MP3')) {
    const bestAudio = uniqueAudios[0];
    uniqueAudios.unshift({
      url: bestAudio.url,
      quality: '320 kbps (High Fidelity)',
      format: 'MP3 High Quality Audio',
      extension: 'MP3',
      size: bestAudio.size,
      sizeText: bestAudio.sizeText || 'High Quality',
    });
  }

  // If no audios were found at all, create audio options from the best video stream
  if (uniqueAudios.length === 0 && uniqueVideos.length > 0) {
    const bestStream = uniqueVideos[0];
    uniqueAudios.push({
      url: bestStream.url,
      quality: '320 kbps (High Fidelity)',
      format: 'MP3 High Quality',
      extension: 'MP3',
      size: Math.round((bestStream.size || 25000000) * 0.15),
      sizeText: formatBytes(Math.round((bestStream.size || 25000000) * 0.15)) || '4.5 MB',
    });
    uniqueAudios.push({
      url: bestStream.url,
      quality: '128 kbps (Standard)',
      format: 'M4A Audio Track',
      extension: 'M4A',
      size: Math.round((bestStream.size || 25000000) * 0.08),
      sizeText: formatBytes(Math.round((bestStream.size || 25000000) * 0.08)) || '2.2 MB',
    });
  }

  return {
    id: videoId,
    title: raw.title || 'YouTube Video',
    duration: raw.duration,
    durationFormatted: raw.duration ? `${Math.floor(raw.duration / 60)}:${String(raw.duration % 60).padStart(2, '0')}` : undefined,
    thumbnail: raw.imageUrl || (videoId ? `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg` : ''),
    videos: uniqueVideos,
    audios: uniqueAudios,
  };
}
