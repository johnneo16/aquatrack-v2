export const START_TIMES = ['10:00', '12:00', '15:00', '17:00'];

export type Day = { weekday: string; date: string };

// The next weekdays after `from`, ready to show. Worked out on the server, so
// the page and the browser never disagree about the date.
export function nextWeekdays(from: Date, count: number): Day[] {
  const days: Day[] = [];
  const day = new Date(from);
  while (days.length < count) {
    day.setDate(day.getDate() + 1);
    if (day.getDay() === 0 || day.getDay() === 6) continue;
    days.push({
      weekday: day.toLocaleDateString('en-GB', { weekday: 'short' }),
      date: day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    });
  }
  return days;
}

export type Part = { name: string; quantity: number; spec: string };

// One main tank, and one rooftop tank on each building.
export function partsFor(buildings: number): Part[] {
  const tanks = buildings + 1;
  return [
    { name: 'Level sensor', quantity: tanks, spec: 'Submersible pressure transmitter, 0 to 5 m, 4 to 20 mA, IP68. One rests on the floor of each tank' },
    { name: 'Flow meter', quantity: tanks, spec: 'Pulse output, 20 to 50 mm to suit the pipe. One on each building’s inlet and one on the city supply, which may need a larger size' },
    { name: 'Controller box', quantity: tanks, spec: 'ESP32 board, ADS1115 converter with a 150 Ω resistor, 24 V supply, 5 V converter and surge protection in an IP65 enclosure' },
    { name: 'Gateway', quantity: 1, spec: 'Raspberry Pi running an MQTT broker, with battery backup. Collects from every box over Wi-Fi, or LoRa where Wi-Fi cannot reach' },
  ];
}
