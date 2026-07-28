import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';
import { useAuth } from '@/src/auth';

export default function DriverDashboard() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { const o = await api.availableOrders() as any[]; setOrders(o); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]));

  async function accept(id: string) {
    await api.acceptOrder(id);
    router.push(`/(driver)/active` as any);
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.greet}>Good day, {user?.name?.split(' ')[0]}</Text>
        <Text style={styles.sub}>Available orders nearby</Text>
      </View>

      <FlatList
        data={orders}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={COLORS.brand} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="bicycle-outline" size={72} color={COLORS.borderStrong} />
            <Text style={styles.emptyTitle}>No orders right now</Text>
            <Text style={styles.emptySub}>Hang tight — new orders appear here.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const payout = +(item.delivery_fee + item.tip + item.subtotal * 0.05).toFixed(2);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View>
                  <Text style={styles.orderId}>Order #{item.id.slice(0, 8)}</Text>
                  <Text style={styles.addr} numberOfLines={1}>{item.delivery_address}</Text>
                </View>
                <Text style={styles.payout}>${payout.toFixed(2)}</Text>
              </View>
              <View style={styles.metaRow}>
                <View style={styles.metaChip}><Ionicons name="basket-outline" size={14} color={COLORS.brand} /><Text style={styles.metaText}>{item.items.length} items</Text></View>
                <View style={styles.metaChip}><Ionicons name="person-outline" size={14} color={COLORS.brand} /><Text style={styles.metaText}>{item.customer_name}</Text></View>
                <View style={styles.metaChip}><Ionicons name="time-outline" size={14} color={COLORS.brand} /><Text style={styles.metaText}>~30 min</Text></View>
              </View>
              <Pressable testID={`accept-${item.id}`} onPress={() => accept(item.id)} style={styles.acceptBtn}>
                <Text style={styles.acceptText}>Accept order</Text>
                <Ionicons name="arrow-forward" size={18} color={COLORS.onBrand} />
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  greet: { fontSize: 24, fontWeight: '800', color: COLORS.onSurface },
  sub: { color: COLORS.muted, marginTop: 4 },
  empty: { alignItems: 'center', padding: 40, marginTop: 40 },
  emptyTitle: { fontWeight: '700', fontSize: 18, marginTop: 12, color: COLORS.onSurface },
  emptySub: { color: COLORS.muted, marginTop: 6 },
  card: { backgroundColor: COLORS.surfaceSecondary, padding: 16, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: COLORS.border },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { fontWeight: '800', color: COLORS.onSurface },
  addr: { color: COLORS.muted, marginTop: 2, fontSize: 12, maxWidth: 220 },
  payout: { fontSize: 22, fontWeight: '800', color: COLORS.brandSecondary },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  metaChip: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: COLORS.brandTertiary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  metaText: { color: COLORS.brand, fontSize: 12, fontWeight: '600' },
  acceptBtn: { marginTop: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, backgroundColor: COLORS.brand, paddingVertical: 14, borderRadius: 12 },
  acceptText: { color: COLORS.onBrand, fontWeight: '800' },
});
