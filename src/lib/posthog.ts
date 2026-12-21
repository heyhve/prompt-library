import posthog from 'posthog-js'

const posthogKey = import.meta.env.VITE_POSTHOG_KEY;
const posthogConfigured = Boolean(posthogKey);

if (posthogConfigured) {
  posthog.init(posthogKey, {
    api_host: import.meta.env.VITE_POSTHOG_HOST || 'https://app.posthog.com',
    debug: import.meta.env.DEV,
    autocapture: !import.meta.env.DEV,
    capture_pageview: false,
    capture_pageleave: false,
  })
}

export const isFeatureEnabled = (key: string) => {
  return posthogConfigured ? posthog.isFeatureEnabled(key) : false
}

export default posthog;
