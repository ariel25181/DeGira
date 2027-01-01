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
    id: 'none',
    label: 'Sin música (para Instagram)',
    description: 'Genera el MP4 limpio para sumarle un tema real en Instagram',
  },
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
];

export type ReelTransitionStyle = 'dynamic' | 'slide' | 'smooth';
export type ReelPace = 'fast' | 'normal' | 'slow';

const PACE_SECONDS_PER_SLIDE: Record<ReelPace, number> = {
  fast: 1.9,
  normal: 2.6,
  slow: 3.4,
};

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
]);

function buildKenBurnsExpr(slideIdx: number, totalFrames: number, style: ReelTransitionStyle): string {
  const frames = Math.max(2, totalFrames - 1);
  // Cover slide (0): energetic punch-in zoom on pre-composited 720x1280 canvas
  if (slideIdx === 0) {
    const endZ = style === 'dynamic' ? '1.10' : '1.06';
    const delta = style === 'dynamic' ? '0.10' : '0.06';
    return `zoompan=z='min(1.0+${delta}*(on/${frames}),${endZ})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x1280:fps=30`;
  }
  const pattern = slideIdx % 4;
  if (pattern === 1) {
    return `zoompan=z='1.06':x='(iw-iw/zoom)*(on/${frames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x1280:fps=30`;
  }
  if (pattern === 2) {
    return `zoompan=z='max(1.08-0.07*(on/${frames}),1.01)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x1280:fps=30`;
  }
  if (pattern === 3) {
    return `zoompan=z='1.06':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x1280:fps=30`;
  }
  return `zoompan=z='min(1.01+0.07*(on/${frames}),1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x1280:fps=30`;
}

