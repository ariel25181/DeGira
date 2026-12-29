import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { GoogleGenAI } from '@google/genai';
import { isAdminEmail } from '../src/config/platformConfig.ts';
import { verifyFirebaseIdToken } from './email.ts';
import { InstagramHttpError } from './instagram.ts';
import { resolvePublicFlyerBaseUrl } from './instagramFlyers.ts';

const execFileAsync = promisify(execFile);

const REEL_DIR = path.resolve(os.tmpdir(), 'degira-reels');
const MAX_STORED_REELS = 30;
const REEL_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SCRIPT_LENGTH = 850;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const MAX_AUDIO_BYTES = 6 * 1024 * 1024;
const MAX_SLIDES = 12;
const MAX_RENDERS_PER_HOUR = 15;
const HOUR_MS = 60 * 60 * 1000;

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]{8,90}\.mp4$/;
const PUBLIC_AUDIO_DIR = path.resolve(process.cwd(), 'public', 'audio');

export interface ReelTrackInfo {
  id: 'rock-power-120' | 'rock-blues-96' | 'rock-punk-148' | 'none';
  label: string;
  description: string;
  bpm?: number;
  previewUrl?: string;
}

export const REEL_TRACKS: ReelTrackInfo[] = [
  {
    id: 'rock-power-120',
    label: 'Estadio Power Rock',
    description: 'Riff potente con base y batería al palo (120 BPM · libre de derechos)',
    bpm: 120,
    previewUrl: '/audio/rock-power-120.mp3',
  },
  {
    id: 'rock-blues-96',
    label: 'Blues Rock de Bar',
    description: 'Groove shuffle con guitarra crunch y onda porteña (96 BPM · libre de derechos)',
    bpm: 96,
    previewUrl: '/audio/rock-blues-96.mp3',
  },
  {
    id: 'rock-punk-148',
    label: 'Garage / Punk Vivo',
    description: 'Energía rápida de sótano rockero (148 BPM · libre de derechos)',
    bpm: 148,
    previewUrl: '/audio/rock-punk-148.mp3',
  },
  {
    id: 'none',
    label: 'Solo voz (sin música)',
    description: 'Únicamente la locución sobre el flyer animado',
  },
];

const TRACK_FILE_ALLOWLIST = new Map<string, string>([
  ['rock-power-120', path.join(PUBLIC_AUDIO_DIR, 'rock-power-120.mp3')],
  ['rock-blues-96', path.join(PUBLIC_AUDIO_DIR, 'rock-blues-96.mp3')],
  ['rock-punk-148', path.join(PUBLIC_AUDIO_DIR, 'rock-punk-148.mp3')],
]);

const renderHistoryByUser = new Map<string, number[]>();

function checkAndRecordRenderLimit(email: string): void {
  const now = Date.now();
  const recent = (renderHistoryByUser.get(email) || []).filter((ts) => now - ts < HOUR_MS);
  if (recent.length >= MAX_RENDERS_PER_HOUR) {
    throw new InstagramHttpError(
      'Alcanzaste el límite temporal de generación de Reels (15 por hora). Probá en un rato.',
      429
    );
  }
  recent.push(now);
  renderHistoryByUser.set(email, recent);
}

function ensureReelDir(): void {
  if (!fs.existsSync(REEL_DIR)) {
    fs.mkdirSync(REEL_DIR, { recursive: true });
  }
}

