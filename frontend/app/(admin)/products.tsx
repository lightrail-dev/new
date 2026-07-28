import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Modal, TextInput, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

export default function AdminProducts() {
  const insets = useSafeAreaInsets();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<any>({ name: '', price: '0', category: '', image_url: '', description: '', unit: '', in_stock: true });

  const load = useCallback(async () => {
    try { const p = await api.products() as any[]; setProducts(p); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  function open(p?: any) {
    if (p) {
      setEditing(p);
      setForm({ name: p.name, price: String(p.price), category: p.category, image_url: p.image_url, description: p.description || '', unit: p.unit || '', in_stock: p.in_stock });
    } else {
      setEditing({});
      setForm({ name: '', price: '0', category: '', image_url: 'https://images.unsplash.com/photo-1627485937980-221c88ac04f9', description: '', unit: '', in_stock: true });
    }
  }

  async function save() {
    const body = { ...form, price: parseFloat(form.price) || 0 };
    if (editing?.id) await api.updateProduct(editing.id, body);
    else await api.createProduct(body);
    setEditing(null);
    load();
  }

  async function del(id: string) {
    await api.deleteProduct(id);
    load();
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Catalog</Text>
          <Pressable testID="add-product" onPress={() => open()} style={styles.addBtn}>
            <Ionicons name="add" size={20} color={COLORS.onBrand} />
            <Text style={styles.addText}>New</Text>
          </Pressable>
        </View>
        <Text style={styles.sub}>{products.length} products</Text>
      </View>
      <FlatList
        data={products}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Image source={{ uri: item.image_url }} style={styles.img} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={2}>{item.name}</Text>
              <Text style={styles.meta}>{item.category} · ${item.price.toFixed(2)}</Text>
            </View>
            <View style={styles.actions}>
              <Pressable testID={`edit-${item.id}`} onPress={() => open(item)} style={styles.mini}><Ionicons name="pencil" size={16} color={COLORS.brand} /></Pressable>
              <Pressable testID={`del-${item.id}`} onPress={() => del(item.id)} style={[styles.mini, { backgroundColor: '#F8DDDA' }]}><Ionicons name="trash" size={16} color={COLORS.error} /></Pressable>
            </View>
          </View>
        )}
      />

      <Modal visible={editing !== null} animationType="slide" onRequestClose={() => setEditing(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={() => setEditing(null)} testID="close-modal"><Ionicons name="close" size={26} color={COLORS.onSurface} /></Pressable>
            <Text style={styles.title}>{editing?.id ? 'Edit' : 'New'} product</Text>
            <Pressable onPress={save} testID="save-product"><Text style={{ color: COLORS.brand, fontWeight: '800' }}>Save</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
            {['name', 'category', 'unit', 'price', 'image_url', 'description'].map((k) => (
              <View key={k} style={{ marginBottom: 12 }}>
                <Text style={styles.label}>{k}</Text>
                <TextInput testID={`field-${k}`} style={[styles.input, k === 'description' && { minHeight: 80, textAlignVertical: 'top' }]} value={String(form[k] ?? '')} onChangeText={(v) => setForm((f: any) => ({ ...f, [k]: v }))} multiline={k === 'description'} keyboardType={k === 'price' ? 'decimal-pad' : 'default'} autoCapitalize={k === 'image_url' ? 'none' : 'sentences'} />
              </View>
            ))}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { paddingHorizontal: 16, paddingBottom: 12 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.onSurface },
  sub: { color: COLORS.muted, marginTop: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addBtn: { flexDirection: 'row', gap: 4, alignItems: 'center', backgroundColor: COLORS.brand, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  addText: { color: COLORS.onBrand, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12, padding: 10, backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center' },
  img: { width: 56, height: 56, borderRadius: 10, backgroundColor: COLORS.surfaceTertiary },
  name: { fontWeight: '600', color: COLORS.onSurface, fontSize: 13 },
  meta: { color: COLORS.muted, marginTop: 2, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  mini: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.brandTertiary, alignItems: 'center', justifyContent: 'center' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  label: { color: COLORS.muted, marginBottom: 6, fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  input: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border, color: COLORS.onSurface },
});
