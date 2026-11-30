import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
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
  type TeamJoinRequestResponse,
  type TeamResponse,
  type TeamSummaryResponse,
} from '../src/features/identity/infrastructure/identity-api';

type ScreenMode = 'loading' | 'teams' | 'error';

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

function errorText(error: unknown): string {
  if (error instanceof IdentityApiError && error.status === 409) {
    return 'لا يمكن تنفيذ الطلب بسبب حالة الفريق أو العضوية الحالية.';
  }
  if (error instanceof IdentityApiError && error.status === 403) {
    return 'ليست لديك صلاحية لتنفيذ هذا الإجراء.';
  }
  return 'تعذر تنفيذ الطلب. تحقق من الاتصال والبيانات ثم أعد المحاولة.';
}

export default function TeamsRoute(): JSX.Element {
  const [client] = useState(createApiClient);
  const [mode, setMode] = useState<ScreenMode>(client ? 'loading' : 'error');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [actorId, setActorId] = useState('');
  const [teams, setTeams] = useState<TeamSummaryResponse[]>([]);
  const [team, setTeam] = useState<TeamResponse | null>(null);
  const [joinRequests, setJoinRequests] = useState<TeamJoinRequestResponse[]>(
    [],
  );
  const [teamName, setTeamName] = useState('');
  const [teamCity, setTeamCity] = useState('');
  const [editedName, setEditedName] = useState('');
  const [joinRequestSent, setJoinRequestSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    client ? '' : 'عنوان خدمة التطبيق غير مضبوط.',
  );

  const refreshSelectedTeam = async (teamId: string): Promise<void> => {
    if (!client) {
      return;
    }
    const result = await client.getTeam(teamId);
    setTeam(result);
    setEditedName(result.name);
    const membership = result.members.find(
      (member) => member.userId === actorId,
    );
    if (
      membership &&
      (membership.role === 'CAPTAIN' || membership.role === 'VICE_CAPTAIN')
    ) {
      setJoinRequests(await client.getPendingJoinRequests(teamId));
    } else {
      setJoinRequests([]);
    }
  };

  const refreshTeams = async (selectedTeamId?: string): Promise<void> => {
    if (!client) {
      return;
    }
    const result = await client.getTeams();
    setTeams(result);
    if (selectedTeamId) {
      await refreshSelectedTeam(selectedTeamId);
    }
  };

  useEffect(() => {
    if (!client) {
      return;
    }
    let active = true;
    const initialize = async (): Promise<void> => {
      try {
        await client.refresh();
        const user = await client.getCurrentUser();
        if (!active) {
          return;
        }
        setActorId(user.id);
        const result = await client.getTeams();
        if (active) {
          setTeams(result);
          setMode('teams');
        }
      } catch (loadError) {
        if (!active) {
          return;
        }
        if (loadError instanceof IdentityApiError && loadError.status === 401) {
          try {
            const result = await client.getTeams();
            if (active) {
              setTeams(result);
              setMode('teams');
              setError('');
            }
          } catch {
            if (active) {
              setMode('error');
              setError('تعذر تحميل الفرق. تحقق من الاتصال ثم أعد المحاولة.');
            }
          }
        } else {
          setMode('error');
          setError('تعذر تحميل الفرق. تحقق من الاتصال ثم أعد المحاولة.');
        }
      }
    };
    void initialize();
    return () => {
      active = false;
    };
  }, [client]);

  const perform = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (actionError) {
      setError(errorText(actionError));
    } finally {
      setBusy(false);
    }
  };

  const signIn = async (): Promise<void> => {
    if (!client) {
      return;
    }
    const selectedTeamId = team?.id;
    await perform(async () => {
      await client.login(phone.trim(), password);
      const user = await client.getCurrentUser();
      setActorId(user.id);
      setPassword('');
      setTeams(await client.getTeams());
      if (selectedTeamId) {
        const selectedTeam = await client.getTeam(selectedTeamId);
        setTeam(selectedTeam);
        setEditedName(selectedTeam.name);
        const membership = selectedTeam.members.find(
          (member) => member.userId === user.id,
        );
        if (
          membership &&
          (membership.role === 'CAPTAIN' || membership.role === 'VICE_CAPTAIN')
        ) {
          setJoinRequests(await client.getPendingJoinRequests(selectedTeamId));
        }
      }
      setMode('teams');
    });
  };

  const openTeam = async (summary: TeamSummaryResponse): Promise<void> => {
    if (!client) {
      return;
    }
    await perform(async () => {
      await refreshSelectedTeam(summary.id);
      setJoinRequestSent(false);
    });
  };

  const createTeam = async (): Promise<void> => {
    if (!client) {
      return;
    }
    await perform(async () => {
      const created = await client.createTeam({
        name: teamName,
        city: teamCity.trim() || null,
      });
      setTeamName('');
      setTeamCity('');
      setTeam(created);
      setEditedName(created.name);
      setTeams(await client.getTeams());
    });
  };

  const reload = async (): Promise<void> => {
    await refreshTeams(team?.id);
  };

  if (mode === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator accessibilityLabel="جارٍ تحميل الفرق" />
      </View>
    );
  }

  if (mode === 'error') {
    return (
      <View style={styles.centered}>
        <Text accessibilityRole="header" style={styles.title}>
          الفرق
        </Text>
        <Text style={styles.message}>{error}</Text>
        <Link href="/" style={styles.link}>
          ملف اللاعب
        </Link>
      </View>
    );
  }

  const myMembership = team?.members.find(
    (member) => member.userId === actorId,
  );
  const isCaptain = myMembership?.role === 'CAPTAIN';
  const isManager = isCaptain || myMembership?.role === 'VICE_CAPTAIN';

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.title}>
          الفرق
        </Text>
        <Link href="/" style={styles.link}>
          ملف اللاعب
        </Link>
      </View>

      {actorId ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>إنشاء فريق</Text>
          <TextInput
            accessibilityLabel="اسم الفريق"
            onChangeText={setTeamName}
            placeholder="اسم الفريق"
            style={styles.input}
            value={teamName}
          />
          <TextInput
            accessibilityLabel="المدينة"
            onChangeText={setTeamCity}
            placeholder="المدينة (اختياري)"
            style={styles.input}
            value={teamCity}
          />
          <ActionButton
            disabled={busy || teamName.trim().length === 0}
            label="إنشاء الفريق"
            onPress={() => void createTeam()}
          />
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>
            سجّل الدخول للانضمام أو إنشاء فريق
          </Text>
          <TextInput
            accessibilityLabel="رقم الهاتف"
            keyboardType="phone-pad"
            onChangeText={setPhone}
            placeholder="رقم الهاتف بصيغة دولية"
            style={[styles.input, styles.ltrInput]}
            value={phone}
          />
          <TextInput
            accessibilityLabel="كلمة المرور"
            autoCapitalize="none"
            onChangeText={setPassword}
            placeholder="كلمة المرور"
            secureTextEntry
            style={[styles.input, styles.ltrInput]}
            value={password}
          />
          <ActionButton
            disabled={busy || !phone.trim() || !password}
            label="تسجيل الدخول"
            onPress={() => void signIn()}
          />
        </View>
      )}

      <View style={styles.panel}>
        <View style={styles.headingRow}>
          <Text style={styles.sectionTitle}>الفرق النشطة</Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void perform(reload)}
          >
            <Text style={styles.link}>تحديث</Text>
          </Pressable>
        </View>
        {teams.length === 0 ? (
          <Text style={styles.message}>لا توجد فرق حالياً.</Text>
        ) : (
          teams.map((summary) => (
            <Pressable
              accessibilityRole="button"
              key={summary.id}
              onPress={() => void openTeam(summary)}
              style={styles.teamButton}
            >
              <Text style={styles.teamName}>{summary.name}</Text>
              <Text style={styles.message}>
                {summary.city ?? 'المدينة غير محددة'} · {summary.memberCount}{' '}
                أعضاء
              </Text>
            </Pressable>
          ))
        )}
      </View>

      {team ? (
        <View style={styles.panel}>
          <Text style={styles.sectionTitle}>{team.name}</Text>
          <Text style={styles.message}>
            {team.city ?? 'المدينة غير محددة'} · {team.memberCount} أعضاء
            {team.status === 'ARCHIVED' ? ' · مؤرشف' : ''}
          </Text>
          {team.members.map((member) => (
            <View key={member.userId} style={styles.memberRow}>
              <Text style={styles.memberName}>
                {member.displayName}
                {member.userId === actorId ? ' (أنت)' : ''}
              </Text>
              <Text style={styles.message}>{roleLabel(member.role)}</Text>
              {team.status === 'ACTIVE' &&
              isCaptain &&
              member.role === 'MEMBER' ? (
                <ActionButton
                  disabled={busy}
                  label="تعيين نائب"
                  onPress={() =>
                    void perform(async () => {
                      await client?.appointViceCaptain(team.id, member.userId);
                      await refreshTeams(team.id);
                    })
                  }
                />
              ) : null}
              {team.status === 'ACTIVE' &&
              isCaptain &&
              member.role === 'VICE_CAPTAIN' ? (
                <ActionButton
                  disabled={busy}
                  label="إزالة نائب القائد"
                  onPress={() =>
                    void perform(async () => {
                      await client?.removeViceCaptain(team.id);
                      await refreshTeams(team.id);
                    })
                  }
                />
              ) : null}
              {team.status === 'ACTIVE' &&
              isCaptain &&
              member.userId !== actorId ? (
                <ActionButton
                  disabled={busy}
                  label="نقل القيادة"
                  onPress={() =>
                    void perform(async () => {
                      await client?.transferCaptain(team.id, member.userId);
                      await refreshTeams(team.id);
                    })
                  }
                />
              ) : null}
              {team.status === 'ACTIVE' &&
              isManager &&
              member.userId !== actorId &&
              member.role !== 'CAPTAIN' ? (
                <>
                  <ActionButton
                    disabled={busy}
                    label="إيقاف العضوية"
                    onPress={() =>
                      void perform(async () => {
                        await client?.changeTeamMemberStatus(
                          team.id,
                          member.userId,
                          'SUSPENDED',
                        );
                        await refreshTeams(team.id);
                      })
                    }
                  />
                  <ActionButton
                    disabled={busy}
                    label="إزالة العضو"
                    onPress={() =>
                      void perform(async () => {
                        await client?.changeTeamMemberStatus(
                          team.id,
                          member.userId,
                          'REMOVED',
                        );
                        await refreshTeams(team.id);
                      })
                    }
                  />
                </>
              ) : null}
            </View>
          ))}
          {isManager ? (
            <>
              {team.status === 'ACTIVE' ? (
                <>
                  <TextInput
                    accessibilityLabel="اسم الفريق الجديد"
                    onChangeText={setEditedName}
                    style={styles.input}
                    value={editedName}
                  />
                  <ActionButton
                    disabled={busy || editedName.trim().length === 0}
                    label="حفظ اسم الفريق"
                    onPress={() =>
                      void perform(async () => {
                        await client?.updateTeam(team.id, {
                          name: editedName,
                        });
                        await refreshTeams(team.id);
                      })
                    }
                  />
                </>
              ) : null}
              <Text style={styles.sectionTitle}>طلبات الانضمام</Text>
              {joinRequests.map((request) => (
                <View key={request.id} style={styles.requestRow}>
                  <Text style={styles.memberName}>{request.displayName}</Text>
                  <View style={styles.buttonRow}>
                    {team.status === 'ACTIVE' ? (
                      <ActionButton
                        disabled={busy}
                        label="قبول"
                        onPress={() =>
                          void perform(async () => {
                            await client?.decideJoinRequest(
                              team.id,
                              request.id,
                              'approve',
                            );
                            await refreshTeams(team.id);
                          })
                        }
                      />
                    ) : null}
                    <ActionButton
                      disabled={busy}
                      label="رفض"
                      onPress={() =>
                        void perform(async () => {
                          await client?.decideJoinRequest(
                            team.id,
                            request.id,
                            'reject',
                          );
                          await refreshTeams(team.id);
                        })
                      }
                    />
                  </View>
                </View>
              ))}
            </>
          ) : null}
          {actorId && team.status === 'ACTIVE' && !myMembership ? (
            <ActionButton
              disabled={busy || joinRequestSent}
              label={joinRequestSent ? 'تم إرسال الطلب' : 'طلب الانضمام'}
              onPress={() =>
                void perform(async () => {
                  await client?.requestToJoin(team.id);
                  setJoinRequestSent(true);
                })
              }
            />
          ) : null}
          {myMembership ? (
            <ActionButton
              disabled={busy}
              label="مغادرة الفريق"
              onPress={() =>
                void perform(async () => {
                  await client?.leaveTeam(team.id);
                  await refreshTeams(team.id);
                })
              }
            />
          ) : null}
          {team.status === 'ACTIVE' && isCaptain ? (
            <ActionButton
              disabled={busy}
              label="أرشفة الفريق"
              onPress={() =>
                void perform(async () => {
                  await client?.archiveTeam(team.id);
                  await refreshTeams(team.id);
                  setTeams((await client?.getTeams()) ?? []);
                })
              }
            />
          ) : null}
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

function roleLabel(role: TeamResponse['members'][number]['role']): string {
  if (role === 'CAPTAIN') {
    return 'قائد';
  }
  if (role === 'VICE_CAPTAIN') {
    return 'نائب القائد';
  }
  return 'عضو';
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
  headingRow: {
    alignItems: 'center',
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
  },
  title: {
    color: '#172b4d',
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  sectionTitle: {
    color: '#172b4d',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  message: {
    color: '#42526e',
    fontSize: 14,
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
  panel: {
    backgroundColor: '#ffffff',
    borderColor: '#d7dee8',
    borderRadius: 10,
    borderWidth: 1,
    gap: 12,
    padding: 16,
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
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  ltrInput: {
    textAlign: 'left',
    writingDirection: 'ltr',
  },
  teamButton: {
    borderBottomColor: '#e2e8f0',
    borderBottomWidth: 1,
    gap: 4,
    paddingVertical: 10,
  },
  teamName: {
    color: '#172b4d',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  memberRow: {
    borderBottomColor: '#e2e8f0',
    borderBottomWidth: 1,
    gap: 8,
    paddingVertical: 10,
  },
  memberName: {
    color: '#344563',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  requestRow: {
    gap: 8,
  },
  buttonRow: {
    flexDirection: 'row-reverse',
    gap: 8,
  },
  button: {
    alignItems: 'center',
    backgroundColor: '#0b6b57',
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: 14,
  },
  disabledButton: {
    opacity: 0.55,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  error: {
    color: '#b42318',
    fontSize: 14,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
});