function pruneOldReels(): void {
  try {
    ensureReelDir();
    const now = Date.now();
    const files = fs
      .readdirSync(REEL_DIR)
      .filter((f) => SAFE_FILENAME_RE.test(f))
      .map((f) => {
        const full = path.join(REEL_DIR, f);
        const stat = fs.statSync(full);
        return { f, full, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    for (let i = 0; i < files.length; i++) {
      if (i >= MAX_STORED_REELS || now - files[i].mtimeMs > REEL_TTL_MS) {
        try {
          fs.unlinkSync(files[i].full);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore cleanup failures
  }
}

function parseDataUrl(
  raw: unknown,
  allowedMimes: ReadonlySet<string>,
  maxBytes: number,
  label: string
): { mime: string; buffer: Buffer } {
  if (typeof raw !== 'string') {
    throw new InstagramHttpError(`${label} inválido o faltante.`, 400);
  }
  const match = raw.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new InstagramHttpError(`El formato de ${label} no es válido.`, 400);
  }
  const mime = match[1].toLowerCase();
  if (!allowedMimes.has(mime)) {
    throw new InstagramHttpError(`Tipo de archivo no permitido para ${label}.`, 400);
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) {
    throw new InstagramHttpError(
      `${label} supera el tamaño máximo permitido (${Math.round(maxBytes / (1024 * 1024))} MB).`,
      400
    );
  }
  return { mime, buffer };
}

function mimeToExt(mime: string): string {
  switch (mime) {
    case 'image/png':
      return '.png';
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'audio/mpeg':
    case 'audio/mp3':
      return '.mp3';
    case 'audio/wav':
    case 'audio/x-wav':
      return '.wav';
    case 'audio/ogg':
      return '.ogg';
    case 'audio/mp4':
    case 'audio/m4a':
    case 'audio/x-m4a':
      return '.m4a';
    case 'audio/webm':
      return '.webm';
    case 'audio/l16':
    case 'audio/pcm':
      return '.pcm';
    default:
      return '.bin';
  }
}

async function probeDurationSeconds(filePath: string): Promise<number> {
  try {
    const { stdout } = await execFileAsync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        filePath,
      ],
      { timeout: 10000 }
    );
    const parsed = parseFloat(stdout.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

async function synthesizeArgentineRockVoice(
  script: string
): Promise<{ buffer: Buffer; mime: string }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new InstagramHttpError(
      'Falta configurar GEMINI_API_KEY en Settings → Secrets para generar la voz argentina.',
      503
    );
  }

  const audioAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-tts',
      input: script,
      system_instruction:
        'Actuás como un locutor argentino de Buenos Aires (acento rioplatense natural, voseo porteño auténtico) de una radio de rock nocturna con mucha energía, actitud callejera y buena onda. Leé el texto con ritmo dinámico, pausas cortas de impacto y emoción de show en vivo, sin exagerar gritos ni agregar palabras que no estén en el guion.',
      response_format: { type: 'audio' },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new InstagramHttpError(
        'No se recibió audio desde el servicio de voz. Intentá de nuevo.',
        502
      );
    }
    return {
      buffer: Buffer.from(audio.data, 'base64'),
      mime: (audio.mime_type || 'audio/wav').toLowerCase(),
    };
  } catch (err: any) {
    if (err instanceof InstagramHttpError) throw err;
    const msg = String(err?.message || '');
    const status = typeof err?.status === 'number' ? err.status : 0;
    if (status === 401 || status === 403 || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
      throw new InstagramHttpError(
        'No se pudo autenticar la voz argentina. Revisá GEMINI_API_KEY en Settings → Secrets (o generá el Reel solo con música rock).',
        502
      );
    }
    if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
      throw new InstagramHttpError(
        'Se agotó momentáneamente la cuota de voz. Probá en unos minutos o generá el Reel solo con música rock.',
        429
      );
    }
    throw new InstagramHttpError(
      'No se pudo generar la locución en este momento. Probá con otro texto o solo con música rock.',
      502
    );
  }
}

export interface GenerateReelInput {
  eventId?: unknown;
  flyerDataUrl?: unknown;
  flyerDataUrls?: unknown;
  script?: unknown;
  trackId?: unknown;
  includeVoiceover?: unknown;
  customAudioDataUrl?: unknown;
  bearerToken?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface GenerateReelResult {
  ok: true;
  filename: string;
  durationSec: number;
  voiceUsed: 'gemini_tts' | 'custom_upload' | 'none';
  trackId: string;
  publicUrl?: string;
  videoDataUrl?: string;
  byteSize: number;
}

export async function generateReelOnServer(
  input: GenerateReelInput,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env
): Promise<GenerateReelResult> {
  const token = typeof input.bearerToken === 'string' ? input.bearerToken.trim() : '';
  if (!token) {
    throw new InstagramHttpError(
      'Iniciá sesión como administrador para generar Reels con voz y música.',
      401
    );
  }

  const caller = await verifyFirebaseIdToken(token, fetchImpl, env);
  if (!caller || !caller.emailVerified || !isAdminEmail(caller.email)) {
    throw new InstagramHttpError(
      'Solo los administradores verificados de DeGira pueden generar Reels.',
      403
    );
  }

  checkAndRecordRenderLimit(caller.email.toLowerCase());

  const safeEventId =
    typeof input.eventId === 'string'
      ? input.eventId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'evento'
      : 'evento';

  const rawSlides: unknown[] = Array.isArray(input.flyerDataUrls) && input.flyerDataUrls.length > 0
    ? input.flyerDataUrls.slice(0, MAX_SLIDES)
    : input.flyerDataUrl
    ? [input.flyerDataUrl]
    : [];
  if (rawSlides.length === 0) {
    throw new InstagramHttpError('Seleccioná al menos un flyer para armar el Reel del mes.', 400);
  }
  const flyers = rawSlides.map((raw, idx) =>
    parseDataUrl(
      raw,
      new Set(['image/png', 'image/jpeg', 'image/jpg']),
      MAX_IMAGE_BYTES,
      `el flyer ${idx + 1}`
    )
  );

  const trackIdRaw = typeof input.trackId === 'string' ? input.trackId.trim() : 'rock-power-120';
  const trackId =
    trackIdRaw === 'none' || TRACK_FILE_ALLOWLIST.has(trackIdRaw) ? trackIdRaw : 'rock-power-120';
  const trackPath = TRACK_FILE_ALLOWLIST.get(trackId) || null;
  if (trackPath && !fs.existsSync(trackPath)) {
    throw new InstagramHttpError('La pista de rock seleccionada no está disponible.', 500);
  }

  const script =
    typeof input.script === 'string' ? input.script.replace(/\0/g, '').trim() : '';
  if (script.length > MAX_SCRIPT_LENGTH) {
    throw new InstagramHttpError(
      `El guion de voz no puede superar los ${MAX_SCRIPT_LENGTH} caracteres.`,
      400
    );
  }

  const hasCustomAudio =
    typeof input.customAudioDataUrl === 'string' && input.customAudioDataUrl.trim().length > 0;
  const wantGeminiVoice = Boolean(input.includeVoiceover) && !hasCustomAudio;

  if (wantGeminiVoice && script.length < 5) {
    throw new InstagramHttpError('Escribí un guion breve para la locución argentina.', 400);
  }
  if (!wantGeminiVoice && !hasCustomAudio && !trackPath) {
    throw new InstagramHttpError(
      'Elegí al menos una pista de rock o activá la locución para armar el Reel.',
      400
    );
  }

  ensureReelDir();
  const jobId = `${safeEventId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const workFiles: string[] = [];

  try {
    const flyerPaths: string[] = [];
    for (let i = 0; i < flyers.length; i++) {
      const p = path.join(REEL_DIR, `${jobId}-flyer-${i}${mimeToExt(flyers[i].mime)}`);
      fs.writeFileSync(p, flyers[i].buffer);
      workFiles.push(p);
      flyerPaths.push(p);
    }

    let voicePath: string | null = null;
    let voiceUsed: GenerateReelResult['voiceUsed'] = 'none';

    if (hasCustomAudio) {
      const custom = parseDataUrl(
        input.customAudioDataUrl,
        new Set([
          'audio/mpeg',
          'audio/mp3',
          'audio/wav',
          'audio/x-wav',
          'audio/mp4',
          'audio/m4a',
          'audio/x-m4a',
          'audio/ogg',
          'audio/webm',
        ]),
        MAX_AUDIO_BYTES,
        'el audio de voz'
      );
      voicePath = path.join(REEL_DIR, `${jobId}-voice${mimeToExt(custom.mime)}`);
      fs.writeFileSync(voicePath, custom.buffer);
      workFiles.push(voicePath);
      voiceUsed = 'custom_upload';
    } else if (wantGeminiVoice) {
      const tts = await synthesizeArgentineRockVoice(script);
      const rawVoiceExt = mimeToExt(tts.mime);
      const rawVoicePath = path.join(REEL_DIR, `${jobId}-tts${rawVoiceExt}`);
      fs.writeFileSync(rawVoicePath, tts.buffer);
      workFiles.push(rawVoicePath);

      if (rawVoiceExt === '.pcm') {
        // Wrap raw 24kHz mono 16-bit PCM into WAV so ffmpeg probes duration accurately
        const wavPath = path.join(REEL_DIR, `${jobId}-tts.wav`);
        await execFileAsync(
          'ffmpeg',
          ['-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', rawVoicePath, wavPath],
          { timeout: 15000 }
        );
        workFiles.push(wavPath);
        voicePath = wavPath;
      } else {
        voicePath = rawVoicePath;
      }
      voiceUsed = 'gemini_tts';
    }

    const slideCount = flyerPaths.length;
    const voiceDuration = voicePath ? await probeDurationSeconds(voicePath) : 0;
    const durationSec = Math.min(
      58,
      Math.max(
        slideCount === 1 ? 10 : Math.min(58, Math.round(slideCount * 2.2 * 10) / 10),
        voiceDuration > 0
          ? Math.ceil((voiceDuration + 2.2) * 10) / 10
          : slideCount === 1
          ? 15
          : Math.min(42, Math.max(12, slideCount * 3.0))
      )
    );
    const perSlideSec = durationSec / slideCount;
    const perSlideFrames = Math.max(30, Math.round(perSlideSec * 30));
    const slideFadeOutStart = Math.max(0.3, perSlideSec - 0.35).toFixed(2);
    const fadeOutStart = Math.max(1, durationSec - 1.4).toFixed(2);
    const outFilename = `${jobId}.mp4`;
    const outPath = path.join(REEL_DIR, outFilename);

    // Build vertical 1080x1920 30fps Reel stitching 1..N animated flyer slides
    const args: string[] = ['-y'];
    for (let i = 0; i < slideCount; i++) {
      args.push('-loop', '1', '-t', perSlideSec.toFixed(3), '-i', flyerPaths[i]);
    }

    let musicInputIdx = -1;
    let voiceInputIdx = -1;
    let nextInputIdx = slideCount;

    if (trackPath) {
      musicInputIdx = nextInputIdx++;
      args.push('-stream_loop', '-1', '-t', durationSec.toFixed(2), '-i', trackPath);
    }
    if (voicePath) {
      voiceInputIdx = nextInputIdx++;
      args.push('-i', voicePath);
    }

    const videoFilterParts: string[] = [];
    if (slideCount === 1) {
      const totalFrames = Math.max(30, Math.round(durationSec * 30));
      videoFilterParts.push(
        `[0:v]split=2[bg0][fg0]`,
        `[bg0]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:4,eq=brightness=-0.22:saturation=1.2[bgblur0]`,
        `[fg0]scale=960:-2:force_original_aspect_ratio=decrease,zoompan=z='min(zoom+0.0005,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=960x1200:fps=30[fgzoom0]`,
        `[bgblur0][fgzoom0]overlay=(W-w)/2:(H-h)/2,fade=t=in:st=0:d=0.45,fade=t=out:st=${fadeOutStart}:d=0.65,format=yuv420p[vout]`
      );
    } else {
      const concatInputs: string[] = [];
      for (let i = 0; i < slideCount; i++) {
        videoFilterParts.push(
          `[${i}:v]split=2[bg${i}][fg${i}]`,
          `[bg${i}]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:4,eq=brightness=-0.24:saturation=1.18[bgblur${i}]`,
          `[fg${i}]scale=960:-2:force_original_aspect_ratio=decrease,zoompan=z='min(zoom+0.0007,1.05)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${perSlideFrames}:s=960x1200:fps=30[fgzoom${i}]`,
          `[bgblur${i}][fgzoom${i}]overlay=(W-w)/2:(H-h)/2,fade=t=in:st=0:d=0.25,fade=t=out:st=${slideFadeOutStart}:d=0.3,setsar=1,format=yuv420p[s${i}]`
        );
        concatInputs.push(`[s${i}]`);
      }
      videoFilterParts.push(`${concatInputs.join('')}concat=n=${slideCount}:v=1:a=0,format=yuv420p[vout]`);
    }
    const videoFilter = videoFilterParts.join(';');

    let audioFilter = '';
    if (musicInputIdx !== -1 && voiceInputIdx !== -1) {
      // Rock radio polish: warm vocal presence + ducked rock bed underneath voiceover
      const voiceEnd = Math.max(1, voiceDuration + 0.5).toFixed(2);
      audioFilter = [
        `[${voiceInputIdx}:a]adelay=350|350,highpass=f=85,acompressor=threshold=-18dB:ratio=3:attack=10:release=140,volume=1.35,aresample=44100[vo]`,
        `[${musicInputIdx}:a]volume='if(between(t,0.3,${voiceEnd}),0.22,0.52)':eval=frame,afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeOutStart}:d=1.2,aresample=44100[mus]`,
        `[mus][vo]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[aout]`,
      ].join(';');
    } else if (voiceInputIdx !== -1) {
      audioFilter = `[${voiceInputIdx}:a]adelay=350|350,highpass=f=85,acompressor=threshold=-18dB:ratio=3:attack=10:release=140,volume=1.35,afade=t=out:st=${fadeOutStart}:d=0.8,aresample=44100[aout]`;
    } else if (musicInputIdx !== -1) {
      audioFilter = `[${musicInputIdx}:a]volume=0.72,afade=t=in:st=0:d=0.4,afade=t=out:st=${fadeOutStart}:d=1.2,aresample=44100[aout]`;
    }

    args.push(
      '-filter_complex',
      `${videoFilter};${audioFilter}`,
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-t',
      durationSec.toFixed(2),
      '-r',
      '30',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '25',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-movflags',
      '+faststart',
      outPath
    );

    await execFileAsync('ffmpeg', args, { timeout: 90000, maxBuffer: 6 * 1024 * 1024 });

    const outBuffer = fs.readFileSync(outPath);
    pruneOldReels();

    const publicBase = input.headers ? resolvePublicFlyerBaseUrl(input.headers) : null;
    const publicUrl = publicBase
      ? `${publicBase}/api/instagram/reel/${encodeURIComponent(outFilename)}`
      : undefined;

    // Return inline data URL when reasonably small so preview + download always work in dev iframe
    const videoDataUrl =
      outBuffer.length <= 7.5 * 1024 * 1024
        ? `data:video/mp4;base64,${outBuffer.toString('base64')}`
        : undefined;

    return {
      ok: true,
      filename: outFilename,
      durationSec,
      voiceUsed,
      trackId,
      publicUrl,
      videoDataUrl,
      byteSize: outBuffer.length,
    };
  } catch (err: any) {
    if (err instanceof InstagramHttpError) throw err;
    console.error('[Reel Generator] ffmpeg error:', err?.message || err);
    throw new InstagramHttpError(
      'No se pudo renderizar el video Reel en el servidor. Probá con otro flyer o pista.',
      500
    );
  } finally {
    for (const f of workFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore
      }
    }
  }
}

export function readStoredReelFile(
  filename: string
): { buffer: Buffer; contentType: 'video/mp4' } | null {
  if (!SAFE_FILENAME_RE.test(filename)) return null;
  const resolved = path.resolve(REEL_DIR, filename);
  if (!resolved.startsWith(REEL_DIR + path.sep)) return null;
  try {
    if (!fs.existsSync(resolved)) return null;
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || Date.now() - stat.mtimeMs > REEL_TTL_MS) return null;
    return {
      buffer: fs.readFileSync(resolved),
      contentType: 'video/mp4',
    };
  } catch {
    return null;
  }
}
