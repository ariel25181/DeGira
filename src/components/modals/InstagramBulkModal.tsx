import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Instagram,
  Send,
  Download,
  Copy,
  Check,
  FileSpreadsheet,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Square,
  CheckSquare,
  StopCircle,
} from 'lucide-react';
import type { EventProposal } from '../../types/index.ts';
import { useApp } from '../../context/AppContext.tsx';
import { ModalBackButton } from '../common/ModalBackButton.tsx';
import { formatDateBA } from '../../utils/bookingLogic.ts';
import {
  buildInstagramBulkCsv,
  buildInstagramBulkText,
  buildInstagramCaption,
  downloadDataUrl,
  downloadTextFile,
  INSTAGRAM_HANDLE,
  markInstagramEventPublished,
  readPublishedInstagramIds,
  renderInstagramFlyerDataUrl,
} from '../../utils/instagramShare.ts';

interface InstagramBulkModalProps {
  isOpen: boolean;
  events: EventProposal[];
  onClose: () => void;
}

interface InstagramStatusResponse {
  configured: boolean;
  handle: string;
  graphApiVersion: string;
  mode: 'live' | 'manual_ready';
}

interface BulkResultItem {
  id: string;
  title: string;
  ok: boolean;
  message: string;
}

const MAX_AUTO_BATCH = 25;

