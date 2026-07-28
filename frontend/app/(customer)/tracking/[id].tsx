import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';
import { MapView, Marker } from '@/src/components/MapView';

const STATUS_STEPS = [
  { key: 'placed', label: 'Order placed', icon: 'checkmark-circle' },
  { key: 'assigned', label: 'Shopper assigned', icon: 'person-circle' },
  { key: 'shopping', label: 'Shopping', icon: 'basket' },
  { key: 'out_for_delivery', label: 'Out for delivery', icon: 'bicycle' },
  { key: 'delivered', label: 'Delivered', icon: 'home' },
];

export default function Tracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [order, setOrder] = useState<any>(null);

  useEffect(() => {
    let alive = true;
    async function load() {
      try { const o = await api.order(id!); if (alive) setOrder(o); } catch {}
    }
    load();
    const t = setInterval(load, 5000);
    return () => { alive = false; clearInterval(t); };
  }, [id]);

  if (!order) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  const currentIdx = STATUS_STEPS.findIndex((s) => s.key === order.status);
  const dLat = order.delivery_lat;
  const dLng = order.delivery_lng;
  const drv = order.driver_location;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} testID="back"><Ionicons name="chevron-back" size={26} color={COLORS.onSurface} /></Pressable>
        <Text style={styles.title}>Order #{order.id.slice(0, 8)}</Text>
        <View style={{ width: 26 }} />
      </View>

      <View style={styles.map}>
        <MapView
          style={StyleSheet.absoluteFill}
          initialRegion={{ latitude: dLat, longitude: dLng, latitudeDelta: 0.04, longitudeDelta: 0.04 }}
        >
          <Marker coordinate={{ latitude: dLat, longitude: dLng }} title="Delivery" pinColor={COLORS.brand} />
          {drv && <Marker coordinate={{ latitude: drv.latitude, longitude: drv.longitude }} title={drv.driver_name || 'Driver'} pinColor={COLORS.brandSecondary} />}
        </MapView>
      </View>

      <ScrollView style={styles.sheet} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40 }}>
        <View style={styles.handle} />
        <Text style={styles.status}>{STATUS_STEPS[Math.max(0, currentIdx)].label}</Text>
        <Text style={styles.eta}>Est. delivery in 25–35 min</Text>
        {order.driver_name && <Text style={styles.driver}>👤 {order.driver_name}</Text>}

        <View style={styles.timeline}>
          {STATUS_STEPS.map((s, i) => {
            const done = i <= currentIdx;
            return (
              <View key={s.key} style={styles.step}>
                <View style={[styles.dot, done && { backgroundColor: COLORS.brand, borderColor: COLORS.brand }]}>
                  {done && <Ionicons name="checkmark" size={12} color={COLORS.onBrand} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stepLabel, done && { color: COLORS.onSurface, fontWeight: '700' }]}>{s.label}</Text>
                </View>
                {i < STATUS_STEPS.length - 1 && <View style={[styles.stepLine, i < currentIdx && { backgroundColor: COLORS.brand }]} />}
              </View>
            );
          })}
        </View>

        <Text style={styles.sec}>Items</Text>
        {order.items.map((it: any) => (
          <View key={it.product_id} style={styles.itemRow}>
            <Text style={styles.itemName} numberOfLines={1}>{it.quantity} × {it.name}</Text>
            <Text style={styles.itemPrice}>${(it.price * it.quantity).toFixed(2)}</Text>
          </View>
        ))}

        <View style={styles.totalRow}><Text style={styles.totalLabel}>Total paid</Text><Text style={styles.totalVal}>${order.total.toFixed(2)}</Text></View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.surface, zIndex: 2 },
  title: { fontSize: 16, fontWeight: '800', color: COLORS.onSurface },
  map: { height: 280, backgroundColor: COLORS.surfaceTertiary },
  sheet: { flex: 1, backgroundColor: COLORS.surface, marginTop: -20, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.borderStrong, marginBottom: 12 },
  status: { fontSize: 22, fontWeight: '800', color: COLORS.onSurface },
  eta: { color: COLORS.muted, marginTop: 4 },
  driver: { marginTop: 6, color: COLORS.brand, fontWeight: '600' },
  timeline: { marginTop: 20 },
  step: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, position: 'relative' },
  dot: { width: 22, height: 22, borderRadius: 11, backgroundColor: COLORS.surfaceSecondary, borderWidth: 2, borderColor: COLORS.borderStrong, marginRight: 12, alignItems: 'center', justifyContent: 'center' },
  stepLabel: { color: COLORS.muted, fontSize: 14 },
  stepLine: { position: 'absolute', left: 10, top: 30, width: 2, height: 20, backgroundColor: COLORS.border },
  sec: { fontWeight: '700', marginTop: 20, marginBottom: 8, color: COLORS.onSurface },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  itemName: { color: COLORS.onSurface, flex: 1, marginRight: 8 },
  itemPrice: { color: COLORS.muted },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderColor: COLORS.border },
  totalLabel: { fontWeight: '700', color: COLORS.onSurface },
  totalVal: { fontWeight: '800', fontSize: 20, color: COLORS.brand },
});
