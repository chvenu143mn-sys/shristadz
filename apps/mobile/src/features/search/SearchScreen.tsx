import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiFetch, type ApiFetchOptions } from '../../lib/api';
import { colors, radius, spacing, typography } from '../../lib/tokens';
import Avatar from '../../components/Avatar';
import VideoThumbnail from '../../components/VideoThumbnail';
import EmptyState from '../../components/EmptyState';

type TabType = 'videos' | 'creators' | 'products';

interface SearchVideo {
  id: string;
  thumbnailUrl: string;
  title: string;
  creatorName: string;
  viewCount: number;
}

interface SearchCreator {
  id: string;
  name: string;
  username: string;
  image: string | null;
  followerCount: number;
  isFollowing?: boolean;
}

interface SearchProduct {
  id: string;
  name: string;
  price: number;
  currency?: string;
  imageUrl: string | null;
  storeName: string;
}

type SearchResult = SearchVideo | SearchCreator | SearchProduct;

interface SearchResponse {
  results: SearchResult[];
  nextCursor?: string | null;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

interface Props {
  onBack?: () => void;
  onVideoPress?: (id: string) => void;
  onCreatorPress?: (username: string) => void;
}

const TABS: { key: TabType; label: string }[] = [
  { key: 'videos', label: 'Videos' },
  { key: 'creators', label: 'Creators' },
  { key: 'products', label: 'Products' },
];

export default function SearchScreen({ onBack, onVideoPress, onCreatorPress }: Props) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<TabType>('videos');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<TextInput>(null);
  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  // Minimum query length: typing "a" or "b" is noise and only burns a cold
  // function + DB scan. Keep the previous results visible instead.
  const MIN_QUERY_LENGTH = 2;

  const doSearch = useCallback(async (q: string, type: TabType) => {
    const trimmed = q.trim();
    if (trimmed.length < MIN_QUERY_LENGTH) {
      setResults([]);
      setLoading(false);
      return;
    }
    // Abort the previous in-flight request so a slow older response can never
    // overwrite the results of a newer keystroke.
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setLoading(true);
    try {
      const params = new URLSearchParams({ q: trimmed, type, limit: '20' });
      const data = await apiFetch<SearchResponse>(`/api/search?${params.toString()}`, {
        signal: controller.signal as unknown as NonNullable<Parameters<typeof fetch>[1]>["signal"],
      });
      if (seq !== seqRef.current) return;
      setResults(data.results ?? []);
    } catch (err) {
      if (controller.signal.aborted || seq !== seqRef.current) return;
      console.error('SearchScreen error:', err);
      setResults([]);
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      doSearch(query, tab);
    }, 400);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, [query, tab, doSearch]);

  // Follow toggle state kept locally
  const [followState, setFollowState] = useState<Record<string, boolean>>({});

  const toggleFollow = (id: string, current: boolean) => {
    setFollowState(prev => ({ ...prev, [id]: !current }));
  };

  const renderVideo = (item: SearchVideo) => (
    <Pressable
      key={item.id}
      style={styles.videoRow}
      onPress={() => onVideoPress?.(item.id)}
    >
      <VideoThumbnail uri={item.thumbnailUrl} width={60} height={80} style={styles.videoThumb} />
      <View style={styles.videoInfo}>
        <Text style={styles.videoTitle} numberOfLines={2}>{item.title}</Text>
        <Text style={styles.videoSub}>{item.creatorName}</Text>
        <Text style={styles.videoSub}>{formatCount(item.viewCount)} views</Text>
      </View>
    </Pressable>
  );

