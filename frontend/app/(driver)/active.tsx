import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';
import DeliveryCameraModal from '@/src/components/DeliveryCameraModal';

const ITEM_STATUS: Record<string, { label: string; color: string; bg: string }> = {
  pending: { label: 'Pending', color: COLORS.muted, bg: COLORS.surfaceTertiary },
  found: { label: 'Found', color: COLORS.success, bg: '#DFEBE1' },
  substituted: { label: 'Substituted', color: COLORS.warning, bg: '#FFF3DA' },
  unavailable: { label: 'Unavailable', color: COLORS.error, bg: '#F8DDDA' },
};

export default function DriverActive() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [cameraOpen, setCameraOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const orders = await api.orders() as any[];
      const active = orders.find((o) => ['assigned', 'shopping', 'out_for_delivery'].includes(o.status));
      setOrder(active || null);
    } finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function setItem(pid: string, status: string) {
    const o = await api.updateItemStatus(order.id, pid, status);
    setOrder(o);
  }

  async function startShopping() {
    const o = await api.startShopping(order.id);
    setOrder(o);
  }
  async function outForDelivery() {
    const o = await api.outForDelivery(order.id);
    setOrder(o);
  }
  async function deliver(photoBase64: string) {
    const o = await api.deliver(order.id, photoBase64);
    setOrder(o);
    router.push('/(driver)' as any);
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;
  if (!order) return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}><Text style={styles.title}>Active</Text></View>
      <View style={styles.empty}>
        <Ionicons name="checkmark-done-outline" size={64} color={COLORS.borderStrong} />
        <Text style={styles.emptyTitle}>No active order</Text>
        <Text style={styles.emptySub}>Accept an order from Dashboard to start shopping.</Text>
      </View>
    </View>
  );

  const allDone = order.items.every((it: any) => it.status !== 'pending');

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Order #{order.id.slice(0, 8)}</Text>
        <Text style={styles.sub}>{order.status.replace(/_/g, ' ')}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200 }}>
        <View style={styles.addrCard}>
          <Ionicons name="location" size={20} color={COLORS.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.addrTitle}>Deliver to {order.customer_name}</Text>
            <Text style={styles.addrText}>{order.delivery_address}</Text>
          </View>
        </View>

        <Text style={styles.sec}>Shopping checklist</Text>
        {order.items.map((it: any) => {
          const s = ITEM_STATUS[it.status] || ITEM_STATUS.pending;
          return (
            <View key={it.product_id} style={styles.itemRow} testID={`item-${it.product_id}`}>
              <Image source={{ uri: it.image_url }} style={styles.itemImg} />
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName} numberOfLines={2}>{it.name}</Text>
                <Text style={styles.itemUnit}>{it.quantity} × {it.unit}</Text>
                <View style={[styles.itemStatus, { backgroundColor: s.bg }]}><Text style={[styles.itemStatusText, { color: s.color }]}>{s.label}</Text></View>
              </View>
              <View style={styles.itemActions}>
                <Pressable testID={`found-${it.product_id}`} onPress={() => setItem(it.product_id, 'found')} style={[styles.miniBtn, { backgroundColor: COLORS.success }]}><Ionicons name="checkmark" size={16} color="#fff" /></Pressable>
                <Pressable testID={`sub-${it.product_id}`} onPress={() => setItem(it.product_id, 'substituted')} style={[styles.miniBtn, { backgroundColor: COLORS.warning }]}><Ionicons name="swap-horizontal" size={16} color="#fff" /></Pressable>
                <Pressable testID={`unavail-${it.product_id}`} onPress={() => setItem(it.product_id, 'unavailable')} style={[styles.miniBtn, { backgroundColor: COLORS.error }]}><Ionicons name="close" size={16} color="#fff" /></Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 96 }]}>
        {order.status === 'assigned' && (
          <Pressable testID="start-shopping" onPress={startShopping} style={styles.primary}><Text style={styles.primaryText}>Start shopping</Text></Pressable>
        )}
        {order.status === 'shopping' && (
          <Pressable testID="out-for-delivery" disabled={!allDone} onPress={outForDelivery} style={[styles.primary, !allDone && { opacity: 0.5 }]}><Text style={styles.primaryText}>Head out for delivery</Text></Pressable>
        )}
        {order.status === 'out_for_delivery' && (
          <Pressable testID="mark-delivered" onPress={() => setCameraOpen(true)} style={styles.primary}><Text style={styles.primaryText}>Take proof photo & deliver</Text></Pressable>
        )}
      </View>

      <DeliveryCameraModal
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={async (b64) => { await deliver(b64); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.onSurface },
  sub: { color: COLORS.muted, marginTop: 4, textTransform: 'capitalize' },
  empty: { alignItems: 'center', padding: 40, marginTop: 40 },
  emptyTitle: { fontWeight: '700', fontSize: 18, marginTop: 12, color: COLORS.onSurface },
  emptySub: { color: COLORS.muted, marginTop: 6, textAlign: 'center' },
  addrCard: { flexDirection: 'row', gap: 12, backgroundColor: COLORS.brandTertiary, padding: 14, borderRadius: 14 },
  addrTitle: { fontWeight: '700', color: COLORS.onSurface },
  addrText: { color: COLORS.muted, marginTop: 2, fontSize: 12 },
  sec: { fontWeight: '800', fontSize: 16, color: COLORS.onSurface, marginTop: 20, marginBottom: 8 },
  itemRow: { flexDirection: 'row', gap: 12, padding: 12, backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  itemImg: { width: 60, height: 60, borderRadius: 10, backgroundColor: COLORS.surfaceTertiary },
  itemName: { fontWeight: '600', color: COLORS.onSurface, fontSize: 13 },
  itemUnit: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  itemStatus: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, marginTop: 6 },
  itemStatusText: { fontSize: 10, fontWeight: '700' },
  itemActions: { gap: 6, justifyContent: 'center' },
  miniBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  primary: { backgroundColor: COLORS.brand, padding: 16, borderRadius: 14, alignItems: 'center' },
  primaryText: { color: COLORS.onBrand, fontWeight: '800', fontSize: 16 },
});
