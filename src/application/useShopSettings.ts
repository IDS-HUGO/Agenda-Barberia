import { useState, useEffect, useRef } from 'react';
import { doc, setDoc, onSnapshot, getDocFromServer } from 'firebase/firestore';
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

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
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

  const configRef = useRef<ShopConfig>(DEFAULT_SHOP_CONFIG);
  const servicesRef = useRef<ServiceItem[]>(DEFAULT_SERVICES);
  const seededConfigRef = useRef(false);
  const seededServicesRef = useRef(false);

  const applyConfig = (next: ShopConfig) => {
    configRef.current = next;
    setConfig(next);
  };

  const applyServices = (next: ServiceItem[]) => {
    servicesRef.current = next;
    setServices(next);
  };

  useEffect(() => {
    let unsubscribeConfig: (() => void) | undefined;
    let unsubscribeServices: (() => void) | undefined;

    const init = async () => {
      if (isFirebaseConfigured && db) {
        const firestoreDb = db;
        const configDocRef = doc(firestoreDb, 'settings', 'shop_config');
        const servicesDocRef = doc(firestoreDb, 'settings', 'services');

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
              !snap.metadata.fromCache &&
              (!data.weekdayOpeningMinutes ||
                !data.weekdayClosingMinutes ||
                !data.sundayOpeningMinutes ||
                !data.sundayClosingMinutes ||
                !data.slotIntervalMinutes ||
                hasLegacyBarbers ||
                shouldRepairShopPhone ||
                hydratedPhones);

            const resolvedConfig: ShopConfig = stripUndefined({
              ...DEFAULT_SHOP_CONFIG,
              ...data,
              shopPhone: resolvedShopPhone,
              weekdayOpeningMinutes: data.weekdayOpeningMinutes ?? DEFAULT_SHOP_CONFIG.weekdayOpeningMinutes,
              weekdayClosingMinutes: data.weekdayClosingMinutes ?? DEFAULT_SHOP_CONFIG.weekdayClosingMinutes,
              sundayOpeningMinutes: data.sundayOpeningMinutes ?? DEFAULT_SHOP_CONFIG.sundayOpeningMinutes,
              sundayClosingMinutes: data.sundayClosingMinutes ?? DEFAULT_SHOP_CONFIG.sundayClosingMinutes,
              slotIntervalMinutes: data.slotIntervalMinutes ?? DEFAULT_SHOP_CONFIG.slotIntervalMinutes,
              barbers: resolvedBarbers
            });

            if (needsInitialRepair) {
              setDoc(configDocRef, resolvedConfig, { merge: true }).catch((err) => {
                console.warn('[useShopSettings] No se pudo guardar config reparada en Firestore:', err);
              });
            }
            applyConfig(resolvedConfig);
          } else {
            applyConfig(DEFAULT_SHOP_CONFIG);
            if (!snap.metadata.fromCache && !seededConfigRef.current) {
              seededConfigRef.current = true;
              getDocFromServer(configDocRef)
                .then((serverSnap) => {
                  if (!serverSnap.exists()) {
                    return setDoc(configDocRef, stripUndefined(DEFAULT_SHOP_CONFIG));
                  }
                })
                .catch((err) => {
                  console.warn('[useShopSettings] No se pudo verificar/inicializar config en Firestore:', err);
                });
            }
          }
        }, (err) => {
          console.warn('[useShopSettings] Error en snapshot de config:', err);
        });

        unsubscribeServices = onSnapshot(servicesDocRef, (snap) => {
          const rawItems = snap.exists() ? snap.data()?.items : undefined;
          if (snap.exists() && Array.isArray(rawItems) && rawItems.length > 0) {
            applyServices(rawItems as ServiceItem[]);
            setIsLoading(false);
          } else if (!snap.metadata.fromCache) {
            if (!seededServicesRef.current) {
              seededServicesRef.current = true;
              getDocFromServer(servicesDocRef)
                .then((serverSnap) => {
                  const serverItems = serverSnap.exists() ? serverSnap.data()?.items : undefined;
                  if (serverSnap.exists() && Array.isArray(serverItems) && serverItems.length > 0) {
                    applyServices(serverItems as ServiceItem[]);
                  } else if (!serverSnap.exists()) {
                    applyServices(DEFAULT_SERVICES);
                    return setDoc(servicesDocRef, { items: stripUndefined(DEFAULT_SERVICES) });
                  }
                })
                .catch((err) => {
                  console.warn('[useShopSettings] No se pudo verificar/inicializar servicios en Firestore:', err);
                })
                .finally(() => {
                  setIsLoading(false);
                });
            } else {
              setIsLoading(false);
            }
          }
          // Si viene de caché vacío (fromCache: true y !snap.exists()), esperar al servidor
          // sin sobrescribir Firestore ni apagar isLoading antes de tiempo.
        }, (err) => {
          console.warn('[useShopSettings] Error en snapshot de servicios:', err);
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

        applyConfig({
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
        applyServices(localServices);
      } else {
        await localDB.services.bulkAdd(DEFAULT_SERVICES);
        applyServices(DEFAULT_SERVICES);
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
    const previous = configRef.current;
    const updated = stripUndefined({ ...previous, ...newConfig });
    applyConfig(updated);

    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'settings', 'shop_config'), updated, { merge: true });
        return;
      }

      await localDB.settings.put({ key: 'shop_config', value: updated });
    } catch (err) {
      applyConfig(previous);
      throw err;
    }
  };

  const updateBarbers = async (barbers: Barber[]) => {
    await updateConfig({ barbers });
  };

  const toggleBarberActive = async (barberId: string) => {
    const currentBarbers = configRef.current.barbers && configRef.current.barbers.length > 0
      ? configRef.current.barbers
      : DEFAULT_BARBERS;
    const updated = currentBarbers.map((b) =>
      b.id === barberId ? { ...b, isActive: !b.isActive } : b
    );
    await updateBarbers(updated);
  };

  const addBarber = async (name: string, color?: string, phone?: string) => {
    const currentBarbers = configRef.current.barbers && configRef.current.barbers.length > 0
      ? configRef.current.barbers
      : DEFAULT_BARBERS;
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
    const currentBarbers = configRef.current.barbers && configRef.current.barbers.length > 0
      ? configRef.current.barbers
      : DEFAULT_BARBERS;
    const updated = currentBarbers.map((b) =>
      b.id === barberId ? { ...b, workDays } : b
    );
    await updateBarbers(updated);
  };

  const deleteBarber = async (barberId: string) => {
    const currentBarbers = configRef.current.barbers && configRef.current.barbers.length > 0
      ? configRef.current.barbers
      : DEFAULT_BARBERS;
    const updated = currentBarbers.filter((b) => b.id !== barberId);
    await updateBarbers(updated);
  };

  const saveServices = async (updatedServices: ServiceItem[]) => {
    const previous = servicesRef.current;
    const cleanServices = stripUndefined(updatedServices);
    applyServices(cleanServices);

    try {
      if (isFirebaseConfigured && db) {
        await setDoc(doc(db, 'settings', 'services'), { items: cleanServices });
        return;
      }

      await localDB.services.clear();
      await localDB.services.bulkPut(cleanServices);
    } catch (err) {
      applyServices(previous);
      throw err;
    }
  };

  const addService = async (service: Omit<ServiceItem, 'id'>) => {
    const newService: ServiceItem = {
      ...service,
      id: `srv_${Date.now()}`
    };
    const updated = [...servicesRef.current, newService];
    await saveServices(updated);
  };

  const updateService = async (id: string, updates: Partial<ServiceItem>) => {
    const updated = servicesRef.current.map((s) => (s.id === id ? { ...s, ...updates } : s));
    await saveServices(updated);
  };

  const deleteService = async (id: string) => {
    const updated = servicesRef.current.filter((s) => s.id !== id);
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
