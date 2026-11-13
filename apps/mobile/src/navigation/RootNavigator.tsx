/**
 * RootNavigator — auth gate.
 *
 * Subscribes to Supabase auth state via AuthContext.
 * Shows ActivityIndicator while loading, AuthStack when signed-out,
 * MainTabNavigator when signed-in.
 */

import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AuthProvider, useAuth } from '../features/auth/AuthContext';
import { AuthStack } from '../features/auth/AuthStack';
import { MainTabNavigator } from './MainTabNavigator';

function RootGate() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator color="#E8491D" size="large" />
      </View>
    );
  }

  if (!user) {
    return <AuthStack />;
  }

  return <MainTabNavigator />;
}

export function RootNavigator() {
  return (
    <AuthProvider>
      <RootGate />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
