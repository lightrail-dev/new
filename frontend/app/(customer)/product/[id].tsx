import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [p, setP] = useState<any>(null);
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.product(id!).then(setP); }, [id]);

  async function addToCart() {
    setBusy(true);
    try { await api.addToCart(id!, qty); router.push('/(customer)/cart'); }
    finally { setBusy(false); }
  }

  if (!p) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 160 }}>
        <View style={styles.imgWrap}>
          <Image source={{ uri: p.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          <LinearGradient colors={['rgba(0,0,0,0.4)', 'transparent']} style={styles.scrim} />
          <Pressable testID="back-btn" onPress={() => router.back()} style={[styles.backBtn, { top: insets.top + 8 }]}>
            <Ionicons name="chevron-back" size={22} color="#fff" />
          </Pressable>
          {p.discount_label && <View style={styles.tag}><Text style={styles.tagText}>{p.discount_label}</Text></View>}
        </View>

        <View style={styles.body}>
          <Text style={styles.category}>{p.category}</Text>
          <Text style={styles.name}>{p.name}</Text>
          <Text style={styles.unit}>{p.unit}</Text>
          <Text style={styles.price}>${p.price.toFixed(2)}</Text>
          <Text style={styles.descTitle}>About this product</Text>
          <Text style={styles.desc}>{p.description}</Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.qtyRow}>
          <Pressable testID="qty-dec" onPress={() => setQty((q) => Math.max(1, q - 1))} style={styles.qtyBtn}><Ionicons name="remove" size={18} color={COLORS.onSurface} /></Pressable>
          <Text style={styles.qtyText}>{qty}</Text>
          <Pressable testID="qty-inc" onPress={() => setQty((q) => q + 1)} style={styles.qtyBtn}><Ionicons name="add" size={18} color={COLORS.onSurface} /></Pressable>
        </View>
        <Pressable testID="add-cart-btn" disabled={busy} onPress={addToCart} style={[styles.addBtn, busy && { opacity: 0.7 }]}>
          <Text style={styles.addText}>Add to cart · ${(p.price * qty).toFixed(2)}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imgWrap: { height: 380, backgroundColor: COLORS.surfaceTertiary },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, height: 120 },
  backBtn: { position: 'absolute', left: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.3)', alignItems: 'center', justifyContent: 'center' },
  tag: { position: 'absolute', top: 20, right: 20, backgroundColor: COLORS.brand, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  tagText: { color: COLORS.onBrand, fontWeight: '800', fontSize: 12 },
  body: { padding: 20 },
  category: { color: COLORS.brand, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  name: { fontSize: 24, fontWeight: '800', color: COLORS.onSurface, marginTop: 6 },
  unit: { color: COLORS.muted, marginTop: 4 },
  price: { fontSize: 24, color: COLORS.brand, fontWeight: '800', marginTop: 12 },
  descTitle: { marginTop: 24, fontWeight: '700', color: COLORS.onSurface },
  desc: { color: COLORS.muted, marginTop: 6, lineHeight: 22 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, flexDirection: 'row', gap: 12, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary },
  qtyBtn: { padding: 6 },
  qtyText: { minWidth: 24, textAlign: 'center', fontWeight: '700', fontSize: 16, color: COLORS.onSurface },
  addBtn: { flex: 1, backgroundColor: COLORS.brand, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  addText: { color: COLORS.onBrand, fontWeight: '800' },
});
