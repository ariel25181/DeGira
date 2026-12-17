import React, { useState, useEffect } from 'react';
import {
  X,
  Bell,
  CheckCheck,
  Mail,
  ExternalLink,
  QrCode,
  Clock,
  Sparkles,
  ChevronRight,
  Send,
  User,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  EMAILS_UPDATED_EVENT,
  getSentEmails,
  retrySendEmail,
  SentEmailRecord,
} from '../../lib/emailService.ts';
import {
  isEmailVisibleToProfile,
  resolveActiveProfileIdentity,
} from '../../utils/notificationScoping.ts';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab?: (tab: string) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  isOpen,
  onClose,
  onNavigateToTab,
}) => {
  const {
    role,
    currentVenue,
    currentMusician,
    currentPublicUser,
    venues,
    publicUsers,
    notifications,
    markNotificationsAsRead,
    markSingleNotificationAsRead,
  } = useApp();

  const activeIdentity = resolveActiveProfileIdentity({
    role,
    currentVenue,
    currentMusician,
    currentPublicUser,
    venues,
    publicUsers,
  });

  const [activeSubTab, setActiveSubTab] = useState<'app' | 'emails'>('app');
  const [sentEmails, setSentEmails] = useState<SentEmailRecord[]>([]);
  const [selectedEmail, setSelectedEmail] = useState<SentEmailRecord | null>(null);

  const [retryingEmailId, setRetryingEmailId] = useState<string | null>(null);

  const loadScopedEmails = () =>
    getSentEmails().filter((email) => isEmailVisibleToProfile(email, activeIdentity));

  useEffect(() => {
    if (!isOpen) return;
    setSentEmails(loadScopedEmails());
    setSelectedEmail(null);
    const handleUpdated = () => {
      const next = loadScopedEmails();
      setSentEmails(next);
      setSelectedEmail((prev) => (prev ? next.find((e) => e.id === prev.id) || prev : null));
    };
    window.addEventListener(EMAILS_UPDATED_EVENT, handleUpdated);
    return () => window.removeEventListener(EMAILS_UPDATED_EVENT, handleUpdated);
  }, [isOpen, role, currentVenue?.id, currentMusician?.id, currentPublicUser?.id]);

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleNotificationClick = (item: (typeof notifications)[0]) => {
    markSingleNotificationAsRead(item.id);
    if (!onNavigateToTab) return;

    if (role === 'espectador') {
      if (item.type === 'review' || item.title.includes('⭐')) {
        onNavigateToTab('perfil');
      } else if (item.title.includes('Pago') || item.title.includes('Reserva') || item.title.includes('8 minutos')) {
        onNavigateToTab('perfil');
      } else {
        onNavigateToTab('cartelera');
      }
    } else if (role === 'musico') {
      if (item.type === 'application' || item.type === 'confirmed') {
        onNavigateToTab('acuerdos');
      } else if (item.type === 'review') {
        onNavigateToTab('perfil');
      } else {
        onNavigateToTab('convocatorias');
      }
    } else if (role === 'bar') {
      if (item.type === 'review') {
        onNavigateToTab('perfil');
      } else {
        onNavigateToTab('convocatorias');
      }
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 text-slate-100 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-900">
          <div className="flex items-center space-x-2.5">
            <div className="relative">
              <Bell className="w-5 h-5 text-amber-400" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </div>
            <div>
              <h3 className="font-bold text-white font-display text-sm">
                Centro de Novedades & Mensajes
              </h3>
              <p className="text-[11px] text-slate-400">
                Avisos en la app y despachos de correos electrónicos
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-1.5">
            {unreadCount > 0 && activeSubTab === 'app' && (
              <button
                onClick={markNotificationsAsRead}
                title="Marcar todas como leídas"
                className="text-xs text-slate-200 hover:bg-slate-700 font-semibold px-2.5 py-1.5 rounded-full bg-slate-800 border border-slate-700 transition-colors flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Leer todas</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="Cerrar panel de notificaciones"
              className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented Selector: In-App Notifications vs Sent Emails */}
        <div className="p-2.5 bg-slate-950/70 border-b border-slate-800 grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              setActiveSubTab('app');
              setSelectedEmail(null);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              activeSubTab === 'app'
                ? 'bg-amber-500 text-slate-950 border border-amber-500 shadow-sm'
                : 'text-slate-300 hover:text-white bg-slate-900 border border-slate-700'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>En la App</span>
            {unreadCount > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeSubTab === 'app'
                    ? 'bg-slate-950 text-amber-400'
                    : 'bg-amber-500 text-slate-950'
                }`}
              >
                {unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveSubTab('emails');
              setSentEmails(loadScopedEmails());
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              activeSubTab === 'emails'
                ? 'bg-amber-500 text-slate-950 border border-amber-500 shadow-sm'
                : 'text-slate-300 hover:text-white bg-slate-900 border border-slate-700'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Mis Emails</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeSubTab === 'emails'
                  ? 'bg-slate-950 text-amber-400'
                  : 'bg-slate-800 text-slate-300 border border-slate-700'
              }`}
            >
              {sentEmails.length}
            </span>
          </button>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-900">
          {activeSubTab === 'app' ? (
            notifications.length === 0 ? (
              <div className="text-center py-16 space-y-2">
                <Bell className="w-10 h-10 text-slate-700 mx-auto" />
                <p className="text-sm text-slate-300 font-medium">No tenés notificaciones pendientes</p>
                <p className="text-xs text-slate-500">
                  Las alertas de reservas, confirmaciones y avisos aparecerán aquí.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  onClick={() => handleNotificationClick(item)}
                  className={`p-3.5 rounded-2xl border text-xs cursor-pointer transition-all relative ${
                    item.read
                      ? 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                      : 'bg-slate-950 border-amber-500/40 text-slate-100 shadow-sm hover:border-amber-500'
                  }`}
                >
                  <div className="flex justify-between items-start mb-1.5">
                    <span className="font-bold text-white flex items-center space-x-1.5">
                      {!item.read ? (
                        <span className="w-2 h-2 rounded-full bg-amber-400 inline-block shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-slate-700 inline-block shrink-0" />
                      )}
                      <span className={item.read ? 'text-slate-300 font-semibold' : 'text-white font-bold'}>
                        {item.title}
                      </span>
                    </span>
                    <span className="text-[10px] text-slate-500 shrink-0 font-medium ml-2">
                      {item.timestamp}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed text-xs">{item.message}</p>

                  <div className="mt-2.5 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="text-slate-400 text-[10px]">
                      {item.read ? 'Leída' : 'Tocar para ver y marcar leída'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              ))
            )
          ) : (
            /* Emails Sent Tab (Outbox Audit) */
            sentEmails.length === 0 ? (
              <div className="text-center py-16 space-y-2">
                <Mail className="w-10 h-10 text-slate-700 mx-auto" />
                <p className="text-sm text-slate-300 font-medium">No hay emails despachados aún</p>
                <p className="text-xs text-slate-500">
                  Cada acción clave genera un email (Pase QR, aviso al anfitrión, feedback 360°, etc.).
                </p>
              </div>
            ) : selectedEmail ? (
              /* Single Email Detail View */
              <div className="space-y-3 bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                <button
                  onClick={() => setSelectedEmail(null)}
                  className="text-xs text-amber-400 hover:underline flex items-center gap-1 font-semibold mb-2"
                >
                  ← Volver a la lista de emails
                </button>

                <div className="space-y-1 pb-3 border-b border-slate-800 text-xs">
                  <div className="flex justify-between items-center text-slate-400">
                    <span>Para: <strong className="text-white">{selectedEmail.to}</strong></span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(selectedEmail.sentAt).toLocaleTimeString('es-AR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-white">{selectedEmail.subject}</div>
                  {selectedEmail.deliveryStatus && (
                    <div className="pt-1.5 flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-semibold ${
                          selectedEmail.deliveryStatus === 'sent'
                            ? 'text-emerald-400'
                            : selectedEmail.deliveryStatus === 'failed'
                            ? 'text-rose-400'
                            : selectedEmail.deliveryStatus === 'auth_required'
                            ? 'text-amber-300'
                            : 'text-slate-400'
                        }`}
                      >
                        {selectedEmail.deliveryStatus === 'sent'
                          ? 'Entregado por servidor de correo'
                          : selectedEmail.deliveryStatus === 'pending'
                          ? 'Enviando por correo…'
                          : selectedEmail.deliveryStatus === 'failed'
                          ? selectedEmail.deliveryError || 'No se pudo enviar por correo'
                          : selectedEmail.deliveryStatus === 'auth_required'
                          ? 'Guardado localmente · Conectá Google para enviar por correo'
                          : selectedEmail.deliveryStatus === 'skipped_demo'
                          ? 'Cuenta de prueba interna (bandeja local)'
                          : 'Guardado en bandeja local'}
                      </span>
                      {(selectedEmail.deliveryStatus === 'failed' ||
                        selectedEmail.deliveryStatus === 'auth_required') && (
                        <button
                          type="button"
                          disabled={retryingEmailId === selectedEmail.id}
                          onClick={async () => {
                            setRetryingEmailId(selectedEmail.id);
                            await retrySendEmail(selectedEmail.id);
                            setRetryingEmailId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[10px] disabled:opacity-50"
                        >
                          <Send className="w-3 h-3" />
                          {retryingEmailId === selectedEmail.id ? 'Reintentando…' : 'Reintentar envío'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="bg-slate-900 p-3 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {selectedEmail.bodyText}
                </div>

                {selectedEmail.qrCodeUrl && (
                  <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-center space-y-2">
                    <span className="text-[11px] font-bold text-white block">
                      🎟️ Pase QR Adjunto en el Correo:
                    </span>
                    <img
                      src={selectedEmail.qrCodeUrl}
                      alt="Código QR de Acceso"
                      className="w-32 h-32 mx-auto rounded-lg bg-white p-2 border border-slate-700"
                    />
                  </div>
                )}
              </div>
            ) : (
              /* Emails List */
              sentEmails.map((email) => {
                const isSentByMe = Boolean(
                  email.senderRole &&
                    email.senderRole === activeIdentity.role &&
                    (!email.senderEntityId || !activeIdentity.entityId || email.senderEntityId === activeIdentity.entityId)
                );
                return (
                <div
                  key={email.id}
                  onClick={() => setSelectedEmail(email)}
                  className="p-3.5 rounded-2xl border border-slate-800 bg-slate-950/70 hover:bg-slate-800/80 hover:border-amber-500/40 text-xs cursor-pointer transition-all space-y-1.5"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                          isSentByMe
                            ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}
                      >
                        {isSentByMe ? 'Enviado' : 'Recibido'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-900 text-slate-200 border border-slate-700 truncate">
                        {isSentByMe ? `Para: ${email.to}` : email.to}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {new Date(email.sentAt).toLocaleTimeString('es-AR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="font-bold text-white text-xs truncate">{email.subject}</p>
                  <p className="text-slate-400 text-[11px] line-clamp-2 leading-relaxed">
                    {email.bodyText}
                  </p>
                  <div className="pt-1 flex items-center justify-between text-[10px] text-slate-400 gap-2">
                    <span className="truncate">
                      {email.qrCodeUrl ? '🎟️ Incluye Pase QR' : '✉️ Notificación'}
                      {email.deliveryStatus === 'sent'
                        ? ' · Enviado por mail'
                        : email.deliveryStatus === 'failed'
                        ? ' · Error de envío'
                        : email.deliveryStatus === 'auth_required'
                        ? ' · Requiere Google'
                        : ''}
                    </span>
                    <span className="text-amber-400 flex items-center gap-0.5 font-semibold shrink-0">
                      Ver correo completo →
                    </span>
                  </div>
                </div>
                );
              })
            )
          )}
        </div>
      </div>
    </div>
  );
};
