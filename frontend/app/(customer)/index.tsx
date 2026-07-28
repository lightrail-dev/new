import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, TextInput, ScrollView, RefreshControl, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';
import { useAuth } from '@/src/auth';

export default function CustomerHome() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const [cats, setCats] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>('all');
  const [products, setProducts] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  const load = useCallback(async () => {
    try {
      const [c, p, cart] = await Promise.all([
        api.categories() as Promise<string[]>,
        api.products({ category: selected === 'all' ? undefined : selected, q: q || undefined }) as Promise<any[]>,
        api.cart().catch(() => ({ items: [] })) as Promise<any>,
      ]);
      setCats(c);
      setProducts(p);
      setCartCount((cart.items || []).reduce((a: number, i: any) => a + i.quantity, 0));
    } finally {
      setLoading(false);
    }
  }, [selected, q]);

  useEffect(() => { load(); }, [load]);

  async function add(pid: string) {
    await api.addToCart(pid, 1);
    const c: any = await api.cart();
    setCartCount((c.items || []).reduce((a: number, i: any) => a + i.quantity, 0));
  }

  const cats_all = ['all', ...cats];

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greet}>Hi {user?.name?.split(' ')[0] || 'friend'} 👋</Text>
            <Text style={styles.subGreet}>Deliver to Home · 15–30 min</Text>
          </View>
          <Pressable testID="cart-shortcut" onPress={() => router.push('/(customer)/cart')} style={styles.cartBtn}>
            <Ionicons name="cart-outline" size={22} color={COLORS.onSurface} />
            {cartCount > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{cartCount}</Text></View>}
          </Pressable>
        </View>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={COLORS.muted} />
          <TextInput testID="search-input" style={styles.searchInput} placeholder="Search garri, kola, ogbono…" placeholderTextColor={COLORS.muted} value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={load} />
        </View>
      </View>

      <View style={styles.chipRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, alignItems: 'center' }}>
          {cats_all.map((c) => (
            <Pressable key={c} testID={`cat-${c}`} onPress={() => setSelected(c)} style={[styles.chip, selected === c && styles.chipActive]}>
              <Text style={[styles.chipText, selected === c && styles.chipTextActive]}>{c === 'all' ? 'All' : c}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(i) => i.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 120, gap: 12 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={COLORS.brand} />}
          ListHeaderComponent={
            <View style={styles.banner}>
              <LinearGradient colors={['#EEDDCC', '#F2EFE9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.bannerBg}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerTitle}>Free delivery over $50</Text>
                  <Text style={styles.bannerSub}>Fresh from West Africa & the diaspora</Text>
                </View>
                <Ionicons name="leaf" size={40} color={COLORS.brand} />
              </LinearGradient>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable testID={`product-${item.id}`} onPress={() => router.push(`/(customer)/product/${item.id}` as any)} style={styles.card}>
              <View style={styles.imgWrap}>
                <Image source={{ uri: item.image_url }} style={styles.img} contentFit="cover" transition={200} />
                {item.discount_label && (
                  <View style={styles.tag}><Text style={styles.tagText}>{item.discount_label}</Text></View>
                )}
                <Pressable testID={`add-${item.id}`} onPress={() => add(item.id)} style={styles.addBtn}>
                  <Ionicons name="add" size={20} color={COLORS.onBrand} />
                </Pressable>
              </View>
              <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
              <Text style={styles.unit}>{item.unit}</Text>
              <Text style={styles.price}>${item.price.toFixed(2)}</Text>
            </Pressable>
          )}
          ListEmptyComponent={<View style={styles.center}><Text style={{ color: COLORS.muted }}>No products found.</Text></View>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { padding: 40, alignItems: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.surface },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  greet: { fontSize: 20, fontWeight: '700', color: COLORS.onSurface },
  subGreet: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  cartBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surfaceSecondary, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.border },
  badge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: COLORS.brand, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: COLORS.onBrand, fontSize: 11, fontWeight: '700' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, marginTop: 12, borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, color: COLORS.onSurface, fontSize: 14 },
  chipRow: { height: 56, justifyContent: 'center', backgroundColor: COLORS.surface },
  chip: { height: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  chipActive: { backgroundColor: COLORS.onSurface, borderColor: COLORS.onSurface },
  chipText: { color: COLORS.onSurface, fontWeight: '600', fontSize: 13 },
  chipTextActive: { color: '#fff' },
  banner: { paddingHorizontal: 0, marginBottom: 4 },
  bannerBg: { flexDirection: 'row', alignItems: 'center', padding: 20, borderRadius: 16, marginHorizontal: 16 },
  bannerTitle: { fontWeight: '700', fontSize: 16, color: COLORS.onSurface },
  bannerSub: { color: COLORS.muted, marginTop: 2, fontSize: 12 },
  card: { flex: 1, backgroundColor: COLORS.surfaceSecondary, borderRadius: 16, padding: 10, borderWidth: 1, borderColor: COLORS.border },
  imgWrap: { position: 'relative', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.surfaceTertiary, marginBottom: 8 },
  img: { width: '100%', height: '100%' },
  tag: { position: 'absolute', top: 8, left: 8, backgroundColor: COLORS.brand, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  tagText: { color: COLORS.onBrand, fontSize: 10, fontWeight: '700' },
  addBtn: { position: 'absolute', bottom: 6, right: 6, width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.brand, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 13, fontWeight: '600', color: COLORS.onSurface, minHeight: 34 },
  unit: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  price: { fontSize: 15, fontWeight: '700', color: COLORS.brand, marginTop: 4 },
});
