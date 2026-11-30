import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { Link } from 'expo-router';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  IdentityApiClient,
  IdentityApiError,
  type PlayerProfileResponse,
} from '../infrastructure/identity-api';

type ProfileFields = Omit<PlayerProfileResponse, 'id'>;
type ScreenMode = 'loading' | 'login' | 'profile' | 'error';

function createApiClient(): IdentityApiClient | null {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl || !/^https?:\/\//.test(apiUrl)) {
    return null;
  }
  try {
    const url = new URL(apiUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null;
    }
    return new IdentityApiClient(apiUrl);
  } catch {
    return null;
  }
}

interface ProfileFieldProps {
  label: string;
  value: string;
  onChangeText(value: string): void;
  multiline?: boolean;
  textDirection?: 'ltr' | 'rtl';
  keyboardType?: 'default' | 'url' | 'phone-pad';
}

function ProfileField({
  label,
  value,
  onChangeText,
  multiline = false,
  textDirection = 'rtl',
  keyboardType = 'default',
}: ProfileFieldProps): JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="sentences"
        keyboardType={keyboardType}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor="#718096"
        style={[
          styles.input,
          textDirection === 'ltr' ? styles.ltrInput : styles.rtlInput,
          multiline && styles.multilineInput,
        ]}
        value={value}
      />
    </View>
  );
}

