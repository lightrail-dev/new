import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

const STATUS_LABEL: Record<string, string> = {
  placed: 'Placed',
  assigned: 'Shopper assigned',
  shopping: 'Shopping',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export default function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { const o = await api.orders() as any[]; setOrders(o); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Your Orders</Text>
      </View>
      <FlatList
        data={orders}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={COLORS.brand} />}
        ListEmptyComponent={<Text style={styles.empty}>No orders yet — shop something delicious!</Text>}
        renderItem={({ item }) => (
          <Pressable testID={`order-${item.id}`} onPress={() => router.push(`/(customer)/tracking/${item.id}` as any)} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.orderId}>Order #{item.id.slice(0, 8)}</Text>
              <View style={[styles.pill, { backgroundColor: item.status === 'delivered' ? '#DFEBE1' : '#EEDDCC' }]}>
                <Text style={[styles.pillText, { color: item.status === 'delivered' ? COLORS.success : COLORS.brand }]}>{STATUS_LABEL[item.status]}</Text>
              </View>
            </View>
            <Text style={styles.orderInfo}>{item.items.length} item(s) · ${item.total.toFixed(2)}</Text>
            <Text style={styles.orderAddr} numberOfLines={1}>{item.delivery_address}</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.orderDate}>{new Date(item.created_at).toLocaleString()}</Text>
              <View style={styles.trackRow}>
                <Text style={styles.trackText}>Track</Text>
                <Ionicons name="chevron-forward" size={16} color={COLORS.brand} />
              </View>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.onSurface },
  empty: { textAlign: 'center', color: COLORS.muted, marginTop: 40 },
  card: { backgroundColor: COLORS.surfaceSecondary, padding: 14, borderRadius: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  orderId: { fontWeight: '700', color: COLORS.onSurface },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 11, fontWeight: '700' },
  orderInfo: { color: COLORS.onSurface, marginTop: 6 },
  orderAddr: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  orderDate: { color: COLORS.muted, fontSize: 11 },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  trackText: { color: COLORS.brand, fontWeight: '700', fontSize: 13 },
});
