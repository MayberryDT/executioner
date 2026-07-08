
import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'

// Manually load env vars
function loadEnv(filePath: string) {
    if (fs.existsSync(filePath)) {
        console.log('Loading env from:', filePath)
        const envConfig = fs.readFileSync(filePath, 'utf-8')
        envConfig.split('\n').forEach((line) => {
            const text = line.trim()
            if (!text || text.startsWith('#')) return

            const idx = text.indexOf('=')
            if (idx !== -1) {
                const key = text.substring(0, idx).trim()
                let value = text.substring(idx + 1).trim()

                // Handle quotes
                if (value.startsWith('"') && value.endsWith('"')) {
                    value = value.slice(1, -1)
                } else if (value.startsWith("'") && value.endsWith("'")) {
                    value = value.slice(1, -1)
                }

                console.log(`Loaded env key: ${key}`)
                process.env[key] = value
            } else {
                console.log('Skipping line (no =):', line)
            }
        })
    } else {
        console.log('File not found:', filePath)
    }
}

loadEnv(path.resolve(process.cwd(), '.env'))
loadEnv(path.resolve(process.cwd(), '.env.local'))

const supabaseUrl = process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
})

const csvPath = path.resolve(process.cwd(), 'docs/profiles-export-2026-01-11_15-12-19.csv')

async function importUsers() {
    console.log('Reading CSV from:', csvPath)
    const csvContent = fs.readFileSync(csvPath, 'utf-8')
    const lines = csvContent.split('\n').filter(l => l.trim())

    if (lines.length < 2) {
        console.log('No data found in CSV')
        return
    }

    const headers = lines[0].split(';')
    const rows = lines.slice(1)

    console.log(`Found ${rows.length} users to import`)

    for (const rowLine of rows) {
        const values = rowLine.split(';')
        const row: Record<string, string> = {}

        headers.forEach((header, index) => {
            row[header.trim()] = values[index]?.trim() || ''
        })

        const {
            id,
            email,
            display_name,
            created_at,
            updated_at,
            access_key_hash,
            access_key_created_at,
            access_key_rotated_at,
            last_access_key_login_at,
            access_key_login_count,
            stripe_customer_id,
            stripe_subscription_id,
            subscription_type,
            subscription_status,
            subscription_expires_at,
            subscription_canceled_at,
            has_onboarded,
            onboarded_at
        } = row

        if (!id || !email) {
            console.warn('Skipping row missing id or email', row)
            continue
        }

        try {
            console.log(`Processing user: ${email} (${id})`)

            // 1. Create Auth User
            const { data: user, error: createError } = await supabase.auth.admin.createUser({
                email,
                id,
                email_confirm: true,
                user_metadata: { display_name }
            })

            if (createError) {
                if (createError.message?.includes('already has been registered') || createError.code === 'email_exists') {
                    console.log(`User ${email} already exists, skipping creation.`)
                } else {
                    console.error(`Error creating user ${email}:`, createError)
                }
            } else {
                console.log(`Created auth user: ${email}`)
            }

            // 2. Upsert Profile
            // Handle nulls/dates
            const profileData = {
                id,
                email,
                display_name,
                created_at: created_at || new Date().toISOString(),
                updated_at: updated_at || new Date().toISOString(),
                access_key_hash: access_key_hash || null,
                access_key_created_at: access_key_created_at || null,
                access_key_rotated_at: access_key_rotated_at || null,
                last_access_key_login_at: last_access_key_login_at || null,
                access_key_login_count: access_key_login_count ? parseInt(access_key_login_count) : 0,
                stripe_customer_id: stripe_customer_id || null,
                stripe_subscription_id: stripe_subscription_id || null,
                subscription_type: subscription_type || null,
                subscription_status: subscription_status || null,
                subscription_expires_at: subscription_expires_at || null,
                subscription_canceled_at: subscription_canceled_at || null,
                has_onboarded: has_onboarded === 'true',
                onboarded_at: onboarded_at || null
            }

            const { error: profileError } = await supabase
                .from('profiles')
                .upsert(profileData)

            if (profileError) {
                console.error(`Error upserting profile for ${email}:`, profileError)
            } else {
                console.log(`Upserted profile: ${email}`)
            }

        } catch (err) {
            console.error(`Unexpected error for ${email}:`, err)
        }
    }
}

importUsers()
