export type AppointmentStatus = 'confirmed' | 'completed' | 'cancelled';
export type AppointmentSource = 'client_web' | 'barber_manual';

export const ALL_WEEK_DAYS: number[] = [0, 1, 2, 3, 4, 5, 6];

export const WEEK_DAYS_META: { day: number; short: string; label: string }[] = [
  { day: 1, short: 'L', label: 'Lun' },
  { day: 2, short: 'M', label: 'Mar' },
  { day: 3, short: 'X', label: 'Mié' },
  { day: 4, short: 'J', label: 'Jue' },
  { day: 5, short: 'V', label: 'Vie' },
  { day: 6, short: 'S', label: 'Sáb' },
  { day: 0, short: 'D', label: 'Dom' }
];

export interface Barber {
  id: string;
  name: string;
  color: string; // Para insignia visual en el panel
  isActive: boolean;
  workDays?: number[]; // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
  phone?: string; // WhatsApp del barbero (10 dígitos)
}

export interface Appointment {
  id: string;
  folio: string;
  clientName: string;
  clientPhone: string; // 10 dígitos numéricos
  serviceId: string;
  serviceName: string;
  price: number;
  durationMinutes: number;
  barberId: string; // 'barber-1' | 'barber-2' | 'barber-3'
  barberName: string;
  date: string; // "YYYY-MM-DD"
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  startMinutes: number; // Minutos desde medianoche (ej. 540 = 09:00)
  endMinutes: number;
  status: AppointmentStatus;
  source: AppointmentSource;
  notes?: string;
  createdAt: string; // ISO 8601
}

export type SlotAvailabilityStatus = 
  | 'available' 
  | 'occupied' 
  | 'blocked' 
  | 'past' 
  | 'insufficient_time';

export interface PublicSlot {
  id: string;
  date: string;
  startMinutes: number;
  endMinutes: number;
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  status: SlotAvailabilityStatus;
  availableBarbersCount: number; // Cuántos barberos están libres (0 a 3)
  freeBarbers: Barber[]; // Lista de barberos libres en este bloque
  occupiedReason?: string;
  appointment?: Appointment; // Cita individual (compatibilidad)
  appointments?: Appointment[]; // Citas en este bloque (vista del barbero)
}

export interface ServiceItem {
  id: string;
  name: string;
  price: number; // MXN
  durationMinutes: number; // 40, 60, etc.
  description: string;
  icon?: string;
  isActive: boolean;
}

export interface BlockedSlot {
  id: string;
  date: string; // "YYYY-MM-DD"
  startMinutes: number;
  endMinutes: number;
  barberId?: string; // Opcional: si bloquea a un barbero específico o a todos
  reason?: string;
}

export interface ShopConfig {
  shopName: string;
  shopPhone: string; // WhatsApp para confirmación (10 dígitos)
  shopAddress: string;
  slotIntervalMinutes: number; // 40 min por corte
  weekdayOpeningMinutes: number; // 540 (09:00 AM)
  weekdayClosingMinutes: number; // 1140 (07:00 PM / 19:00)
  sundayOpeningMinutes: number; // 540 (09:00 AM)
  sundayClosingMinutes: number; // 900 (03:00 PM / 15:00)
  activeDays: number[]; // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado (Abierto todos los días)
  barbers: Barber[];
  allowSoundNotifications: boolean;
}

export const DEFAULT_BARBERS: Barber[] = [
  { id: 'barber-1', name: 'Hugo', color: '#76C81C', isActive: true, workDays: [...ALL_WEEK_DAYS], phone: '9711062469' },
  { id: 'barber-2', name: 'Tristan', color: '#38BDF8', isActive: true, workDays: [...ALL_WEEK_DAYS], phone: '9717147886' },
  { id: 'barber-3', name: 'Rola', color: '#F59E0B', isActive: true, workDays: [...ALL_WEEK_DAYS], phone: '9721123188' },
  { id: 'barber-4', name: 'Jose', color: '#EC4899', isActive: true, workDays: [...ALL_WEEK_DAYS], phone: '9511847502' }
];

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: 'srv-cortes-desvanecidos',
    name: 'Cortes Desvanecidos',
    price: 180,
    durationMinutes: 40,
    description: 'Cortes desvanecidos.',
    isActive: true
  },
  {
    id: 'srv-corte-barba',
    name: 'Corte y Barba',
    price: 230,
    durationMinutes: 60,
    description: 'Corte y barba.',
    isActive: true
  },
  {
    id: 'srv-cejas',
    name: 'Cejas',
    price: 20,
    durationMinutes: 20,
    description: 'Cejas.',
    isActive: true
  },
  {
    id: 'srv-mascarilla',
    name: 'Mascarilla',
    price: 50,
    durationMinutes: 20,
    description: 'Mascarilla.',
    isActive: true
  },
  {
    id: 'srv-corte-nino',
    name: 'Corte de Niño',
    price: 150,
    durationMinutes: 40,
    description: 'Corte de niño.',
    isActive: true
  },
  {
    id: 'srv-corte-completo',
    name: 'Corte Completo',
    price: 300,
    durationMinutes: 60,
    description: '(Barba, Mascarilla, Masaje relajante, Cejas)',
    isActive: true
  }
];

export const DEFAULT_SHOP_CONFIG: ShopConfig = {
  shopName: 'BARBER Y SHOPPING',
  shopPhone: '9721123188',
  shopAddress: 'Plaza Shopping - Pasillo Central #12',
  slotIntervalMinutes: 40, // 40 minutos por corte
  weekdayOpeningMinutes: 570, // 09:30 AM
  weekdayClosingMinutes: 1140, // 07:00 PM (19:00)
  sundayOpeningMinutes: 570, // 09:30 AM
  sundayClosingMinutes: 900, // 03:00 PM (15:00)
  activeDays: [0, 1, 2, 3, 4, 5, 6], // Abierto de Lunes a Domingo
  barbers: DEFAULT_BARBERS,
  allowSoundNotifications: true
};
