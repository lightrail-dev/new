import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/src/auth';
import { COLORS } from '@/src/api';

const ROLE_LABEL: Record<string, { title: string; sub: string; icon: any }> = {
  customer: { title: 'Shop', sub: 'Order authentic African groceries', icon: 'basket-outline' },
  driver:   { title: 'Deliver', sub: 'Earn by delivering orders nearby', icon: 'bicycle-outline' },
  admin:    { title: "God's View", sub: 'Manage catalog, orders and drivers', icon: 'grid-outline' },
};

export default function AuthScreen() {
  const router = useRouter();
  const { user, loading, login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<'customer' | 'driver' | 'admin'>('customer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [refCode, setRefCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user) redirectFor(user.role);
  }, [loading, user]);

  function redirectFor(r: string) {
    if (r === 'customer') router.replace('/(customer)');
    else if (r === 'driver') router.replace('/(driver)');
    else if (r === 'admin') router.replace('/(admin)');
  }

  async function submit() {
    setErr(null); setBusy(true);
    try {
      if (mode === 'login') {
        const u = await login(email.trim(), password);
        redirectFor(u!.role);
      } else {
        if (!name.trim()) throw new Error('Please enter your name');
        const u = await register(email.trim(), password, name.trim(), role, refCode.trim() || undefined);
        redirectFor(u!.role);
      }
    } catch (e: any) {
      setErr(e.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  async function quickDemo(r: 'customer' | 'driver' | 'admin') {
    setErr(null); setBusy(true);
    try {
      const u = await login(`${r}@teedeux.com`, 'teedeux1234');
      redirectFor(u!.role);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color={COLORS.brand} /></View>;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Image
            source={{ uri: 'https://images.unsplash.com/photo-1758745464235-ccb8c1253074?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzMzV8MHwxfHNlYXJjaHwxfHxhZnJpY2FuJTIwc3BpY2VzfGVufDB8fHx8MTc4NTIxMjQ4M3ww&ixlib=rb-4.1.0&q=85' }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
          <LinearGradient colors={['transparent', 'rgba(26,26,24,0.85)']} style={StyleSheet.absoluteFill} />
          <View style={styles.heroInner}>
            <Text style={styles.brand}>Teedeux Mart</Text>
            <Text style={styles.tagline}>Authentic African groceries, delivered.</Text>
          </View>
        </View>

        <View style={styles.card}>
          <View style={styles.segment}>
            {(['login', 'register'] as const).map((m) => (
              <Pressable key={m} testID={`auth-mode-${m}`} onPress={() => setMode(m)} style={[styles.segItem, mode === m && styles.segItemActive]}>
                <Text style={[styles.segText, mode === m && styles.segTextActive]}>{m === 'login' ? 'Sign in' : 'Create account'}</Text>
              </Pressable>
            ))}
          </View>

          {mode === 'register' && (
            <>
              <Text style={styles.label}>I want to…</Text>
              <View style={styles.roles}>
                {(['customer', 'driver', 'admin'] as const).map((r) => (
                  <Pressable key={r} testID={`role-${r}`} onPress={() => setRole(r)} style={[styles.roleCard, role === r && styles.roleCardActive]}>
                    <Ionicons name={ROLE_LABEL[r].icon} size={22} color={role === r ? COLORS.onBrand : COLORS.brand} />
                    <Text style={[styles.roleTitle, role === r && { color: COLORS.onBrand }]}>{ROLE_LABEL[r].title}</Text>
                    <Text style={[styles.roleSub, role === r && { color: COLORS.onBrand }]} numberOfLines={2}>{ROLE_LABEL[r].sub}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Full name</Text>
              <TextInput testID="name-input" style={styles.input} value={name} onChangeText={setName} placeholder="Ada Okonkwo" placeholderTextColor="#9a968f" />

              <Text style={styles.label}>Referral code (optional)</Text>
              <TextInput testID="referral-input" style={styles.input} value={refCode} onChangeText={setRefCode} placeholder="MARCUS-A9F2" placeholderTextColor="#9a968f" autoCapitalize="characters" />
            </>
          )}

          <Text style={styles.label}>Email</Text>
          <TextInput testID="email-input" style={styles.input} value={email} onChangeText={setEmail} placeholder="you@teedeux.com" placeholderTextColor="#9a968f" autoCapitalize="none" keyboardType="email-address" />
          <Text style={styles.label}>Password</Text>
          <TextInput testID="password-input" style={styles.input} value={password} onChangeText={setPassword} placeholder="••••••••" placeholderTextColor="#9a968f" secureTextEntry />

          {err && <Text style={styles.err}>{err}</Text>}

          <Pressable testID="auth-submit" onPress={submit} disabled={busy} style={[styles.cta, busy && { opacity: 0.7 }]}>
            {busy ? <ActivityIndicator color={COLORS.onBrand} /> : <Text style={styles.ctaText}>{mode === 'login' ? 'Sign in' : 'Create account'}</Text>}
          </Pressable>

          <View style={styles.demoWrap}>
            <Text style={styles.demoTitle}>Quick demo accounts</Text>
            <View style={styles.demoRow}>
              {(['customer', 'driver', 'admin'] as const).map((r) => (
                <Pressable key={r} testID={`demo-${r}`} onPress={() => quickDemo(r)} style={styles.demoBtn}>
                  <Ionicons name={ROLE_LABEL[r].icon} size={16} color={COLORS.brand} />
                  <Text style={styles.demoText}>{ROLE_LABEL[r].title}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface },
  scroll: { paddingBottom: 40 },
  hero: { height: 260, justifyContent: 'flex-end' },
  heroInner: { padding: 24 },
  brand: { color: '#FFFFFF', fontSize: 32, fontWeight: '800' },
  tagline: { color: '#FFFFFF', opacity: 0.9, fontSize: 15, marginTop: 4 },
  card: { marginTop: -20, marginHorizontal: 16, backgroundColor: COLORS.surfaceSecondary, borderRadius: 20, padding: 20, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  segment: { flexDirection: 'row', backgroundColor: COLORS.surfaceTertiary, borderRadius: 12, padding: 4, marginBottom: 16 },
  segItem: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segItemActive: { backgroundColor: COLORS.surfaceSecondary, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, elevation: 1 },
  segText: { color: COLORS.onSurfaceTertiary, fontWeight: '600' },
  segTextActive: { color: COLORS.onSurface },
  label: { fontSize: 13, color: COLORS.muted, marginTop: 12, marginBottom: 6, fontWeight: '600' },
  input: { backgroundColor: COLORS.surface, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.onSurface, borderWidth: 1, borderColor: COLORS.border, fontSize: 15 },
  roles: { flexDirection: 'row', gap: 8 },
  roleCard: { flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  roleCardActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  roleTitle: { color: COLORS.onSurface, fontWeight: '700', marginTop: 8 },
  roleSub: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  cta: { marginTop: 20, backgroundColor: COLORS.brand, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  ctaText: { color: COLORS.onBrand, fontWeight: '700', fontSize: 16 },
  err: { color: COLORS.error, marginTop: 12, textAlign: 'center' },
  demoWrap: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderColor: COLORS.border },
  demoTitle: { fontSize: 12, color: COLORS.muted, marginBottom: 8, textAlign: 'center' },
  demoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  demoBtn: { flex: 1, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10 },
  demoText: { color: COLORS.brand, fontWeight: '600', fontSize: 13 },
});
