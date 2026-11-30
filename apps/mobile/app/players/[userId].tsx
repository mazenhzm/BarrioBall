import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  IdentityApiClient,
  type PlayerProfileResponse,
} from '../../src/features/identity/infrastructure/identity-api';

function createApiClient(): IdentityApiClient | null {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  return apiUrl && /^https?:\/\//.test(apiUrl)
    ? new IdentityApiClient(apiUrl)
    : null;
}

export default function PublicPlayerProfileRoute(): JSX.Element {
  const { userId: routeUserId } = useLocalSearchParams<{
    userId?: string | string[];
  }>();
  const userId = Array.isArray(routeUserId) ? routeUserId[0] : routeUserId;
  const [client] = useState(createApiClient);
  const [profile, setProfile] = useState<PlayerProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!client || !userId) {
      setLoading(false);
      setError('تعذر فتح الملف الشخصي.');
      return () => {
        active = false;
      };
    }

    const loadProfile = async (): Promise<void> => {
      try {
        const result = await client.getPublicPlayerProfile(userId);
        if (active) {
          setProfile(result);
          setError('');
        }
      } catch {
        if (active) {
          setError('الملف الشخصي غير متاح حالياً.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [client, userId]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="جارٍ تحميل الملف الشخصي" />
      </View>
    );
  }
  if (!profile) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {profile.avatarUrl ? (
        <Image
          accessibilityLabel={`صورة ${profile.displayName}`}
          source={{ uri: profile.avatarUrl }}
          style={styles.avatar}
        />
      ) : null}
      <Text accessibilityRole="header" style={styles.name}>
        {profile.displayName}
      </Text>
      {profile.city ? (
        <ProfileDetail label="المدينة" value={profile.city} />
      ) : null}
      {profile.preferredPosition ? (
        <ProfileDetail
          label="المركز المفضل"
          value={profile.preferredPosition}
        />
      ) : null}
      {profile.publicBio ? (
        <ProfileDetail label="نبذة" value={profile.publicBio} />
      ) : null}
    </ScrollView>
  );
}

function ProfileDetail({
  label,
  value,
}: {
  label: string;
  value: string;
}): JSX.Element {
  return (
    <View style={styles.detail}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    backgroundColor: '#f7f9fc',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  content: {
    alignItems: 'stretch',
    backgroundColor: '#f7f9fc',
    flexGrow: 1,
    gap: 16,
    padding: 24,
    writingDirection: 'rtl',
  },
  avatar: {
    alignSelf: 'center',
    borderRadius: 64,
    height: 128,
    width: 128,
  },
  name: {
    color: '#172b4d',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  detail: {
    gap: 4,
  },
  label: {
    color: '#344563',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  value: {
    color: '#172b4d',
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  error: {
    color: '#b42318',
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
