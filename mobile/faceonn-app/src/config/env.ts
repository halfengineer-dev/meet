export type AppEnvironment = 'development' | 'staging' | 'production';

export interface EnvConfig {
  env: AppEnvironment;
  apiBaseUrl: string;
  jitsiServerUrl: string;
  socketUrl: string;
  deepLinkHost: string;
  alternateDeepLinkHosts: string[];
  appScheme: string;
  privacyPolicyUrl: string;
  termsUrl: string;
  supportEmail: string;
}

const ENVIRONMENTS: Record<AppEnvironment, EnvConfig> = {
  development: {
    env: 'development',
    apiBaseUrl: 'http://localhost:3000',
    jitsiServerUrl: 'https://faceonn.com',
    socketUrl: 'http://localhost:3000',
    deepLinkHost: 'faceonn.com',
    alternateDeepLinkHosts: ['meet.faceonn.com'],
    appScheme: 'faceonn',
    privacyPolicyUrl: 'https://faceonn.com/privacy',
    termsUrl: 'https://faceonn.com/terms',
    supportEmail: 'support@faceonn.com',
  },
  staging: {
    env: 'staging',
    apiBaseUrl: 'https://faceonn.com',
    jitsiServerUrl: 'https://faceonn.com',
    socketUrl: 'https://faceonn.com',
    deepLinkHost: 'faceonn.com',
    alternateDeepLinkHosts: ['meet.faceonn.com'],
    appScheme: 'faceonn',
    privacyPolicyUrl: 'https://faceonn.com/privacy',
    termsUrl: 'https://faceonn.com/terms',
    supportEmail: 'support@faceonn.com',
  },
  production: {
    env: 'production',
    apiBaseUrl: 'https://faceonn.com',
    jitsiServerUrl: 'https://faceonn.com',
    socketUrl: 'https://faceonn.com',
    deepLinkHost: 'faceonn.com',
    alternateDeepLinkHosts: ['meet.faceonn.com'],
    appScheme: 'faceonn',
    privacyPolicyUrl: 'https://faceonn.com/privacy',
    termsUrl: 'https://faceonn.com/terms',
    supportEmail: 'support@faceonn.com',
  },
};

let runtimeApiBaseUrlOverride: string | null = null;

export function setDevelopmentApiBaseUrl(url: string | null): void {
  if (!__DEV__) {
    return;
  }
  runtimeApiBaseUrlOverride = url ? url.replace(/\/+$/, '') : null;
}

export function getActiveEnvironment(): AppEnvironment {
  if (!__DEV__) {
    return 'production';
  }
  return 'staging';
}

export function getEnvConfig(): EnvConfig {
  const base = ENVIRONMENTS[getActiveEnvironment()];
  if (__DEV__ && runtimeApiBaseUrlOverride) {
    return {
      ...base,
      apiBaseUrl: runtimeApiBaseUrlOverride,
      socketUrl: runtimeApiBaseUrlOverride,
    };
  }
  return base;
}
