import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Modal, TextInput, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

const KINDS: any[] = [
  { key: 'fixed', label: '$ off' },
  { key: 'percent', label: '% off' },
  { key: 'free_delivery', label: 'Free ship' },
];

export default function AdminPromos() {
  const insets = useSafeAreaInsets();
  const [promos, setPromos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<any>({ code: '', kind: 'fixed', value: '10', usage_limit: '0', description: '', active: true, expires_at: '' });

  const load = useCallback(async () => {
    try { const p = await api.listPromos() as any[]; setPromos(p); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  function open(p?: any) {
    if (p) {
      setEditing(p);
      setForm({ code: p.code, kind: p.kind, value: String(p.value), usage_limit: String(p.usage_limit || 0), description: p.description || '', active: p.active, expires_at: p.expires_at || '' });
    } else {
      setEditing({});
      setForm({ code: '', kind: 'fixed', value: '10', usage_limit: '0', description: '', active: true, expires_at: '' });
    }
  }

  async function save() {
    if (!form.code.trim()) return alert('Code required');
    const body = {
      code: form.code.toUpperCase().trim(),
      kind: form.kind,
      value: parseFloat(form.value) || 0,
      usage_limit: parseInt(form.usage_limit) || 0,
      expires_at: form.expires_at || null,
      active: form.active,
      description: form.description,
    };
    try {
      if (editing?.code) await api.updatePromo(editing.code, body);
      else await api.createPromo(body);
      setEditing(null);
      load();
    } catch (e: any) {
      alert(e.message);
    }
  }

  async function del(code: string) {
    await api.deletePromo(code);
    load();
  }

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.surface }}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Promo Codes</Text>
          <Pressable testID="new-promo" onPress={() => open()} style={styles.addBtn}>
            <Ionicons name="add" size={20} color={COLORS.onBrand} />
            <Text style={styles.addText}>New</Text>
          </Pressable>
        </View>
        <Text style={styles.sub}>{promos.length} codes</Text>
      </View>
      <FlatList
        data={promos}
        keyExtractor={(i) => i.code}
        contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={styles.code}>{item.code}</Text>
                <Text style={styles.desc} numberOfLines={2}>{item.description || item.kind}</Text>
              </View>
              <View style={styles.actions}>
                <Pressable testID={`edit-promo-${item.code}`} onPress={() => open(item)} style={styles.mini}><Ionicons name="pencil" size={16} color={COLORS.brand} /></Pressable>
                <Pressable testID={`del-promo-${item.code}`} onPress={() => del(item.code)} style={[styles.mini, { backgroundColor: '#F8DDDA' }]}><Ionicons name="trash" size={16} color={COLORS.error} /></Pressable>
              </View>
            </View>
            <View style={styles.metaRow}>
              <View style={styles.pill}><Text style={styles.pillText}>{item.kind === 'fixed' ? `$${item.value} off` : item.kind === 'percent' ? `${item.value}% off` : 'Free delivery'}</Text></View>
              <View style={[styles.pill, { backgroundColor: item.active ? '#DFEBE1' : '#F8DDDA' }]}><Text style={[styles.pillText, { color: item.active ? COLORS.success : COLORS.error }]}>{item.active ? 'Active' : 'Inactive'}</Text></View>
              <Text style={styles.usage}>Used {item.times_used || 0}{item.usage_limit ? ` / ${item.usage_limit}` : ''}</Text>
            </View>
          </View>
        )}
      />

      <Modal visible={editing !== null} animationType="slide" onRequestClose={() => setEditing(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + 8 }]}>
            <Pressable onPress={() => setEditing(null)} testID="close-modal"><Ionicons name="close" size={26} color={COLORS.onSurface} /></Pressable>
            <Text style={styles.title}>{editing?.code ? 'Edit' : 'New'} promo</Text>
            <Pressable onPress={save} testID="save-promo"><Text style={{ color: COLORS.brand, fontWeight: '800' }}>Save</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <Text style={styles.label}>Code</Text>
            <TextInput testID="field-code" style={styles.input} value={form.code} onChangeText={(v) => setForm((f: any) => ({ ...f, code: v.toUpperCase() }))} placeholder="WELCOME10" autoCapitalize="characters" placeholderTextColor={COLORS.muted} />

            <Text style={styles.label}>Kind</Text>
            <View style={styles.kindRow}>
              {KINDS.map((k) => (
                <Pressable key={k.key} testID={`kind-${k.key}`} onPress={() => setForm((f: any) => ({ ...f, kind: k.key }))} style={[styles.kindChip, form.kind === k.key && styles.kindChipActive]}>
                  <Text style={[styles.kindText, form.kind === k.key && { color: COLORS.onBrand }]}>{k.label}</Text>
                </Pressable>
              ))}
            </View>

            {form.kind !== 'free_delivery' && (
              <>
                <Text style={styles.label}>{form.kind === 'fixed' ? 'Amount ($)' : 'Percent (0-100)'}</Text>
                <TextInput testID="field-value" style={styles.input} keyboardType="decimal-pad" value={String(form.value)} onChangeText={(v) => setForm((f: any) => ({ ...f, value: v }))} />
              </>
            )}

            <Text style={styles.label}>Usage limit (0 = unlimited)</Text>
            <TextInput testID="field-limit" style={styles.input} keyboardType="number-pad" value={String(form.usage_limit)} onChangeText={(v) => setForm((f: any) => ({ ...f, usage_limit: v }))} />

            <Text style={styles.label}>Description</Text>
            <TextInput testID="field-desc" style={styles.input} value={form.description} onChangeText={(v) => setForm((f: any) => ({ ...f, description: v }))} placeholder="What customers see" placeholderTextColor={COLORS.muted} />

            <Text style={styles.label}>Expires (ISO date, optional)</Text>
            <TextInput testID="field-expires" style={styles.input} value={form.expires_at} onChangeText={(v) => setForm((f: any) => ({ ...f, expires_at: v }))} placeholder="2026-12-31T23:59:00Z" autoCapitalize="none" placeholderTextColor={COLORS.muted} />

            <View style={styles.activeRow}>
              <Text style={styles.label}>Active</Text>
              <Switch testID="field-active" value={form.active} onValueChange={(v) => setForm((f: any) => ({ ...f, active: v }))} trackColor={{ true: COLORS.brand, false: COLORS.border }} thumbColor="#fff" />
            </View>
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
  card: { padding: 14, backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border },
  code: { fontWeight: '800', color: COLORS.onSurface, fontSize: 16, letterSpacing: 0.5 },
  desc: { color: COLORS.muted, marginTop: 2, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  mini: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.brandTertiary, alignItems: 'center', justifyContent: 'center' },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' },
  pill: { backgroundColor: COLORS.brandTertiary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { color: COLORS.brand, fontSize: 11, fontWeight: '700' },
  usage: { color: COLORS.muted, fontSize: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16 },
  label: { color: COLORS.muted, marginTop: 12, marginBottom: 6, fontSize: 12, fontWeight: '600' },
  input: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border, color: COLORS.onSurface },
  kindRow: { flexDirection: 'row', gap: 8 },
  kindChip: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary, alignItems: 'center' },
  kindChipActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  kindText: { fontWeight: '700', color: COLORS.onSurface, fontSize: 13 },
  activeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
});
