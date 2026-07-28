import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [cart, setCart] = useState<any>({ items: [], subtotal: 0 });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { const c: any = await api.cart(); setCart(c); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function updateQty(pid: string, qty: number) {
    const c: any = await api.updateCart(pid, qty);
    setCart(c);
  }

  const deliveryFee = 4.99;
  const serviceFee = +(cart.subtotal * 0.05).toFixed(2);
  const tax = +(cart.subtotal * 0.08).toFixed(2);
  const total = +(cart.subtotal + deliveryFee + serviceFee + tax).toFixed(2);

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>Your Cart</Text>
        <Text style={styles.sub}>{cart.items.length} item(s)</Text>
      </View>

      {cart.items.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="basket-outline" size={72} color={COLORS.borderStrong} />
          <Text style={styles.emptyTitle}>Your basket is empty</Text>
          <Text style={styles.emptySub}>Start shopping to fill it with African goodness.</Text>
          <Pressable onPress={() => router.push('/(customer)')} style={styles.cta}>
            <Text style={styles.ctaText}>Start Shopping</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={cart.items}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: 16, paddingBottom: 240 }}
          renderItem={({ item }) => (
            <View style={styles.row} testID={`cart-row-${item.id}`}>
              <Image source={{ uri: item.image_url }} style={styles.img} contentFit="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.unit}>{item.unit}</Text>
                <Text style={styles.price}>${item.price.toFixed(2)}</Text>
              </View>
              <View style={styles.qty}>
                <Pressable testID={`dec-${item.id}`} onPress={() => updateQty(item.id, item.quantity - 1)} style={styles.qtyBtn}><Ionicons name="remove" size={16} color={COLORS.onSurface} /></Pressable>
                <Text style={styles.qtyText}>{item.quantity}</Text>
                <Pressable testID={`inc-${item.id}`} onPress={() => updateQty(item.id, item.quantity + 1)} style={styles.qtyBtn}><Ionicons name="add" size={16} color={COLORS.onSurface} /></Pressable>
              </View>
            </View>
          )}
          ListFooterComponent={
            <View style={styles.summary}>
              <Line label="Subtotal" value={cart.subtotal} />
              <Line label="Delivery" value={deliveryFee} />
              <Line label="Service fee" value={serviceFee} />
              <Line label="Tax" value={tax} />
              <View style={styles.divider} />
              <Line label="Total" value={total} bold />
            </View>
          }
        />
      )}

      {cart.items.length > 0 && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 96 }]}>
          <Pressable testID="checkout-btn" onPress={() => router.push('/(customer)/checkout')} style={styles.checkout}>
            <Text style={styles.checkoutText}>Checkout · ${total.toFixed(2)}</Text>
            <Ionicons name="arrow-forward" size={20} color={COLORS.onBrand} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

function Line({ label, value, bold }: any) {
  return (
    <View style={styles.line}>
      <Text style={[styles.lineLabel, bold && { fontWeight: '700', color: COLORS.onSurface }]}>{label}</Text>
      <Text style={[styles.lineVal, bold && { fontWeight: '700', fontSize: 18 }]}>${value.toFixed(2)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.onSurface },
  sub: { color: COLORS.muted, marginTop: 2 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.onSurface, marginTop: 12 },
  emptySub: { color: COLORS.muted, marginTop: 4, textAlign: 'center' },
  cta: { marginTop: 20, backgroundColor: COLORS.brand, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12 },
  ctaText: { color: COLORS.onBrand, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12, backgroundColor: COLORS.surfaceSecondary, padding: 12, borderRadius: 14, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  img: { width: 68, height: 68, borderRadius: 10, backgroundColor: COLORS.surfaceTertiary },
  name: { fontSize: 14, fontWeight: '600', color: COLORS.onSurface },
  unit: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  price: { fontSize: 14, color: COLORS.brand, fontWeight: '700', marginTop: 6 },
  qty: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.surfaceTertiary, alignItems: 'center', justifyContent: 'center' },
  qtyText: { minWidth: 20, textAlign: 'center', fontWeight: '700', color: COLORS.onSurface },
  summary: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 14, padding: 16, marginTop: 8, borderWidth: 1, borderColor: COLORS.border },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  lineLabel: { color: COLORS.muted, fontSize: 14 },
  lineVal: { color: COLORS.onSurface, fontSize: 14, fontWeight: '600' },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 8 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  checkout: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.brand, paddingHorizontal: 20, paddingVertical: 16, borderRadius: 14 },
  checkoutText: { color: COLORS.onBrand, fontWeight: '700', fontSize: 16 },
});
