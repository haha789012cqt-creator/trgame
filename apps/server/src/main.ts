import { serve } from './app.js'
const server = await serve(Number(process.env.PORT || 8120))
console.log('TR Game ready')
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => void server.close())
