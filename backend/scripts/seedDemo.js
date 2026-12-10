/*
 * Fills an EMPTY local database with demo doctors so the app has something to show.
 *   docker compose exec backend node scripts/seedDemo.js
 * Safe to run twice (doctors are matched by email). Refuses to touch an Atlas (cloud) database.
 * Every demo doctor logs in with password "doctor123".
 */
import 'dotenv/config'
import mongoose from 'mongoose'
import bcrypt from 'bcrypt'
import doctorModel from '../models/doctorModel.js'

const url = String(process.env.MONGODB_URL || '')
if (!url) throw new Error('MONGODB_URL is not set')
if (/mongodb\.net|mongodb\+srv:/i.test(url) && !process.argv.includes('--force')) {
  console.error('Refusing to seed a cloud database. Point MONGODB_URL at a local one (or pass --force if you are sure).')
  process.exit(1)
}

const SPECIALITIES = ['General physician', 'Gynecologist', 'Dermatologist', 'Pediatricians', 'Neurologist', 'Gastroenterologist']
const NAMES = ['Aarav Mehta', 'Diya Sharma', 'Kabir Singh', 'Ananya Rao', 'Rohan Gupta', 'Isha Verma', 'Vihaan Nair', 'Meera Iyer', 'Arjun Das', 'Saanvi Joshi', 'Reyansh Kapoor', 'Tara Menon']

// a simple coloured avatar drawn as an SVG, so the demo needs no image hosting
const avatar = (name, hue) => {
  const initials = name.split(' ').map((w) => w[0]).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="hsl(${hue},70%,88%)"/><circle cx="200" cy="160" r="70" fill="hsl(${hue},45%,60%)"/><rect x="90" y="250" width="220" height="150" rx="80" fill="hsl(${hue},45%,60%)"/><text x="200" y="185" font-family="Arial" font-size="56" font-weight="bold" text-anchor="middle" fill="#fff">${initials}</text></svg>`
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

await mongoose.connect(url)
const password = await bcrypt.hash('doctor123', 10)
let created = 0
for (let i = 0; i < NAMES.length; i++) {
  const name = `Dr. ${NAMES[i]}`
  const email = `${NAMES[i].split(' ')[0].toLowerCase()}@prescripto.local`
  const result = await doctorModel.updateOne({ email }, { $setOnInsert: {
    name, email, password, image: avatar(NAMES[i], (i * 47) % 360), speciality: SPECIALITIES[i % SPECIALITIES.length],
    degree: 'MBBS, MD', experience: `${1 + (i % 9)} Years`, about: `${name} is an experienced ${SPECIALITIES[i % SPECIALITIES.length].toLowerCase()} who focuses on clear advice and patient comfort.`,
    available: i % 5 !== 4, fees: 200 + (i % 6) * 100, address: { line1: '12 Health Street', line2: 'Bhopal, MP' }, date: Date.now(),
  } }, { upsert: true })
  if (result.upsertedCount) created++
}
console.log(`Demo doctors: ${created} added, ${NAMES.length - created} already there.`)
await mongoose.disconnect()
