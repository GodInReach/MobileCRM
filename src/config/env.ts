declare const process: {
  env: Record<string, string | undefined>;
};

const rawRememberMeDays = Number(process.env.REMEMBER_ME_DAYS);

export const ENV = {
  API_BASE_URL: process.env.API_BASE_URL || '',
  CIPHER_SECRET_KEY: process.env.CIPHER_SECRET_KEY || '',
  APP_NAME: process.env.APP_NAME || 'ERP NVOCC',
  REMEMBER_ME_DAYS:
    Number.isFinite(rawRememberMeDays) && rawRememberMeDays > 0
      ? rawRememberMeDays
      : 30,
} as const;