function getSegmentFadeDurations(style: ReelTransitionStyle, perSlideSec: number): { inSec: number; outSec: number } {
  if (style === 'smooth') {
    const d = Math.min(0.4, Math.max(0.22, perSlideSec * 0.16));
    return { inSec: d, outSec: d };
  }
  if (style === 'slide') {
    const d = Math.min(0.22, Math.max(0.12, perSlideSec * 0.09));
    return { inSec: d, outSec: d };
  }
  // dynamic: punchy short transitions
  const d = Math.min(0.18, Math.max(0.1, perSlideSec * 0.08));
  return { inSec: d, outSec: d };
}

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
      'Falta configurar GEMINI_API_KEY en las variables de entorno del servidor (Render → Environment) para generar la voz argentina. Podés destildar la locución para generar el Reel sin voz.',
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
        'No se pudo autenticar la voz argentina. Revisá GEMINI_API_KEY en las variables de entorno del servidor (o destildá la locución).',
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
  customMusicDataUrl?: unknown;
  transitionStyle?: unknown;
  pace?: unknown;
  bearerToken?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface GenerateReelResult {
  ok: true;
  filename: string;
  durationSec: number;
  voiceUsed: 'gemini_tts' | 'custom_upload' | 'none';
  musicUsed: 'custom_upload' | 'built_in' | 'none';
  transitionStyle: ReelTransitionStyle;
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

  const transitionRaw = typeof input.transitionStyle === 'string' ? input.transitionStyle.trim() : 'dynamic';
  const transitionStyle: ReelTransitionStyle =
    transitionRaw === 'slide' || transitionRaw === 'smooth' ? transitionRaw : 'dynamic';

  const paceRaw = typeof input.pace === 'string' ? input.pace.trim() : 'normal';
  const pace: ReelPace = paceRaw === 'fast' || paceRaw === 'slow' ? paceRaw : 'normal';

  const hasCustomMusic =
    typeof input.customMusicDataUrl === 'string' && input.customMusicDataUrl.trim().length > 0;

  const trackIdRaw = typeof input.trackId === 'string' ? input.trackId.trim() : 'none';
  const trackId =
    trackIdRaw === 'none' || TRACK_FILE_ALLOWLIST.has(trackIdRaw) ? trackIdRaw : 'none';
  const builtInTrackPath = hasCustomMusic ? null : TRACK_FILE_ALLOWLIST.get(trackId) || null;
  if (builtInTrackPath && !fs.existsSync(builtInTrackPath)) {
    throw new InstagramHttpError('La pista seleccionada no está disponible.', 500);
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

    let musicPath: string | null = builtInTrackPath;
    let musicUsed: GenerateReelResult['musicUsed'] = builtInTrackPath ? 'built_in' : 'none';
    if (hasCustomMusic) {
      const customMusic = parseDataUrl(
        input.customMusicDataUrl,
        ALLOWED_AUDIO_MIMES,
        MAX_AUDIO_BYTES,
        'el archivo de música'
      );
      musicPath = path.join(REEL_DIR, `${jobId}-music${mimeToExt(customMusic.mime)}`);
      fs.writeFileSync(musicPath, customMusic.buffer);
      workFiles.push(musicPath);
      musicUsed = 'custom_upload';
    }

    let voicePath: string | null = null;
    let voiceUsed: GenerateReelResult['voiceUsed'] = 'none';

    if (hasCustomAudio) {
      const custom = parseDataUrl(
        input.customAudioDataUrl,
        ALLOWED_AUDIO_MIMES,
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
    const targetPerSlide = PACE_SECONDS_PER_SLIDE[pace];
    const targetVisualDuration =
      slideCount === 1
        ? Math.max(8, targetPerSlide * 3.5)
        : Math.min(56, Math.max(8, slideCount * targetPerSlide));

    const durationSec = Math.min(
      58,
      Math.max(
        voiceDuration > 0 ? Math.ceil((voiceDuration + 2.0) * 10) / 10 : 0,
        targetVisualDuration
      )
    );
    const perSlideSec = durationSec / slideCount;
    const fadeCfg = getSegmentFadeDurations(transitionStyle, perSlideSec);
    const fadeOutStart = Math.max(0.8, durationSec - 1.1).toFixed(2);
    const outFilename = `${jobId}.mp4`;
    const outPath = path.join(REEL_DIR, outFilename);

    // Stage A + B: process ONE slide at a time with -threads 1 so peak RAM stays well under
    // Render's 512MB limit (even on 12 slides), baking smooth transitions into each segment.
    const segmentPaths: string[] = [];
    for (let i = 0; i < slideCount; i++) {
      const clipDur = perSlideSec;
      const clipFrames = Math.max(30, Math.round(clipDur * 30));
      const kbFilter = buildKenBurnsExpr(i, clipFrames, transitionStyle);
      const fadeIn = i === 0 ? 0.3 : fadeCfg.inSec;
      const fadeOut = i === slideCount - 1 ? 0.45 : fadeCfg.outSec;
      const fadeOutSt = Math.max(0.2, clipDur - fadeOut).toFixed(2);

      const compPng = path.join(REEL_DIR, `${jobId}-comp-${i}.png`);
      workFiles.push(compPng);
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-threads',
          '1',
          '-i',
          flyerPaths[i],
          '-filter_complex',
          '[0:v]split=2[bg][fg];[bg]scale=180:320:force_original_aspect_ratio=increase,crop=180:320,boxblur=6:2,scale=720:1280,eq=brightness=-0.22:saturation=1.2[b];[fg]scale=648:810:force_original_aspect_ratio=decrease[f];[b][f]overlay=(W-w)/2:(H-h)/2',
          '-frames:v',
          '1',
          compPng,
        ],
        { timeout: 25000, maxBuffer: 2 * 1024 * 1024 }
      );

      const segMp4 = path.join(REEL_DIR, `${jobId}-seg-${i}.mp4`);
      workFiles.push(segMp4);
      segmentPaths.push(segMp4);
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-threads',
          '1',
          '-i',
          compPng,
          '-vf',
          `${kbFilter},fade=t=in:st=0:d=${fadeIn.toFixed(2)},fade=t=out:st=${fadeOutSt}:d=${fadeOut.toFixed(2)},setsar=1,format=yuv420p`,
          '-t',
          clipDur.toFixed(3),
          '-r',
          '30',
          '-video_track_timescale',
          '30000',
          '-c:v',
          'libx264',
          '-profile:v',
          'main',
          '-level',
          '3.1',
          '-preset',
          'ultrafast',
          '-crf',
          '23',
          '-g',
          '30',
          '-keyint_min',
          '30',
          '-sc_threshold',
          '0',
          '-an',
          segMp4,
        ],
        { timeout: 30000, maxBuffer: 2 * 1024 * 1024 }
      );

      // Release intermediate PNG immediately to keep disk/tmpfs usage minimal
      try {
        if (fs.existsSync(compPng)) fs.unlinkSync(compPng);
      } catch {
        // ignore
      }
    }

    // Stage C: concat demuxer with -c:v copy (~80MB RAM, <1s vs ~660MB OOM with 12-input xfade!)
    const concatListPath = path.join(REEL_DIR, `${jobId}-concat.txt`);
    workFiles.push(concatListPath);
    fs.writeFileSync(
      concatListPath,
      segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );

    const args: string[] = [
      '-y',
      '-threads',
      '1',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
    ];

    let musicInputIdx = -1;
    let voiceInputIdx = -1;
    let nextInputIdx = 1;

    if (musicPath) {
      musicInputIdx = nextInputIdx++;
      args.push('-stream_loop', '-1', '-t', durationSec.toFixed(2), '-i', musicPath);
    }
    if (voicePath) {
      voiceInputIdx = nextInputIdx++;
      args.push('-i', voicePath);
    }

    let audioFilter = '';
    if (musicInputIdx !== -1 && voiceInputIdx !== -1) {
      const voiceEnd = Math.max(1, voiceDuration + 0.5).toFixed(2);
      audioFilter = [
        `[${voiceInputIdx}:a]adelay=350|350,highpass=f=85,acompressor=threshold=-18dB:ratio=3:attack=10:release=140,volume=1.35,aresample=44100[vo]`,
        `[${musicInputIdx}:a]volume='if(between(t,0.3,${voiceEnd}),0.22,0.58)':eval=frame,afade=t=in:st=0:d=0.45,afade=t=out:st=${fadeOutStart}:d=1.0,aresample=44100[mus]`,
        `[mus][vo]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.95[aout]`,
      ].join(';');
    } else if (voiceInputIdx !== -1) {
      audioFilter = `[${voiceInputIdx}:a]adelay=350|350,highpass=f=85,acompressor=threshold=-18dB:ratio=3:attack=10:release=140,volume=1.35,afade=t=out:st=${fadeOutStart}:d=0.8,aresample=44100[aout]`;
    } else if (musicInputIdx !== -1) {
      audioFilter = `[${musicInputIdx}:a]volume=0.85,afade=t=in:st=0:d=0.45,afade=t=out:st=${fadeOutStart}:d=1.0,aresample=44100,alimiter=limit=0.96[aout]`;
    } else {
      // Clean silent track so Instagram Reels accepts the MP4 and lets you pick real music in-app
      audioFilter = `anullsrc=r=44100:cl=stereo,atrim=duration=${durationSec.toFixed(2)}[aout]`;
    }

    args.push(
      '-filter_complex',
      audioFilter,
      '-map',
      '0:v:0',
      '-map',
      '[aout]',
      '-t',
      durationSec.toFixed(2),
      '-c:v',
      'copy',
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

    await execFileAsync('ffmpeg', args, { timeout: 45000, maxBuffer: 4 * 1024 * 1024 });

    const outBuffer = fs.readFileSync(outPath);
    pruneOldReels();

    const publicBase = input.headers ? resolvePublicFlyerBaseUrl(input.headers) : null;
    const publicUrl = publicBase
      ? `${publicBase}/api/instagram/reel/${encodeURIComponent(outFilename)}`
      : undefined;

    const videoDataUrl =
      outBuffer.length <= 7.5 * 1024 * 1024
        ? `data:video/mp4;base64,${outBuffer.toString('base64')}`
        : undefined;

    return {
      ok: true,
      filename: outFilename,
      durationSec,
      voiceUsed,
      musicUsed,
      transitionStyle,
      trackId: hasCustomMusic ? 'custom_upload' : trackId,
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
