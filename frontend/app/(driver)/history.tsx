import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { api, COLORS } from '@/src/api';

export default function History() {
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try { const o = await api.orders() as any[]; setOrders(o.filter((x) => x.status === 'delivered')); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const earnings = orders.reduce((a, o) => a + (o.delivery_fee || 0) + (o.tip || 0) + (o.subtotal * 0.05 || 0), 0);

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Deliveries</Text>
        <View style={styles.card}>
          <Text style={styles.stat}>${earnings.toFixed(2)}</Text>
          <Text style={styles.label}>Lifetime earnings · {orders.length} delivered</Text>
        </View>
      </View>
      <FlatList
        data={orders}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        ListEmptyComponent={<Text style={{ textAlign: 'center', color: COLORS.muted, marginTop: 40 }}>No completed deliveries yet.</Text>}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Order #{item.id.slice(0, 8)}</Text>
              <Text style={styles.rowSub}>{item.customer_name} · {new Date(item.created_at).toLocaleDateString()}</Text>
            </View>
            <Text style={styles.rowVal}>${(item.delivery_fee + item.tip + item.subtotal * 0.05).toFixed(2)}</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.onSurface },
  card: { marginTop: 16, backgroundColor: COLORS.surfaceInverse, padding: 20, borderRadius: 16 },
  stat: { color: COLORS.brandTertiary, fontSize: 32, fontWeight: '800' },
  label: { color: COLORS.onSurfaceInverse, opacity: 0.7, marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  rowTitle: { fontWeight: '700', color: COLORS.onSurface },
  rowSub: { color: COLORS.muted, marginTop: 2, fontSize: 12 },
  rowVal: { fontWeight: '800', color: COLORS.brand, fontSize: 16 },
});
