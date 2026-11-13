/**
 * MainTabNavigator — 5-tab bottom nav using simple React state.
 * NO external navigation library. Renders the correct screen based on activeTab.
 *
 * Tabs: Feed | Discover | Deals | Activity | Profile
 *
 * PERFORMANCE: a visited tab is KEPT MOUNTED (hidden, not unmounted).
 *
 * The previous version rendered `{renderScreen(activeTab)}`, so every tap
 * unmounted the outgoing screen and mounted a brand new one. That made React
 * throw away all state and re-run the screen's mount effect, which re-fetched
 * the whole list from the network on every single tab switch - the reason
 * switching sections felt like a full page load.
 *
 * Now a tab is mounted the first time it is opened and then stays mounted
 * (hidden via `display: none`), so:
 *   - the second visit to a tab renders instantly from the already-fetched data,
 *   - scroll position and local state survive a tab round trip,
 *   - the API response cache in `src/lib/api.ts` serves the first paint.
 */

import React, { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import type { TabScreen } from './types';
import { TABS } from './types';

// Screen imports
import { FeedScreen } from '../features/feed/FeedScreen';
import { DiscoverScreen } from '../features/discover/DiscoverScreen';
import { DealsScreen } from '../features/deals/DealsScreen';
import { ActivityScreen } from '../features/activity/ActivityScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';

function renderScreen(tab: TabScreen) {
  switch (tab) {
    case 'feed':
      return <FeedScreen />;
    case 'discover':
      return <DiscoverScreen />;
    case 'deals':
      return <DealsScreen />;
    case 'activity':
      return <ActivityScreen />;
    case 'profile':
      return <ProfileScreen />;
    default:
      return <FeedScreen />;
  }
}

/**
 * Endpoints the tabs read on mount. Warming them after the first paint means
 * the first tap on a cold tab renders from cache instead of showing a spinner
 * for the length of a network round trip.
 */
const TAB_PREFETCH: Record<TabScreen, string[]> = {
  feed: ['/api/feed?limit=12&tab=for-you'],
  discover: ['/api/feed?limit=20&tab=for-you'],
  deals: ['/api/deals?limit=20'],
  activity: ['/api/notifications?limit=20'],
  profile: ['/api/me'],
};

export function MainTabNavigator() {
  const [activeTab, setActiveTab] = useState<TabScreen>('feed');
  const [visited, setVisited] = useState<TabScreen[]>(['feed']);

  useEffect(() => {
    // Warm the other tabs once the first screen has painted. Deferred so it
    // never competes with the feed's own request.
    const timer = setTimeout(async () => {
      const { prefetch } = await import('../lib/api');
      for (const tab of TABS) {
        if (tab.key === 'feed') continue;
        for (const path of TAB_PREFETCH[tab.key]) {
          prefetch(path);
        }
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  const handleSelect = (tab: TabScreen) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setVisited((prev) => (prev.includes(tab) ? prev : [...prev, tab]));
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* Screen area */}
      <View style={styles.screenContainer}>
        {visited.map((tab) => {
          const isActive = tab === activeTab;
          return (
            <View
              key={tab}
              style={[styles.screen, !isActive && styles.screenHidden]}
              pointerEvents={isActive ? 'auto' : 'none'}
              accessibilityElementsHidden={!isActive}
              importantForAccessibility={isActive ? 'auto' : 'no-hide-descendants'}
            >
              {renderScreen(tab)}
            </View>
          );
        })}
      </View>

      {/* Tab bar */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              style={styles.tabItem}
              onPress={() => handleSelect(tab.key)}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
            >
              <Text
                style={[styles.tabIcon, isActive ? styles.tabIconActive : styles.tabIconInactive]}
              >
                {tab.icon}
              </Text>
              <Text
                style={[styles.tabLabel, isActive ? styles.tabLabelActive : styles.tabLabelInactive]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  screenContainer: {
    flex: 1,
  },
  screen: {
    flex: 1,
  },
  screenHidden: {
    display: 'none',
  },
  tabBar: {
    backgroundColor: '#000000',
    borderTopColor: 'rgba(255,255,255,0.10)',
    borderTopWidth: 1,
    height: 72,
    flexDirection: 'row',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabIcon: {
    fontSize: 20,
  },
  tabIconActive: {
    color: '#FFFFFF',
  },
  tabIconInactive: {
    color: 'rgba(255,255,255,0.45)',
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  tabLabelActive: {
    color: '#FFFFFF',
  },
  tabLabelInactive: {
    color: 'rgba(255,255,255,0.45)',
  },
});
