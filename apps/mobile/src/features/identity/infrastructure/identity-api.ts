import {
  clearRefreshToken,
  readRefreshToken,
  storeRefreshToken,
} from './refresh-token-storage';

interface AuthUser {
  id: string;
  phone: string;
  displayName: string;
  phoneVerified: boolean;
  roles: string[];
}

interface AuthTokensResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  user: AuthUser;
}

export interface RegisterResponse {
  userId: string;
  phoneVerified: false;
  verificationCode?: string;
}

export interface PlayerProfileResponse {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  city: string | null;
  preferredPosition: string | null;
  publicBio: string | null;
}

export interface TeamSummaryResponse {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  status: 'ACTIVE' | 'ARCHIVED';
  createdAt: string;
  memberCount: number;
}

export interface TeamMemberResponse {
  userId: string;
  displayName: string;
  role: 'CAPTAIN' | 'VICE_CAPTAIN' | 'MEMBER';
}

export interface TeamResponse extends TeamSummaryResponse {
  members: TeamMemberResponse[];
}

export interface TeamJoinRequestResponse {
  id: string;
  teamId: string;
  userId: string;
  displayName: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requestedAt: string;
}

export class IdentityApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'IdentityApiError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAuthUser(value: unknown): value is AuthUser {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.phone === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.phoneVerified === 'boolean' &&
    Array.isArray(value.roles) &&
    value.roles.every((role) => typeof role === 'string')
  );
}

function isAuthTokensResponse(value: unknown): value is AuthTokensResponse {
  return (
    isRecord(value) &&
    typeof value.accessToken === 'string' &&
    value.tokenType === 'Bearer' &&
    typeof value.expiresIn === 'number' &&
    typeof value.refreshToken === 'string' &&
    isAuthUser(value.user)
  );
}

function parseTokenResponse(value: unknown): AuthTokensResponse {
  if (!isAuthTokensResponse(value)) {
    throw new Error('Authentication response has an invalid shape.');
  }
  return value;
}

function parseRegisterResponse(value: unknown): RegisterResponse {
  if (
    !isRecord(value) ||
    typeof value.userId !== 'string' ||
    value.phoneVerified !== false ||
    (value.verificationCode !== undefined &&
      typeof value.verificationCode !== 'string')
  ) {
    throw new Error('Registration response has an invalid shape.');
  }
  return {
    userId: value.userId,
    phoneVerified: false,
    ...(typeof value.verificationCode === 'string'
      ? { verificationCode: value.verificationCode }
      : {}),
  };
}

function isPlayerProfileResponse(
  value: unknown,
): value is PlayerProfileResponse {
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 6 ||
    typeof value.id !== 'string' ||
    typeof value.displayName !== 'string'
  ) {
    return false;
  }
  const expectedKeys = [
    'id',
    'displayName',
    'avatarUrl',
    'city',
    'preferredPosition',
    'publicBio',
  ];
  return (
    Object.keys(value).every((key) => expectedKeys.includes(key)) &&
    (value.avatarUrl === null || typeof value.avatarUrl === 'string') &&
    (value.city === null || typeof value.city === 'string') &&
    (value.preferredPosition === null ||
      typeof value.preferredPosition === 'string') &&
    (value.publicBio === null || typeof value.publicBio === 'string')
  );
}

function parsePlayerProfile(value: unknown): PlayerProfileResponse {
  if (!isPlayerProfileResponse(value)) {
    throw new Error('Player profile response has an invalid or private shape.');
  }
  return value;
}

const TEAM_SUMMARY_KEYS = [
  'id',
  'name',
  'slug',
  'city',
  'status',
  'createdAt',
  'memberCount',
];

function hasTeamSummaryFields(value: Record<string, unknown>): boolean {
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.slug === 'string' &&
    (value.city === null || typeof value.city === 'string') &&
    (value.status === 'ACTIVE' || value.status === 'ARCHIVED') &&
    typeof value.createdAt === 'string' &&
    Number.isInteger(value.memberCount)
  );
}

function isTeamSummary(value: unknown): value is TeamSummaryResponse {
  return (
    isRecord(value) &&
    Object.keys(value).length === TEAM_SUMMARY_KEYS.length &&
    Object.keys(value).every((key) => TEAM_SUMMARY_KEYS.includes(key)) &&
    hasTeamSummaryFields(value)
  );
}

function isTeamMember(value: unknown): value is TeamMemberResponse {
  return (
    isRecord(value) &&
    Object.keys(value).length === 3 &&
    Object.keys(value).every((key) =>
      ['userId', 'displayName', 'role'].includes(key),
    ) &&
    typeof value.userId === 'string' &&
    typeof value.displayName === 'string' &&
    (value.role === 'CAPTAIN' ||
      value.role === 'VICE_CAPTAIN' ||
      value.role === 'MEMBER')
  );
}

