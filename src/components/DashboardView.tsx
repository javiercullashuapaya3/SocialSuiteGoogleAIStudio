import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../AuthContext';
import { Header } from './Header';
import { PostCard } from './PostCard';
import { PostDetailModal } from './PostDetailModal';
import { SyncLogsModal } from './SyncLogsModal';
import { MetaConfigModal } from './MetaConfigModal';
import { CompanyConfigView } from './CompanyConfigView';
import { AiReportsView } from './AiReportsView';
import { GroupDistributionSummary, PostsTableView } from './GroupDistributionSummary';
import {
  MetaPost,
  SyncResult,
  SyncLogEntry,
  ActiveSyncProcess,
  PostViewMode,
} from '../types';
import {
  fetchCompanyPosts,
  fetchSinglePostFromDb,
  fetchMetaPageInfo,
  fetchLatestSyncProcessLog,
  formatToGmtMinus5,
  analyze_company_comments_ai,
  analyze_single_post_comments_ai,
  sync_single_post_comments,
  sanitizeUserLogMessage,
  MetaPageInfo,
  triggerMetaPostsWebhook,
} from '../services/metaSyncService';
import {
  getPostClassification,
  buildAggregatedDistribution,
  SENTIMENT_ORDER,
  INTEREST_ORDER,
  PRIORITY_ORDER,
} from '../utils/postClassification';
import {
  Search,
  Filter,
  RefreshCw,
  Sparkles,
  Layers,
  MessageSquare,
  Clock,
  BarChart3,
  Sliders,
  Settings,
  ArrowRight,
  ShieldAlert,
  Facebook,
  ExternalLink,
  X,
  Database,
  Globe,
  Phone,
  Mail,
  MapPin,
  Users,
  BadgeCheck,
  MessageCircle,
  Megaphone,
  FileText,
  TrendingUp,
  LayoutGrid,
  Table2,
  Building2,
  RotateCcw,
} from 'lucide-react';

