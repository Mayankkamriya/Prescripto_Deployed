// Builds the bookable slots of one doctor for the next 7 days: [[{ datetime, time, slotDate }, ...], ...]
// `slotsBooked` is the doctor's { "5_12_2026": ["10:00 AM", ...] } map. Used by booking and rescheduling.
export const slotDateKey = (date) => `${date.getDate()}_${date.getMonth() + 1}_${date.getFullYear()}`

export const buildSlots = (slotsBooked = {}, days = 7) => {
  const today = new Date()
  const result = []

  for (let i = 0; i < days; i++) {
    let current = new Date(today)
    current.setDate(today.getDate() + i)

    const endTime = new Date()
    endTime.setDate(today.getDate() + i)
    endTime.setHours(24, 0, 0, 0)

    if (today.getDate() === current.getDate()) {
      // first slot today: the next half hour, but never before 10:00
      current = new Date(today)
      current.setSeconds(0, 0)
      current.setMinutes(today.getMinutes() < 30 ? 30 : 60)
      if (current.getHours() < 10) current.setHours(10, 0, 0, 0)
    } else {
      current.setHours(10, 0, 0, 0)
    }

    const slots = []
    while (current < endTime) {
      const time = current.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      const slotDate = slotDateKey(current)
      if (!slotsBooked[slotDate]?.includes(time)) slots.push({ datetime: new Date(current), time, slotDate })
      current.setMinutes(current.getMinutes() + 30)
    }
    result.push(slots)
  }
  return result
}

const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "5_12_2026" -> "5 Dec 2026" ("-" when the value is missing or broken)
export const formatSlotDate = (slotDate) => {
  if (typeof slotDate !== 'string' || !slotDate.includes('_')) return '-'
  const [d, m, y] = slotDate.split('_')
  return `${d} ${months[Number(m)] || ''} ${y}`
}
