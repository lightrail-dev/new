import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export function MapView({ children, style }: any) {
  return (
    <View style={[styles.stub, style]}>
      <Ionicons name="map-outline" size={64} color="#CFCAC2" />
      <Text style={styles.text}>Live map available on mobile</Text>
      {children}
    </View>
  );
}
export function Marker() { return null; }
export default MapView;

const styles = StyleSheet.create({
  stub: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F2EFE9' },
  text: { color: '#4A4742', marginTop: 8, fontSize: 13 },
});