export function PlayerProfileScreen(): JSX.Element {
  const [client] = useState(createApiClient);
  const [mode, setMode] = useState<ScreenMode>(client ? 'loading' : 'error');
  const [retryCount, setRetryCount] = useState(0);
  const [profile, setProfile] = useState<PlayerProfileResponse | null>(null);
  const [form, setForm] = useState<ProfileFields>({
    displayName: '',
    avatarUrl: null,
    city: null,
    preferredPosition: null,
    publicBio: null,
  });
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    client ? '' : 'عنوان خدمة التطبيق غير مضبوط.',
  );

  useEffect(() => {
    if (!client) {
      return;
    }
    let active = true;
    setMode('loading');
    setError('');

    const loadProfile = async (): Promise<void> => {
      try {
        await client.refresh();
        const result = await client.getOwnPlayerProfile();
        if (active) {
          setProfile(result);
          setForm({
            displayName: result.displayName,
            avatarUrl: result.avatarUrl,
            city: result.city,
            preferredPosition: result.preferredPosition,
            publicBio: result.publicBio,
          });
          setMode('profile');
        }
      } catch (loadError) {
        if (!active) {
          return;
        }
        if (loadError instanceof IdentityApiError && loadError.status === 401) {
          setMode('login');
          setError('');
        } else {
          setMode('error');
          setError('تعذر تحميل الملف الشخصي. تحقق من الاتصال ثم أعد المحاولة.');
        }
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [client, retryCount]);

  const updateForm = <K extends keyof ProfileFields>(
    key: K,
    value: ProfileFields[K],
  ): void => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const signIn = async (): Promise<void> => {
    if (!client) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await client.login(phone.trim(), password);
      const result = await client.getOwnPlayerProfile();
      setProfile(result);
      setForm({
        displayName: result.displayName,
        avatarUrl: result.avatarUrl,
        city: result.city,
        preferredPosition: result.preferredPosition,
        publicBio: result.publicBio,
      });
      setPassword('');
      setMode('profile');
    } catch (loginError) {
      setError(
        loginError instanceof IdentityApiError && loginError.status === 401
          ? 'رقم الهاتف أو كلمة المرور غير صحيحة.'
          : 'تعذر تسجيل الدخول. تحقق من الاتصال والبيانات.',
      );
    } finally {
      setBusy(false);
    }
  };

  const saveProfile = async (): Promise<void> => {
    if (!client) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await client.updateOwnPlayerProfile({
        displayName: form.displayName,
        avatarUrl: form.avatarUrl?.trim() || null,
        city: form.city?.trim() || null,
        preferredPosition: form.preferredPosition?.trim() || null,
        publicBio: form.publicBio?.trim() || null,
      });
      setProfile(result);
      setForm({
        displayName: result.displayName,
        avatarUrl: result.avatarUrl,
        city: result.city,
        preferredPosition: result.preferredPosition,
        publicBio: result.publicBio,
      });
    } catch {
      setError(
        'تعذر حفظ التغييرات. تحقق من البيانات والاتصال ثم أعد المحاولة.',
      );
    } finally {
      setBusy(false);
    }
  };

  const signOut = async (): Promise<void> => {
    if (!client) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await client.logout();
      setProfile(null);
      setMode('login');
    } catch {
      setError('تعذر تسجيل الخروج من الخادم. أعد المحاولة.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="جارٍ تحميل الملف الشخصي" />
      </View>
    );
  }

  if (mode === 'error') {
    return (
      <View style={styles.centered}>
        <Text accessibilityRole="header" style={styles.title}>
          الملف الشخصي
        </Text>
        <Text style={styles.message}>{error}</Text>
        <Link href="/teams" style={styles.link}>
          الفرق
        </Link>
        {client ? (
          <ActionButton
            disabled={busy}
            label="إعادة المحاولة"
            onPress={() => setRetryCount((count) => count + 1)}
          />
        ) : null}
      </View>
    );
  }

  if (mode === 'login' || !profile) {
    return (
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.title}>
          تسجيل الدخول لعرض ملفك
        </Text>
        <Link href="/teams" style={styles.link}>
          تصفح الفرق
        </Link>
        <ProfileField
          keyboardType="phone-pad"
          label="رقم الهاتف بصيغة دولية"
          onChangeText={setPhone}
          textDirection="ltr"
          value={phone}
        />
        <View style={styles.field}>
          <Text style={styles.label}>كلمة المرور</Text>
          <TextInput
            accessibilityLabel="كلمة المرور"
            autoCapitalize="none"
            onChangeText={setPassword}
            secureTextEntry
            style={[styles.input, styles.ltrInput]}
            value={password}
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <ActionButton
          disabled={busy || phone.trim().length === 0 || password.length === 0}
          label={busy ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول'}
          onPress={() => void signIn()}
        />
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text accessibilityRole="header" style={styles.title}>
        ملف اللاعب
      </Text>
      <Link href="/teams" style={styles.link}>
        إدارة الفرق
      </Link>
      <ProfileField
        label="الاسم الظاهر"
        onChangeText={(value) => updateForm('displayName', value)}
        value={form.displayName}
      />
      <ProfileField
        keyboardType="url"
        label="رابط الصورة"
        onChangeText={(value) => updateForm('avatarUrl', value)}
        textDirection="ltr"
        value={form.avatarUrl ?? ''}
      />
      <ProfileField
        label="المدينة"
        onChangeText={(value) => updateForm('city', value)}
        value={form.city ?? ''}
      />
      <ProfileField
        label="المركز المفضل"
        onChangeText={(value) => updateForm('preferredPosition', value)}
        value={form.preferredPosition ?? ''}
      />
      <ProfileField
        label="نبذة عامة"
        multiline
        onChangeText={(value) => updateForm('publicBio', value)}
        value={form.publicBio ?? ''}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <ActionButton
        disabled={busy}
        label={busy ? 'جارٍ الحفظ...' : 'حفظ الملف الشخصي'}
        onPress={() => void saveProfile()}
      />
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void signOut()}
        style={styles.secondaryButton}
      >
        <Text style={styles.secondaryButtonText}>تسجيل الخروج</Text>
      </Pressable>
    </ScrollView>
  );
}

interface ActionButtonProps {
  disabled: boolean;
  label: string;
  onPress(): void;
}

function ActionButton({
  disabled,
  label,
  onPress,
}: ActionButtonProps): JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.disabledButton]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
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
    backgroundColor: '#f7f9fc',
    flexGrow: 1,
    gap: 16,
    padding: 24,
    writingDirection: 'rtl',
  },
  title: {
    color: '#172b4d',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  message: {
    color: '#42526e',
    fontSize: 16,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  link: {
    color: '#0b6b57',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  field: {
    gap: 6,
  },
  label: {
    color: '#344563',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  input: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    borderWidth: 1,
    color: '#172b4d',
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rtlInput: {
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  ltrInput: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  multilineInput: {
    minHeight: 110,
    textAlignVertical: 'top',
  },
  error: {
    color: '#b42318',
    fontSize: 14,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#0b6b57',
    borderRadius: 8,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  disabledButton: {
    opacity: 0.55,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  secondaryButton: {
    alignItems: 'center',
    borderColor: '#94a3b8',
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#344563',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
});
