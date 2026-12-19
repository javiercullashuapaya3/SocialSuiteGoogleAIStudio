import React, { useState, useEffect } from 'react';
import { MetaPost, MetaComment, MetaPageInfo, MetaPostCommentDistribution } from '../types';
import {
  fetchPostComments,
  fetchPostDistribution,
  addTestComment,
  analyze_single_post_comments_ai,
  resolveCommentAuthorName,
  isGenericPlaceholderName,
} from '../services/metaSyncService';
import {
  getPostClassification,
  buildAggregatedDistribution,
  SENTIMENT_ORDER,
  INTEREST_ORDER,
  PRIORITY_ORDER,
  normalizeDimensionName,
  normalizeCategoryLabel,
} from '../utils/postClassification';
import {
  X,
  MessageSquare,
  CornerDownRight,
  ExternalLink,
  Calendar,
  Clock,
  Send,
  User,
  RefreshCw,
  Facebook,
  Info,
  UserCheck,
  ThumbsUp,
  Copy,
  Check,
  Sparkles,
  TrendingUp,
  AlertTriangle,
  Database,
  BadgeCheck,
  Megaphone,
  FileText,
  Table2,
  ListTree,
  Building2,
} from 'lucide-react';

interface PostDetailModalProps {
  post: MetaPost | null;
  clientId: number;
  onClose: () => void;
  onSyncPostComments?: (post: MetaPost) => Promise<void>;
  onAnalyzePostAi?: (post: MetaPost) => Promise<void>;
  onPostUpdated?: () => Promise<void>;
  onRefreshPostDb?: (post: MetaPost) => Promise<void> | void;
  isRefreshingDb?: boolean;
  pageInfo?: MetaPageInfo | null;
  companyName?: string;
}

// Funciones helper para renderizar los 3 niveles obligatorios de IA en MAYÚSCULAS
const renderSentimentBadge = (level?: string | null) => {
  const l = String(level || '').trim().toLowerCase();
  if (!level || l === 'pending' || l === 'pendiente') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200 uppercase">
        SENTIMIENTO: PENDIENTE
      </span>
    );
  }
  if (l.includes('muy pos')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 uppercase">
        MUY POSITIVO
      </span>
    );
  }
  if (l.includes('pos')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase">
        POSITIVO
      </span>
    );
  }
  if (l.includes('muy neg')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-900 border border-rose-300 uppercase">
        MUY NEGATIVO
      </span>
    );
  }
  if (l.includes('neg')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 uppercase">
        NEGATIVO
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-[#1E293B] border border-slate-200 uppercase">
      NEUTRO
    </span>
  );
};

const renderInterestBadge = (level?: string | null) => {
  const l = String(level || '').trim().toLowerCase();
  if (!level || l === 'pending' || l === 'pendiente') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200 uppercase">
        INTERÉS: PENDIENTE
      </span>
    );
  }
  if (l.includes('muy alt')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0B0F19] text-[#21B6EA] border border-[#0B0F19] uppercase">
        <Sparkles className="w-2.5 h-2.5 text-[#21B6EA]" /> INTERÉS: MUY ALTO
      </span>
    );
  }
  if (l.includes('alt')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#E8F8FE] text-[#0369A1] border border-[#21B6EA]/40 uppercase">
        <Sparkles className="w-2.5 h-2.5 text-[#0369A1]" /> INTERÉS: ALTO
      </span>
    );
  }
  if (l.includes('med')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 uppercase">
        INTERÉS: MEDIO
      </span>
    );
  }
  if (l.includes('muy baj') || l.includes('ningun') || l.includes('none')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-normal bg-slate-100 text-slate-600 border border-slate-200 uppercase">
        INTERÉS: MUY BAJO
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200 uppercase">
      INTERÉS: BAJO
    </span>
  );
};

