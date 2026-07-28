import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/src/auth';
import { COLORS } from '@/src/api';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const router = useRouter();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.surface }} contentContainerStyle={{ paddingBottom: 120 }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Profile</Text>
      </View>
      <View style={styles.card}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{user?.name?.charAt(0)?.toUpperCase()}</Text></View>
        <Text style={styles.name}>{user?.name}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.rolePill}><Text style={styles.rolePillText}>{user?.role?.toUpperCase()}</Text></View>
      </View>

      <View style={styles.section}>
        <Row icon="location-outline" label="Delivery addresses" />
        <Row icon="card-outline" label="Payment methods" />
        <Row icon="notifications-outline" label="Notifications" />
        <Row icon="help-circle-outline" label="Help & support" />
      </View>

      <Pressable testID="logout-btn" onPress={async () => { await logout(); router.replace('/'); }} style={styles.logout}>
        <Ionicons name="log-out-outline" size={20} color={COLORS.error} />
        <Text style={styles.logoutText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({ icon, label }: any) {
  return (
    <Pressable style={styles.row}>
      <Ionicons name={icon} size={20} color={COLORS.onSurface} />
      <Text style={styles.rowText}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.onSurface },
  card: { alignItems: 'center', padding: 24, backgroundColor: COLORS.surfaceSecondary, marginHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border },
  avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: COLORS.brand, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: COLORS.onBrand, fontSize: 32, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '700', color: COLORS.onSurface, marginTop: 12 },
  email: { color: COLORS.muted, marginTop: 2 },
  rolePill: { marginTop: 12, backgroundColor: COLORS.brandTertiary, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  rolePillText: { color: COLORS.brand, fontSize: 11, fontWeight: '800' },
  section: { marginTop: 24, marginHorizontal: 16, backgroundColor: COLORS.surfaceSecondary, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border },
  rowText: { flex: 1, color: COLORS.onSurface, fontSize: 15, fontWeight: '500' },
  logout: { marginTop: 24, marginHorizontal: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: COLORS.error },
  logoutText: { color: COLORS.error, fontWeight: '700' },
});