export const DashboardView: React.FC = () => {
  const { company, companiesList, refreshCompanyData } = useAuth();
  const activeCompanyClientId = company?.client_id || 1;

  // Filtro por client_id (empresa desde companies) - por defecto la empresa activa
  const [selectedClientId, setSelectedClientId] = useState<number | 'all'>(activeCompanyClientId);

  useEffect(() => {
    setSelectedClientId(activeCompanyClientId);
  }, [activeCompanyClientId]);

  const clientId = selectedClientId === 'all' ? activeCompanyClientId : selectedClientId;

  // Active navigation tab: 'feed', 'reports' or 'config'
  const [activeTab, setActiveTab] = useState<'feed' | 'reports' | 'config'>('feed');

  const [posts, setPosts] = useState<MetaPost[]>([]);
  const [latestSyncLog, setLatestSyncLog] = useState<ActiveSyncProcess | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRefreshingDb, setIsRefreshingDb] = useState(false);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);
  const [analyzingPostId, setAnalyzingPostId] = useState<string | number | null>(null);
  const [syncingPostId, setSyncingPostId] = useState<string | number | null>(null);
  const [refreshingPostId, setRefreshingPostId] = useState<string | number | null>(null);
  const [refreshingDbPostId, setRefreshingDbPostId] = useState<string | number | null>(null);
  const [selectedPost, setSelectedPost] = useState<MetaPost | null>(null);
  const [pageInfo, setPageInfo] = useState<MetaPageInfo | null>(null);

  // Modals state
  const [isLogsOpen, setIsLogsOpen] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [activeProcessAlert, setActiveProcessAlert] = useState<{ message: string; startedAt: string } | null>(null);

  // Filtro de fecha para análisis de IA (Último año por defecto)
  const [aiDateFilter, setAiDateFilter] = useState<'1year' | 'all'>('1year');

  // Sync execution state
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null);

  // View Mode & Layout state
  const [viewMode, setViewMode] = useState<PostViewMode>('grouped');
  const [displayLayout, setDisplayLayout] = useState<'cards' | 'table'>('cards');

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSort, setFilterSort] = useState<'recent' | 'comments' | 'updated'>('recent');
  const [sourceTypeFilter, setSourceTypeFilter] = useState<string>('all');
  const [sentimentFilter, setSentimentFilter] = useState<string>('all');
  const [interestFilter, setInterestFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  useEffect(() => {
    loadPosts();
  }, [selectedClientId, company?.meta_page_id]);

  // Fetch page info whenever credentials are present
  useEffect(() => {
    if (company?.meta_page_id) {
      fetchMetaPageInfo(company.meta_page_id, company.meta_token).then((info) => {
        if (info) setPageInfo(info);
      });
    } else {
      setPageInfo(null);
    }
  }, [company?.meta_page_id, company?.meta_token]);

  const loadPosts = async () => {
    setIsLoading(true);
    try {
      const [data, syncLog] = await Promise.all([
        fetchCompanyPosts(selectedClientId, company?.meta_page_id),
        fetchLatestSyncProcessLog(selectedClientId),
      ]);
      setPosts(data);
      setLatestSyncLog(syncLog);
    } catch (err) {
      console.error('Error cargando posts:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleLog = (log: SyncLogEntry) => {
    const sanitized = sanitizeUserLogMessage(log.message);
    if (!sanitized) return;
    setSyncLogs((prev) => [{ ...log, message: sanitized }, ...prev].slice(0, 100));
  };

  const handleAnalyzeAi = async (force: boolean = false, dateFilter: '1year' | 'all' = aiDateFilter) => {
    setIsAnalyzingAi(true);
    setIsLogsOpen(true);
    try {
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'info',
        message: `Iniciando análisis inteligente de comentarios (${dateFilter === '1year' ? 'comentarios del último año' : 'todos los comentarios'})...`,
      });

      const result = await analyze_company_comments_ai(clientId, handleLog, force, dateFilter);
      if (result.reason) {
        handleLog({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          level: 'warn',
          message: result.reason,
        });
      }
      await loadPosts();
    } catch (err: any) {
      console.error('Error analizando con IA:', err);
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `No se pudo completar el análisis inteligente: ${err.message || err}`,
      });
    } finally {
      setIsAnalyzingAi(false);
    }
  };

  const handleAnalyzeSinglePostAi = async (post: MetaPost) => {
    const targetId = post.id || post.meta_post_id;
    setAnalyzingPostId(targetId);
    setIsLogsOpen(true);
    handleLog({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Iniciando análisis de comentarios para la publicación seleccionada (${aiDateFilter === '1year' ? 'último año' : 'todo el historial'})...`,
    });

    try {
      // Analizar comentarios con filtro del último año (por defecto)
      const targetClientId = Number(post.client_id) || clientId;
      const res = await analyze_single_post_comments_ai(targetClientId, targetId, handleLog, false, aiDateFilter);
      await loadPosts();

      // Si el post analizado está abierto en el modal, refrescarlo
      if (selectedPost && (selectedPost.id === post.id || selectedPost.meta_post_id === post.meta_post_id)) {
        setSelectedPost((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            raw_data: {
              ...prev.raw_data,
              sentiment_distribution: res.sentiment_distribution || prev.raw_data?.sentiment_distribution,
              interest_distribution: res.interest_distribution || prev.raw_data?.interest_distribution,
              priority_distribution: res.priority_distribution || prev.raw_data?.priority_distribution,
            },
          };
        });
      }
    } catch (err: any) {
      console.error('Error analizando post con IA:', err);
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `No se pudo completar el análisis de la publicación: ${err.message || err}`,
      });
    } finally {
      setAnalyzingPostId(null);
    }
  };

  // Handler para el único botón por tarjeta: "Refrescar Post con IA"
  const handleRefreshPostAi = async (post: MetaPost) => {
    const targetId = post.id || post.meta_post_id;
    setRefreshingPostId(targetId);
    setIsLogsOpen(true);

    const cleanPageId = company?.meta_page_id
      ? String(company.meta_page_id).trim().replace(/\D/g, '')
      : post.meta_page_id
      ? String(post.meta_page_id).trim().replace(/\D/g, '')
      : '995284600341040';

    let cleanPostId = String(post.meta_post_id || '').trim();
    if (cleanPostId && !cleanPostId.includes('_') && cleanPageId) {
      cleanPostId = `${cleanPageId}_${cleanPostId}`;
    }

    handleLog({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Invocando webhook oficial "Refrescar Post con IA" para la publicación ${cleanPostId}...`,
    });

    try {
      const targetClientId = Number(post.client_id) || clientId;
      const res = await triggerMetaPostsWebhook(targetClientId, cleanPageId, cleanPostId, handleLog);

      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'success',
        message: `Servicio de IA iniciado para la publicación (${cleanPostId}): "${res.message}". Actualizando...`,
      });

      // Recargar datos para reflejar comentarios y análisis
      setTimeout(async () => {
        await loadPosts();
      }, 1500);

      setTimeout(async () => {
        await loadPosts();
      }, 4500);
    } catch (err: any) {
      if (err.isActiveProcess) {
        setActiveProcessAlert({
          message: err.message,
          startedAt: err.startedAtGmt5,
        });
      } else {
        console.error('Error refrescando post con IA:', err);
        handleLog({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          level: 'error',
          message: `No se pudo completar el refresco de la publicación con IA: ${err.message || err}`,
        });
      }
    } finally {
      setRefreshingPostId(null);
    }
  };

  // Handler para refrescar exclusivamente un post específico desde la Base de Datos (sin llamar a la IA)
  const handleRefreshSinglePostDb = async (post: MetaPost) => {
    const targetId = post.id || post.meta_post_id;
    setRefreshingDbPostId(targetId);
    setIsLogsOpen(true);

    const postLabel = post.meta_post_id || String(post.id || '');
    handleLog({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Consultando la Base de Datos para el post ${postLabel} (sin llamar a la IA)...`,
    });

    try {
      const targetClientId = Number(post.client_id) || clientId;
      const updatedPost = await fetchSinglePostFromDb(targetClientId, post.id, post.meta_post_id);
      if (updatedPost) {
        setPosts((prevPosts) =>
          prevPosts.map((p) =>
            (p.id && updatedPost.id && p.id === updatedPost.id) ||
            (p.meta_post_id && updatedPost.meta_post_id && p.meta_post_id === updatedPost.meta_post_id)
              ? updatedPost
              : p
          )
        );

        if (
          selectedPost &&
          ((selectedPost.id && updatedPost.id && selectedPost.id === updatedPost.id) ||
            (selectedPost.meta_post_id && updatedPost.meta_post_id && selectedPost.meta_post_id === updatedPost.meta_post_id))
        ) {
          setSelectedPost(updatedPost);
        }

        handleLog({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          level: 'success',
          message: `Post ${postLabel} actualizado con éxito desde la BD (${updatedPost.comments_count} comentarios registrados).`,
        });
      } else {
        handleLog({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          level: 'warn',
          message: `No se encontraron datos nuevos en la BD para el post ${postLabel}.`,
        });
      }
    } catch (err: any) {
      console.error('Error refrescando post individual desde la BD:', err);
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `Error al leer el post ${postLabel} desde la BD: ${err.message || err}`,
      });
    } finally {
      setRefreshingDbPostId(null);
    }
  };

  // Handler para el único botón de arriba: "Sincronizar Meta con IA" (post_id: "")
  const handleSync = async () => {
    setIsSyncing(true);
    setIsLogsOpen(true);

    const cleanPageId = company?.meta_page_id
      ? String(company.meta_page_id).trim().replace(/\D/g, '')
      : '995284600341040';

    handleLog({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Invocando webhook oficial "Sincronizar Meta con IA" (client_id: ${clientId}, page_id: "${cleanPageId}", post_id: "")...`,
    });

    try {
      // Invocación al webhook n8n con post_id vacío
      const result = await triggerMetaPostsWebhook(clientId, cleanPageId, '', handleLog);

      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'success',
        message: `Sincronización con IA en marcha: "${result.message}". Actualizando publicaciones...`,
      });

      // Recargar posts del tablero
      setTimeout(async () => {
        await loadPosts();
        if (refreshCompanyData) await refreshCompanyData();
      }, 1500);

      setTimeout(async () => {
        await loadPosts();
      }, 4500);
    } catch (err: any) {
      if (err.isActiveProcess) {
        setActiveProcessAlert({
          message: err.message,
          startedAt: err.startedAtGmt5,
        });
      } else {
        console.error('Error al sincronizar Meta con IA:', err);
        handleLog({
          id: crypto.randomUUID(),
          timestamp: new Date().toISOString(),
          level: 'error',
          message: `No se pudo completar la sincronización con IA: ${err.message || err}`,
        });
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Handler para "Refrescar desde BD": Recarga únicamente desde PostgreSQL/Supabase sin llamar a IA ni a Meta
  const handleRefreshFromDb = async () => {
    setIsRefreshingDb(true);
    handleLog({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Recargando publicaciones y métricas directamente desde la Base de Datos...`,
    });

    try {
      await loadPosts();
      if (refreshCompanyData) {
        await refreshCompanyData();
      }
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'success',
        message: `Datos sincronizados exitosamente desde la Base de Datos.`,
      });
    } catch (err: any) {
      console.error('Error refrescando desde la BD:', err);
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `Error al recargar desde la BD: ${err.message || err}`,
      });
    } finally {
      setIsRefreshingDb(false);
    }
  };

  const handleSyncSinglePostComments = async (post: MetaPost) => {
    const targetId = post.id || post.meta_post_id;
    setSyncingPostId(targetId);
    setIsLogsOpen(true);
    handleLog({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Descargando comentarios de la publicación seleccionada...`,
    });

    try {
      const targetClientId = Number(post.client_id) || clientId;
      const res = await sync_single_post_comments(targetClientId, post.id, post.meta_post_id, handleLog);
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'success',
        message: `Comentarios sincronizados correctamente (${res.created} nuevos, ${res.updated} actualizados).`,
      });
      await loadPosts();

      if (selectedPost && (selectedPost.id === post.id || selectedPost.meta_post_id === post.meta_post_id)) {
        if (res.post) {
          setSelectedPost(res.post);
        }
      }
    } catch (err: any) {
      console.error('Error sincronizando comentarios del post:', err);
      handleLog({
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        level: 'error',
        message: `No se pudieron descargar los comentarios: ${err?.message || err}`,
      });
    } finally {
      setSyncingPostId(null);
    }
  };

  // Distinct extra source_type values present in meta_posts
  const extraSourceTypes = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((p) => {
      const st = String(getPostClassification(p).sourceType || '').trim().toLowerCase();
      if (st && st !== 'organic' && st !== 'ad_post') {
        set.add(st);
      }
    });
    return Array.from(set).sort();
  }, [posts]);

  // Filter & Sort Posts
  const filteredPosts = useMemo(() => {
    return posts
      .filter((p) => {
        const cls = getPostClassification(p);

        // Search by meta_post_id or message
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const matchText =
            p.message?.toLowerCase().includes(q) ||
            String(p.meta_post_id || '').toLowerCase().includes(q);
          if (!matchText) return false;
        }

        // Filter by source_type
        if (sourceTypeFilter !== 'all') {
          if (sourceTypeFilter === 'promoted') {
            if (!cls.isPromoted) return false;
          } else if (sourceTypeFilter === 'ad_post') {
            if (cls.kind !== 'ad') return false;
          } else if (sourceTypeFilter === 'organic') {
            if (cls.kind !== 'organic') return false;
          } else if (cls.sourceType.toLowerCase() !== sourceTypeFilter.toLowerCase()) {
            return false;
          }
        }

        // Filter by sentiment_level (from cross-referenced meta_comments & meta_post_comment_distribution)
        if (sentimentFilter !== 'all') {
          if (!p.matched_sentiments?.includes(sentimentFilter)) return false;
        }

        // Filter by interest_level
        if (interestFilter !== 'all') {
          if (!p.matched_interests?.includes(interestFilter)) return false;
        }

        // Filter by priority_level
        if (priorityFilter !== 'all') {
          if (!p.matched_priorities?.includes(priorityFilter)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (filterSort === 'comments') {
          return (b.comments_count || 0) - (a.comments_count || 0);
        }
        if (filterSort === 'updated') {
          const timeA = new Date(a.updated_time || a.created_time || 0).getTime();
          const timeB = new Date(b.updated_time || b.created_time || 0).getTime();
          return timeB - timeA;
        }
        const timeA = new Date(a.created_time || 0).getTime();
        const timeB = new Date(b.created_time || 0).getTime();
        return timeB - timeA;
      });
  }, [posts, searchQuery, sourceTypeFilter, sentimentFilter, interestFilter, priorityFilter, filterSort]);

  // Separation into Posts (organic) and Anuncios (ad)
  const organicPosts = useMemo(
    () => filteredPosts.filter((p) => getPostClassification(p).kind === 'organic'),
    [filteredPosts]
  );
  const adPosts = useMemo(
    () => filteredPosts.filter((p) => getPostClassification(p).kind === 'ad'),
    [filteredPosts]
  );
  const promotedAdsCount = useMemo(
    () => adPosts.filter((p) => getPostClassification(p).isPromoted).length,
    [adPosts]
  );

  // Totals across all loaded posts for KPI cards
  const allOrganicPosts = useMemo(
    () => posts.filter((p) => getPostClassification(p).kind === 'organic'),
    [posts]
  );
  const allAdPosts = useMemo(
    () => posts.filter((p) => getPostClassification(p).kind === 'ad'),
    [posts]
  );
  const allPromotedCount = useMemo(
    () => allAdPosts.filter((p) => getPostClassification(p).isPromoted).length,
    [allAdPosts]
  );

  const organicCommentsTotal = useMemo(
    () => allOrganicPosts.reduce((acc, p) => acc + (p.comments_count || 0), 0),
    [allOrganicPosts]
  );
  const adCommentsTotal = useMemo(
    () => allAdPosts.reduce((acc, p) => acc + (p.comments_count || 0), 0),
    [allAdPosts]
  );
  const totalComments = organicCommentsTotal + adCommentsTotal;

  const organicDistSummary = useMemo(
    () => buildAggregatedDistribution(organicPosts),
    [organicPosts]
  );
  const adDistSummary = useMemo(
    () => buildAggregatedDistribution(adPosts),
    [adPosts]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    sourceTypeFilter !== 'all' ||
    sentimentFilter !== 'all' ||
    interestFilter !== 'all' ||
    priorityFilter !== 'all' ||
    selectedClientId !== activeCompanyClientId;

  const resetFilters = () => {
    setSearchQuery('');
    setSourceTypeFilter('all');
    setSentimentFilter('all');
    setInterestFilter('all');
    setPriorityFilter('all');
    setSelectedClientId(activeCompanyClientId);
  };

  const isMultiCompany = selectedClientId === 'all';
  const isMetaConfigured = Boolean(company?.meta_page_id && company?.meta_token);

  const syncStatusBadge = useMemo(() => {
    if (!latestSyncLog) {
      return { label: 'Sin registros', className: 'text-slate-600 bg-slate-100 border-slate-200' };
    }
    const s = String(latestSyncLog.status || '').toUpperCase().trim();
    if (s.includes('PROCESO') || s.includes('RUN')) {
      return { label: latestSyncLog.status, className: 'text-amber-800 bg-amber-50 border-amber-300' };
    }
    if (s.includes('ERROR') || s.includes('FAIL')) {
      return { label: latestSyncLog.status, className: 'text-rose-800 bg-rose-50 border-rose-300' };
    }
    return { label: latestSyncLog.status || 'COMPLETADO', className: 'text-emerald-800 bg-emerald-50 border-emerald-200' };
  }, [latestSyncLog]);

  const renderPostCollection = (items: MetaPost[]) => {
    if (displayLayout === 'table') {
      return (
        <PostsTableView
          posts={items}
          showCompanyBadge={isMultiCompany}
          onSelect={(p) => setSelectedPost(p)}
          onRefreshPostAi={handleRefreshPostAi}
          onRefreshPostDb={handleRefreshSinglePostDb}
          refreshingPostId={refreshingPostId}
          refreshingDbPostId={refreshingDbPostId}
        />
      );
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((post) => (
          <PostCard
            key={post.meta_post_id || post.id}
            post={post}
            onSelect={(p) => setSelectedPost(p)}
            onRefreshPostAi={handleRefreshPostAi}
            isRefreshing={refreshingPostId === (post.id || post.meta_post_id)}
            onRefreshPostDb={handleRefreshSinglePostDb}
            isRefreshingDb={refreshingDbPostId === (post.id || post.meta_post_id)}
            pageInfo={isMultiCompany ? null : pageInfo}
            companyName={post.company_name || company?.name}
            showCompanyBadge={isMultiCompany}
          />
        ))}
      </div>
    );
  };

  return (
    <div id="dashboard-container" className="min-h-screen bg-[#F4F8FB] text-[#0B0F19] flex flex-col">
      {/* Top Header */}
      <Header
        onSync={handleSync}
        isSyncing={isSyncing}
        onRefreshDb={handleRefreshFromDb}
        isRefreshingDb={isRefreshingDb}
        onAnalyzeAi={() => handleAnalyzeAi(false)}
        isAnalyzingAi={isAnalyzingAi}
        onOpenConfig={() => setIsConfigOpen(true)}
        onOpenLogs={() => setIsLogsOpen(true)}
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        syncStats={{
          posts: posts.length,
          comments: totalComments,
          lastSync: lastSyncResult?.finished_at,
        }}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Banner de Aviso de Proceso Activo en Ejecución (si status = 'EN PROCESO' en sync_process_logs) */}
        {activeProcessAlert && (
          <div className="mb-6 p-4 sm:p-5 bg-amber-50/95 border border-amber-300 rounded-2xl flex items-start justify-between gap-3 text-amber-950 shadow-xs animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl shrink-0 mt-0.5 border border-amber-200">
                <Clock className="w-5 h-5 animate-spin" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h4 className="font-bold text-sm sm:text-base text-amber-950">
                    Proceso actualmente en ejecución
                  </h4>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    · EN PROCESO
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-amber-900 leading-relaxed font-semibold">
                  {activeProcessAlert.message}
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-amber-800">
                  <span className="bg-white/90 px-2 py-0.5 rounded-md border border-amber-200 font-mono font-semibold tabular-nums">
                    Hora de inicio: {activeProcessAlert.startedAt}
                  </span>
                  <span>· Por favor, espera a que termine el proceso para iniciar uno nuevo.</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveProcessAlert(null)}
              className="p-1.5 text-amber-700 hover:text-amber-950 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer shrink-0"
              title="Cerrar aviso"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {activeTab === 'config' ? (
          /* ======================================================== */
          /* PESTAÑA DE CONFIGURACIÓN DE EMPRESA Y CREDENCIALES META   */
          /* ======================================================== */
          <CompanyConfigView
            onGoToFeedAndSync={async () => {
              setActiveTab('feed');
              await handleSync();
            }}
          />
        ) : activeTab === 'reports' ? (
          /* ======================================================== */
          /* PESTAÑA DE REPORTE Y DASHBOARD DE ANÁLISIS CON IA         */
          /* ======================================================== */
          <AiReportsView
            posts={posts}
            clientId={clientId}
            onSelectPost={(post) => setSelectedPost(post)}
            onAnalyzePostAi={handleAnalyzeSinglePostAi}
            onAnalyzeAllAi={() => handleAnalyzeAi(false)}
            isAnalyzingAi={isAnalyzingAi || Boolean(analyzingPostId)}
            onRefresh={handleRefreshFromDb}
            onSyncPostComments={handleSyncSinglePostComments}
            syncingPostId={syncingPostId}
          />
        ) : (
          /* ======================================================== */
          /* PESTAÑA PRINCIPAL: TABLERO Y FEED DE PUBLICACIONES       */
          /* ======================================================== */
          <>
            {/* Banner if credentials are not configured yet */}
            {!isMetaConfigured && (
              <div className="mb-6 p-4 bg-amber-50/90 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-950">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-amber-950">
                      Configura el Page ID y Access Token de Meta
                    </h4>
                    <p className="text-xs text-amber-900/85 mt-0.5">
                      Ingresa tus credenciales en la pestaña de configuración para sincronizar y descargar publicaciones y comentarios reales de Facebook.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setActiveTab('config')}
                    className="px-3.5 py-2 bg-[#0B0F19] hover:bg-[#1E293B] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <Settings className="w-3.5 h-3.5 text-[#21B6EA]" />
                    <span>Configurar Meta</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#21B6EA]" />
                  </button>
                </div>
              </div>
            )}

            {/* Tarjeta con el Nombre de la Fan Page de Facebook al inicio con datos enriquecidos */}
            {company?.meta_page_id && (
              <div className="mb-6 p-4 sm:p-5 bg-white border border-slate-200 rounded-2xl shadow-2xs">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start sm:items-center gap-3.5">
                    {pageInfo?.picture ? (
                      <img
                        src={pageInfo.picture}
                        alt={pageInfo.name || 'Página'}
                        className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-[#0B0F19] border border-[#1E293B] text-[#21B6EA] flex items-center justify-center font-bold text-xl shadow-xs shrink-0">
                        <Facebook className="w-7 h-7" />
                      </div>
                    )}

                    <div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <h2 className="text-base sm:text-lg font-extrabold text-[#0B0F19] tracking-tight">
                          {pageInfo?.name || `Página Facebook (${company.meta_page_id})`}
                        </h2>
                        {pageInfo?.username && (
                          <span className="text-xs font-medium text-slate-500">
                            @{pageInfo.username}
                          </span>
                        )}
                        {(pageInfo?.verification_status === 'blue_verified' || pageInfo?.verification_status === 'verified') && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0369A1]"
                            title="Página Verificada en Meta"
                          >
                            <BadgeCheck className="w-3.5 h-3.5 text-[#21B6EA]" />
                            Verificada
                          </span>
                        )}
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E293B]">
                          <Facebook className="w-3 h-3 text-[#21B6EA]" />
                          Página Conectada
                        </span>
                        {pageInfo?.is_published !== undefined && (
                          <>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className={`text-[11px] font-semibold ${pageInfo.is_published ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {pageInfo.is_published ? 'Publicada' : 'No publicada'}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Metadatos principales */}
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                        <span>
                          Page ID: <code className="font-mono text-[#0B0F19] font-bold tabular-nums">{company.meta_page_id}</code>
                        </span>
                        {pageInfo?.category && (
                          <span>· Categoría: <strong className="text-[#1E293B]">{pageInfo.category}</strong></span>
                        )}
                        {(pageInfo?.followers_count !== undefined || pageInfo?.fan_count !== undefined) && (
                          <span className="inline-flex items-center gap-1 text-[#1E293B] font-medium tabular-nums">
                            · <Users className="w-3 h-3 text-slate-400" />
                            <strong>{((pageInfo.followers_count ?? pageInfo.fan_count) || 0).toLocaleString()}</strong> seguidores
                          </span>
                        )}
                        {pageInfo?.website && (
                          <span className="hidden sm:inline-flex items-center gap-1">
                            · <Globe className="w-3 h-3 text-slate-400" />
                            <a
                              href={pageInfo.website.startsWith('http') ? pageInfo.website : `https://${pageInfo.website}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0369A1] hover:text-[#21B6EA] hover:underline max-w-[160px] truncate"
                            >
                              {pageInfo.website.replace(/^https?:\/\//, '')}
                            </a>
                          </span>
                        )}
                        {pageInfo?.phone && (
                          <span className="hidden md:inline-flex items-center gap-1 font-mono tabular-nums">
                            · <Phone className="w-3 h-3 text-slate-400" />
                            <span>{pageInfo.phone}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Acciones de la cabecera de la página */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0">
                    {pageInfo?.link && (
                      <a
                        href={pageInfo.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 text-xs font-bold text-[#0369A1] hover:text-[#0B0F19] bg-[#E8F8FE] hover:bg-[#21B6EA]/25 rounded-xl border border-[#21B6EA]/40 flex items-center gap-1.5 transition-colors shadow-2xs whitespace-nowrap"
                      >
                        <Facebook className="w-3.5 h-3.5 text-[#21B6EA]" />
                        <span>Ver en Facebook</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      onClick={() => setActiveTab('config')}
                      className="p-2 text-[#1E293B] hover:text-[#0B0F19] hover:bg-[#F4F8FB] rounded-xl border border-slate-200 transition-colors cursor-pointer shadow-2xs"
                      title="Editar credenciales de conexión"
                    >
                      <Sliders className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Fila secundaria si hay datos adicionales */}
                {(pageInfo?.about || pageInfo?.bio || pageInfo?.description || pageInfo?.single_line_address || (pageInfo?.emails && pageInfo.emails.length > 0) || pageInfo?.whatsapp_number) && (
                  <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-slate-600">
                    {pageInfo?.single_line_address && (
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <span className="truncate" title={pageInfo.single_line_address}>
                          {pageInfo.single_line_address}
                        </span>
                      </div>
                    )}
                    {pageInfo?.whatsapp_number && (
                      <div className="flex items-center gap-1.5 font-mono tabular-nums">
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>WhatsApp: {pageInfo.whatsapp_number}</span>
                      </div>
                    )}
                    {pageInfo?.emails && pageInfo.emails.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate" title={pageInfo.emails.join(', ')}>
                          {pageInfo.emails.join(', ')}
                        </span>
                      </div>
                    )}
                    {(pageInfo?.about || pageInfo?.bio || pageInfo?.description) && (
                      <div className="md:col-span-2 lg:col-span-3 text-xs text-slate-600 italic bg-[#F4F8FB] px-3 py-2 rounded-xl border border-slate-200/70 line-clamp-2">
                        "{pageInfo.about || pageInfo.bio || pageInfo.description}"
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* KPIs por grupo: Posts vs. Anuncios, comments_count y estado desde sync_process_logs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                    Posts (Orgánicos)
                  </span>
                  <p className="text-2xl font-extrabold text-[#0B0F19] mt-1 font-mono tabular-nums">
                    {allOrganicPosts.length}
                  </p>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {posts.length > 0 ? Math.round((allOrganicPosts.length / posts.length) * 100) : 0}% ·{' '}
                    <strong className="text-[#1E293B]">{organicCommentsTotal}</strong> coment.
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-[#21B6EA]/40 shadow-2xs flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                    Anuncios (Ads)
                  </span>
                  <p className="text-2xl font-extrabold text-[#0B0F19] mt-1 font-mono tabular-nums">
                    {allAdPosts.length}
                  </p>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    {posts.length > 0 ? Math.round((allAdPosts.length / posts.length) * 100) : 0}% ·{' '}
                    <strong className="text-[#0369A1]">{adCommentsTotal}</strong> coment.
                    {allPromotedCount > 0 && (
                      <span className="text-amber-800 font-sans font-semibold">
                        {' '}· {allPromotedCount} prom.
                      </span>
                    )}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#0B0F19] text-[#21B6EA] flex items-center justify-center shrink-0">
                  <Megaphone className="w-5 h-5" />
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider">
                    Comentarios Totales
                  </span>
                  <p className="text-2xl font-extrabold text-[#0369A1] mt-1 font-mono tabular-nums">
                    {totalComments}
                  </p>
                  <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                    Posts: {organicCommentsTotal} · Ads: {adCommentsTotal}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#E8F8FE] text-[#0369A1] border border-[#21B6EA]/30 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5 text-[#21B6EA]" />
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold uppercase text-slate-500 tracking-wider block">
                    Último Sync (BD)
                  </span>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${syncStatusBadge.className}`}>
                      {syncStatusBadge.label}
                    </span>
                  </div>
                  <span
                    className="text-[10px] text-slate-500 font-mono tabular-nums block truncate mt-1"
                    title={latestSyncLog?.started_at ? formatToGmtMinus5(latestSyncLog.started_at) : undefined}
                  >
                    {latestSyncLog?.finished_at || latestSyncLog?.started_at
                      ? formatToGmtMinus5(latestSyncLog.finished_at || latestSyncLog.started_at)
                      : 'sync_process_logs vacío'}
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#1E293B] text-[#21B6EA] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
            </div>

            {/* Resumen de meta_post_comment_distribution por grupo (Posts vs. Anuncios) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
              <GroupDistributionSummary
                title="Posts (Orgánicos)"
                variant="organic"
                count={organicPosts.length}
                commentsCount={organicPosts.reduce((acc, p) => acc + (p.comments_count || 0), 0)}
                distribution={organicDistSummary}
                compact
              />
              <GroupDistributionSummary
                title="Anuncios (Ads)"
                variant="ad"
                count={adPosts.length}
                promotedCount={promotedAdsCount}
                commentsCount={adPosts.reduce((acc, p) => acc + (p.comments_count || 0), 0)}
                distribution={adDistSummary}
                compact
              />
            </div>

            {/* Search, View Mode Selector & Filters toolbar */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs mb-6 space-y-3">
              {/* Row 1: Search + View Mode Segmented Control + Action buttons */}
              <div className="flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
                <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
                  <div className="relative w-full sm:w-72">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Buscar por meta_post_id o mensaje..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 bg-[#F4F8FB] border border-slate-200 rounded-xl text-xs sm:text-sm text-[#0B0F19] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#21B6EA] focus:border-[#21B6EA]"
                    />
                  </div>

                  {/* Selector de modo: Agrupado, Todos, Solo Posts, Solo Anuncios */}
                  <div
                    className="inline-flex items-center bg-[#F4F8FB] border border-slate-200 p-1 rounded-xl text-xs font-semibold overflow-x-auto shrink-0"
                    role="tablist"
                    aria-label="Modo de visualización"
                  >
                    {[
                      { id: 'grouped' as PostViewMode, label: 'Agrupado', count: filteredPosts.length },
                      { id: 'all' as PostViewMode, label: 'Todos', count: filteredPosts.length },
                      { id: 'posts' as PostViewMode, label: 'Solo Posts', count: organicPosts.length },
                      { id: 'ads' as PostViewMode, label: 'Solo Anuncios', count: adPosts.length },
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={viewMode === mode.id}
                        onClick={() => setViewMode(mode.id)}
                        className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          viewMode === mode.id
                            ? 'bg-[#0B0F19] text-white shadow-2xs font-bold'
                            : 'text-slate-600 hover:text-[#0B0F19] hover:bg-white/70'
                        }`}
                      >
                        <span>{mode.label}</span>
                        <span
                          className={`text-[10px] font-mono tabular-nums ${
                            viewMode === mode.id ? 'text-[#21B6EA]' : 'text-slate-400'
                          }`}
                        >
                          {mode.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-end">
                  {/* Layout toggle: Tarjetas vs Tabla */}
                  <div className="inline-flex items-center bg-[#F4F8FB] border border-slate-200 p-0.5 rounded-xl text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setDisplayLayout('cards')}
                      className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                        displayLayout === 'cards'
                          ? 'bg-white text-[#0B0F19] shadow-2xs'
                          : 'text-slate-500 hover:text-[#0B0F19]'
                      }`}
                      title="Vista en tarjetas"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDisplayLayout('table')}
                      className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                        displayLayout === 'table'
                          ? 'bg-white text-[#0B0F19] shadow-2xs'
                          : 'text-slate-500 hover:text-[#0B0F19]'
                      }`}
                      title="Vista en tabla"
                    >
                      <Table2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('reports')}
                    className="px-3 py-2 bg-[#E8F8FE] hover:bg-[#21B6EA]/25 text-[#0369A1] border border-[#21B6EA]/40 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    title="Ver Dashboard y Reporte de Sentimiento IA"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-[#21B6EA]" />
                    <span className="hidden sm:inline">Ver Reporte IA</span>
                    <span className="sm:hidden">Reporte</span>
                  </button>

                  <div
                    className="flex items-center gap-1.5 bg-[#F4F8FB] border border-slate-200 px-2.5 py-1.5 rounded-xl text-xs"
                    title="Filtro de comentarios al analizar con IA"
                  >
                    <select
                      value={aiDateFilter}
                      onChange={(e) => setAiDateFilter(e.target.value as '1year' | 'all')}
                      className="bg-transparent text-[#0B0F19] font-semibold text-xs focus:outline-none cursor-pointer"
                    >
                      <option value="1year">Último año</option>
                      <option value="all">Todo el historial</option>
                    </select>
                  </div>

                  <button
                    id="btn-analyze-ai-toolbar"
                    onClick={() => handleAnalyzeAi(false)}
                    disabled={isAnalyzingAi || isSyncing}
                    className="px-3.5 py-2 bg-[#0B0F19] hover:bg-[#1E293B] disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
                    title="Analizar comentarios pendientes con Inteligencia Artificial"
                  >
                    <Sparkles className={`w-3.5 h-3.5 text-[#21B6EA] ${isAnalyzingAi ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">
                      {isAnalyzingAi ? 'Analizando...' : 'Analizar con IA'}
                    </span>
                  </button>

                  <button
                    id="btn-refresh-db-toolbar"
                    onClick={handleRefreshFromDb}
                    disabled={isLoading || isRefreshingDb}
                    className="px-3 py-2 bg-white hover:bg-[#F4F8FB] text-[#1E293B] border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50 whitespace-nowrap"
                    title="Recargar datos cruzados desde Supabase"
                  >
                    <Database className={`w-3.5 h-3.5 text-[#0369A1] ${isRefreshingDb || isLoading ? 'animate-spin text-[#21B6EA]' : ''}`} />
                    <span className="hidden sm:inline">
                      {isRefreshingDb || isLoading ? 'Recargando...' : 'Refrescar BD'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Row 2: Filters (client_id, source_type, sentiment_level, interest_level, priority_level, sort) */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
                  <Filter className="w-3.5 h-3.5" />
                  Filtros:
                </span>

                {/* Empresa / client_id desde public.companies */}
                <div className="inline-flex items-center gap-1 bg-[#F4F8FB] border border-slate-200 rounded-xl px-2 py-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
                  <select
                    aria-label="Filtrar por empresa"
                    value={selectedClientId === 'all' ? 'all' : String(selectedClientId)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedClientId(val === 'all' ? 'all' : Number(val));
                    }}
                    className="bg-transparent text-[#0B0F19] text-xs font-semibold focus:outline-none cursor-pointer max-w-[180px]"
                  >
                    <option value="all">Todas las empresas</option>
                    {companiesList.length > 0 ? (
                      companiesList.map((c) => (
                        <option key={c.client_id} value={String(c.client_id)}>
                          {c.name} (ID {c.client_id})
                        </option>
                      ))
                    ) : (
                      <option value={String(activeCompanyClientId)}>
                        {company?.name || `Empresa ${activeCompanyClientId}`} (ID {activeCompanyClientId})
                      </option>
                    )}
                  </select>
                </div>

                {/* source_type */}
                <select
                  aria-label="Filtrar por source_type"
                  value={sourceTypeFilter}
                  onChange={(e) => setSourceTypeFilter(e.target.value)}
                  className="bg-[#F4F8FB] border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-[#21B6EA] cursor-pointer"
                >
                  <option value="all">Tipo: Todos</option>
                  <option value="organic">Post (organic)</option>
                  <option value="ad_post">Anuncio (ad_post)</option>
                  <option value="promoted">Promocionados</option>
                  {extraSourceTypes.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>

                {/* sentiment_level */}
                <select
                  aria-label="Filtrar por sentiment_level"
                  value={sentimentFilter}
                  onChange={(e) => setSentimentFilter(e.target.value)}
                  className="bg-[#F4F8FB] border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-[#21B6EA] cursor-pointer"
                >
                  <option value="all">Sentimiento: Todos</option>
                  {SENTIMENT_ORDER.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                {/* interest_level */}
                <select
                  aria-label="Filtrar por interest_level"
                  value={interestFilter}
                  onChange={(e) => setInterestFilter(e.target.value)}
                  className="bg-[#F4F8FB] border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-[#21B6EA] cursor-pointer"
                >
                  <option value="all">Interés: Todos</option>
                  {INTEREST_ORDER.map((i) => (
                    <option key={i} value={i}>
                      {i}
                    </option>
                  ))}
                </select>

                {/* priority_level */}
                <select
                  aria-label="Filtrar por priority_level"
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  className="bg-[#F4F8FB] border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-[#21B6EA] cursor-pointer"
                >
                  <option value="all">Prioridad: Todas</option>
                  {PRIORITY_ORDER.map((pr) => (
                    <option key={pr} value={pr}>
                      {pr}
                    </option>
                  ))}
                </select>

                {/* Sort */}
                <select
                  aria-label="Ordenar publicaciones"
                  value={filterSort}
                  onChange={(e) => setFilterSort(e.target.value as 'recent' | 'comments' | 'updated')}
                  className="bg-[#F4F8FB] border border-slate-200 text-[#1E293B] text-xs font-semibold rounded-xl px-2.5 py-1.5 focus:ring-2 focus:ring-[#21B6EA] cursor-pointer ml-auto"
                >
                  <option value="recent">Más recientes</option>
                  <option value="comments">Más comentadas</option>
                  <option value="updated">Actualizadas recientemente</option>
                </select>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Limpiar
                  </button>
                )}
              </div>
            </div>

            {/* Posts & Ads View Content */}
            {isLoading ? (
              <div className="py-20 text-center flex flex-col items-center justify-center">
                <RefreshCw className="w-8 h-8 text-[#21B6EA] animate-spin mb-3" />
                <p className="text-sm font-semibold text-[#0B0F19]">Cargando Posts y Anuncios...</p>
                <p className="text-xs text-slate-500 mt-1">
                  Cruzando meta_posts, meta_comments, distribución, empresas y logs de sync...
                </p>
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 sm:p-12 text-center max-w-lg mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-[#0B0F19] text-[#21B6EA] flex items-center justify-center mx-auto mb-4">
                  <Layers className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-[#0B0F19]">No hay registros para mostrar</h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {hasActiveFilters
                    ? 'No se encontraron Posts ni Anuncios que coincidan con los filtros seleccionados.'
                    : 'Inicia la sincronización para descargar las publicaciones y comentarios de Facebook.'}
                </p>

                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                  {hasActiveFilters && (
                    <button
                      onClick={resetFilters}
                      className="w-full sm:w-auto px-4 py-2.5 bg-[#0B0F19] hover:bg-[#1E293B] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-[#21B6EA]" />
                      <span>Restablecer filtros</span>
                    </button>
                  )}
                  <button
                    onClick={handleSync}
                    disabled={isSyncing}
                    className="w-full sm:w-auto px-4 py-2.5 bg-[#21B6EA] hover:bg-[#14A3D6] text-[#0B0F19] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? 'Sincronizando con IA...' : 'Sincronizar Meta con IA'}</span>
                  </button>
                </div>
              </div>
            ) : viewMode === 'grouped' ? (
              <div className="space-y-8">
                {/* BLOQUE 1: POSTS (Orgánicos) */}
                <section aria-labelledby="section-organic-posts" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-5 py-3.5 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 id="section-organic-posts" className="text-sm sm:text-base font-extrabold text-[#0B0F19] flex items-center gap-2">
                          <span>Posts</span>
                          <span className="text-xs font-mono tabular-nums text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                            {organicPosts.length}
                          </span>
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Publicaciones orgánicas (<code className="font-mono">source_type = organic</code> o sin pauta)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                      <span className="bg-[#F4F8FB] px-2.5 py-1 rounded-lg border border-slate-200 text-[#1E293B]">
                        <strong className="text-[#0B0F19]">
                          {organicPosts.reduce((acc, p) => acc + (p.comments_count || 0), 0)}
                        </strong>{' '}
                        comentarios
                      </span>
                    </div>
                  </div>

                  {organicPosts.length === 0 ? (
                    <div className="bg-white/70 border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
                      No hay Posts orgánicos con los filtros actuales.
                    </div>
                  ) : (
                    renderPostCollection(organicPosts)
                  )}
                </section>

                {/* BLOQUE 2: ANUNCIOS (Ads) */}
                <section aria-labelledby="section-ad-posts" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#21B6EA]/45 rounded-2xl px-5 py-3.5 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#0B0F19] text-[#21B6EA] flex items-center justify-center shrink-0">
                        <Megaphone className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 id="section-ad-posts" className="text-sm sm:text-base font-extrabold text-[#0B0F19] flex flex-wrap items-center gap-2">
                          <span>Anuncios</span>
                          <span className="text-xs font-mono tabular-nums text-[#21B6EA] bg-[#0B0F19] px-2 py-0.5 rounded-md">
                            {adPosts.length}
                          </span>
                          {promotedAdsCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-md uppercase">
                              <TrendingUp className="w-3 h-3" />
                              {promotedAdsCount} Promocionado{promotedAdsCount === 1 ? '' : 's'}
                            </span>
                          )}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          Publicaciones con <code className="font-mono">source_type = ad_post</code> o metadata de pauta (<code className="font-mono">_ad_id</code> / <code className="font-mono">_effective_object_story_id</code> / <code className="font-mono">_ads</code>)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                      <span className="bg-[#E8F8FE] px-2.5 py-1 rounded-lg border border-[#21B6EA]/30 text-[#0369A1]">
                        <strong className="text-[#0B0F19]">
                          {adPosts.reduce((acc, p) => acc + (p.comments_count || 0), 0)}
                        </strong>{' '}
                        comentarios
                      </span>
                    </div>
                  </div>

                  {adPosts.length === 0 ? (
                    <div className="bg-white/70 border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500">
                      No hay Anuncios con los filtros actuales.
                    </div>
                  ) : (
                    renderPostCollection(adPosts)
                  )}
                </section>
              </div>
            ) : viewMode === 'posts' ? (
              organicPosts.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
                  No hay Posts orgánicos que coincidan con los filtros actuales.
                </div>
              ) : (
                renderPostCollection(organicPosts)
              )
            ) : viewMode === 'ads' ? (
              adPosts.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center text-xs text-slate-500">
                  No hay Anuncios que coincidan con los filtros actuales.
                </div>
              ) : (
                renderPostCollection(adPosts)
              )
            ) : (
              renderPostCollection(filteredPosts)
            )}
          </>
        )}
      </main>

      {/* Footer con marca Promptia.lat y Social Suite */}
      <footer className="bg-white border-t border-slate-200 py-4 px-4 sm:px-8 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <a
              href="https://promptia.lat"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 group hover:opacity-90 transition-opacity"
            >
              <div className="w-6 h-6 rounded-md bg-[#0B0F19] p-1 flex items-center justify-center">
                <img
                  src="/promptia_logo.png"
                  alt="Promptia.lat"
                  className="w-full h-full object-contain"
                />
              </div>
              <span className="font-extrabold text-[#0B0F19]">Social Suite</span>
            </a>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>
              Creado por{' '}
              <a
                href="https://promptia.lat"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0369A1] hover:text-[#21B6EA] font-bold transition-colors"
              >
                Promptia.lat
              </a>
            </span>
          </div>
          <span className="text-[11px] text-slate-500">
            Tu lógica opera sola, el valor se multiplica.
          </span>
        </div>
      </footer>

      {/* Modals */}
      <PostDetailModal
        post={selectedPost}
        clientId={selectedPost?.client_id ? Number(selectedPost.client_id) : clientId}
        onClose={() => setSelectedPost(null)}
        onSyncPostComments={handleSyncSinglePostComments}
        onAnalyzePostAi={handleAnalyzeSinglePostAi}
        onPostUpdated={loadPosts}
        onRefreshPostDb={handleRefreshSinglePostDb}
        isRefreshingDb={Boolean(selectedPost && refreshingDbPostId === (selectedPost.id || selectedPost.meta_post_id))}
        pageInfo={isMultiCompany ? null : pageInfo}
        companyName={selectedPost?.company_name || company?.name}
      />

      <SyncLogsModal
        isOpen={isLogsOpen}
        onClose={() => setIsLogsOpen(false)}
        logs={syncLogs}
        lastResult={lastSyncResult}
        onClearLogs={() => setSyncLogs([])}
      />

      <MetaConfigModal
        isOpen={isConfigOpen}
        onClose={() => setIsConfigOpen(false)}
        onSaved={async () => {
          setIsConfigOpen(false);
          await loadPosts();
        }}
      />
    </div>
  );
};
