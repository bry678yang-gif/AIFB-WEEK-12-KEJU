// Konfigurasi OpenRouter. API key dibaca dari file API.Key (jangan commit file itu).
const CONFIG = {
  API_KEY: "ISI_API_KEY_OPENROUTER_DI_SINI",
  MODEL: "nvidia/nemotron-3.5-super-vl:free",
  API_URL: "https://openrouter.ai/api/v1/chat/completions"
};

// Muat API key dari file API.Key saat aplikasi dimuat (perlu dilayani via local server, mis. Live Server)
(async () => {
  try {
    const res = await fetch("API.Key", { cache: "no-store" });
    if (res.ok) {
      const key = (await res.text()).trim();
      if (key) CONFIG.API_KEY = key;
    }
  } catch (e) {
    // biarkan fallback ke placeholder di atas
  }
})();
