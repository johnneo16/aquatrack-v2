import type { MachineSpec } from './types';

// The tag is what is painted on the machine, so the drawing, the alert and the
// machine itself all say the same thing. Only buildings fed from the main tank
// at ground level need a pump. The rest fill by gravity from a taller tower.
export const MACHINES: MachineSpec[] = [
  { id: 'V0', kind: 'valve', feeds: 'main', place: 'City connection, beside the main supply' },
  { id: 'P1', kind: 'pump', feeds: 'tower-a', place: 'Pump room, beside the main supply' },
  { id: 'P2', kind: 'pump', feeds: 'tower-b', place: 'Pump room, beside the main supply' },
  { id: 'P3', kind: 'pump', feeds: 'tower-d', place: 'Pump room, beside the main supply' },
  { id: 'V1', kind: 'valve', feeds: 'tower-a', place: 'Ground floor, Tower A' },
  { id: 'V2', kind: 'valve', feeds: 'tower-b', place: 'Ground floor, Tower B' },
  { id: 'V3', kind: 'valve', feeds: 'tower-c', place: 'Ground floor, Tower C' },
  { id: 'V4', kind: 'valve', feeds: 'tower-d', place: 'Ground floor, Tower D' },
  { id: 'V5', kind: 'valve', feeds: 'tower-e', place: 'Ground floor, Tower E' },
  { id: 'V6', kind: 'valve', feeds: 'tower-f', place: 'Ground floor, Tower F' },
  { id: 'V7', kind: 'valve', feeds: 'clubhouse', place: 'Ground floor, Clubhouse' },
];

export const machineName = (m: Pick<MachineSpec, 'id' | 'kind'>) => `${m.kind === 'pump' ? 'Pump' : 'Valve'} ${m.id}`;

export const FIRST_CHECK = {
  pump: 'Check the power, then the strainer and impeller',
  valve: 'Check the seat for debris, then the spindle',
  leak: 'Check the outlet joint and the overflow',
};
