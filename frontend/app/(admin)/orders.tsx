import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

const FILTERS = ['all', 'placed', 'assigned', 'shopping', 'out_for_delivery', 'delivered'];

export default function AdminOrders() {
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  const load = useCallback(async () => {
    try { const o = await api.orders() as any[]; setOrders(o); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = filter === 'all' ? orders : orders.filter((o) => o.status === filter);

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>All Orders</Text>
      </View>
      <View style={styles.chipRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, alignItems: 'center' }}>
          {FILTERS.map((f) => (
            <Pressable key={f} testID={`filter-${f}`} onPress={() => setFilter(f)} style={[styles.chip, filter === f && styles.chipActive]}>
              <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>{f.replace(/_/g, ' ')}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        ListEmptyComponent={<Text style={{ color: COLORS.muted, textAlign: 'center', marginTop: 40 }}>No orders match this filter.</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.orderId}>#{item.id.slice(0, 8)}</Text>
              <Text style={styles.total}>${item.total.toFixed(2)}</Text>
            </View>
            <Text style={styles.customer}>{item.customer_name} · {item.items.length} items</Text>
            <Text style={styles.addr} numberOfLines={1}>{item.delivery_address}</Text>
            <View style={styles.rowBetween}>
              <View style={styles.pill}><Text style={styles.pillText}>{item.status.replace(/_/g, ' ')}</Text></View>
              <Text style={styles.driver}>{item.driver_name || '— unassigned —'}</Text>
            </View>
            {item.driver_id && item.status !== 'delivered' && (
              <Pressable testID={`admin-reassign-${item.id}`} onPress={async () => { await api.reassign(item.id); load(); }} style={styles.reassign}>
                <Ionicons name="swap-horizontal" size={16} color={COLORS.brand} />
                <Text style={styles.reassignText}>Reassign driver</Text>
              </Pressable>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.onSurface },
  chipRow: { height: 56, justifyContent: 'center' },
  chip: { height: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chipActive: { backgroundColor: COLORS.onSurface, borderColor: COLORS.onSurface },
  chipText: { color: COLORS.onSurface, fontWeight: '600', fontSize: 12, textTransform: 'capitalize' },
  chipTextActive: { color: '#fff' },
  card: { backgroundColor: COLORS.surfaceSecondary, padding: 14, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  orderId: { fontWeight: '700', color: COLORS.onSurface },
  total: { fontWeight: '800', color: COLORS.brand },
  customer: { color: COLORS.onSurface, marginTop: 4 },
  addr: { color: COLORS.muted, marginTop: 2, fontSize: 12 },
  pill: { backgroundColor: COLORS.brandTertiary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { color: COLORS.brand, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
  driver: { color: COLORS.muted, fontSize: 12 },
  reassign: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingVertical: 10, borderRadius: 10, backgroundColor: COLORS.brandTertiary },
  reassignText: { color: COLORS.brand, fontWeight: '700', fontSize: 13 },
});
