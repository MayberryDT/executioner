/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL: string;
    readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
    readonly VITE_DEV_NO_AUTH?: string;
    readonly VITE_DEV_USER_ID?: string;
    readonly VITE_DEV_MOCK_MODE?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