function isTeamResponse(value: unknown): value is TeamResponse {
  if (!isRecord(value) || !('members' in value)) {
    return false;
  }
  const memberValues = value.members;
  return (
    Object.keys(value).length === TEAM_SUMMARY_KEYS.length + 1 &&
    Object.keys(value).every((key) =>
      [...TEAM_SUMMARY_KEYS, 'members'].includes(key),
    ) &&
    hasTeamSummaryFields(value) &&
    Array.isArray(memberValues) &&
    memberValues.every(isTeamMember)
  );
}

function parseTeam(value: unknown): TeamResponse {
  if (!isTeamResponse(value)) {
    throw new Error('Team response has an invalid shape.');
  }
  return value;
}

function isTeamJoinRequest(value: unknown): value is TeamJoinRequestResponse {
  return (
    isRecord(value) &&
    Object.keys(value).length === 6 &&
    Object.keys(value).every((key) =>
      [
        'id',
        'teamId',
        'userId',
        'displayName',
        'status',
        'requestedAt',
      ].includes(key),
    ) &&
    typeof value.id === 'string' &&
    typeof value.teamId === 'string' &&
    typeof value.userId === 'string' &&
    typeof value.displayName === 'string' &&
    (value.status === 'PENDING' ||
      value.status === 'APPROVED' ||
      value.status === 'REJECTED') &&
    typeof value.requestedAt === 'string'
  );
}

function parseTeamJoinRequest(value: unknown): TeamJoinRequestResponse {
  if (!isTeamJoinRequest(value)) {
    throw new Error('Team join request has an invalid shape.');
  }
  return value;
}

function parseTeamSummaries(value: unknown): TeamSummaryResponse[] {
  if (!Array.isArray(value) || !value.every(isTeamSummary)) {
    throw new Error('Team list response has an invalid shape.');
  }
  return value;
}

function parseTeamJoinRequests(value: unknown): TeamJoinRequestResponse[] {
  if (!Array.isArray(value) || !value.every(isTeamJoinRequest)) {
    throw new Error('Team join request list has an invalid shape.');
  }
  return value;
}

export class IdentityApiClient {
  private readonly baseUrl: string;
  private accessToken: string | null = null;

