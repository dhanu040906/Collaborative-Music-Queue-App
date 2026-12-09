import { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSocket } from '../context/SocketContext';
import {
  fetchPlaylists,
  fetchPlaylistTracks,
  startTransfer as apiStartTransfer,
  getTransferJob,
  connectPlatform as apiConnectPlatform,
  disconnectPlatform as apiDisconnectPlatform,
} from '../api/transfer';

// ─── useConnectedPlatforms ─────────────────────────────────────────────────────
// Thin wrapper — just reads from the auth user object.
// Export a connect/disconnect action pair.
export function usePlatformActions(token, refetchUser) {
  const [disconnecting, setDisconnecting] = useState(null);

  const connect = (platform) => apiConnectPlatform(platform, token);

  const disconnect = async (platform) => {
    setDisconnecting(platform);
    try {
      await apiDisconnectPlatform(platform);
      if (refetchUser) await refetchUser();
    } finally {
      setDisconnecting(null);
    }
  };

  return { connect, disconnect, disconnecting };
}

// ─── useTransferWizard ─────────────────────────────────────────────────────────
export function useTransferWizard() {
  const [step, setStep]                   = useState(1); // 1-6
  const [sourcePlatform, setSourcePlatform] = useState(null);  // 'spotify' | 'youtube'
  const [sourcePlaylist, setSourcePlaylist] = useState(null);  // { id, name }
  const [destPlatform, setDestPlatform]   = useState(null);
  const [destName, setDestName]           = useState('');
  const [result, setResult]               = useState(null);
  const [jobId, setJobId]                 = useState(null);
  const queryClient                       = useQueryClient();
  const { socket }                        = useSocket() || {};

  // Step 2 — fetch playlists from source platform
  const playlistsQuery = useQuery({
    queryKey:  ['transfer-playlists', sourcePlatform],
    queryFn:   () => fetchPlaylists(sourcePlatform),
    enabled:   !!sourcePlatform && step >= 2,
    staleTime: 30_000,
  });

  // Step 3 — preview tracks
  const tracksQuery = useQuery({
    queryKey:  ['transfer-tracks', sourcePlatform, sourcePlaylist?.id],
    queryFn:   () => fetchPlaylistTracks(sourcePlatform, sourcePlaylist?.id),
    enabled:   !!sourcePlaylist && step >= 3,
    staleTime: 30_000,
  });

  // Step 5 — start the background job
  const transferMutation = useMutation({
    mutationFn: () => apiStartTransfer({
      sourcePlatform,
      sourcePlaylistId: sourcePlaylist.id,
      destPlatform,
      destPlaylistName: destName || sourcePlaylist.name,
    }),
    onSuccess: (job) => { setJobId(job.id); queryClient.setQueryData(['transfer-job', job.id], job); },
  });

  // Follow the job: polling every 2s as a fallback, socket pushes for instant updates
  const jobQuery = useQuery({
    queryKey: ['transfer-job', jobId],
    queryFn:  () => getTransferJob(jobId),
    enabled:  !!jobId,
    refetchInterval: (q) => (['done', 'failed'].includes(q.state.data?.status) ? false : 2000),
  });
  useEffect(() => {
    if (!socket || !jobId) return;
    const onProgress = (job) => { if (job.id === jobId) queryClient.setQueryData(['transfer-job', jobId], job); };
    socket.on('transfer_progress', onProgress);
    return () => socket.off('transfer_progress', onProgress);
  }, [socket, jobId, queryClient]);

  const job = jobQuery.data || null;
  // Finished successfully → show the results step
  useEffect(() => {
    if (job?.status === 'done') {
      setResult({ ...job, destPlatform: job.destPlatform });
      setStep(6);
    }
  }, [job?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    setStep(1); setSourcePlatform(null); setSourcePlaylist(null);
    setDestPlatform(null); setDestName(''); setResult(null); setJobId(null);
  };

  return {
    step, setStep,
    sourcePlatform, setSourcePlatform,
    sourcePlaylist, setSourcePlaylist,
    destPlatform, setDestPlatform,
    destName, setDestName,
    result,
    job,
    isRunning: !!job && ['pending', 'running'].includes(job.status),
    playlistsQuery,
    tracksQuery,
    transferMutation,
    reset,
  };
}
