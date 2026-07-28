import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Platform, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';
import { MapView, Marker } from '@/src/components/MapView';

export default function GodsView() {
  const insets = useSafeAreaInsets();
  const [locations, setLocations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      const [l, o, a] = await Promise.all([api.driversLocations(), api.orders(), api.analytics()]);
      setLocations(l as any[]);
      setOrders((o as any[]).filter((x) => ['placed', 'assigned', 'shopping', 'out_for_delivery'].includes(x.status)));
      setAnalytics(a);
    } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]));

  const initialRegion = {
    latitude: locations[0]?.latitude ?? orders[0]?.delivery_lat ?? 40.7128,
    longitude: locations[0]?.longitude ?? orders[0]?.delivery_lng ?? -74.0060,
    latitudeDelta: 0.2,
    longitudeDelta: 0.2,
  };

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={styles.map}>
        <MapView style={StyleSheet.absoluteFill} initialRegion={initialRegion}>
          {locations.map((l) => (
            <Marker key={l.driver_id} coordinate={{ latitude: l.latitude, longitude: l.longitude }} title={l.driver_name || 'Driver'} pinColor={COLORS.brandSecondary} />
          ))}
          {orders.map((o) => (
            <Marker key={o.id} coordinate={{ latitude: o.delivery_lat, longitude: o.delivery_lng }} title={`Order ${o.id.slice(0,6)}`} pinColor={COLORS.brand} />
          ))}
        </MapView>
      </View>

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.brand}>God's View</Text>
        <View style={styles.statRow}>
          <View style={styles.stat}><Text style={styles.statNum}>{orders.length}</Text><Text style={styles.statLbl}>Active</Text></View>
          <View style={styles.stat}><Text style={styles.statNum}>{locations.length}</Text><Text style={styles.statLbl}>Drivers</Text></View>
          <View style={styles.stat}><Text style={styles.statNum}>${(analytics?.revenue || 0).toFixed(0)}</Text><Text style={styles.statLbl}>Revenue</Text></View>
        </View>
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 96 }]}>
        <View style={styles.handle} />
        <Text style={styles.sheetTitle}>Active orders ({orders.length})</Text>
        <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={{ paddingBottom: 8 }}>
          {orders.length === 0 && <Text style={{ color: COLORS.muted, padding: 16 }}>No active orders.</Text>}
          {orders.map((o) => (
            <View key={o.id} style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderTitle}>#{o.id.slice(0, 8)} · {o.customer_name}</Text>
                <Text style={styles.orderSub} numberOfLines={1}>{o.delivery_address}</Text>
                <View style={styles.pillRow}>
                  <View style={[styles.pill, { backgroundColor: COLORS.brandTertiary }]}><Text style={styles.pillText}>{o.status.replace(/_/g, ' ')}</Text></View>
                  <Text style={styles.orderTotal}>${o.total.toFixed(2)}</Text>
                </View>
              </View>
              {o.driver_name ? (
                <Pressable testID={`reassign-${o.id}`} onPress={async () => { await api.reassign(o.id); load(); }} style={styles.reassignBtn}>
                  <Ionicons name="swap-horizontal" size={16} color={COLORS.brand} />
                  <Text style={styles.reassignText}>Reassign</Text>
                </Pressable>
              ) : (
                <View style={styles.unassigned}><Text style={styles.unassignedText}>Unassigned</Text></View>
              )}
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, padding: 16, backgroundColor: 'rgba(255,255,255,0.92)', borderBottomWidth: 1, borderBottomColor: COLORS.border },
  brand: { fontSize: 22, fontWeight: '800', color: COLORS.onSurface },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  stat: { flex: 1, backgroundColor: COLORS.surfaceInverse, borderRadius: 12, padding: 10, alignItems: 'center' },
  statNum: { color: COLORS.brandTertiary, fontWeight: '800', fontSize: 18 },
  statLbl: { color: '#fff', fontSize: 10, opacity: 0.8, marginTop: 2 },
  sheet: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: COLORS.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, borderTopWidth: 1, borderTopColor: COLORS.border },
  handle: { alignSelf: 'center', width: 40, height: 4, backgroundColor: COLORS.borderStrong, borderRadius: 2, marginBottom: 12 },
  sheetTitle: { fontWeight: '800', fontSize: 15, marginBottom: 8, color: COLORS.onSurface },
  row: { flexDirection: 'row', gap: 12, padding: 12, backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  orderTitle: { fontWeight: '700', color: COLORS.onSurface },
  orderSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  pillRow: { flexDirection: 'row', gap: 8, marginTop: 6, alignItems: 'center' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { color: COLORS.brand, fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  orderTotal: { color: COLORS.brand, fontWeight: '700', fontSize: 12 },
  reassignBtn: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: COLORS.brandTertiary, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  reassignText: { color: COLORS.brand, fontWeight: '700', fontSize: 12 },
  unassigned: { backgroundColor: COLORS.surfaceTertiary, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },
  unassignedText: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
});