  constructor(baseUrl = process.env.EXPO_PUBLIC_API_URL) {
    if (!baseUrl || !/^https?:\/\//.test(baseUrl)) {
      throw new Error('EXPO_PUBLIC_API_URL must be an absolute HTTP(S) URL.');
    }
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  async register(input: {
    phone: string;
    displayName: string;
    password: string;
  }): Promise<RegisterResponse> {
    return parseRegisterResponse(await this.post('/identity/register', input));
  }

  async requestVerification(phone: string): Promise<void> {
    await this.post('/identity/verification/request', { phone });
  }

  async verifyContact(phone: string, code: string): Promise<void> {
    await this.post('/identity/verification/confirm', { phone, code });
  }

  async login(phone: string, password: string): Promise<AuthUser> {
    const tokens = parseTokenResponse(
      await this.post('/identity/login', { phone, password }),
    );
    await storeRefreshToken(tokens.refreshToken);
    this.accessToken = tokens.accessToken;
    return tokens.user;
  }

  async refresh(): Promise<string> {
    const refreshToken = await readRefreshToken();
    if (!refreshToken) {
      throw new IdentityApiError(401, 'No refresh credential is stored.');
    }
    const tokens = parseTokenResponse(
      await this.post('/identity/refresh', { refreshToken }),
    );
    await storeRefreshToken(tokens.refreshToken);
    this.accessToken = tokens.accessToken;
    return tokens.accessToken;
  }

  async logout(): Promise<void> {
    const refreshToken = await readRefreshToken();
    this.accessToken = null;
    if (!refreshToken) {
      return;
    }
    try {
      await this.post('/identity/logout', { refreshToken });
    } catch (error) {
      if (!(error instanceof IdentityApiError) || error.status !== 401) {
        throw error;
      }
    }
    await clearRefreshToken();
  }

  async getCurrentUser(): Promise<{
    id: string;
    phone: string;
    displayName: string;
    phoneVerified: boolean;
    roles: string[];
  }> {
    if (!this.accessToken) {
      throw new IdentityApiError(401, 'Sign in is required.');
    }
    const value = await this.request('/identity/me', {
      headers: { authorization: `Bearer ${this.accessToken}` },
    });
    if (!isAuthUser(value)) {
      throw new Error('Identity response has an invalid shape.');
    }
    return value;
  }

  async getOwnPlayerProfile(): Promise<PlayerProfileResponse> {
    if (!this.accessToken) {
      throw new IdentityApiError(401, 'Sign in is required.');
    }
    return parsePlayerProfile(
      await this.request('/players/me', {
        headers: { authorization: `Bearer ${this.accessToken}` },
      }),
    );
  }

  async updateOwnPlayerProfile(
    update: Omit<PlayerProfileResponse, 'id'>,
  ): Promise<PlayerProfileResponse> {
    if (!this.accessToken) {
      throw new IdentityApiError(401, 'Sign in is required.');
    }
    return parsePlayerProfile(
      await this.request('/players/me', {
        method: 'PATCH',
        headers: {
          authorization: `Bearer ${this.accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify(update),
      }),
    );
  }

  async getPublicPlayerProfile(userId: string): Promise<PlayerProfileResponse> {
    return parsePlayerProfile(
      await this.request(`/players/${encodeURIComponent(userId)}`, {}),
    );
  }

  async getTeams(): Promise<TeamSummaryResponse[]> {
    return parseTeamSummaries(await this.request('/teams', {}));
  }

  async getTeam(teamId: string): Promise<TeamResponse> {
    return parseTeam(
      await this.request(`/teams/${encodeURIComponent(teamId)}`, {}),
    );
  }

  async createTeam(input: {
    name: string;
    city: string | null;
  }): Promise<TeamResponse> {
    return parseTeam(
      await this.authenticatedRequest('/teams', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  }

  async updateTeam(
    teamId: string,
    input: { name?: string; city?: string | null },
  ): Promise<TeamResponse> {
    return parseTeam(
      await this.authenticatedRequest(`/teams/${encodeURIComponent(teamId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      }),
    );
  }

  async requestToJoin(teamId: string): Promise<TeamJoinRequestResponse> {
    return parseTeamJoinRequest(
      await this.authenticatedRequest(
        `/teams/${encodeURIComponent(teamId)}/join-requests`,
        { method: 'POST' },
      ),
    );
  }

  async getPendingJoinRequests(
    teamId: string,
  ): Promise<TeamJoinRequestResponse[]> {
    return parseTeamJoinRequests(
      await this.authenticatedRequest(
        `/teams/${encodeURIComponent(teamId)}/join-requests`,
        {},
      ),
    );
  }

  async decideJoinRequest(
    teamId: string,
    requestId: string,
    decision: 'approve' | 'reject',
  ): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/join-requests/${encodeURIComponent(requestId)}/${decision}`,
      { method: 'POST' },
    );
  }

  async leaveTeam(teamId: string): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/leave`,
      { method: 'POST' },
    );
  }

  async changeTeamMemberStatus(
    teamId: string,
    userId: string,
    status: 'SUSPENDED' | 'REMOVED',
  ): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}/status`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      },
    );
  }

  async restoreTeamMember(teamId: string, userId: string): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}/restore`,
      { method: 'POST' },
    );
  }

  async appointViceCaptain(teamId: string, userId: string): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/vice-captain`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId }),
      },
    );
  }

  async removeViceCaptain(teamId: string): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/vice-captain`,
      { method: 'DELETE' },
    );
  }

  async transferCaptain(teamId: string, userId: string): Promise<void> {
    await this.authenticatedRequest(
      `/teams/${encodeURIComponent(teamId)}/transfer-captain`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId }),
      },
    );
  }

  async archiveTeam(teamId: string): Promise<TeamResponse> {
    return parseTeam(
      await this.authenticatedRequest(
        `/teams/${encodeURIComponent(teamId)}/archive`,
        { method: 'POST' },
      ),
    );
  }

  private async authenticatedRequest(
    path: string,
    init: RequestInit,
  ): Promise<unknown> {
    if (!this.accessToken) {
      await this.refresh();
    }

    const requestWithCurrentToken = async (): Promise<unknown> => {
      const headers = new Headers(init.headers);
      headers.set('authorization', `Bearer ${this.accessToken}`);
      return this.request(path, { ...init, headers });
    };

    try {
      return await requestWithCurrentToken();
    } catch (error) {
      if (!(error instanceof IdentityApiError) || error.status !== 401) {
        throw error;
      }
      await this.refresh();
      return requestWithCurrentToken();
    }
  }

  private post(path: string, body: unknown): Promise<unknown> {
    return this.request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  private async request(path: string, init: RequestInit): Promise<unknown> {
    const response = await fetch(`${this.baseUrl}${path}`, init);
    if (!response.ok) {
      throw new IdentityApiError(response.status, 'The API request failed.');
    }
    if (response.status === 204) {
      return null;
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new Error('Authentication response must be JSON.');
    }
    return response.json();
  }
}