  const renderCreator = (item: SearchCreator) => {
    const isFollowing = followState[item.id] ?? item.isFollowing ?? false;
    return (
      <Pressable
        key={item.id}
        style={styles.creatorRow}
        onPress={() => onCreatorPress?.(item.username)}
      >
        <Avatar uri={item.image} size={44} />
        <View style={styles.creatorInfo}>
          <Text style={styles.creatorName}>{item.name}</Text>
          <Text style={styles.creatorSub}>@{item.username}</Text>
          <Text style={styles.creatorSub}>{formatCount(item.followerCount)} followers</Text>
        </View>
        <Pressable
          onPress={() => toggleFollow(item.id, isFollowing)}
          style={[
            styles.followBtn,
            isFollowing ? styles.followingBtn : null,
          ]}
        >
          <Text style={styles.followBtnText}>{isFollowing ? 'Following' : 'Follow'}</Text>
        </Pressable>
      </Pressable>
    );
  };

  const renderProduct = (item: SearchProduct) => (
    <Pressable key={item.id} style={styles.productRow}>
      <VideoThumbnail
        uri={item.imageUrl ?? ''}
        width={60}
        height={60}
        style={{ borderRadius: radius.sm }}
      />
      <View style={styles.productInfo}>
        <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
        <Text style={styles.productPrice}>
          {item.currency ?? '₹'}{item.price.toLocaleString('en-IN')}
        </Text>
        <Text style={styles.productStore}>{item.storeName}</Text>
      </View>
    </Pressable>
  );

  const renderItem = ({ item }: { item: SearchResult }) => {
    if (tab === 'videos') return renderVideo(item as SearchVideo);
    if (tab === 'creators') return renderCreator(item as SearchCreator);
    return renderProduct(item as SearchProduct);
  };

  const showEmpty = !loading && query.trim() && results.length === 0;
  const showPlaceholder = !query.trim();

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={8}>
          <Text style={styles.backArrow}>←</Text>
        </Pressable>
        <TextInput
          ref={inputRef}
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder="Search…"
          placeholderTextColor={colors.ink3}
          style={styles.input}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      {/* Tabs */}
      <View style={styles.tabRow}>
        {TABS.map(t => (
          <Pressable key={t.key} style={styles.tabItem} onPress={() => setTab(t.key)}>
            <Text style={[styles.tabLabel, tab === t.key && styles.tabLabelActive]}>
              {t.label}
            </Text>
            {tab === t.key && <View style={styles.tabUnderline} />}
          </Pressable>
        ))}
      </View>

      {/* Loading */}
      {loading && (
        <View style={styles.loaderRow}>
          <ActivityIndicator color="#E8491D" />
        </View>
      )}

      {/* Results */}
      {!loading && showPlaceholder && (
        <EmptyState
          icon="🔍"
          title="Search for videos, creators and products"
        />
      )}

      {!loading && showEmpty && (
        <EmptyState
          icon="🔍"
          title="No results found"
          body={`Try a different search term`}
        />
      )}

      {!loading && !showPlaceholder && results.length > 0 && (
        <FlatList
          data={results as any[]}
          keyExtractor={(item: any) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  backBtn: { padding: 4 },
  backArrow: { fontSize: 22, color: colors.ink },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.ink,
  },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    position: 'relative',
  },
  tabLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink3,
  },
  tabLabelActive: {
    color: colors.ink,
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: '20%',
    right: '20%',
    height: 2,
    backgroundColor: colors.ink,
    borderRadius: 1,
  },
  loaderRow: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  // Video row
  videoRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  videoThumb: { borderRadius: radius.sm },
  videoInfo: { flex: 1, justifyContent: 'center' },
  videoTitle: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 4 },
  videoSub: { fontSize: 12, color: colors.ink3, marginTop: 2 },
  // Creator row
  creatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
  },
  creatorInfo: { flex: 1 },
  creatorName: { fontSize: 15, fontWeight: '700', color: colors.ink },
  creatorSub: { fontSize: 12, color: colors.ink3, marginTop: 2 },
  followBtn: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.40)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 7,
  },
  followingBtn: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'transparent',
  },
  followBtnText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  // Product row
  productRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSoft,
    alignItems: 'center',
  },
  productInfo: { flex: 1 },
  productName: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 4 },
  productPrice: { fontSize: 13, fontWeight: '700', color: colors.accentCta },
  productStore: { fontSize: 12, color: colors.ink3, marginTop: 2 },
});
