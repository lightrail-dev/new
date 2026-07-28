import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ActivityIndicator, Image as RNImage, Platform, Linking } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '@/src/api';

type Props = {
  visible: boolean;
  onClose: () => void;
  onCapture: (base64: string) => Promise<void> | void;
};

export default function DeliveryCameraModal({ visible, onClose, onCapture }: Props) {
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const cameraRef = useRef<any>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isWeb = Platform.OS === 'web';

  async function takePhoto() {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({ base64: true, quality: 0.6, skipProcessing: true });
      setPreview(photo.base64 ? `data:image/jpg;base64,${photo.base64}` : photo.uri);
      (cameraRef as any)._lastBase64 = photo.base64;
    } catch (e) { /* ignore */ }
  }

  async function submit() {
    setBusy(true);
    try {
      const b64 = (cameraRef as any)._lastBase64 || '';
      await onCapture(b64 ? `data:image/jpg;base64,${b64}` : '');
      setPreview(null);
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function submitEmpty() {
    setBusy(true);
    try {
      await onCapture('');
      onClose();
    } finally { setBusy(false); }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <Pressable testID="close-camera" onPress={onClose} style={styles.iconBtn}><Ionicons name="close" size={24} color="#fff" /></Pressable>
          <Text style={styles.title}>Proof of delivery</Text>
          <View style={{ width: 36 }} />
        </View>

        {isWeb ? (
          <View style={styles.stub}>
            <Ionicons name="camera-outline" size={64} color={COLORS.brandTertiary} />
            <Text style={styles.stubText}>Camera capture works on mobile devices</Text>
            <Text style={styles.stubSub}>Scan QR to test on Expo Go, or continue without a photo.</Text>
            <Pressable testID="skip-photo" onPress={submitEmpty} style={styles.confirmBtn} disabled={busy}>
              {busy ? <ActivityIndicator color={COLORS.onBrand} /> : <Text style={styles.confirmText}>Mark delivered (no photo)</Text>}
            </Pressable>
          </View>
        ) : !perm ? (
          <View style={styles.stub}><ActivityIndicator color="#fff" /></View>
        ) : !perm.granted ? (
          <View style={styles.stub}>
            <Ionicons name="camera-off-outline" size={64} color={COLORS.brandTertiary} />
            <Text style={styles.stubText}>Camera permission needed</Text>
            <Text style={styles.stubSub}>Show the customer their groceries with a photo of them at the door.</Text>
            {perm.canAskAgain ? (
              <Pressable testID="grant-camera" onPress={requestPerm} style={styles.confirmBtn}>
                <Text style={styles.confirmText}>Enable camera</Text>
              </Pressable>
            ) : (
              <Pressable testID="open-settings" onPress={() => Linking.openSettings()} style={styles.confirmBtn}>
                <Text style={styles.confirmText}>Open settings</Text>
              </Pressable>
            )}
            <Pressable testID="skip-photo" onPress={submitEmpty} style={styles.altBtn}>
              <Text style={styles.altText}>Skip photo & mark delivered</Text>
            </Pressable>
          </View>
        ) : preview ? (
          <View style={{ flex: 1 }}>
            <RNImage source={{ uri: preview }} style={{ flex: 1, resizeMode: 'cover' }} />
            <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
              <Pressable testID="retake" onPress={() => { setPreview(null); (cameraRef as any)._lastBase64 = ''; }} style={styles.retakeBtn}><Text style={styles.retakeText}>Retake</Text></Pressable>
              <Pressable testID="confirm-delivery" onPress={submit} disabled={busy} style={styles.confirmBtn}>
                {busy ? <ActivityIndicator color={COLORS.onBrand} /> : <Text style={styles.confirmText}>Confirm delivery</Text>}
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
            <View style={[styles.footer, { paddingBottom: insets.bottom + 24 }]}>
              <View style={{ flex: 1 }} />
              <Pressable testID="shutter" onPress={takePhoto} style={styles.shutter}>
                <View style={styles.shutterInner} />
              </Pressable>
              <View style={{ flex: 1 }} />
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 5 },
  iconBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontWeight: '700', fontSize: 16 },
  stub: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#000', gap: 12 },
  stubText: { color: '#fff', fontWeight: '700', fontSize: 18, marginTop: 8, textAlign: 'center' },
  stubSub: { color: COLORS.brandTertiary, textAlign: 'center', marginTop: 4, fontSize: 13 },
  confirmBtn: { marginTop: 16, backgroundColor: COLORS.brand, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, minWidth: 220, alignItems: 'center' },
  confirmText: { color: COLORS.onBrand, fontWeight: '800' },
  altBtn: { marginTop: 8, paddingVertical: 12 },
  altText: { color: COLORS.brandTertiary, textDecorationLine: 'underline' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', padding: 20, gap: 12 },
  retakeBtn: { flex: 1, alignItems: 'center', padding: 14, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.15)' },
  retakeText: { color: '#fff', fontWeight: '700' },
  shutter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff' },
});
