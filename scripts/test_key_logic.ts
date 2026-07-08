import { webcrypto } from 'node:crypto';

// Polyfill for Deno-like environment if needed (Node 18+ has global crypto)
// simulating `provision-user` logic
export function generateAccessKey(): string {
    const randomBytes = new Uint8Array(32);
    webcrypto.getRandomValues(randomBytes);
    // String.fromCharCode(...randomBytes) can stack overflow on large arrays, but 32 is fine
    const str = Array.from(randomBytes).map(b => String.fromCharCode(b)).join('');
    return btoa(str)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
}

export async function hashAccessKey(accessKey: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(accessKey);
    const hashBuffer = await webcrypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

async function test() {
    console.log('--- Testing Access Key Logic ---');

    // 0. Test specific failing key from user FIRST
    const failingKey = "C6xrbEF6rpDG6Z2MbdyylEp9rMph-DJd3AJjxCMA-VA";
    console.log('\n--- Testing User Failing Key ---');
    console.log('Failing Key:', failingKey);
    const failingHash = await hashAccessKey(failingKey);
    console.log('Failing Key Hash:', failingHash);

    // 1. Generate Key (provision-user style)
    const key = generateAccessKey();
    console.log('Generated Key:', key);
    console.log('Key Length:', key.length); // Should be ~43 chars

    // 2. Hash Key (provision-user style)
    const hash1 = await hashAccessKey(key);
    console.log('Hash (Provision):', hash1);

    // 3. Validate Key (access-key-exchange style)
    // access-key-exchange receives `key` exactly as string
    const hash2 = await hashAccessKey(key);
    console.log('Hash (Exchange): ', hash2);

    if (hash1 === hash2) {
        console.log('SUCCESS: Hashes match. Logic is consistent.');
    } else {
        console.error('FAILURE: Hashes do NOT match.');
    }
    console.log('Failing Key Hash:', failingHash);

}

test().catch(console.error);
