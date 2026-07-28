import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ScrollView, ActivityIndicator, Modal, KeyboardAvoidingView, Platform, Switch } from 'react-native';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, COLORS } from '@/src/api';
import { useAuth } from '@/src/auth';

const TIPS = [0, 2, 4, 6];

export default function Checkout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [cart, setCart] = useState<any>({ items: [], subtotal: 0 });
  const [address, setAddress] = useState<any>({ label: '', lat: 40.6892, lng: -73.9903 });
  const [addrQuery, setAddrQuery] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [notes, setNotes] = useState('');
  const [tip, setTip] = useState(4);
  const [promoCode, setPromoCode] = useState('');
  const [promo, setPromo] = useState<any>(null);
  const [promoErr, setPromoErr] = useState<string | null>(null);
  const [useCredits, setUseCredits] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);

  useEffect(() => { api.cart().then(setCart as any); }, []);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (addrQuery.length === 0 && !address.label) {
        const s = await api.addressAutocomplete('') as any[]; setSuggestions(s);
      } else if (addrQuery.length > 0) {
        const s = await api.addressAutocomplete(addrQuery) as any[]; setSuggestions(s);
      } else {
        setSuggestions([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [addrQuery]);

  async function tryApplyPromo() {
    setPromoErr(null);
    try {
      const p: any = await api.validatePromo(promoCode);
      setPromo(p);
    } catch (e: any) {
      setPromo(null);
      setPromoErr(e.message);
    }
  }

  const deliveryFee = 4.99;
  const serviceFee = +(cart.subtotal * 0.05).toFixed(2);
  const tax = +(cart.subtotal * 0.08).toFixed(2);

  let promoDiscount = 0;
  let freeDelivery = false;
  if (promo) {
    if (promo.kind === 'fixed') promoDiscount = Math.min(promo.value, cart.subtotal);
    else if (promo.kind === 'percent') promoDiscount = +(cart.subtotal * (promo.value / 100)).toFixed(2);
    else if (promo.kind === 'free_delivery') freeDelivery = true;
  }
  const effDelivery = freeDelivery ? 0 : deliveryFee;
  const beforeCredits = +(cart.subtotal + effDelivery + serviceFee + tax + tip - promoDiscount).toFixed(2);
  const availableCredits = user?.credits || 0;
  const creditsApplied = useCredits ? Math.min(availableCredits, beforeCredits) : 0;
  const total = +Math.max(0, beforeCredits - creditsApplied).toFixed(2);

  async function placeOrder() {
    if (!address.label) return alert('Choose a delivery address');
    setBusy(true);
    try {
      const order: any = await api.createOrder({
        delivery_address: address.label,
        delivery_lat: address.lat,
        delivery_lng: address.lng,
        tip,
        notes,
        promo_code: promo?.code,
        use_credits: useCredits,
      });
      setOrderId(order.id);
      if (order.stripe_checkout_url) {
        setCheckoutUrl(order.stripe_checkout_url);
      } else {
        await api.markPaid(order.id);
        await refresh();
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
      await refresh();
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
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 220 }} keyboardShouldPersistTaps="handled">
        <Text style={styles.sec}>Delivery address</Text>
        {address.label ? (
          <Pressable testID="chosen-addr" onPress={() => { setAddress({ label: '', lat: 40.6892, lng: -73.9903 }); setAddrQuery(''); }} style={styles.chosenAddr}>
            <Ionicons name="location" size={18} color={COLORS.brand} />
            <Text style={styles.chosenAddrText} numberOfLines={2}>{address.label}</Text>
            <Ionicons name="close-circle" size={18} color={COLORS.muted} />
          </Pressable>
        ) : (
          <>
            <TextInput testID="address-input" style={styles.input} value={addrQuery} onChangeText={setAddrQuery} placeholder="Search street address, city…" placeholderTextColor={COLORS.muted} />
            {suggestions.length > 0 && (
              <View style={styles.suggWrap}>
                {suggestions.map((s) => (
                  <Pressable key={s.label} testID={`addr-sugg-${s.label}`} onPress={() => { setAddress(s); setAddrQuery(''); setSuggestions([]); }} style={styles.suggRow}>
                    <Ionicons name="location-outline" size={16} color={COLORS.muted} />
                    <Text style={styles.suggText} numberOfLines={1}>{s.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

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

        <Text style={styles.sec}>Promo code</Text>
        <View style={styles.promoRow}>
          <TextInput testID="promo-input" style={[styles.input, { flex: 1 }]} value={promoCode} onChangeText={(v) => { setPromoCode(v.toUpperCase()); setPromo(null); setPromoErr(null); }} placeholder="WELCOME10 · FREESHIP · SAVE15" placeholderTextColor={COLORS.muted} autoCapitalize="characters" />
          <Pressable testID="apply-promo" onPress={tryApplyPromo} disabled={!promoCode} style={[styles.applyBtn, !promoCode && { opacity: 0.5 }]}><Text style={styles.applyBtnText}>Apply</Text></Pressable>
        </View>
        {promo && <Text style={styles.promoOk}>✓ {promo.code}: {promo.description}</Text>}
        {promoErr && <Text style={styles.promoErr}>{promoErr}</Text>}

        {availableCredits > 0 && (
          <View style={styles.creditsRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.creditsTitle}>Use ${availableCredits.toFixed(2)} in store credits</Text>
              <Text style={styles.creditsSub}>Earned from referrals</Text>
            </View>
            <Switch testID="use-credits" value={useCredits} onValueChange={setUseCredits} trackColor={{ true: COLORS.brand, false: COLORS.border }} thumbColor="#fff" />
          </View>
        )}

        <Text style={styles.sec}>Order summary</Text>
        <View style={styles.summary}>
          {cart.items.map((it: any) => (
            <View key={it.id} style={styles.line}><Text style={styles.itemName} numberOfLines={1}>{it.quantity} × {it.name}</Text><Text style={styles.itemVal}>${(it.price * it.quantity).toFixed(2)}</Text></View>
          ))}
          <View style={styles.divider} />
          <Row label="Subtotal" v={cart.subtotal} />
          <Row label={freeDelivery ? 'Delivery (free)' : 'Delivery'} v={effDelivery} />
          <Row label="Service fee" v={serviceFee} />
          <Row label="Tax" v={tax} />
          <Row label="Tip" v={tip} />
          {promoDiscount > 0 && <Row label={`Promo (${promo.code})`} v={-promoDiscount} tint={COLORS.success} />}
          {creditsApplied > 0 && <Row label="Store credits" v={-creditsApplied} tint={COLORS.success} />}
          <View style={styles.divider} />
          <Row label="Total" v={total} bold />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable testID="pay-btn" onPress={placeOrder} disabled={busy || cart.items.length === 0 || !address.label} style={[styles.pay, (busy || cart.items.length === 0 || !address.label) && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color={COLORS.onBrand} /> : <Text style={styles.payText}>Pay ${total.toFixed(2)}{total === 0 ? '' : ' with Stripe'}</Text>}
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
            <WebView source={{ uri: checkoutUrl }} onNavigationStateChange={onNav} startInLoadingState renderLoading={() => <ActivityIndicator style={{ flex: 1 }} color={COLORS.brand} />} />
          )}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

function Row({ label, v, bold, tint }: any) {
  return (
    <View style={styles.line}>
      <Text style={[styles.itemName, bold && { fontWeight: '800', color: COLORS.onSurface }]}>{label}</Text>
      <Text style={[styles.itemVal, bold && { fontWeight: '800', fontSize: 18 }, tint && { color: tint, fontWeight: '700' }]}>{v < 0 ? '-' : ''}${Math.abs(v).toFixed(2)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, backgroundColor: COLORS.surface },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.onSurface },
  sec: { fontWeight: '700', color: COLORS.onSurface, marginTop: 16, marginBottom: 8 },
  input: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 12, padding: 14, borderWidth: 1, borderColor: COLORS.border, color: COLORS.onSurface, minHeight: 48 },
  chosenAddr: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.brandTertiary },
  chosenAddrText: { flex: 1, color: COLORS.onSurface, fontWeight: '600' },
  suggWrap: { marginTop: 6, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary, overflow: 'hidden' },
  suggRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border },
  suggText: { color: COLORS.onSurface, flex: 1 },
  tipRow: { flexDirection: 'row', gap: 8 },
  tipChip: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceSecondary, alignItems: 'center' },
  tipChipActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  tipText: { fontWeight: '700', color: COLORS.onSurface },
  promoRow: { flexDirection: 'row', gap: 8 },
  applyBtn: { paddingHorizontal: 16, borderRadius: 12, backgroundColor: COLORS.onSurface, alignItems: 'center', justifyContent: 'center' },
  applyBtnText: { color: '#fff', fontWeight: '700' },
  promoOk: { color: COLORS.success, marginTop: 6, fontWeight: '600' },
  promoErr: { color: COLORS.error, marginTop: 6 },
  creditsRow: { marginTop: 16, flexDirection: 'row', alignItems: 'center', padding: 14, backgroundColor: COLORS.brandTertiary, borderRadius: 12 },
  creditsTitle: { color: COLORS.onSurface, fontWeight: '700' },
  creditsSub: { color: COLORS.muted, fontSize: 12, marginTop: 2 },
  summary: { backgroundColor: COLORS.surfaceSecondary, borderRadius: 14, padding: 16, borderWidth: 1, borderColor: COLORS.border },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  itemName: { color: COLORS.muted, flex: 1, marginRight: 8 },
  itemVal: { color: COLORS.onSurface, fontWeight: '600' },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 8 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border },
  pay: { backgroundColor: COLORS.brand, padding: 18, borderRadius: 14, alignItems: 'center' },
  payText: { color: COLORS.onBrand, fontWeight: '800', fontSize: 16 },
});
