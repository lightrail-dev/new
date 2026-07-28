import React from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Share, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/src/auth';
import { COLORS } from '@/src/api';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, logout, refresh } = useAuth();
  const router = useRouter();

  async function shareReferral() {
    if (!user?.referral_code) return;
    const msg = `Get authentic African groceries on Teedeux Mart! Use my code ${user.referral_code} at signup and we both get $10 store credit. https://teedeux.app`;
    try {
      if (Platform.OS === 'web' && (navigator as any)?.share) {
        await (navigator as any).share({ text: msg });
      } else if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(msg);
        alert('Referral message copied to clipboard!');
      } else {
        await Share.share({ message: msg });
      }
    } catch {}
  }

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

      {user?.role === 'customer' && (
        <View style={styles.referCard}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.referTitle}>Refer & earn $10</Text>
              <Text style={styles.referSub}>Share your code — you both get $10 on their first paid order.</Text>
            </View>
            <View style={styles.creditsBadge}>
              <Text style={styles.creditsLabel}>Credits</Text>
              <Text style={styles.creditsVal}>${(user?.credits || 0).toFixed(2)}</Text>
            </View>
          </View>
          <View style={styles.codeRow}>
            <Text testID="referral-code" style={styles.codeText}>{user?.referral_code}</Text>
            <Pressable testID="share-referral" onPress={shareReferral} style={styles.shareBtn}>
              <Ionicons name="share-social" size={16} color={COLORS.onBrand} />
              <Text style={styles.shareText}>Share</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Pressable style={styles.row} onPress={refresh} testID="refresh-profile">
          <Ionicons name="refresh-outline" size={20} color={COLORS.onSurface} />
          <Text style={styles.rowText}>Refresh account</Text>
          <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
        </Pressable>
        <Row icon="location-outline" label="Delivery addresses" />
        <Row icon="card-outline" label="Payment methods" />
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
  referCard: { marginTop: 20, marginHorizontal: 16, padding: 16, borderRadius: 16, backgroundColor: COLORS.surfaceInverse },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  referTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  referSub: { color: COLORS.brandTertiary, marginTop: 4, fontSize: 12, maxWidth: 220 },
  creditsBadge: { alignItems: 'flex-end' },
  creditsLabel: { color: COLORS.brandTertiary, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
  creditsVal: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 2 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, backgroundColor: 'rgba(255,255,255,0.1)', padding: 12, borderRadius: 12 },
  codeText: { flex: 1, color: '#fff', fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  shareBtn: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: COLORS.brand },
  shareText: { color: COLORS.onBrand, fontWeight: '700' },
  section: { marginTop: 20, marginHorizontal: 16, backgroundColor: COLORS.surfaceSecondary, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.border },
  row: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border },
  rowText: { flex: 1, color: COLORS.onSurface, fontSize: 15, fontWeight: '500' },
  logout: { marginTop: 20, marginHorizontal: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', padding: 16, borderRadius: 14, borderWidth: 1, borderColor: COLORS.error },
  logoutText: { color: COLORS.error, fontWeight: '700' },
});
