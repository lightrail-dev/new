import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { useAuth } from '@/src/auth';
import { api, COLORS } from '@/src/api';

export default function DriverLayout() {
  const { user, loading } = useAuth();

  // Start location updates for the driver while inside the driver tabs
  useEffect(() => {
    if (!user || user.role !== 'driver') return;
    let sub: any;
    (async () => {
      if (Platform.OS === 'web') return;
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, distanceInterval: 20, timeInterval: 10000 },
        (loc) => { api.updateDriverLocation(loc.coords.latitude, loc.coords.longitude).catch(() => {}); }
      );
    })();
    return () => { if (sub) sub.remove(); };
  }, [user]);

  if (loading) return null;
  if (!user) return <Redirect href="/" />;
  if (user.role !== 'driver') return <Redirect href={user.role === 'customer' ? '/(customer)' : '/(admin)'} />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.brand,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: { backgroundColor: COLORS.surfaceSecondary, borderTopColor: COLORS.border, paddingTop: 6, height: 88 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={color} /> }} />
      <Tabs.Screen name="active" options={{ title: 'Active', tabBarIcon: ({ color, size }) => <Ionicons name="bicycle-outline" size={size} color={color} /> }} />
      <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: ({ color, size }) => <Ionicons name="time-outline" size={size} color={color} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color} /> }} />
    </Tabs>
  );
}
