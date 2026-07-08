const appOriginPatterns = [
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
  /^https:\/\/executionr\.app$/,
  /^https:\/\/www\.executionr\.app$/,
  /^https:\/\/executioner\.netlify\.app$/,
  /^https:\/\/.*--executioner\.netlify\.app$/,
  /^https:\/\/.*\.executioner-app\.pages\.dev$/,
];

const landingOriginPatterns = [
  /^https:\/\/executionr\.com$/,
  /^https:\/\/www\.executionr\.com$/,
  /^https:\/\/.*\.executioner-landing\.pages\.dev$/,
];

export function getCheckoutSiteUrl(origin: string | null, defaultUrl: string): string {
  if (!origin) return defaultUrl;

  if (appOriginPatterns.some((pattern) => pattern.test(origin))) {
    return origin;
  }

  if (landingOriginPatterns.some((pattern) => pattern.test(origin))) {
    return defaultUrl;
  }

  return defaultUrl;
}
