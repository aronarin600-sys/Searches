/**
 * ==============================================================================
 * Eshow Trades Supabase & Application Configuration
 * ==============================================================================
 * 
 * For beginners:
 * 1. Create a free account at https://supabase.com
 * 2. Create a new project.
 * 3. Go to Project Settings -> API.
 * 4. Copy your "Project URL" and your public "anon" API key.
 * 5. Paste them below or enter them via the Admin Settings screen.
 * 
 * SECURITY NOTE:
 * Never put your "service_role" secret key here! Only use the "anon" public key.
 * Database Row Level Security (RLS) protects your data even though this code runs in the browser.
 */

// Security: refuse to run inside another website's frame (stops "clickjacking",
// where a fake site shows this page invisibly and tricks people into clicking).
(function () {
    if (window.top === window.self) return;
    try {
        if (window.top.location.origin === window.location.origin) return; // our own pages
    } catch (e) { /* different site: fall through */ }
    document.documentElement.style.display = "none";
    try { window.top.location.href = window.location.href; } catch (e) { /* stays hidden */ }
})();

const SPACFX_DEFAULT_CONFIG = {
    // Your exact Supabase Project URL (ref: yhysgcialvapzajfmpkl):
    SUPABASE_URL: "https://yhysgcialvapzajfmpkl.supabase.co",
    SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InloeXNnY2lhbHZhcHphamZtcGtsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ5OTc0NjMsImV4cCI6MjExMDU3MzQ2M30.Af-h2rARANwv-w-AxWbND3i7L8Zo_eT87_o8lcgtOMI",
    
    // Reporting Currency configuration
    REPORTING_CURRENCY: "USD",
    REPORTING_CURRENCY_SYMBOL: "$",
};

// Configuration: Always uses your verified project credentials
const getAppConfig = () => {
    // Sync verified credentials to ensure no outdated URL in browser storage
    const url = SPACFX_DEFAULT_CONFIG.SUPABASE_URL;
    const key = SPACFX_DEFAULT_CONFIG.SUPABASE_ANON_KEY;
    const savedCurrency = localStorage.getItem("SPACFX_REPORTING_CURRENCY") || SPACFX_DEFAULT_CONFIG.REPORTING_CURRENCY || "USD";
    const savedSymbol = localStorage.getItem("SPACFX_REPORTING_CURRENCY_SYMBOL") || SPACFX_DEFAULT_CONFIG.REPORTING_CURRENCY_SYMBOL || "$";

    return {
        SUPABASE_URL: url,
        SUPABASE_ANON_KEY: key,
        REPORTING_CURRENCY: savedCurrency,
        REPORTING_CURRENCY_SYMBOL: savedSymbol,
    };
};

let _supabaseClient = null;

const initSupabaseClient = () => {
    const config = getAppConfig();
    if (!config.SUPABASE_URL || !config.SUPABASE_ANON_KEY) {
        return null;
    }

    if (typeof window.supabase === "undefined" || !window.supabase.createClient) {
        console.warn("Supabase client library not loaded yet.");
        return null;
    }

    if (!_supabaseClient) {
        _supabaseClient = window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY);
    }
    return _supabaseClient;
};

// Formatter for currency
const formatCurrency = (amount, includeSign = false) => {
    const config = getAppConfig();
    const num = Number(amount) || 0;
    const formatted = Math.abs(num).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

    const symbol = config.REPORTING_CURRENCY_SYMBOL;
    if (includeSign) {
        if (num > 0) return `+${symbol}${formatted}`;
        if (num < 0) return `-${symbol}${formatted}`;
        return `${symbol}${formatted}`;
    }
    return `${symbol}${formatted}`;
};

// Expose on window object
window.SPACFX = {
    getConfig: getAppConfig,
    formatCurrency,
    getClient: initSupabaseClient,
    
    // Check if configuration is present
    isConfigured: () => {
        const config = getAppConfig();
        return Boolean(config.SUPABASE_URL && config.SUPABASE_ANON_KEY);
    },

    // Save configuration directly from UI
    saveConfig: (url, anonKey, currency, symbol) => {
        if (url) localStorage.setItem("SPACFX_SUPABASE_URL", url.trim());
        if (anonKey) localStorage.setItem("SPACFX_SUPABASE_ANON_KEY", anonKey.trim());
        if (currency) localStorage.setItem("SPACFX_REPORTING_CURRENCY", currency.trim().toUpperCase());
        if (symbol) localStorage.setItem("SPACFX_REPORTING_CURRENCY_SYMBOL", symbol.trim());
        _supabaseClient = null; // Reset client
    },

    clearConfig: () => {
        localStorage.removeItem("SPACFX_SUPABASE_URL");
        localStorage.removeItem("SPACFX_SUPABASE_ANON_KEY");
        _supabaseClient = null;
    }
};