const renderPriorityBadge = (level?: string | null) => {
  const l = String(level || '').trim().toLowerCase();
  if (!level || l === 'pending' || l === 'pendiente') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200 uppercase">
        PRIORIDAD: PENDIENTE
      </span>
    );
  }
  if (l.includes('muy alt') || l.includes('urgent')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-200 text-rose-950 border border-rose-400 uppercase">
        PRIORIDAD: MUY ALTA
      </span>
    );
  }
  if (l.includes('alt')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300 uppercase">
        PRIORIDAD: ALTA
      </span>
    );
  }
  if (l.includes('med')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 uppercase">
        PRIORIDAD: MEDIA
      </span>
    );
  }
  if (l.includes('muy baj')) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-normal bg-slate-100 text-slate-600 border border-slate-200 uppercase">
        PRIORIDAD: MUY BAJA
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-normal bg-slate-100 text-slate-600 border border-slate-200 uppercase">
      PRIORIDAD: BAJA
    </span>
  );
};

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  clientId,
  onClose,
  onSyncPostComments,
  onAnalyzePostAi,
  onPostUpdated,
  onRefreshPostDb,
  isRefreshingDb = false,
  pageInfo,
  companyName,
}) => {
  const [comments, setComments] = useState<MetaComment[]>([]);
  const [distributionRows, setDistributionRows] = useState<MetaPostCommentDistribution[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [commentsViewMode, setCommentsViewMode] = useState<'threads' | 'table'>('threads');
  const [newCommentText, setNewCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<MetaComment | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSyncingPost, setIsSyncingPost] = useState(false);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<{ message: string; type: 'success' | 'warn' | 'error' } | null>(null);

  // Expanded person details map
  const [expandedAuthorCommentId, setExpandedAuthorCommentId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const effectiveClientId = post?.client_id ? Number(post.client_id) : clientId;

  useEffect(() => {
    if (!post) return;
    setDistributionRows(post.distribution_rows || []);
    loadCommentsAndDistribution();
  }, [post]);

  const loadCommentsAndDistribution = async () => {
    if (!post?.id) return;
    setIsLoading(true);
    try {
      const [commentsData, distData] = await Promise.all([
        fetchPostComments(effectiveClientId, post.id),
        fetchPostDistribution(effectiveClientId, post.id),
      ]);
      setComments(commentsData);
      setDistributionRows(distData.length > 0 ? distData : post.distribution_rows || []);
    } catch (err) {
      console.error('Error cargando comentarios y distribución:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadComments = loadCommentsAndDistribution;

  const handleCopy = (text: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim() || !post?.id) return;

    setIsSubmitting(true);
    try {
      await addTestComment(
        effectiveClientId,
        post.id,
        newCommentText.trim(),
        'Respuesta de Administrador',
        replyingTo ? replyingTo.meta_comment_id : null
      );
      setNewCommentText('');
      setReplyingTo(null);
      await loadCommentsAndDistribution();
    } catch (err) {
      console.error('Error agregando comentario:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualPostSync = async () => {
    if (!post || !onSyncPostComments) return;
    setIsSyncingPost(true);
    try {
      await onSyncPostComments(post);
      await loadComments();
    } finally {
      setIsSyncingPost(false);
    }
  };

  const handleAnalyzeThisPostAi = async () => {
    if (!post) return;
    setIsAnalyzingAi(true);
    setAiFeedback(null);
    try {
      if (onAnalyzePostAi) {
        await onAnalyzePostAi(post);
      } else {
        const targetId = post.id || post.meta_post_id;
        const res = await analyze_single_post_comments_ai(effectiveClientId, targetId, undefined, false);
        if (res.reason) {
          setAiFeedback({ message: res.reason, type: 'warn' });
        } else if (res.analyzed === 0) {
          setAiFeedback({
            message: `Todos los comentarios (${res.skipped}) ya están analizados y sin cambios recientes. No se requirió nuevo consumo de IA.`,
            type: 'info' as any,
          });
        } else {
          setAiFeedback({
            message: `¡Análisis completado! Se procesaron ${res.analyzed} comentarios nuevos/modificados con IA (${res.skipped} sin cambios omitidos).`,
            type: 'success',
          });
        }
      }
      await loadComments();
      if (onPostUpdated) {
        await onPostUpdated();
      }
    } catch (err: any) {
      setAiFeedback({
        message: `Error al analizar: ${err.message || err}`,
        type: 'error',
      });
    } finally {
      setIsAnalyzingAi(false);
      setTimeout(() => setAiFeedback(null), 6000);
    }
  };

  if (!post) return null;

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      return new Intl.DateTimeFormat('es-ES', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(d);
    } catch {
      return dateStr;
    }
  };

  const formatFullDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return 'N/A';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('es-ES', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const getRelativeTime = (dateStr: string | null | undefined) => {
    if (!dateStr) return '';
    try {
      const diff = Date.now() - new Date(dateStr).getTime();
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return 'hace un momento';
      if (mins < 60) return `hace ${mins} min`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `hace ${hours} h`;
      const days = Math.floor(hours / 24);
      return `hace ${days} d`;
    } catch {
      return '';
    }
  };

  const classification = getPostClassification(post);
  const isAd = classification.kind === 'ad';
  const isPromoted = classification.isPromoted;

  // Flatten all comments + replies for the flat table view
  const flatComments: MetaComment[] = [];
  comments.forEach((c) => {
    flatComments.push(c);
    if (c.replies && c.replies.length > 0) {
      c.replies.forEach((r) => flatComments.push(r));
    }
  });

  // Compute percentage breakdown from meta_post_comment_distribution (falling back to detailed_distribution)
  const postWithLoadedDist: MetaPost = {
    ...post,
    distribution_rows: distributionRows,
  };
  const aggDist = buildAggregatedDistribution([postWithLoadedDist]);

  const getRelationalPct = (dim: 'SENTIMIENTO' | 'INTERES' | 'PRIORIDAD', cat: string, fallbackPct: number): number => {
    const match = distributionRows.find(
      (r) =>
        normalizeDimensionName(r.dimension) === dim &&
        normalizeCategoryLabel(dim, r.category) === cat
    );
    if (match && match.percentage !== undefined && match.percentage !== null && !isNaN(Number(match.percentage))) {
      return Number(match.percentage);
    }
    return fallbackPct;
  };

  const latestDistUpdatedAt = distributionRows.reduce<string | null>((latest, r) => {
    if (!r.analysis_updated_at) return latest;
    if (!latest || new Date(r.analysis_updated_at) > new Date(latest)) return r.analysis_updated_at;
    return latest;
  }, post.analysis_updated_at || null);

  return (
    <div className="fixed inset-0 z-50 bg-[#0B0F19]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div
        id="post-detail-modal"
        className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh] animate-in fade-in-50 zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-[#F4F8FB]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#21B6EA]"></span>
            <h3 className="font-bold text-[#0B0F19] text-base tracking-tight">
              {isAd ? 'Detalle de Anuncio Meta' : 'Detalle de Publicación Meta'}
            </h3>
            {isAd ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0B0F19] text-[#21B6EA] uppercase tracking-wider">
                <Megaphone className="w-3 h-3" />
                Anuncio
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 uppercase tracking-wider">
                <FileText className="w-3 h-3" />
                Post
              </span>
            )}
            {isPromoted && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 uppercase tracking-wider">
                <TrendingUp className="w-3 h-3" />
                Promocionado
              </span>
            )}
            <span className="text-xs text-slate-500 font-mono tabular-nums">ID: {post.meta_post_id}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleAnalyzeThisPostAi}
              disabled={isAnalyzingAi}
              className="px-2.5 py-1.5 text-xs font-bold text-[#0B0F19] bg-[#21B6EA] hover:bg-[#14A3D6] rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              title="Analizar comentarios de este post con IA"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isAnalyzingAi ? 'animate-spin' : ''}`} />
              <span>{isAnalyzingAi ? 'Analizando con IA...' : 'Analizar Post con IA'}</span>
            </button>

            {onRefreshPostDb && (
              <button
                onClick={async () => {
                  if (post && onRefreshPostDb) {
                    await onRefreshPostDb(post);
                    await loadComments();
                  }
                }}
                disabled={isRefreshingDb}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#1E293B] bg-white hover:bg-[#E8F8FE] rounded-lg border border-slate-200 hover:border-[#21B6EA] flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Recargar este post y sus comentarios directamente de la Base de Datos (PostgreSQL/Supabase)"
              >
                <Database className={`w-3.5 h-3.5 text-[#0369A1] ${isRefreshingDb ? 'animate-spin' : ''}`} />
                <span>{isRefreshingDb ? 'Leyendo BD...' : 'Refrescar BD'}</span>
              </button>
            )}

            {onSyncPostComments && (
              <button
                onClick={handleManualPostSync}
                disabled={isSyncingPost}
                className="px-2.5 py-1.5 text-xs font-semibold text-[#1E293B] bg-white hover:bg-[#E8F8FE] rounded-lg border border-slate-200 hover:border-[#21B6EA] flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Sincronizar comentarios delta de este post"
              >
                <RefreshCw className={`w-3 h-3 text-[#0369A1] ${isSyncingPost ? 'animate-spin' : ''}`} />
                <span>Actualizar Comentarios</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-[#0B0F19] hover:bg-slate-200/60 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1">
          {aiFeedback && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center justify-between gap-2 border ${
                aiFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : aiFeedback.type === 'warn'
                  ? 'bg-amber-50 text-amber-900 border-amber-200'
                  : 'bg-rose-50 text-rose-900 border-rose-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 shrink-0 text-[#0369A1]" />
                <span>{aiFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setAiFeedback(null)}
                className="text-slate-400 hover:text-[#0B0F19] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* Post Message & Details */}
          <div className="p-4 sm:p-5 rounded-xl bg-[#F4F8FB] border border-slate-200 space-y-3.5">
            {/* Cabecera del Autor de la Publicación (Página de Facebook / Empresa) */}
            {(() => {
              const rawAuthor = post.raw_data?.from?.name;
              const postAuthorName =
                (rawAuthor && !isGenericPlaceholderName(rawAuthor) && rawAuthor) ||
                (pageInfo?.name && !isGenericPlaceholderName(pageInfo.name) && pageInfo.name) ||
                (companyName && !isGenericPlaceholderName(companyName) && companyName) ||
                'ELITEC';

              const postAuthorAvatar =
                post.raw_data?.from?.picture?.data?.url ||
                pageInfo?.picture ||
                (companyName?.toLowerCase().includes('elitec') ? '/elitec_logo.png' : undefined);

              return (
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 gap-3">
                  <div className="flex items-center gap-3">
                    {postAuthorAvatar ? (
                      <img
                        src={postAuthorAvatar}
                        alt={postAuthorName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-300 shadow-2xs shrink-0"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = 'none';
                        }}
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#0B0F19] text-[#21B6EA] font-bold text-sm flex items-center justify-center shadow-2xs shrink-0">
                        {postAuthorName.charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-[#0B0F19] text-sm">
                          {postAuthorName}
                        </span>
                        {(pageInfo?.verification_status === 'blue_verified' || pageInfo?.verification_status === 'verified') && (
                          <span title="Página Verificada">
                            <BadgeCheck className="w-4 h-4 text-[#0369A1] shrink-0" />
                          </span>
                        )}
                        {pageInfo?.username && (
                          <span className="text-xs text-slate-500 font-normal">@{pageInfo.username}</span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-0.5">
                        <span className="inline-flex items-center gap-1 text-[#0369A1] bg-[#E8F8FE] px-1.5 py-0.5 rounded font-semibold border border-[#21B6EA]/30">
                          <Facebook className="w-2.5 h-2.5 text-[#0369A1]" />
                          {isAd ? (isPromoted ? 'Anuncio promocionado' : 'Anuncio pagado') : 'Publicación orgánica'}
                        </span>
                        <span className="font-mono text-[10px] text-slate-600 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                          source_type: {classification.sourceType}
                        </span>
                        {post.company_name && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E293B] bg-white px-1.5 py-0.5 rounded border border-slate-200">
                            <Building2 className="w-2.5 h-2.5 text-[#0369A1]" />
                            {post.company_name} (ID {post.client_id})
                          </span>
                        )}
                        <span>·</span>
                        <span className="font-mono tabular-nums">{formatDate(post.created_time)}</span>
                      </div>
                    </div>
                  </div>

                  {post.permalink_url && (
                    <a
                      href={post.permalink_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 text-xs font-bold text-[#0369A1] bg-white hover:bg-[#E8F8FE] rounded-lg border border-slate-200 hover:border-[#21B6EA] flex items-center gap-1.5 transition-colors shadow-2xs shrink-0"
                      title="Abrir publicación en Facebook"
                    >
                      <span className="hidden sm:inline">Ver en Facebook</span>
                      <ExternalLink className="w-3.5 h-3.5 text-[#0369A1]" />
                    </a>
                  )}
                </div>
              );
            })()}

            <p className="text-[#0B0F19] text-sm sm:text-base leading-relaxed whitespace-pre-line font-normal">
              {post.message || <span className="italic text-slate-400">Sin texto descriptivo</span>}
            </p>

            <div className="flex flex-wrap items-center gap-y-2 gap-x-4 text-xs text-slate-500 pt-3 border-t border-slate-200 font-mono tabular-nums">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Creado: {formatDate(post.created_time)}
              </span>
              {post.updated_time && (
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  Actualizado: {formatDate(post.updated_time)}
                </span>
              )}
              {post.last_comment_sync_at && (
                <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                  <RefreshCw className="w-3 h-3" />
                  Última sinc.: {formatDate(post.last_comment_sync_at)}
                </span>
              )}
              {isAd && classification.adId && (
                <span className="flex items-center gap-1 text-[#0369A1] font-semibold">
                  <Megaphone className="w-3 h-3" />
                  _ad_id: {classification.adId}
                </span>
              )}
              {isAd && classification.effectiveStoryId && (
                <span className="flex items-center gap-1 text-[#1E293B]">
                  _effective_object_story_id: {classification.effectiveStoryId}
                </span>
              )}
              {isAd && (classification.adsCount || 0) > 0 && (
                <span className="flex items-center gap-1 text-amber-800 font-semibold">
                  _ads: {classification.adsCount}
                </span>
              )}
            </div>
          </div>

          {/* Desglose Porcentual Relacional de meta_post_comment_distribution */}
          <div className="p-4 bg-[#E8F8FE]/55 rounded-xl border border-[#21B6EA]/35 text-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#21B6EA]/25 pb-2">
              <div className="flex items-center gap-1.5 font-bold text-[#0B0F19]">
                <Sparkles className="w-4 h-4 text-[#0369A1]" />
                <span>Desglose Porcentual (meta_post_comment_distribution)</span>
                <span className="text-[10px] font-semibold text-[#0369A1] bg-white px-2 py-0.5 rounded border border-[#21B6EA]/30">
                  {aggDist.source === 'relational'
                    ? `${distributionRows.length} filas BD`
                    : aggDist.source === 'computed'
                    ? 'Calculado desde comentarios'
                    : 'Sin distribución aún'}
                </span>
              </div>
              {latestDistUpdatedAt && (
                <span className="text-[10px] text-[#0369A1] font-semibold font-mono tabular-nums">
                  analysis_updated_at: {formatDate(latestDistUpdatedAt)}
                </span>
              )}
            </div>

            {aggDist.source === 'none' ? (
              <p className="text-[11px] text-slate-600">
                Aún no hay registros en <code className="font-mono">meta_post_comment_distribution</code> para esta publicación. Ejecuta &ldquo;Analizar Post con IA&rdquo; o refresca desde BD.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    key: 'SENTIMIENTO' as const,
                    title: 'SENTIMIENTO',
                    total: aggDist.totals.SENTIMIENTO,
                    order: SENTIMENT_ORDER,
                    colors: {
                      'MUY NEGATIVO': 'bg-rose-700',
                      NEGATIVO: 'bg-rose-500',
                      NEUTRO: 'bg-slate-400',
                      POSITIVO: 'bg-emerald-500',
                      'MUY POSITIVO': 'bg-emerald-700',
                    } as Record<string, string>,
                  },
                  {
                    key: 'INTERES' as const,
                    title: 'INTERES',
                    total: aggDist.totals.INTERES,
                    order: INTEREST_ORDER,
                    colors: {
                      'MUY BAJO': 'bg-slate-400',
                      BAJO: 'bg-sky-300',
                      MEDIO: 'bg-[#21B6EA]',
                      ALTO: 'bg-[#1E293B]',
                      'MUY ALTO': 'bg-[#0B0F19]',
                    } as Record<string, string>,
                  },
                  {
                    key: 'PRIORIDAD' as const,
                    title: 'PRIORIDAD',
                    total: aggDist.totals.PRIORIDAD,
                    order: PRIORITY_ORDER,
                    colors: {
                      'MUY BAJA': 'bg-slate-400',
                      BAJA: 'bg-emerald-500',
                      MEDIA: 'bg-amber-500',
                      ALTA: 'bg-orange-500',
                      'MUY ALTA': 'bg-rose-600',
                    } as Record<string, string>,
                  },
                ].map((dim) => (
                  <div key={dim.key} className="bg-white p-3 rounded-lg border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-1.5">
                      <span className="text-[10px] uppercase font-bold text-[#0B0F19] tracking-wider">
                        {dim.title}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-500 font-semibold">
                        n={dim.total}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {aggDist[dim.key].map((bucket) => {
                        const pct = getRelationalPct(dim.key, bucket.category, bucket.percentage);
                        const barColor = dim.colors[bucket.category] || 'bg-[#21B6EA]';
                        return (
                          <div key={bucket.category} className="space-y-0.5">
                            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums">
                              <span className="font-semibold text-[#1E293B]">{bucket.category}</span>
                              <span className="text-slate-600">
                                <strong className="text-[#0B0F19]">{bucket.count}</strong> · {pct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                                className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Comments Section */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-bold text-[#0B0F19] flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#0369A1]" />
                  Comentarios de <code className="font-mono text-xs text-[#0369A1]">meta_comments</code> (
                  <span className="font-mono tabular-nums">{flatComments.length}</span>)
                </h4>
                <span className="text-[11px] text-slate-500">
                  Incluye sentiment_level, interest_level, priority_level y analysis_updated_at
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="flex items-center bg-[#F4F8FB] border border-slate-200 p-0.5 rounded-lg text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setCommentsViewMode('threads')}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                      commentsViewMode === 'threads'
                        ? 'bg-white text-[#0B0F19] shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-[#0B0F19]'
                    }`}
                  >
                    <ListTree className="w-3 h-3" />
                    <span>Hilos</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCommentsViewMode('table')}
                    className={`px-2 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors ${
                      commentsViewMode === 'table'
                        ? 'bg-white text-[#0B0F19] shadow-2xs font-bold'
                        : 'text-slate-600 hover:text-[#0B0F19]'
                    }`}
                  >
                    <Table2 className="w-3 h-3" />
                    <span>Tabla</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAnalyzeThisPostAi}
                  disabled={isAnalyzingAi || comments.length === 0}
                  className="px-2.5 py-1.5 text-xs font-bold text-[#0B0F19] bg-[#E8F8FE] hover:bg-[#21B6EA]/25 disabled:opacity-50 rounded-lg border border-[#21B6EA]/40 flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Analizar estos comentarios con IA"
                >
                  <Sparkles className={`w-3.5 h-3.5 text-[#0369A1] ${isAnalyzingAi ? 'animate-spin' : ''}`} />
                  <span>{isAnalyzingAi ? 'Analizando...' : 'Analizar con IA'}</span>
                </button>
              </div>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#21B6EA]" />
                Cargando comentarios y distribución...
              </div>
            ) : comments.length === 0 ? (
              <div className="py-8 text-center bg-[#F4F8FB] rounded-xl border border-dashed border-slate-300">
                <p className="text-xs text-slate-600 font-medium">Aún no hay comentarios sincronizados para esta publicación.</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Usa el formulario inferior para agregar un comentario o haz clic en &ldquo;Actualizar Comentarios&rdquo;.
                </p>
              </div>
            ) : commentsViewMode === 'table' ? (
              <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F4F8FB] border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                      <th className="py-2.5 px-3">Autor / Fecha</th>
                      <th className="py-2.5 px-3">Comentario</th>
                      <th className="py-2.5 px-3">sentiment_level</th>
                      <th className="py-2.5 px-3">interest_level</th>
                      <th className="py-2.5 px-3">priority_level</th>
                      <th className="py-2.5 px-3">analysis_updated_at</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {flatComments.map((c) => (
                      <tr key={c.meta_comment_id} className="hover:bg-[#F4F8FB]/60 transition-colors align-top">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-[#0B0F19]">{resolveCommentAuthorName(c)}</div>
                          <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                            {formatDate(c.created_time)}
                          </div>
                          {c.meta_parent_comment_id && (
                            <span className="text-[9px] text-[#0369A1] font-semibold">↳ Respuesta</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-[#1E293B] max-w-xs break-words leading-relaxed">
                          {c.message || <span className="italic text-slate-400">Sin texto</span>}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{renderSentimentBadge(c.sentiment_level)}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{renderInterestBadge(c.interest_level)}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap">{renderPriorityBadge(c.priority_level)}</td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[10px] text-slate-600 tabular-nums">
                          {c.analysis_updated_at ? formatDate(c.analysis_updated_at) : 'Pendiente'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="space-y-3">
                {comments.map((comment) => {
                  const isExpanded = expandedAuthorCommentId === comment.meta_comment_id;
                  const authorName = resolveCommentAuthorName(comment);
                  const profileUrl = comment.raw_data?.from?.link || (comment.author_id ? `https://www.facebook.com/${comment.author_id}` : null);
                  const avatarUrl = comment.raw_data?.from?.picture?.data?.url;
                  const likeCount = comment.raw_data?.like_count || 0;

                  return (
                    <div
                      key={comment.meta_comment_id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-white hover:border-[#21B6EA]/60 transition-colors"
                    >
                      {/* Cabecera del Autor con Avatar y Botones de Detalle */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          {avatarUrl ? (
                            <img
                              src={avatarUrl}
                              alt={authorName}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#0B0F19] text-[#21B6EA] font-bold text-xs flex items-center justify-center shadow-2xs shrink-0 mt-0.5">
                              {authorName.charAt(0).toUpperCase()}
                            </div>
                          )}

                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[#0B0F19]">
                                {authorName}
                              </span>

                              {/* Botón interactivo para ver detalles completos de la persona */}
                              <button
                                type="button"
                                onClick={() => setExpandedAuthorCommentId(isExpanded ? null : comment.meta_comment_id)}
                                className={`px-2 py-0.5 text-[10px] font-bold rounded-md border transition-colors flex items-center gap-1 cursor-pointer ${
                                  isExpanded
                                    ? 'bg-[#0B0F19] text-[#21B6EA] border-[#0B0F19]'
                                    : 'bg-[#F4F8FB] hover:bg-[#E8F8FE] text-[#1E293B] border-slate-200 hover:border-[#21B6EA]'
                                }`}
                                title="Ver detalles de la persona que comentó"
                              >
                                <Info className="w-3 h-3" />
                                <span>{isExpanded ? 'Ocultar detalle' : 'Ver detalle'}</span>
                              </button>

                              {/* Enlace directo a perfil de Facebook */}
                              {profileUrl && (
                                <a
                                  href={profileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[10px] text-[#0369A1] hover:text-[#0B0F19] hover:underline flex items-center gap-0.5 ml-0.5 font-semibold"
                                  title="Abrir perfil de Facebook en una nueva pestaña"
                                >
                                  <Facebook className="w-2.5 h-2.5" />
                                  <span>Perfil</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>

                            <div className="text-[10px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5 font-mono tabular-nums">
                              <span>{formatDate(comment.created_time)}</span>
                              {getRelativeTime(comment.created_time) && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-slate-400 font-sans">{getRelativeTime(comment.created_time)}</span>
                                </>
                              )}
                              {comment.updated_time && comment.updated_time !== comment.created_time && (
                                <span className="text-amber-600 font-semibold font-sans">(editado)</span>
                              )}
                              {likeCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[#0369A1] bg-[#E8F8FE] px-1.5 py-0.2 rounded font-semibold">
                                  <ThumbsUp className="w-2.5 h-2.5" /> {likeCount}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          onClick={() => setReplyingTo(comment)}
                          className="text-[11px] text-[#0369A1] hover:text-[#0B0F19] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <CornerDownRight className="w-3 h-3" /> Responder
                        </button>
                      </div>

                      {/* Ficha Desplegable con Todos los Detalles de la Persona */}
                      {isExpanded && (
                        <div className="mt-3 p-3.5 bg-[#F4F8FB] rounded-xl border border-slate-200 text-xs space-y-2.5 animate-in fade-in-50 duration-150">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                            <div className="flex items-center gap-1.5 font-bold text-[#0B0F19]">
                              <UserCheck className="w-4 h-4 text-[#0369A1]" />
                              <span>Ficha de la Persona que Comentó</span>
                            </div>
                            <span className="text-[10px] text-slate-500 font-semibold bg-white px-2 py-0.5 rounded border border-slate-200">
                              Meta Profile Data
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                            <div className="bg-white p-2 rounded-lg border border-slate-200">
                              <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                                Nombre Completo
                              </span>
                              <span className="font-bold text-[#0B0F19] text-xs">
                                {authorName}
                              </span>
                            </div>

                            <div className="bg-white p-2 rounded-lg border border-slate-200">
                              <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                                ID de Usuario en Meta
                              </span>
                              <div className="flex items-center justify-between gap-1 mt-0.5">
                                <code className="font-mono tabular-nums text-[#0B0F19] font-semibold truncate text-[11px]">
                                  {comment.author_id || 'ID no público'}
                                </code>
                                {comment.author_id && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopy(comment.author_id!, e)}
                                    className="text-[10px] text-[#0369A1] hover:text-[#0B0F19] font-bold flex items-center gap-0.5 cursor-pointer shrink-0"
                                    title="Copiar ID de usuario"
                                  >
                                    {copiedId === comment.author_id ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span className="text-emerald-600 font-bold">Copiado</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>Copiar</span>
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="bg-white p-2 rounded-lg border border-slate-200">
                              <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                                Fecha y Hora del Comentario
                              </span>
                              <span className="font-medium text-[#1E293B] font-mono tabular-nums">
                                {formatFullDate(comment.created_time)}
                              </span>
                            </div>

                            <div className="bg-white p-2 rounded-lg border border-slate-200">
                              <span className="text-slate-400 block text-[10px] uppercase font-bold tracking-wider">
                                ID de Comentario Meta
                              </span>
                              <div className="flex items-center justify-between gap-1 mt-0.5">
                                <code className="font-mono tabular-nums text-slate-600 truncate text-[10px]">
                                  {comment.meta_comment_id}
                                </code>
                                <button
                                  type="button"
                                  onClick={(e) => handleCopy(comment.meta_comment_id, e)}
                                  className="text-[10px] text-[#0369A1] hover:text-[#0B0F19] font-bold flex items-center gap-0.5 cursor-pointer shrink-0"
                                  title="Copiar ID del comentario"
                                >
                                  {copiedId === comment.meta_comment_id ? (
                                    <span className="text-emerald-600 font-bold">Copiado</span>
                                  ) : (
                                    <Copy className="w-2.5 h-2.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          {profileUrl && (
                            <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                              <span className="text-[11px] text-slate-500">
                                ¿Deseas visitar el perfil de Facebook de esta persona?
                              </span>
                              <a
                                href={profileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B0F19] hover:bg-[#1E293B] text-white rounded-lg text-xs font-bold transition-colors shadow-2xs"
                              >
                                <Facebook className="w-3.5 h-3.5 text-[#21B6EA]" />
                                <span>Ver Perfil de Facebook</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Texto del comentario */}
                      <p className="mt-2 text-xs sm:text-sm text-[#1E293B] leading-relaxed pl-10.5">
                        {comment.message}
                      </p>

                      {/* Insignias de Clasificación por IA: OBLIGATORIAMENTE LOS 3 NIVELES + analysis_updated_at */}
                      <div className="mt-2 pl-10.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                        {renderSentimentBadge(comment.sentiment_level)}
                        {renderInterestBadge(comment.interest_level)}
                        {renderPriorityBadge(comment.priority_level)}
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-500 bg-[#F4F8FB] px-1.5 py-0.5 rounded border border-slate-200 tabular-nums">
                          <Clock className="w-2.5 h-2.5 text-slate-400" />
                          {comment.analysis_updated_at ? formatDate(comment.analysis_updated_at) : 'Sin análisis'}
                        </span>

                        {Boolean(comment.reason || comment.raw_data?.ai_analysis?.reason) && (
                          <span
                            className="text-slate-500 italic max-w-sm truncate"
                            title={String(comment.reason || comment.raw_data?.ai_analysis?.reason)}
                          >
                            · {comment.reason || comment.raw_data?.ai_analysis?.reason}
                          </span>
                        )}
                      </div>

                      {/* Respuestas anidadas (Replies) */}
                      {comment.replies && comment.replies.length > 0 && (
                        <div className="mt-3 pl-8 sm:pl-10 space-y-2 border-l-2 border-[#21B6EA]/40">
                          {comment.replies.map((reply) => {
                            const replyProfileUrl = reply.raw_data?.from?.link || (reply.author_id ? `https://www.facebook.com/${reply.author_id}` : null);

                            return (
                              <div
                                key={reply.meta_comment_id}
                                className="p-2.5 rounded-lg bg-[#F4F8FB] border border-slate-200 text-xs"
                              >
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-[#0B0F19]">
                                      {resolveCommentAuthorName(reply)}
                                    </span>
                                    {reply.author_id && (
                                      <code className="text-[10px] text-slate-500 bg-white px-1 py-0.2 rounded border border-slate-200 font-mono tabular-nums">
                                        ID: {reply.author_id}
                                      </code>
                                    )}
                                    {replyProfileUrl && (
                                      <a
                                        href={replyProfileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-[#0369A1] hover:underline flex items-center gap-0.5"
                                      >
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </a>
                                    )}
                                  </div>
                                  <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                                    {formatDate(reply.created_time)}
                                  </span>
                                </div>
                                <p className="text-[#1E293B]">{reply.message}</p>

                                {/* 3 Niveles Obligatorios + analysis_updated_at en respuestas */}
                                <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px]">
                                  {renderSentimentBadge(reply.sentiment_level)}
                                  {renderInterestBadge(reply.interest_level)}
                                  {renderPriorityBadge(reply.priority_level)}
                                  <span className="inline-flex items-center gap-1 text-[9px] font-mono text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200 tabular-nums">
                                    <Clock className="w-2.5 h-2.5 text-slate-400" />
                                    {reply.analysis_updated_at ? formatDate(reply.analysis_updated_at) : 'Sin análisis'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Comment input form */}
        <div className="p-4 bg-[#F4F8FB] border-t border-slate-200">
          {replyingTo && (
            <div className="mb-2 px-3 py-1.5 rounded-lg bg-[#E8F8FE] border border-[#21B6EA]/40 text-xs text-[#0B0F19] flex items-center justify-between">
              <span>
                Respondiendo a: <strong>{resolveCommentAuthorName(replyingTo)}</strong>
              </span>
              <button
                onClick={() => setReplyingTo(null)}
                className="text-[#0369A1] hover:text-[#0B0F19] font-bold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}

          <form onSubmit={handleAddComment} className="flex gap-2">
            <input
              type="text"
              value={newCommentText}
              onChange={(e) => setNewCommentText(e.target.value)}
              placeholder={replyingTo ? 'Escribe tu respuesta...' : 'Escribe un comentario...'}
              className="flex-1 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-[#0B0F19] focus:outline-none focus:ring-2 focus:ring-[#21B6EA] focus:border-[#21B6EA]"
            />
            <button
              type="submit"
              disabled={isSubmitting || !newCommentText.trim()}
              className="px-4 py-2 bg-[#21B6EA] hover:bg-[#14A3D6] disabled:opacity-50 text-[#0B0F19] rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Enviando...' : 'Publicar'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
