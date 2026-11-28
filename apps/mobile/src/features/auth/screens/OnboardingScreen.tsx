/**
 * OnboardingScreen — hashtag interest picker.
 *
 * Shows a grid of multi-select chips. On completion, POSTs selected hashtags
 * to the Getnayi onboarding API, then calls onComplete().
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { AuthNavigationProps } from '../../../navigation/types';
import { apiPost } from '../../../lib/api';

const HASHTAGS = [
  '#beauty',
  '#skincare',
  '#tech',
  '#gadgets',
  '#home',
  '#kitchen',
  '#fashion',
  '#fitness',
  '#food',
  '#travel',
  '#baby',
  '#pets',
];

interface Props extends AuthNavigationProps {
  onComplete: () => void;
}

export function OnboardingScreen({ onComplete }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (tag: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(tag)) {
        next.delete(tag);
      } else {
        next.add(tag);
      }
      return next;
    });
  };

  const handleContinue = async () => {
    // Nothing picked is a skip: no request, nothing to persist.
    if (selected.size === 0) {
      onComplete();
      return;
    }
    setLoading(true);
    setError(null);
    try {
      // `apiPost` attaches the Supabase access token; the endpoint rejects
      // anonymous callers, and a bare `fetch` here always 401'd.
      await apiPost('/api/onboarding/hashtags', {
        hashtags: Array.from(selected),
      });
      onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save interests');
    } finally {
      setLoading(false);
    }
  };

  const canSkip = selected.size === 0;

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title}>What are you into?</Text>
          <Text style={styles.subtitle}>
            Pick topics you love — your feed will thank you.
          </Text>
        </View>

        {/* Chip grid */}
        <View style={styles.grid}>
          {HASHTAGS.map((tag) => {
            const active = selected.has(tag);
            return (
              <Pressable
                key={tag}
                onPress={() => toggle(tag)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {tag}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [
              styles.ctaButton,
              canSkip && styles.ctaButtonSecondary,
              pressed && !canSkip && styles.ctaPressed,
            ]}
            onPress={handleContinue}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.ctaText}>
                {canSkip ? 'Skip for now' : `Continue (${selected.size} selected)`}
              </Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingBottom: 48,
  },
  header: {
    paddingTop: 48,
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.45)',
    marginTop: 8,
    lineHeight: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 32,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#111318',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  chipActive: {
    backgroundColor: 'rgba(232,73,29,0.15)',
    borderColor: '#E8491D',
  },
  chipText: {
    color: 'rgba(255,255,255,0.70)',
    fontSize: 14,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#E8491D',
  },
  errorText: {
    color: '#FE2C55',
    fontSize: 13,
    marginBottom: 12,
  },
  actions: {
    gap: 12,
  },
  ctaButton: {
    backgroundColor: '#C93E17',
    borderRadius: 12,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ctaButtonSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.20)',
  },
  ctaPressed: {
    backgroundColor: '#B23511',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
