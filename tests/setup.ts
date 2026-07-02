// Vitest global setup. Force mock mode so no test can ever reach a live external API.
process.env.SERVICES_MODE = "mock";
process.env.NEXT_PUBLIC_SITE_URL ??= "http://localhost:3000";
process.env.KYC_MOCK_SEED ??= "zophrek";
