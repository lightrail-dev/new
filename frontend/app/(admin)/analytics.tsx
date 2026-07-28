import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

export default function Analytics() {
  const insets = useSafeAreaInsets();
  const [a, setA] = useState<any>(null);
  const load = useCallback(async () => { try { setA(await api.analytics()); } catch {} }, []);
  useFocusEffect(useCallback(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]));

  if (!a) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  const cards = [
    { icon: 'cash-outline', label: 'Revenue (paid)', value: `$${a.revenue.toFixed(2)}`, tone: COLORS.brand },
    { icon: 'receipt-outline', label: 'Total orders', value: a.total_orders, tone: COLORS.brandSecondary },
    { icon: 'checkmark-done-outline', label: 'Delivered', value: a.delivered, tone: COLORS.success },
    { icon: 'flame-outline', label: 'Active', value: a.active, tone: COLORS.warning },
    { icon: 'bicycle-outline', label: 'Drivers', value: a.drivers, tone: COLORS.info },
    { icon: 'people-outline', label: 'Customers', value: a.customers, tone: COLORS.onSurface },
    { icon: 'cube-outline', label: 'Products', value: a.products, tone: COLORS.brand },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: COLORS.surface }} contentContainerStyle={{ paddingBottom: 120 }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Analytics</Text>
        <Text style={styles.sub}>Live performance</Text>
      </View>
      <View style={styles.grid}>
        {cards.map((c) => (
          <View key={c.label} style={styles.card}>
            <View style={[styles.iconWrap, { backgroundColor: c.tone + '22' }]}>
              <Ionicons name={c.icon as any} size={20} color={c.tone} />
            </View>
            <Text style={styles.val}>{c.value}</Text>
            <Text style={styles.lbl}>{c.label}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.onSurface },
  sub: { color: COLORS.muted, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', padding: 12, gap: 12 },
  card: { width: '47%', backgroundColor: COLORS.surfaceSecondary, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  val: { fontSize: 24, fontWeight: '800', color: COLORS.onSurface, marginTop: 12 },
  lbl: { color: COLORS.muted, marginTop: 4, fontSize: 12 },
});
