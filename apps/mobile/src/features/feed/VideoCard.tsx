import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ImageBackground,
  StyleSheet,
  Dimensions,
  Share,
  TouchableOpacity,
} from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { colors, spacing, typography } from '../../lib/tokens';
import { apiPost } from '../../lib/api';
import { ActionRail } from './ActionRail';
import { CreatorRow } from './CreatorRow';
import { ProductDock } from './ProductDock';
import { CommentsSheet } from './CommentsSheet';
import type { FeedVideo } from './api';

const { height: SCREEN_HEIGHT, width: SCREEN_WIDTH } = Dimensions.get('window');

interface VideoCardProps {
  video: FeedVideo;
  isActive: boolean;
}

export function VideoCard({ video, isActive }: VideoCardProps) {
  const [isLiked, setIsLiked] = useState(video.isLiked);
  const [likeCount, setLikeCount] = useState(video.likeCount);
  const [isSaved, setIsSaved] = useState(video.isSaved);
  const [saveCount, setSaveCount] = useState(video.saveCount);
  const [isMuted, setIsMuted] = useState(false);
  const [commentsVisible, setCommentsVisible] = useState(false);

  // ONLY the active card owns a real video source.
  //
  // expo-video's Android player calls `prepare()` in its CONSTRUCTOR, so a
  // player created with a URL starts downloading and buffering that video
  // immediately - whether or not it is ever played. The feed's FlatList keeps
  // several cards mounted at once (windowSize 3), so the previous version
  // ran 3-6 concurrent video downloads with their own decoders, saturating
  // the device's bandwidth and main thread. Every tap then queued behind that
  // work, which is what made the whole app feel slow to use.
  //
  // A null source creates a player with no media item, so `prepare()` is a
  // no-op and nothing is fetched. The player object is recreated when the
  // source changes (expo-video keys the shared object on the source), so
  // scrolling swaps one live player in and one out.
  const player = useVideoPlayer(isActive ? video.videoUrl : null, (p) => {
    p.loop = true;
    p.muted = isMuted;
  });

  // Control playback based on active state
  React.useEffect(() => {
    if (!player) return;
    if (isActive) {
      player.play();
    } else {
      player.pause();
    }
  }, [isActive, player]);

  React.useEffect(() => {
    if (player) {
      player.muted = isMuted;
    }
  }, [isMuted, player]);

  async function handleLike() {
    const wasLiked = isLiked;
    setIsLiked(!wasLiked);
    setLikeCount((c) => c + (wasLiked ? -1 : 1));
    try {
      const res = await apiPost<{ liked: boolean }>(`/api/videos/${video.id}/like`, {});
      setIsLiked(res.liked);
    } catch {
      setIsLiked(wasLiked);
      setLikeCount((c) => c + (wasLiked ? 1 : -1));
    }
  }

  async function handleSave() {
    const wasSaved = isSaved;
    setIsSaved(!wasSaved);
    setSaveCount((c) => c + (wasSaved ? -1 : 1));
    try {
      const res = await apiPost<{ saved: boolean }>(`/api/videos/${video.id}/save`, {});
      setIsSaved(res.saved);
    } catch {
      setIsSaved(wasSaved);
      setSaveCount((c) => c + (wasSaved ? 1 : -1));
    }
  }

  async function handleShare() {
    try {
      await Share.share({
        message: `Check out "${video.title}" on Getnayi`,
        url: `https://www.getnayi.com/video/${video.id}`,
        title: video.title,
      });
    } catch {
      // ignored
    }
  }

  const firstProduct = video.products?.[0] ?? null;

  return (
    <View style={styles.card}>
      {/* Thumbnail is ALWAYS mounted, underneath the video. It is the
          placeholder for the frame before the player produces its first one,
          so switching cards never flashes black. */}
      <ImageBackground
        source={{ uri: video.thumbnailUrl }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
      />

      {/* Only the active card renders a video surface. */}
      {isActive && (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          nativeControls={false}
        />
      )}

      {/* Top scrim */}
      <View style={styles.scrimTop} pointerEvents="none" />

      {/* Bottom scrim */}
      <View style={styles.scrimBottom} pointerEvents="none" />

      {/* Action rail (right side) */}
      <View style={styles.actionRailWrapper} pointerEvents="box-none">
        <ActionRail
          likeCount={likeCount}
          commentCount={video.commentCount}
          saveCount={saveCount}
          isLiked={isLiked}
          isSaved={isSaved}
          isMuted={isMuted}
          onLike={handleLike}
          onComment={() => setCommentsVisible(true)}
          onSave={handleSave}
          onShare={handleShare}
          onMuteToggle={() => setIsMuted((m) => !m)}
        />
      </View>

      {/* Bottom overlay: creator + caption + product */}
      <View style={styles.bottomOverlay} pointerEvents="box-none">
        <View pointerEvents="auto">
          <CreatorRow creator={video.creator} />
        </View>

        {video.description ? (
          <Text style={styles.caption} numberOfLines={3}>
            {video.description}
          </Text>
        ) : null}

        {firstProduct && (
          <View style={styles.productDockWrapper} pointerEvents="auto">
            <ProductDock product={firstProduct} />
          </View>
        )}
      </View>

      {/* Comments sheet */}
      <CommentsSheet
        videoId={video.id}
        visible={commentsVisible}
        onClose={() => setCommentsVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    backgroundColor: colors.bg,
    overflow: 'hidden',
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 160,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 300,
    backgroundColor: 'rgba(0,0,0,0.80)',
  },
  actionRailWrapper: {
    position: 'absolute',
    right: spacing.lg,
    bottom: 100,
    zIndex: 10,
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 90,
    left: spacing.lg,
    right: 90,
    zIndex: 10,
    gap: spacing.sm,
  },
  caption: {
    ...typography.caption,
    color: 'rgba(255,255,255,0.90)',
    marginTop: spacing.xs,
  },
  productDockWrapper: {
    marginTop: spacing.sm,
  },
});
