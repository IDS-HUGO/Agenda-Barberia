import { Appointment } from '../domain/models';
import { formatFriendlyDate, minutesToTime12h } from '../domain/scheduleEngine';

/**
 * Limpia y normaliza un número telefónico para WhatsApp México (+52)
 */
export function normalizeWhatsAppNumber(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('521')) {
    return `52${digits.slice(3)}`;
  }
  if (digits.length === 12 && digits.startsWith('52')) {
    return digits;
  }
  if (digits.length === 10) {
    return `52${digits}`;
  }
  return digits;
}

/**
 * Indica si el número telefónico de la tienda sigue siendo el placeholder de prueba.
 */
export function isPlaceholderShopPhone(rawPhone?: string): boolean {
  const digits = (rawPhone || '').replace(/\D/g, '');
  return !digits || digits === '5219999999999' || digits === '529999999999' || digits === '9999999999';
}

/**
 * Genera el enlace de WhatsApp para que el cliente envíe su comprobante a la barbería
 */
export function buildClientConfirmationWhatsAppUrl(
  appointment: Appointment,
  barberPhone: string
): string {
  const resolvedPhone = isPlaceholderShopPhone(barberPhone) ? '9721123188' : barberPhone;
  const cleanBarberPhone = normalizeWhatsAppNumber(resolvedPhone);
  const dateFormatted = formatFriendlyDate(appointment.date);
  const timeFormatted = minutesToTime12h(appointment.startMinutes);

  const message = 
`💈 *BARBER Y SHOPPING — CONFIRMACIÓN DE CITA* 💈

¡Hola! Acabo de reservar mi cita desde la app:

🎟️ *Folio:* \`${appointment.folio}\`
👤 *Cliente:* ${appointment.clientName}
💈 *Barbero:* ${appointment.barberName || 'Barbero General'}
✂️ *Servicio:* ${appointment.serviceName}
💰 *Total:* $${appointment.price} MXN
📅 *Fecha:* ${dateFormatted}
⏰ *Hora:* ${timeFormatted} (${appointment.startTime} hrs)
⏱️ *Tolerancia:* 10 minutos

¡Quedo al pendiente para mi corte! ✂️🔥`;

  return `https://wa.me/${cleanBarberPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Genera el enlace de WhatsApp para que el barbero contacte al cliente directamente
 */
export function buildBarberToClientWhatsAppUrl(appointment: Appointment): string {
  const cleanClientPhone = normalizeWhatsAppNumber(appointment.clientPhone);
  const dateFormatted = formatFriendlyDate(appointment.date);
  const timeFormatted = minutesToTime12h(appointment.startMinutes);

  const message =
`💈 *BARBER Y SHOPPING* 💈

¡Hola ${appointment.clientName}! Te escribimos de BARBER Y SHOPPING respecto a tu cita:

💈 *Barbero Asignado:* ${appointment.barberName || 'Hugo'}
✂️ *Servicio:* ${appointment.serviceName}
📅 *Fecha:* ${dateFormatted}
⏰ *Hora:* ${timeFormatted}
⏱️ *Tolerancia:* 10 minutos
🎟️ *Folio:* \`${appointment.folio}\`

¡Te esperamos con la mejor atención y estilo alien! Si necesitas algún cambio, escríbenos por aquí. 💈🚀`;

  return `https://wa.me/${cleanClientPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Genera el enlace de WhatsApp con mensaje de recordatorio directo para el cliente
 */
export function buildBarberReminderWhatsAppUrl(appointment: Appointment): string {
  const cleanClientPhone = normalizeWhatsAppNumber(appointment.clientPhone);
  const dateFormatted = formatFriendlyDate(appointment.date);
  const timeFormatted = minutesToTime12h(appointment.startMinutes);

  const message =
`💈 *RECORDATORIO DE CITA — BARBER Y SHOPPING* 💈

¡Hola ${appointment.clientName}! Te recordamos tu cita próxima:

💈 *Barbero:* ${appointment.barberName || 'Hugo'}
✂️ *Servicio:* ${appointment.serviceName}
📅 *Fecha:* ${dateFormatted}
⏰ *Hora:* ${timeFormatted}
⏱️ *Tolerancia:* 10 minutos
🎟️ *Folio:* \`${appointment.folio}\`

¡Te esperamos en unos minutos! ✂️🔥`;

  return `https://wa.me/${cleanClientPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Genera el enlace de WhatsApp para avisar a un barbero específico de una cita asignada
 */
export function buildNotifyBarberWhatsAppUrl(
  appointment: Appointment,
  barberPhone: string
): string {
  const cleanBarberPhone = normalizeWhatsAppNumber(barberPhone);
  const dateFormatted = formatFriendlyDate(appointment.date);
  const timeFormatted = minutesToTime12h(appointment.startMinutes);

  const message =
`💈 *NUEVA CITA ASIGNADA — ${appointment.barberName || 'BARBERO'}* 💈

👤 *Cliente:* ${appointment.clientName}
✂️ *Servicio:* ${appointment.serviceName} ($${appointment.price} MXN)
📅 *Fecha:* ${dateFormatted}
⏰ *Hora:* ${timeFormatted} (${appointment.durationMinutes} min)
📱 *Tel. Cliente:* ${appointment.clientPhone && appointment.clientPhone !== '0000000000' ? appointment.clientPhone : 'Walk-in / Sin teléfono'}
🎟️ *Folio:* \`${appointment.folio}\`${appointment.notes ? `\n📝 *Notas:* ${appointment.notes}` : ''}`;

  return `https://wa.me/${cleanBarberPhone}?text=${encodeURIComponent(message)}`;
}
