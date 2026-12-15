import { useState, useEffect } from 'react';
import { doc, setDoc, onSnapshot } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../infrastructure/firebase';
import { localDB, seedLocalDatabaseIfNeeded } from '../infrastructure/appointmentRepository';
import {
  ServiceItem,
  ShopConfig,
  Barber,
  DEFAULT_SERVICES,
  DEFAULT_SHOP_CONFIG,
  DEFAULT_BARBERS,
  ALL_WEEK_DAYS
} from '../domain/models';
import { isPlaceholderShopPhone } from '../infrastructure/whatsappService';
import { extractMexicanTenDigits } from '../domain/scheduleEngine';

function normalizeNameKey(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function hydrateBarbers(rawBarbers: Barber[]): { barbers: Barber[]; hydratedPhones: boolean } {
  let hydratedPhones = false;
  const barbers = rawBarbers.map((b) => {
    let phone = b.phone;
    if (!phone || isPlaceholderShopPhone(phone)) {
      const defMatch = DEFAULT_BARBERS.find(
        (dbItem) => dbItem.id === b.id || normalizeNameKey(dbItem.name) === normalizeNameKey(b.name)
      );
      if (defMatch?.phone) {
        phone = defMatch.phone;
        hydratedPhones = true;
      }
    }
    return {
      ...b,
      workDays: Array.isArray(b.workDays) ? b.workDays : [...ALL_WEEK_DAYS],
      ...(phone ? { phone: extractMexicanTenDigits(phone) } : {})
    };
  });
  return { barbers, hydratedPhones };
}

export function useShopSettings() {
  const [config, setConfig] = useState<ShopConfig>(DEFAULT_SHOP_CONFIG);
  const [services, setServices] = useState<ServiceItem[]>(DEFAULT_SERVICES);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let unsubscribeConfig: (() => void) | undefined;
    let unsubscribeServices: (() => void) | undefined;

    const init = async () => {
      if (isFirebaseConfigured && db) {
        const configDocRef = doc(db, 'settings', 'shop_config');
        const servicesDocRef = doc(db, 'settings', 'services');

        unsubscribeConfig = onSnapshot(configDocRef, (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            const hasLegacyBarbers = !data.barbers || data.barbers.length === 0 || data.barbers.some(
              (b: Barber) => b.name.toLowerCase().startsWith('barbero')
            );

            const rawBarbers: Barber[] = hasLegacyBarbers ? DEFAULT_BARBERS : data.barbers;
            const { barbers: resolvedBarbers, hydratedPhones } = hydrateBarbers(rawBarbers);

            const shouldRepairShopPhone = isPlaceholderShopPhone(data.shopPhone);
            const resolvedShopPhone = shouldRepairShopPhone
              ? DEFAULT_SHOP_CONFIG.shopPhone
              : data.shopPhone;

            const needsInitialRepair =
              !data.weekdayOpeningMinutes ||
              !data.weekdayClosingMinutes ||
              !data.sundayOpeningMinutes ||
              !data.sundayClosingMinutes ||
              !data.slotIntervalMinutes ||
              hasLegacyBarbers ||
              shouldRepairShopPhone ||
              hydratedPhones;

            const resolvedConfig: ShopConfig = {
              ...DEFAULT_SHOP_CONFIG,
              ...data,
              shopPhone: resolvedShopPhone,
              weekdayOpeningMinutes: data.weekdayOpeningMinutes ?? DEFAULT_SHOP_CONFIG.weekdayOpeningMinutes,
              weekdayClosingMinutes: data.weekdayClosingMinutes ?? DEFAULT_SHOP_CONFIG.weekdayClosingMinutes,
              sundayOpeningMinutes: data.sundayOpeningMinutes ?? DEFAULT_SHOP_CONFIG.sundayOpeningMinutes,
              sundayClosingMinutes: data.sundayClosingMinutes ?? DEFAULT_SHOP_CONFIG.sundayClosingMinutes,
              slotIntervalMinutes: data.slotIntervalMinutes ?? DEFAULT_SHOP_CONFIG.slotIntervalMinutes,
              barbers: resolvedBarbers
            };

            if (needsInitialRepair) {
              setDoc(configDocRef, resolvedConfig, { merge: true }).catch((err) => {
                console.warn('[useShopSettings] No se pudo guardar config reparada en Firestore:', err);
              });
            }
            setConfig(resolvedConfig);
          } else {
            setDoc(configDocRef, DEFAULT_SHOP_CONFIG).catch((err) => {
              console.warn('[useShopSettings] No se pudo inicializar config en Firestore:', err);
            });
            setConfig(DEFAULT_SHOP_CONFIG);
          }
        }, (err) => {
          console.warn('[useShopSettings] Error en snapshot de config, usando DEFAULT_SHOP_CONFIG:', err);
          setConfig(DEFAULT_SHOP_CONFIG);
        });

        unsubscribeServices = onSnapshot(servicesDocRef, (snap) => {
          if (snap.exists() && Array.isArray(snap.data().items) && snap.data().items.length > 0) {
            setServices(snap.data().items as ServiceItem[]);
          } else {
            setServices(DEFAULT_SERVICES);
            setDoc(servicesDocRef, { items: DEFAULT_SERVICES }).catch((err) => {
              console.warn('[useShopSettings] No se pudo inicializar DEFAULT_SERVICES en Firestore:', err);
            });
          }
          setIsLoading(false);
        }, (err) => {
          console.warn('[useShopSettings] Error en snapshot de servicios, usando DEFAULT_SERVICES:', err);
          setServices(DEFAULT_SERVICES);
          setIsLoading(false);
        });

        return;
      }

      // Modo Local con IndexedDB
      await seedLocalDatabaseIfNeeded();
      const localCfg = await localDB.settings.get('shop_config');
      if (localCfg?.value) {
        const hasLegacyBarbers = !localCfg.value.barbers || localCfg.value.barbers.length === 0 ||
          localCfg.value.barbers.some((b: Barber) => b.name.toLowerCase().startsWith('barbero'));
        const { barbers: localBarbers } = hydrateBarbers(
          hasLegacyBarbers ? DEFAULT_BARBERS : localCfg.value.barbers
        );

        const resolvedLocalPhone = isPlaceholderShopPhone(localCfg.value.shopPhone)
          ? DEFAULT_SHOP_CONFIG.shopPhone
          : localCfg.value.shopPhone;

        setConfig({
          ...DEFAULT_SHOP_CONFIG,
          ...localCfg.value,
          shopPhone: resolvedLocalPhone,
          weekdayOpeningMinutes: localCfg.value.weekdayOpeningMinutes ?? DEFAULT_SHOP_CONFIG.weekdayOpeningMinutes,
          weekdayClosingMinutes: localCfg.value.weekdayClosingMinutes ?? DEFAULT_SHOP_CONFIG.weekdayClosingMinutes,
          sundayOpeningMinutes: localCfg.value.sundayOpeningMinutes ?? DEFAULT_SHOP_CONFIG.sundayOpeningMinutes,
          sundayClosingMinutes: localCfg.value.sundayClosingMinutes ?? DEFAULT_SHOP_CONFIG.sundayClosingMinutes,
          slotIntervalMinutes: localCfg.value.slotIntervalMinutes ?? DEFAULT_SHOP_CONFIG.slotIntervalMinutes,
          barbers: localBarbers
        });
      }
      const localServices = await localDB.services.toArray();
      if (localServices.length > 0) {
        setServices(localServices);
      } else {
        await localDB.services.bulkAdd(DEFAULT_SERVICES);
        setServices(DEFAULT_SERVICES);
      }
      setIsLoading(false);
    };

    init();

    return () => {
      if (unsubscribeConfig) unsubscribeConfig();
      if (unsubscribeServices) unsubscribeServices();
    };
  }, []);

  const updateConfig = async (newConfig: Partial<ShopConfig>) => {
    const updated = { ...config, ...newConfig };
    setConfig(updated);

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'settings', 'shop_config'), updated, { merge: true });
      return;
    }

    await localDB.settings.put({ key: 'shop_config', value: updated });
  };

  const updateBarbers = async (barbers: Barber[]) => {
    await updateConfig({ barbers });
  };

  const toggleBarberActive = async (barberId: string) => {
    const currentBarbers = config.barbers && config.barbers.length > 0 ? config.barbers : DEFAULT_BARBERS;
    const updated = currentBarbers.map((b) =>
      b.id === barberId ? { ...b, isActive: !b.isActive } : b
    );
    await updateBarbers(updated);
  };

  const addBarber = async (name: string, color?: string, phone?: string) => {
    const currentBarbers = config.barbers && config.barbers.length > 0 ? config.barbers : DEFAULT_BARBERS;
    const colors = ['#76C81C', '#38BDF8', '#F59E0B', '#EC4899', '#A855F7', '#10B981', '#06B6D4'];
    const newColor = color || colors[currentBarbers.length % colors.length];
    const cleanPhone = phone ? extractMexicanTenDigits(phone) : '';
    const newBarber: Barber = {
      id: `barber-${Date.now()}`,
      name: name.trim(),
      color: newColor,
      isActive: true,
      workDays: [...ALL_WEEK_DAYS],
      ...(cleanPhone ? { phone: cleanPhone } : {})
    };
    const updated = [...currentBarbers, newBarber];
    await updateBarbers(updated);
  };

  const updateBarberWorkDays = async (barberId: string, workDays: number[]) => {
    const currentBarbers = config.barbers && config.barbers.length > 0 ? config.barbers : DEFAULT_BARBERS;
    const updated = currentBarbers.map((b) =>
      b.id === barberId ? { ...b, workDays } : b
    );
    await updateBarbers(updated);
  };

  const deleteBarber = async (barberId: string) => {
    const currentBarbers = config.barbers && config.barbers.length > 0 ? config.barbers : DEFAULT_BARBERS;
    const updated = currentBarbers.filter((b) => b.id !== barberId);
    await updateBarbers(updated);
  };

  const saveServices = async (updatedServices: ServiceItem[]) => {
    setServices(updatedServices);

    if (isFirebaseConfigured && db) {
      await setDoc(doc(db, 'settings', 'services'), { items: updatedServices });
      return;
    }

    await localDB.services.clear();
    await localDB.services.bulkPut(updatedServices);
  };

  const addService = async (service: Omit<ServiceItem, 'id'>) => {
    const newService: ServiceItem = {
      ...service,
      id: `srv_${Date.now()}`
    };
    const updated = [...services, newService];
    await saveServices(updated);
  };

  const updateService = async (id: string, updates: Partial<ServiceItem>) => {
    const updated = services.map((s) => (s.id === id ? { ...s, ...updates } : s));
    await saveServices(updated);
  };

  const deleteService = async (id: string) => {
    const updated = services.filter((s) => s.id !== id);
    await saveServices(updated);
  };

  return {
    config,
    services,
    isLoading,
    updateConfig,
    updateBarbers,
    toggleBarberActive,
    updateBarberWorkDays,
    addBarber,
    deleteBarber,
    addService,
    updateService,
    deleteService
  };
}
