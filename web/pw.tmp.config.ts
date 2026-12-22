import base from './playwright.config';
export default { ...base, workers: 3, use: { ...base.use, launchOptions: { executablePath: '/opt/pw-browsers/chromium' } } };
