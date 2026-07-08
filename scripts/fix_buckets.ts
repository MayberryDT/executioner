
import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'

// Manually load env vars
function loadEnv(filePath: string) {
    if (fs.existsSync(filePath)) {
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
                process.env[key] = value
            }
        })
    }
}

loadEnv(path.resolve(process.cwd(), '.env'))

const supabaseUrl = process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

const DEV_USER_ID = process.env.DEV_BYPASS_USER_ID || process.env.VITE_DEV_USER_ID

if (!DEV_USER_ID) {
    console.error('Missing DEV_BYPASS_USER_ID or VITE_DEV_USER_ID')
    process.exit(1)
}

async function fixBuckets() {
    console.log(`Checking buckets for user ${DEV_USER_ID}...`)

    const { data: buckets, error } = await supabase
        .from('buckets')
        .select('*')
        .eq('user_id', DEV_USER_ID)

    if (error) {
        console.error('Error fetching buckets:', error)
        return
    }

    if (buckets && buckets.length > 0) {
        console.log(`User already has ${buckets.length} buckets.`)
        console.log(buckets.map(b => b.name).join(', '))
    } else {
        console.log('No buckets found for user. Creating default "Uncategorized" bucket...')
        const { data: newBucket, error: createError } = await supabase
            .from('buckets')
            .insert({
                name: 'Uncategorized',
                user_id: DEV_USER_ID,
                is_default: true,
                sort_order: 0
            })
            .select()
            .single()

        if (createError) {
            console.error('Error creating bucket:', createError)
        } else {
            console.log('Created bucket:', newBucket)
        }
    }
}

fixBuckets()
