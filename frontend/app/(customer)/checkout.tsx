import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, ActivityIndicator, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';

const TIPS = [0, 2, 4, 6];

export default function Checkout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [cart, setCart] = useState<any>({ items: [], subtotal: 0 });
  const [address, setAddress] = useState('123 Baobab Street, Brooklyn, NY 11201');
  const [notes, setNotes] = useState('');
  const [tip, setTip] = useState(4);
  const [busy, setBusy] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  useEffect(() => { api.cart().then(setCart as any); }, []);

  const deliveryFee = 4.99;
  const serviceFee = +(cart.subtotal * 0.05).toFixed(2);
  const tax = +(cart.subtotal * 0.08).toFixed(2);
  const total = +(cart.subtotal + deliveryFee + serviceFee + tax + tip).toFixed(2);

  async function placeOrder() {
    setBusy(true);
    try {
      const order: any = await api.createOrder({
        delivery_address: address,
        delivery_lat: 40.6892,
        delivery_lng: -73.9903,
        tip,
        notes,
      });
      setOrderId(order.id);
      if (order.stripe_checkout_url) {
        setCheckoutUrl(order.stripe_checkout_url);
      } else {
        // fallback: mark paid immediately
        await api.markPaid(order.id);
        router.replace(`/(customer)/tracking/${order.id}` as any);
      }
    } catch (e: any) {
      alert(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function onNav(navState: any) {
    const url = navState.url || '';
    if (url.includes('/success')) {
      if (orderId) await api.markPaid(orderId);
      setCheckoutUrl(null);
      router.replace(`/(customer)/tracking/${orderId}` as any);
    } else if (url.includes('/cancel')) {
      setCheckoutUrl(null);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} testID="back"><Ionicons name="chevron-back" size={26} color={COLORS.onSurface} /></Pressable>
        <Text style={styles.title}>Checkout</Text>
        <View style={{ width: 26 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 200 }}>
        <Text style={styles.sec}>Delivery address</Text>
        <TextInput testID="address-input" style={styles.input} value={address} onChangeText={setAddress} multiline />

        <Text style={styles.sec}>Delivery notes (optional)</Text>
        <TextInput testID="notes-input" style={styles.input} value={notes} onChangeText={setNotes} placeholder="Ring the bell twice" placeholderTextColor={COLORS.muted} />

        <Text style={styles.sec}>Tip your shopper</Text>
        <View style={styles.tipRow}>
          {TIPS.map((t) => (
            <Pressable key={t} testID={`tip-${t}`} onPress={() => setTip(t)} style={[styles.tipChip, tip === t && styles.tipChipActive]}>
              <Text style={[styles.tipText, tip === t && { color: COLORS.onBrand }]}>{t === 0 ? 'No tip' : `$${t}`}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.sec}>Order summary</Text>
        <View style={styles.summary}>
          {cart.items.map((it: any) => (
            <View key={it.id} style={styles.line}><Text style={styles.itemName} numberOfLines={1}>{it.quantity} × {it.name}</Text><Text style={styles.itemVal}>${(it.price * it.quantity).toFixed(2)}</Text></View>
          ))}
          <View style={styles.divider} />
          <Row label="Subtotal" v={cart.subtotal} />
          <Row label="Delivery" v={deliveryFee} />
          <Row label="Service fee" v={serviceFee} />
          <Row label="Tax" v={tax} />
          <Row label="Tip" v={tip} />
          <View style={styles.divider} />
          <Row label="Total" v={total} bold />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable testID="pay-btn" onPress={placeOrder} disabled={busy || cart.items.length === 0} style={[styles.pay, (busy || cart.items.length === 0) && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color={COLORS.onBrand} /> : <Text style={styles.payText}>Pay ${total.toFixed(2)} with Stripe</Text>}
        </Pressable>
      </View>

      <Modal visible={!!checkoutUrl} animationType="slide" onRequestClose={() => setCheckoutUrl(null)}>
        <View style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[styles.header, { paddingTop: insets.top + 8, backgroundColor: '#fff' }]}>
            <Pressable onPress={() => setCheckoutUrl(null)} testID="webview-close"><Ionicons name="close" size={26} color={COLORS.onSurface} /></Pressable>
            <Text style={styles.title}>Stripe Checkout</Text>
            <View style={{ width: 26 }} />
          </View>
          {checkoutUrl && (
            <WebView
              source={{ uri: checkoutUrl }}
              onNavigationStateChange={onNav}
              startInLoadingState
              renderLoading={() => <ActivityIndicator style={{ flex: 1 }} color={COLORS.brand} />}
            />
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function Row({ label, v, bold }: any) {
  return (
    <View style={styles.line}>
      <Text style={[styles.itemName, bold && { fontWeight: '800', color: COLORS.onSurface }]}>{label}</Text>
      <Text style={[styles.itemVal, bold && { fontWeight: '800', fontSize: 18 }]}>${v.toFixed(2)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.surface },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.onSurface },
  sec: { fontWeight: '700', color: COLORS.onSurface, marginTop: 16, marginBottom: 8 },
  input: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.border, color: COLORS.onSurface, minHeight: 48 },
  tipRow: { flexDirection: 'row', gap: 8 },
  tipChip: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary, alignItems: 'center' },
  tipChipActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  tipText: { fontWeight: '700', color: COLORS.onSurface },
  summary: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  itemName: { color: COLORS.muted, flex: 1, marginRight: 8 },
  itemVal: { color: COLORS.onSurface, fontWeight: '600' },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 8 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  pay: { backgroundColor: COLORS.brand, padding: 18, borderRadius: 14, alignItems: 'center' },
  payText: { color: COLORS.onBrand, fontWeight: '800', fontSize: 16 },
});