export const InstagramBulkModal: React.FC<InstagramBulkModalProps> = ({
  isOpen,
  events,
  onClose,
}) => {
  const { isAdminUser, getAuthIdToken } = useApp();
  const [status, setStatus] = useState<InstagramStatusResponse | null>(null);
  const [publishedIds, setPublishedIds] = useState<string[]>(() => readPublishedInstagramIds());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [runningMode, setRunningMode] = useState<'publish' | 'download' | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; currentTitle: string } | null>(null);
  const [results, setResults] = useState<BulkResultItem[]>([]);
  const [copiedAll, setCopiedAll] = useState(false);
  const [exportedCsv, setExportedCsv] = useState(false);
  const cancelRef = useRef(false);

  const publishedEvents = useMemo(
    () =>
      events
        .filter((ev) => ev.isPromoOnly === true && ev.status === 'publicada')
        .sort((a, b) => (a.date || '').localeCompare(b.date || '')),
    [events]
  );

  useEffect(() => {
    if (!isOpen) return;
    const saved = readPublishedInstagramIds();
    setPublishedIds(saved);
    setSelectedIds(
      publishedEvents.filter((ev) => !saved.includes(ev.id)).map((ev) => ev.id)
    );
    setResults([]);
    setProgress(null);
    setCopiedAll(false);
    setExportedCsv(false);
    cancelRef.current = false;

    let cancelled = false;
    fetch('/api/instagram/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.configured === 'boolean') {
          setStatus(data as InstagramStatusResponse);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus({
            configured: false,
            handle: INSTAGRAM_HANDLE,
            graphApiVersion: 'v21.0',
            mode: 'manual_ready',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, publishedEvents]);

  if (!isOpen) return null;

  const activeHandle = status?.handle || INSTAGRAM_HANDLE;
  const selectedEvents = publishedEvents.filter((ev) => selectedIds.includes(ev.id));

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectPendingOnly = () => {
    setSelectedIds(
      publishedEvents.filter((ev) => !publishedIds.includes(ev.id)).map((ev) => ev.id)
    );
  };

  const selectAll = () => {
    setSelectedIds(publishedEvents.map((ev) => ev.id));
  };

  const selectNone = () => {
    setSelectedIds([]);
  };

  const handleCopyAllTexts = async () => {
    if (selectedEvents.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildInstagramBulkText(selectedEvents));
      setCopiedAll(true);
      window.setTimeout(() => setCopiedAll(false), 2200);
    } catch {
      // clipboard blocked
    }
  };

  const handleExportCsv = () => {
    if (selectedEvents.length === 0) return;
    const csv = buildInstagramBulkCsv(selectedEvents);
    downloadTextFile(
      csv,
      `degira-instagram-${activeHandle}-${selectedEvents.length}-eventos.csv`,
      'text/csv;charset=utf-8;'
    );
    setExportedCsv(true);
    window.setTimeout(() => setExportedCsv(false), 2500);
  };

  const handleDownloadAllFlyers = async () => {
    if (selectedEvents.length === 0 || isRunning) return;
    cancelRef.current = false;
    setIsRunning(true);
    setRunningMode('download');
    setResults([]);
    const nextResults: BulkResultItem[] = [];

    for (let i = 0; i < selectedEvents.length; i += 1) {
      if (cancelRef.current) break;
      const ev = selectedEvents[i];
      setProgress({ done: i, total: selectedEvents.length, currentTitle: ev.title });
      try {
        const res = await renderInstagramFlyerDataUrl(ev);
        const slug = ev.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);
        const prefix = String(i + 1).padStart(2, '0');
        downloadDataUrl(res.dataUrl, `degira-${prefix}-${slug || 'evento'}-4x5.png`);
        nextResults.push({ id: ev.id, title: ev.title, ok: true, message: 'Flyer descargado' });
      } catch {
        nextResults.push({
          id: ev.id,
          title: ev.title,
          ok: false,
          message: 'No se pudo generar el flyer',
        });
      }
      setResults([...nextResults]);
      await new Promise((r) => window.setTimeout(r, 450));
    }

    setProgress({
      done: nextResults.length,
      total: selectedEvents.length,
      currentTitle: cancelRef.current ? 'Detenido' : 'Listo',
    });
    setIsRunning(false);
    setRunningMode(null);
  };

  const handleBulkAutoPublish = async () => {
    if (!status?.configured || !isAdminUser || selectedEvents.length === 0 || isRunning) return;
    cancelRef.current = false;
    setIsRunning(true);
    setRunningMode('publish');
    setResults([]);

    const idToken = await getAuthIdToken();
    if (!idToken) {
      setResults([
        {
          id: 'auth',
          title: 'Sesión de administrador',
          ok: false,
          message: 'Iniciá sesión con tu cuenta Google de administrador para publicar.',
        },
      ]);
      setIsRunning(false);
      setRunningMode(null);
      return;
    }

    const batch = selectedEvents.slice(0, MAX_AUTO_BATCH);
    const nextResults: BulkResultItem[] = [];

    for (let i = 0; i < batch.length; i += 1) {
      if (cancelRef.current) break;
      const ev = batch[i];
      setProgress({ done: i, total: batch.length, currentTitle: ev.title });
      try {
        const resp = await fetch('/api/instagram/publish', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'degira-instagram',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            imageUrl: ev.venuePhoto,
            caption: buildInstagramCaption(ev),
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };
        if (!resp.ok || !data.ok) {
          nextResults.push({
            id: ev.id,
            title: ev.title,
            ok: false,
            message: data.error || 'Error de Meta al publicar',
          });
          setResults([...nextResults]);
          if (resp.status === 429 || resp.status === 401 || resp.status === 403 || resp.status === 503) {
            break;
          }
        } else {
          const updated = markInstagramEventPublished(ev.id);
          setPublishedIds(updated);
          nextResults.push({
            id: ev.id,
            title: ev.title,
            ok: true,
            message: `Publicado en @${activeHandle}`,
          });
          setResults([...nextResults]);
        }
      } catch {
        nextResults.push({
          id: ev.id,
          title: ev.title,
          ok: false,
          message: 'Error de conexión con el servidor',
        });
        setResults([...nextResults]);
      }

      if (i < batch.length - 1 && !cancelRef.current) {
        await new Promise((r) => window.setTimeout(r, 2000));
      }
    }

    setProgress({
      done: nextResults.length,
      total: batch.length,
      currentTitle: cancelRef.current ? 'Detenido' : 'Finalizado',
    });
    setIsRunning(false);
    setRunningMode(null);
  };

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
      <div
        data-testid="instagram-bulk-modal"
        className="w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
      >
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-slate-950/75 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shrink-0">
          <div className="order-1 shrink-0">
            <ModalBackButton
              onClick={() => {
                cancelRef.current = true;
                onClose();
              }}
              ariaLabel="Volver"
              testId="instagram-bulk-back-btn"
            />
          </div>

          <span
            className={`order-2 sm:order-3 px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 ${
              status?.configured
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
            }`}
          >
            {status?.configured ? 'Meta conectado' : 'Pendiente Meta'}
          </span>

          <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
              <Instagram className="w-4 h-4 text-pink-400 shrink-0" />
              <span>Subida masiva · @{activeHandle}</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {selectedEvents.length} seleccionados de {publishedEvents.length} publicados ·{' '}
              {publishedIds.length} ya marcados como subidos
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {!status?.configured && (
            <div className="p-3 rounded-2xl bg-amber-950/35 border border-amber-500/35 text-xs text-amber-100 leading-relaxed flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <p>
                Todavía faltan <strong className="text-white">INSTAGRAM_BUSINESS_ACCOUNT_ID</strong> e{' '}
                <strong className="text-white">INSTAGRAM_ACCESS_TOKEN</strong> en el servidor, así que no puedo subir directo por vos todavía. Mientras tanto ya podés{' '}
                <strong className="text-white">exportar el CSV</strong>,{' '}
                <strong className="text-white">copiar todos los textos</strong> o{' '}
                <strong className="text-white">descargar todos los flyers 4:5</strong> en un click.
              </p>
            </div>
          )}

          {/* Action bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={selectedEvents.length === 0 || isRunning}
              onClick={handleExportCsv}
              data-testid="ig-bulk-export-csv-btn"
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              {exportedCsv ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-cyan-300" />
              )}
              <span>{exportedCsv ? 'CSV descargado' : 'Exportar cola CSV'}</span>
            </button>

            <button
              type="button"
              disabled={selectedEvents.length === 0 || isRunning}
              onClick={() => void handleCopyAllTexts()}
              data-testid="ig-bulk-copy-all-btn"
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              {copiedAll ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4 text-amber-300" />
              )}
              <span>{copiedAll ? 'Textos copiados' : 'Copiar todos los textos'}</span>
            </button>

            <button
              type="button"
              disabled={selectedEvents.length === 0 || isRunning}
              onClick={() => void handleDownloadAllFlyers()}
              data-testid="ig-bulk-download-flyers-btn"
              className="min-h-[42px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              {runningMode === 'download' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                Descargar flyers ({selectedEvents.length})
              </span>
            </button>

            <button
              type="button"
              disabled={
                !status?.configured ||
                !isAdminUser ||
                selectedEvents.length === 0 ||
                isRunning
              }
              onClick={() => void handleBulkAutoPublish()}
              data-testid="ig-bulk-autopublish-btn"
              className="min-h-[42px] px-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              {runningMode === 'publish' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                Publicar lote (máx. {Math.min(selectedEvents.length, MAX_AUTO_BATCH)})
              </span>
            </button>
          </div>

          {progress && (
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200 truncate">
                  {progress.done}/{progress.total} · {progress.currentTitle}
                </span>
                {isRunning && (
                  <button
                    type="button"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <StopCircle className="w-3.5 h-3.5" />
                    <span>Detener</span>
                  </button>
                )}
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-pink-500 to-amber-400 transition-all duration-300"
                  style={{
                    width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}

          {results.length > 0 && (
            <div className="max-h-36 overflow-y-auto space-y-1 p-2.5 rounded-2xl bg-slate-950 border border-slate-800">
              {results.map((r) => (
                <div
                  key={`${r.id}-${r.message}`}
                  className={`flex items-center gap-2 text-[11px] ${
                    r.ok ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {r.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate font-semibold">{r.title}</span>
                  <span className="ml-auto shrink-0 opacity-80">{r.message}</span>
                </div>
              ))}
            </div>
          )}

          {/* Selection toolbar */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={selectPendingOnly}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold"
            >
              Solo pendientes
            </button>
            <button
              type="button"
              onClick={selectAll}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-semibold"
            >
              Todos ({publishedEvents.length})
            </button>
            <button
              type="button"
              onClick={selectNone}
              className="px-2.5 py-1 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-400 text-[11px] font-semibold"
            >
              Ninguno
            </button>
          </div>

          {/* Events list */}
          <div className="space-y-1.5">
            {publishedEvents.map((ev) => {
              const checked = selectedIds.includes(ev.id);
              const alreadyPosted = publishedIds.includes(ev.id);
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => toggleId(ev.id)}
                  className={`w-full text-left flex items-center gap-3 p-2.5 rounded-2xl border transition-colors ${
                    checked
                      ? 'bg-pink-950/20 border-pink-500/40'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-pink-400 shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{ev.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {formatDateBA(ev.date)} · {ev.startTime} hs · {ev.venueName}
                    </p>
                  </div>
                  {alreadyPosted && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-bold shrink-0">
                      Subido
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
