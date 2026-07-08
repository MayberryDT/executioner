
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
                if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
                else if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1)
                process.env[key] = value
            }
        })
    }
}

loadEnv(path.resolve(process.cwd(), '.env'))

const supabaseUrl = process.env.VITE_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing credentials')
    process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey)
const EMAIL = 'mayberrydt@gmail.com'

async function generateLink() {
    console.log(`Generating magic link for ${EMAIL}...`)

    const { data, error } = await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email: EMAIL,
        options: {
            redirectTo: 'http://localhost:8080/auth/callback'
        }
    })

    if (error) {
        console.error('Failed to generate link:', error)
    } else {
        console.log('\n--- SUCCESS ---')
        console.log('Use this link to log in manually in your browser:')
        console.log(data.properties.action_link)
        console.log('----------------\n')
    }
}

generateLink()
